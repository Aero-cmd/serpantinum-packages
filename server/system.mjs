import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { run, commandExists, escapeRegex, clamp, prettyPath } from './util.mjs';
import {
  compact, parsePacmanRecords, splitList, parseOptDeps, parseSizeBytes, parseDateMs, parseUpgradeLine,
} from './parse.mjs';
import { STACKS } from './stacks.mjs';

const PACMAN = process.env.PACMAN_BIN || 'pacman';
const YAY = process.env.YAY_BIN || 'yay';
const LOG_FILE = process.env.PACMAN_LOG || '/var/log/pacman.log';
const SYNC_DIR = process.env.PACMAN_SYNC_DIR || '/var/lib/pacman/sync';

/* ------------------------------------------------------------------ */
/* Cache                                                               */
/* ------------------------------------------------------------------ */

const cache = new Map();

async function cached(key, ttlMs, loader) {
  const hit = cache.get(key);
  const now = Date.now();
  if (hit) {
    if (hit.value !== undefined && now - hit.at < ttlMs) return hit.value;
    if (hit.promise) return hit.promise;
  }
  const entry = { at: 0, value: undefined, promise: null };
  entry.promise = (async () => {
    try {
      const value = await loader();
      entry.value = value;
      entry.at = Date.now();
      return value;
    } finally {
      entry.promise = null;
    }
  })();
  cache.set(key, entry);
  return entry.promise;
}

const aurCache = new Map();

export function invalidateCaches() {
  cache.clear();
  aurCache.clear();
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/* ------------------------------------------------------------------ */
/* Catalog + installed packages                                        */
/* ------------------------------------------------------------------ */

function readSyncRepos() {
  try {
    return fs.readdirSync(SYNC_DIR)
      .filter((file) => file.endsWith('.db'))
      .map((file) => {
        const st = fs.statSync(path.join(SYNC_DIR, file));
        return {
          name: file.replace(/\.db$/, ''),
          lastSync: st.mtimeMs,
          lastSyncIso: new Date(st.mtimeMs).toISOString(),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

function getCatalog() {
  return cached('catalog', 20000, async () => {
    const res = await run(PACMAN, ['-Sl'], { timeout: 12000, maxBytes: 6 * 1024 * 1024 });
    if (res.code !== 0 && !res.stdout.trim()) {
      throw httpError(500, `pacman -Sl failed: ${(res.stderr || res.error || 'unknown error').trim()}`);
    }
    const list = [];
    const byName = new Map();
    const repoCounts = new Map();
    for (const line of res.stdout.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const match = line.match(/^(\S+)\s+(\S+)\s+(\S+)(?:\s+\[installed(?::\s*([^\]]+))?\])?/);
      if (!match) continue;
      const [, repo, name, version, installedVersion] = match;
      repoCounts.set(repo, (repoCounts.get(repo) || 0) + 1);
      if (byName.has(name)) continue;
      const item = {
        name,
        repo,
        version,
        installedFlag: /\[installed/.test(line),
        installedVersion: installedVersion || null,
      };
      list.push(item);
      byName.set(name, item);
    }
    return { list, byName, repoCounts };
  });
}

function loadInstalled() {
  return cached('installed', 4000, async () => {
    const [qi, qm, qo, qu] = await Promise.all([
      run(PACMAN, ['-Qi'], { timeout: 10000, maxBytes: 14 * 1024 * 1024 }),
      run(PACMAN, ['-Qm'], { timeout: 6000 }),
      run(PACMAN, ['-Qqdt'], { timeout: 6000 }),
      run(PACMAN, ['-Qu'], { timeout: 10000 }),
    ]);
    if (!qi.stdout.trim()) {
      throw httpError(500, `pacman -Qi failed: ${(qi.stderr || qi.error || 'unknown error').trim()}`);
    }
    const setOf = (res) => new Set(res.stdout.split(/\r?\n/).map((line) => line.trim().split(/\s+/)[0]).filter(Boolean));
    const foreignSet = setOf(qm);
    const orphanSet = setOf(qo);
    const upgradeMap = new Map();
    for (const line of qu.stdout.split(/\r?\n/)) {
      const parsed = parseUpgradeLine(line);
      if (parsed) upgradeMap.set(parsed.name, parsed);
    }

    const records = parsePacmanRecords(qi.stdout);
    const installed = [];
    for (const rec of records) {
      const name = compact(rec['Name']);
      if (!name) continue;
      const version = compact(rec['Version']);
      const explicit = /^Explicitly installed/i.test(compact(rec['Install Reason']));
      const foreign = foreignSet.has(name);
      const upgrade = upgradeMap.get(name) || null;
      installed.push({
        name,
        version,
        source: foreign ? 'aur' : 'official',
        repo: foreign ? 'aur' : '',
        description: compact(rec['Description']),
        url: compact(rec['URL']),
        licenses: splitList(rec['Licenses']),
        groups: splitList(rec['Groups']),
        provides: splitList(rec['Provides']),
        depends: splitList(rec['Depends On']),
        optDepends: parseOptDeps(rec['Optional Deps']),
        conflicts: splitList(rec['Conflicts With']),
        replaces: splitList(rec['Replaces']),
        installedSize: compact(rec['Installed Size']) || null,
        installedSizeBytes: parseSizeBytes(rec['Installed Size']) || 0,
        packager: compact(rec['Packager']),
        buildDate: compact(rec['Build Date']) || null,
        buildDateMs: parseDateMs(rec['Build Date']),
        installDate: compact(rec['Install Date']) || null,
        installDateMs: parseDateMs(rec['Install Date']),
        reason: explicit ? 'explicit' : 'dependency',
        explicit,
        dependency: !explicit,
        foreign,
        orphan: orphanSet.has(name),
        upgradable: Boolean(upgrade),
        upgradeVersion: upgrade?.newVersion || null,
        requiredBy: splitList(rec['Required By']),
        optionalFor: splitList(rec['Optional For']),
        arch: compact(rec['Architecture']),
        installed: true,
      });
    }
    return installed;
  });
}

function getState() {
  return cached('state', 4000, async () => {
    const [catalog, installed] = await Promise.all([getCatalog(), loadInstalled()]);
    const installedByName = new Map(installed.map((pkg) => [pkg.name, pkg]));
    for (const pkg of installed) {
      const cat = catalog.byName.get(pkg.name);
      if (cat) {
        pkg.repo = cat.repo;
        pkg.latestVersion = cat.version;
      } else if (!pkg.foreign) {
        pkg.repo = 'local';
      }
    }
    const counts = {
      available: catalog.list.length,
      installed: installed.length,
      explicit: installed.filter((p) => p.explicit).length,
      dependencies: installed.filter((p) => !p.explicit).length,
      foreign: installed.filter((p) => p.foreign).length,
      orphans: installed.filter((p) => p.orphan).length,
      upgradable: installed.filter((p) => p.upgradable).length,
      installedBytes: installed.reduce((sum, p) => sum + (p.installedSizeBytes || 0), 0),
    };
    return { catalog, installed, installedByName, counts };
  });
}

/* ------------------------------------------------------------------ */
/* Item builders                                                       */
/* ------------------------------------------------------------------ */

function makeOfficialItem(cat, st) {
  const inst = st.installedByName.get(cat.name);
  return {
    name: cat.name,
    source: 'official',
    repo: cat.repo,
    version: cat.version,
    description: inst?.description || '',
    installed: Boolean(inst || cat.installedFlag),
    installedVersion: inst?.version || cat.installedVersion || null,
    upgradable: Boolean(inst?.upgradable),
    upgradeVersion: inst?.upgradeVersion || null,
    explicit: Boolean(inst?.explicit),
    foreign: false,
    orphan: Boolean(inst?.orphan),
    installedSize: inst?.installedSize || null,
    installedSizeBytes: inst?.installedSizeBytes || 0,
    votes: 0,
    popularity: 0,
    age: null,
    outOfDate: false,
  };
}

function makeInstalledOfficialItem(pkg) {
  return {
    name: pkg.name,
    source: 'official',
    repo: pkg.repo || 'local',
    version: pkg.latestVersion || pkg.version,
    description: pkg.description,
    installed: true,
    installedVersion: pkg.version,
    upgradable: pkg.upgradable,
    upgradeVersion: pkg.upgradeVersion,
    explicit: pkg.explicit,
    foreign: false,
    orphan: pkg.orphan,
    installedSize: pkg.installedSize,
    installedSizeBytes: pkg.installedSizeBytes || 0,
    votes: 0,
    popularity: 0,
    age: null,
    outOfDate: false,
  };
}

function makeInstalledAurItem(pkg) {
  return {
    name: pkg.name,
    source: 'aur',
    repo: 'aur',
    version: pkg.version,
    description: pkg.description,
    installed: true,
    installedVersion: pkg.version,
    upgradable: pkg.upgradable,
    upgradeVersion: pkg.upgradeVersion,
    explicit: pkg.explicit,
    foreign: true,
    orphan: pkg.orphan,
    installedSize: pkg.installedSize,
    installedSizeBytes: pkg.installedSizeBytes || 0,
    votes: 0,
    popularity: 0,
    age: null,
    outOfDate: false,
  };
}

function parsePacmanSs(text, st) {
  const items = [];
  let pending = null;
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (/^\s/.test(line)) {
      if (pending) {
        pending.description = line.trim();
        items.push(pending);
        pending = null;
      }
      continue;
    }
    const match = line.match(/^(\S+)\/(\S+)\s+(\S+)(?:\s+\[installed(?::\s*([^\]]+))?\])?\s*$/);
    if (match) {
      if (pending) items.push(pending);
      const [, repo, name, version, installedVersion] = match;
      const inst = st.installedByName.get(name);
      pending = {
        name,
        source: 'official',
        repo,
        version,
        description: '',
        installed: Boolean(inst || /\[installed/.test(line)),
        installedVersion: inst?.version || installedVersion || null,
        upgradable: Boolean(inst?.upgradable),
        upgradeVersion: inst?.upgradeVersion || null,
        explicit: Boolean(inst?.explicit),
        foreign: false,
        orphan: Boolean(inst?.orphan),
        installedSize: inst?.installedSize || null,
        installedSizeBytes: inst?.installedSizeBytes || 0,
        votes: 0,
        popularity: 0,
        age: null,
        outOfDate: false,
      };
    } else if (pending) {
      items.push(pending);
      pending = null;
    }
  }
  if (pending) items.push(pending);
  return items;
}

/* ------------------------------------------------------------------ */
/* Query parsing + scoring                                             */
/* ------------------------------------------------------------------ */

function parseBool(value) {
  return ['true', 'yes', '1'].includes(String(value).toLowerCase());
}

export function parseQuery(raw, extra = {}) {
  const parsed = {
    free: [],
    exclude: [],
    repo: [],
    source: null,
    installed: null,
    explicit: null,
    foreign: null,
    orphan: null,
    upgradable: null,
  };
  const tokens = String(raw || '').match(/(?:[^\s"]+|"[^"]*")+/g) || [];
  for (let token of tokens) {
    token = token.replace(/^"|"$/g, '');
    if (!token) continue;
    const lower = token.toLowerCase();
    if (lower.startsWith('-') && lower.length > 1) {
      parsed.exclude.push(lower.slice(1));
      continue;
    }
    let match;
    if ((match = lower.match(/^repo:(.+)$/))) {
      parsed.repo.push(...match[1].split(',').filter(Boolean));
      continue;
    }
    if ((match = lower.match(/^(?:source|src):(official|aur|all)$/))) {
      parsed.source = match[1] === 'all' ? null : match[1];
      continue;
    }
    if (lower === 'aur:' || lower === 'aur:true' || lower === 'aur:1') {
      parsed.source = 'aur';
      continue;
    }
    if (lower === 'official:' || lower === 'official:true' || lower === 'official:1') {
      parsed.source = 'official';
      continue;
    }
    if (['is:installed', 'installed:true', 'installed:yes', 'installed:1', '@installed'].includes(lower)) {
      parsed.installed = true;
      continue;
    }
    if (['is:available', 'installed:false', 'installed:no', 'installed:0', 'not-installed:true'].includes(lower)) {
      parsed.installed = false;
      continue;
    }
    if ((match = lower.match(/^(explicit|foreign|orphan|orphans|upgradable|upgradeable):(true|false|yes|no|1|0)$/))) {
      const key = match[1] === 'orphans' ? 'orphan' : match[1] === 'upgradeable' ? 'upgradable' : match[1];
      parsed[key] = parseBool(match[2]);
      continue;
    }
    parsed.free.push(lower);
  }

  if (extra.repo) parsed.repo = [String(extra.repo).toLowerCase()];
  if (extra.installed === 'true' || extra.installed === true) parsed.installed = true;
  if (extra.installed === 'false' || extra.installed === false) parsed.installed = false;
  if (extra.orphan === 'true' || extra.orphan === true) parsed.orphan = true;
  if (extra.upgradable === 'true' || extra.upgradable === true) parsed.upgradable = true;
  if (extra.foreign === 'true' || extra.foreign === true) parsed.foreign = true;
  if (extra.explicit === 'true' || extra.explicit === true) parsed.explicit = true;
  return parsed;
}

function isSubsequence(needle, haystack) {
  if (!needle) return true;
  let index = 0;
  for (const char of haystack) {
    if (char === needle[index]) index += 1;
    if (index === needle.length) return true;
  }
  return false;
}

function scoreItem(item, parsed) {
  const name = item.name.toLowerCase();
  const desc = (item.description || '').toLowerCase();
  for (const excluded of parsed.exclude) {
    if (name.includes(excluded) || desc.includes(excluded)) return -1;
  }
  const free = parsed.free;
  if (free.length === 0) return 0;
  const haystack = `${name} ${desc}`;
  let score = 0;
  for (const term of free) {
    const compactTerm = term.replace(/\s+/g, '');
    const fuzzy = term.length >= 3 && isSubsequence(compactTerm, name);
    if (!haystack.includes(term) && !fuzzy) return -1;
    if (name === term) score += 1000;
    else if (name.startsWith(term)) score += 360;
    else if (name.includes(term)) score += 280;
    else if (name.split(/[-_.@+]/).some((part) => part.startsWith(term))) score += 180;
    else if (fuzzy) score += 70;
    if (desc.includes(term)) score += 65;
  }
  if (free.length > 1 && free.every((term) => desc.includes(term))) score += 140;
  const joined = free.join(' ');
  if (name === joined) score += 600;
  else if (name.startsWith(joined)) score += 200;
  else if (name.includes(joined)) score += 120;
  return score;
}

function matchesFilters(item, parsed, scope) {
  if (scope === 'installed' && !item.installed) return false;
  if (scope === 'official' && item.source !== 'official') return false;
  if (scope === 'aur' && item.source !== 'aur') return false;
  if (parsed.source && item.source !== parsed.source) return false;
  if (parsed.repo.length && !parsed.repo.includes(String(item.repo || '').toLowerCase())) return false;
  if (parsed.installed === true && !item.installed) return false;
  if (parsed.installed === false && item.installed) return false;
  if (parsed.explicit === true && !item.explicit) return false;
  if (parsed.foreign === true && !item.foreign) return false;
  if (parsed.orphan === true && !item.orphan) return false;
  if (parsed.upgradable === true && !item.upgradable) return false;
  return true;
}

function compareEntries(a, b, sort, hasFree) {
  const A = a.item;
  const B = b.item;
  if (sort === 'name') return A.name.localeCompare(B.name);
  if (sort === 'repo') return (A.repo || '').localeCompare(B.repo || '') || A.name.localeCompare(B.name);
  if (sort === 'votes') return (B.votes || 0) - (A.votes || 0) || A.name.localeCompare(B.name);
  if (sort === 'popularity') return (B.popularity || 0) - (A.popularity || 0) || A.name.localeCompare(B.name);
  if (hasFree) {
    if (b.score !== a.score) return b.score - a.score;
    if ((B.votes || 0) !== (A.votes || 0)) return (B.votes || 0) - (A.votes || 0);
  }
  return A.name.localeCompare(B.name);
}

/* ------------------------------------------------------------------ */
/* AUR search through yay                                              */
/* ------------------------------------------------------------------ */

async function searchAur(query) {
  const key = query.toLowerCase().trim();
  const hit = aurCache.get(key);
  if (hit && Date.now() - hit.at < 120000) return hit.value;
  if (!commandExists(YAY)) {
    const value = { items: [], error: 'yay is not installed' };
    aurCache.set(key, { at: Date.now(), value });
    return value;
  }
  const res = await run(YAY, ['-Ss', '--aur', '--singlelineresults', query], { timeout: 15000, maxBytes: 3 * 1024 * 1024 });
  let value;
  if (res.timedOut) {
    value = { items: [], error: 'AUR search timed out' };
  } else if (res.code !== 0 && !res.stdout.trim()) {
    const message = (res.stderr || res.error || '').trim().split(/\r?\n/).filter(Boolean).pop() || 'yay search failed';
    value = { items: [], error: message };
  } else {
    const items = [];
    for (const line of res.stdout.split(/\r?\n/)) {
      const tab = line.indexOf('\t');
      if (tab < 0) continue;
      const head = line.slice(0, tab).trim();
      const description = line.slice(tab + 1).trim();
      const match = head.match(/^aur\/(\S+)\s+(\S+)\s+\(([+-]?\d+)\s+([\d.]+)\)\s+\[([^\]]+)\](.*)$/);
      if (!match) continue;
      const [, name, version, votes, popularity, age, rest] = match;
      items.push({
        name,
        source: 'aur',
        repo: 'aur',
        version,
        description,
        installed: /\(installed\)/i.test(rest),
        installedVersion: null,
        upgradable: false,
        upgradeVersion: null,
        explicit: false,
        foreign: true,
        orphan: false,
        installedSize: null,
        installedSizeBytes: 0,
        votes: Number(votes) || 0,
        popularity: Number(popularity) || 0,
        age,
        outOfDate: /out.of.date/i.test(rest),
      });
    }
    value = { items, error: null };
  }
  aurCache.set(key, { at: Date.now(), value });
  return value;
}

function mergeAurInstalled(item, st) {
  const inst = st.installedByName.get(item.name);
  if (!inst) return item;
  return {
    ...item,
    installed: true,
    installedVersion: inst.version,
    version: item.version || inst.version,
    description: item.description || inst.description,
    explicit: inst.explicit,
    orphan: inst.orphan,
    upgradable: inst.upgradable,
    upgradeVersion: inst.upgradeVersion,
    installedSize: inst.installedSize,
    installedSizeBytes: inst.installedSizeBytes || 0,
    foreign: true,
  };
}

/* ------------------------------------------------------------------ */
/* Stacks                                                              */
/* ------------------------------------------------------------------ */

function resolveStack(def, st) {
  const items = [];
  for (const entry of def.packages) {
    const name = typeof entry === 'string' ? entry : entry.name;
    const forcedSource = typeof entry === 'object' ? entry.source : null;
    const inst = st.installedByName.get(name);
    const cat = st.catalog.byName.get(name);
    if (forcedSource === 'aur' || (!cat && !inst)) {
      if (forcedSource !== 'aur' && !inst) continue;
      items.push({
        name,
        source: 'aur',
        repo: 'aur',
        version: inst?.version || '',
        description: inst?.description || def.notes?.[name] || 'AUR package',
        installed: Boolean(inst),
        installedVersion: inst?.version || null,
        upgradable: Boolean(inst?.upgradable),
        upgradeVersion: inst?.upgradeVersion || null,
        explicit: Boolean(inst?.explicit),
        foreign: true,
        orphan: Boolean(inst?.orphan),
        installedSize: inst?.installedSize || null,
        installedSizeBytes: inst?.installedSizeBytes || 0,
        votes: 0,
        popularity: 0,
        age: null,
        outOfDate: false,
      });
    } else if (inst) {
      items.push({
        ...makeInstalledOfficialItem(inst),
        repo: cat?.repo || inst.repo || 'local',
        version: cat?.version || inst.version,
        description: inst.description || def.notes?.[name] || '',
      });
    } else {
      items.push({ ...makeOfficialItem(cat, st), description: def.notes?.[name] || '' });
    }
  }
  return {
    stack: {
      id: def.id,
      name: def.name,
      tagline: def.tagline,
      icon: def.icon,
      accent: def.accent,
      featured: Boolean(def.featured),
    },
    items,
  };
}

export async function getStacks() {
  const st = await getState();
  return STACKS.map((def) => {
    const { stack, items } = resolveStack(def, st);
    return {
      ...stack,
      total: items.length,
      installedCount: items.filter((item) => item.installed).length,
      packages: items.map((item) => ({
        name: item.name,
        repo: item.repo,
        source: item.source,
        installed: item.installed,
        description: item.description,
        version: item.version,
        installedVersion: item.installedVersion,
      })),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

export async function searchPackages(params = {}) {
  const started = Date.now();
  const q = String(params.q || '').trim();
  const scope = ['all', 'official', 'aur', 'installed'].includes(params.scope) ? params.scope : 'all';
  const sort = ['relevance', 'name', 'repo', 'votes', 'popularity'].includes(params.sort) ? params.sort : 'relevance';
  const limit = clamp(parseInt(params.limit, 10) || 60, 1, 200);
  const offset = Math.max(0, parseInt(params.offset, 10) || 0);
  const st = await getState();

  if (params.stack) {
    const def = STACKS.find((entry) => entry.id === params.stack);
    if (!def) throw httpError(404, 'Unknown stack');
    const { stack, items } = resolveStack(def, st);
    return {
      query: '',
      scope: 'all',
      sort: 'relevance',
      stack: { ...stack, total: items.length, installedCount: items.filter((item) => item.installed).length },
      results: items,
      total: items.length,
      offset: 0,
      limit: items.length,
      counts: {
        official: items.filter((item) => item.source === 'official').length,
        aur: items.filter((item) => item.source === 'aur').length,
        installed: items.filter((item) => item.installed).length,
      },
      aur: { queried: false, error: null, count: 0 },
      tookMs: Date.now() - started,
    };
  }

  const parsed = parseQuery(q, params);
  const hasFree = parsed.free.length > 0;
  const officialEntries = [];
  let aurEntries = [];
  let aurMeta = { queried: false, error: null };

  const wantOfficial = scope === 'all' || scope === 'official' || scope === 'installed';
  const wantAur = scope === 'all' || scope === 'aur' || scope === 'installed';

  if (wantOfficial) {
    let candidates = [];
    if (scope === 'installed') {
      candidates = st.installed.filter((pkg) => !pkg.foreign).map(makeInstalledOfficialItem);
    } else if (hasFree) {
      const res = await run(PACMAN, ['-Ss', ...parsed.free.map(escapeRegex)], { timeout: 10000, maxBytes: 6 * 1024 * 1024 });
      if (res.stdout.trim()) candidates = parsePacmanSs(res.stdout, st);
      if (candidates.length < 8) {
        const seen = new Set(candidates.map((item) => item.name));
        for (const cat of st.catalog.list) {
          if (seen.has(cat.name)) continue;
          const item = makeOfficialItem(cat, st);
          if (scoreItem(item, parsed) >= 0) candidates.push(item);
        }
      }
    } else {
      candidates = st.catalog.list.map((cat) => makeOfficialItem(cat, st));
    }

    for (const item of candidates) {
      if (!matchesFilters(item, parsed, scope)) continue;
      const score = scoreItem(item, parsed);
      if (score < 0) continue;
      officialEntries.push({ item, score: score + (item.installed ? 12 : 0) + 220 });
    }
  }

  if (wantAur && parsed.repo.length === 0 && parsed.source !== 'official') {
    const aurCandidates = [];
    const byName = new Map();
    for (const pkg of st.installed) {
      if (!pkg.foreign) continue;
      const item = makeInstalledAurItem(pkg);
      aurCandidates.push(item);
      byName.set(item.name, item);
    }
    const freeText = parsed.free.join(' ');
    if (hasFree && parsed.installed !== true && scope !== 'installed' && freeText.length >= 2) {
      const res = await searchAur(freeText);
      aurMeta = { queried: true, error: res.error };
      for (const raw of res.items) {
        const existing = byName.get(raw.name);
        if (existing) {
          existing.votes = raw.votes;
          existing.popularity = raw.popularity;
          existing.age = raw.age;
          existing.outOfDate = raw.outOfDate;
          if (!existing.description) existing.description = raw.description;
          continue;
        }
        const item = mergeAurInstalled(raw, st);
        byName.set(item.name, item);
        aurCandidates.push(item);
      }
    }
    for (const item of aurCandidates) {
      if (!matchesFilters(item, parsed, scope)) continue;
      const score = scoreItem(item, parsed);
      if (score < 0) continue;
      aurEntries.push({ item, score: score + (item.installed ? 32 : -80) });
    }
  }

  const officialNames = new Set(officialEntries.map((entry) => entry.item.name));
  aurEntries = aurEntries.filter((entry) => !officialNames.has(entry.item.name));
  const allEntries = [...officialEntries, ...aurEntries].sort((a, b) => compareEntries(a, b, sort, hasFree));
  const total = allEntries.length;
  const page = allEntries.slice(offset, offset + limit).map((entry) => entry.item);

  return {
    query: q,
    scope,
    sort,
    parsed: {
      free: parsed.free,
      exclude: parsed.exclude,
      repo: parsed.repo,
      installed: parsed.installed,
      source: parsed.source,
    },
    results: page,
    total,
    offset,
    limit,
    counts: {
      official: officialEntries.length,
      aur: aurEntries.length,
      installed: allEntries.filter((entry) => entry.item.installed).length,
    },
    aur: { ...aurMeta, count: aurEntries.length },
    tookMs: Date.now() - started,
  };
}

/* ------------------------------------------------------------------ */
/* Installed list                                                      */
/* ------------------------------------------------------------------ */

function toInstalledRow(pkg) {
  return {
    name: pkg.name,
    version: pkg.version,
    repo: pkg.repo,
    source: pkg.source,
    description: pkg.description,
    url: pkg.url,
    installedSize: pkg.installedSize,
    installedSizeBytes: pkg.installedSizeBytes,
    installDate: pkg.installDate,
    installDateMs: pkg.installDateMs,
    reason: pkg.reason,
    explicit: pkg.explicit,
    foreign: pkg.foreign,
    orphan: pkg.orphan,
    upgradable: pkg.upgradable,
    upgradeVersion: pkg.upgradeVersion,
    installed: true,
  };
}

export async function getInstalledList(params = {}) {
  const st = await getState();
  const q = String(params.q || '').trim().toLowerCase();
  const filter = ['all', 'explicit', 'deps', 'foreign', 'orphans', 'upgradable'].includes(params.filter) ? params.filter : 'all';
  const sort = ['name', 'size', 'date', 'repo'].includes(params.sort) ? params.sort : 'name';
  const limit = clamp(parseInt(params.limit, 10) || 80, 1, 300);
  const offset = Math.max(0, parseInt(params.offset, 10) || 0);
  const terms = q.split(/\s+/).filter(Boolean);

  let list = st.installed.filter((pkg) => {
    if (filter === 'explicit' && !pkg.explicit) return false;
    if (filter === 'deps' && pkg.explicit) return false;
    if (filter === 'foreign' && !pkg.foreign) return false;
    if (filter === 'orphans' && !pkg.orphan) return false;
    if (filter === 'upgradable' && !pkg.upgradable) return false;
    if (terms.length) {
      const haystack = `${pkg.name} ${pkg.description}`.toLowerCase();
      if (!terms.every((term) => haystack.includes(term))) return false;
    }
    return true;
  });

  list = [...list].sort((a, b) => {
    if (sort === 'size') return (b.installedSizeBytes || 0) - (a.installedSizeBytes || 0) || a.name.localeCompare(b.name);
    if (sort === 'date') return (b.installDateMs || 0) - (a.installDateMs || 0) || a.name.localeCompare(b.name);
    if (sort === 'repo') return (a.repo || '').localeCompare(b.repo || '') || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });

  return {
    results: list.slice(offset, offset + limit).map(toInstalledRow),
    total: list.length,
    offset,
    limit,
    filter,
    sort,
    counts: {
      all: st.counts.installed,
      explicit: st.counts.explicit,
      deps: st.counts.dependencies,
      foreign: st.counts.foreign,
      orphans: st.counts.orphans,
      upgradable: st.counts.upgradable,
    },
    summary: { installedBytes: st.counts.installedBytes },
  };
}

/* ------------------------------------------------------------------ */
/* Package details                                                     */
/* ------------------------------------------------------------------ */

export async function getPackageDetails(name, sourceHint) {
  if (!/^[A-Za-z0-9@._+:-]{1,120}$/.test(String(name || ''))) {
    throw httpError(400, 'Invalid package name');
  }
  const st = await getState();
  const inst = st.installedByName.get(name) || null;
  const cat = st.catalog.byName.get(name) || null;
  let source = sourceHint === 'aur' || sourceHint === 'official'
    ? sourceHint
    : (cat || (inst && !inst.foreign) ? 'official' : 'aur');
  if (source === 'official' && !cat && !(inst && !inst.foreign)) source = 'aur';

  let raw = null;
  let error = null;
  if (source === 'official') {
    const [si, qi] = await Promise.all([
      run(PACMAN, ['-Si', name], { timeout: 8000 }),
      inst ? run(PACMAN, ['-Qi', name], { timeout: 8000 }) : Promise.resolve(null),
    ]);
    if (si.stdout.trim()) raw = parsePacmanRecords(si.stdout)[0] || null;
    if (qi?.stdout.trim()) raw = { ...(raw || {}), ...(parsePacmanRecords(qi.stdout)[0] || {}) };
    if (!raw) error = (si.stderr || si.error || '').trim() || 'Package not found in the sync repositories';
  } else {
    const yi = await run(YAY, ['-Si', name], { timeout: 12000 });
    if (yi.stdout.trim()) raw = parsePacmanRecords(yi.stdout)[0] || null;
    if (!raw) error = ((yi.stderr || yi.stdout || yi.error || '').trim().split(/\r?\n/).filter(Boolean).pop() || 'AUR package not found').replace(/^->\s*/, '');
  }

  if (!raw) {
    const err = httpError(404, error || 'Package not found');
    err.name = name;
    throw err;
  }

  const installed = Boolean(inst);
  const repo = compact(raw['Repository']) || (source === 'aur' ? 'aur' : cat?.repo || inst?.repo || 'local');
  const version = compact(raw['Version']) || cat?.version || inst?.version || '';
  const downloadSize = compact(raw['Download Size']) || null;
  const installedSize = compact(raw['Installed Size']) || inst?.installedSize || null;
  const buildDate = compact(raw['Build Date']) || null;
  const installDate = compact(raw['Install Date']) || inst?.installDate || null;
  const reasonRaw = compact(raw['Install Reason']);
  const explicit = installed ? (reasonRaw ? /^Explicitly/i.test(reasonRaw) : Boolean(inst?.explicit)) : false;
  const outOfDateRaw = compact(raw['Out-of-date']);
  const outOfDate = outOfDateRaw && !/^No$/i.test(outOfDateRaw) && outOfDateRaw !== 'None' ? outOfDateRaw : null;
  const votes = raw['Votes'] !== undefined ? Number(raw['Votes']) || 0 : 0;
  const popularity = raw['Popularity'] !== undefined ? Number(raw['Popularity']) || 0 : 0;

  const item = {
    name,
    source,
    repo,
    version,
    description: compact(raw['Description']) || inst?.description || '',
    url: compact(raw['URL']) || '',
    licenses: splitList(raw['Licenses']),
    groups: splitList(raw['Groups']),
    provides: splitList(raw['Provides']),
    depends: splitList(raw['Depends On']),
    optDepends: parseOptDeps(raw['Optional Deps']),
    conflicts: splitList(raw['Conflicts With']),
    replaces: splitList(raw['Replaces']),
    makeDepends: splitList(raw['Make Deps']),
    checkDepends: splitList(raw['Check Deps']),
    downloadSize,
    downloadSizeBytes: parseSizeBytes(downloadSize),
    installedSize,
    installedSizeBytes: parseSizeBytes(installedSize) || inst?.installedSizeBytes || 0,
    packager: compact(raw['Packager']) || '',
    buildDate,
    buildDateMs: parseDateMs(buildDate),
    installDate,
    installDateMs: parseDateMs(installDate),
    reason: explicit ? 'explicit' : (installed ? 'dependency' : null),
    explicit,
    installed,
    installedVersion: inst?.version || null,
    foreign: Boolean(inst?.foreign) || source === 'aur',
    orphan: Boolean(inst?.orphan),
    upgradable: Boolean(inst?.upgradable),
    upgradeVersion: inst?.upgradeVersion || null,
    requiredBy: splitList(raw['Required By']),
    optionalFor: splitList(raw['Optional For']),
    maintainer: compact(raw['Maintainer']) || '',
    votes,
    popularity,
    outOfDate,
    firstSubmitted: compact(raw['First Submitted']) || null,
    lastModified: compact(raw['Last Modified']) || null,
    aurUrl: compact(raw['AUR URL']) || (source === 'aur' ? `https://aur.archlinux.org/packages/${name}` : ''),
    keywords: splitList(raw['Keywords']),
    arch: compact(raw['Architecture']) || '',
    latestVersion: cat?.version || version,
    command: source === 'aur' ? `yay -S --needed ${name}` : `pacman -S --needed ${name}`,
    removeCommand: `pacman -Rns ${name}`,
  };

  if (source === 'aur' && inst) {
    item.requiredBy = inst.requiredBy;
    item.optionalFor = inst.optionalFor;
    item.installDate = inst.installDate;
    item.installDateMs = inst.installDateMs;
    item.installedSize = inst.installedSize;
    item.installedSizeBytes = inst.installedSizeBytes || item.installedSizeBytes;
    item.reason = inst.explicit ? 'explicit' : 'dependency';
    item.explicit = inst.explicit;
  }

  return item;
}

/* ------------------------------------------------------------------ */
/* Upgrades                                                            */
/* ------------------------------------------------------------------ */

export async function getUpgrades() {
  const st = await getState();
  const upgrades = st.installed
    .filter((pkg) => pkg.upgradable)
    .map((pkg) => ({
      name: pkg.name,
      oldVersion: pkg.version,
      newVersion: pkg.upgradeVersion,
      repo: pkg.repo,
      source: 'official',
      description: pkg.description,
      installedSize: pkg.installedSize,
      installedSizeBytes: pkg.installedSizeBytes || 0,
    }));

  let aurError = null;
  let aurChecked = false;
  if (commandExists(YAY)) {
    const res = await run(YAY, ['-Qua'], { timeout: 15000, maxBytes: 1024 * 1024 });
    if (res.timedOut) {
      aurError = 'AUR update check timed out';
    } else if (res.code !== 0 && !res.stdout.trim() && res.stderr.trim()) {
      aurError = res.stderr.trim().split(/\r?\n/).filter(Boolean).pop() || 'AUR update check failed';
    } else {
      aurChecked = true;
      for (const line of res.stdout.split(/\r?\n/)) {
        const parsed = parseUpgradeLine(line);
        if (!parsed) continue;
        if (upgrades.some((entry) => entry.name === parsed.name)) continue;
        const inst = st.installedByName.get(parsed.name);
        upgrades.push({
          name: parsed.name,
          oldVersion: parsed.oldVersion,
          newVersion: parsed.newVersion,
          repo: 'aur',
          source: 'aur',
          description: inst?.description || '',
          installedSize: inst?.installedSize || null,
          installedSizeBytes: inst?.installedSizeBytes || 0,
        });
      }
    }
  } else {
    aurError = 'yay is not installed';
  }

  const repos = readSyncRepos();
  const countsOfficial = upgrades.filter((entry) => entry.source !== 'aur').length;
  return {
    upgrades,
    total: upgrades.length,
    countsOfficial,
    countsAur: upgrades.length - countsOfficial,
    aurChecked,
    aurError,
    repos,
    dbLastSync: repos.reduce((max, repo) => Math.max(max, repo.lastSync || 0), 0) || null,
    checkedAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ */
/* Activity from pacman.log                                            */
/* ------------------------------------------------------------------ */

export async function getActivity() {
  let text = '';
  let meta = { path: LOG_FILE, exists: false, size: 0, mtime: null };
  try {
    const st = fs.statSync(LOG_FILE);
    meta = { path: LOG_FILE, exists: true, size: st.size, mtime: st.mtimeMs };
    text = fs.readFileSync(LOG_FILE, 'utf8');
  } catch { /* no log */ }

  const events = [];
  const re = /^\[(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})([+-]\d{4})\]\s+\[ALPM\]\s+(installed|upgraded|removed|reinstalled)\s+(\S+)\s+\(([^)]+)\)/;
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(re);
    if (!match) continue;
    const [, date, time, tz, action, name, versionInfo] = match;
    const parts = versionInfo.split(/\s+->\s+/);
    const oldVersion = parts.length === 2 ? parts[0].trim() : null;
    const newVersion = parts.length === 2 ? parts[1].trim() : versionInfo.trim();
    events.push({
      id: `${date}T${time}-${name}-${events.length}`,
      ts: Date.parse(`${date}T${time}${tz}`),
      date,
      time,
      action,
      name,
      version: newVersion,
      oldVersion,
      newVersion,
    });
  }
  events.reverse();
  const counts = { installed: 0, upgraded: 0, removed: 0, reinstalled: 0 };
  for (const event of events) counts[event.action] = (counts[event.action] || 0) + 1;
  return {
    events: events.slice(0, 500),
    totalEvents: events.length,
    counts,
    meta: { ...meta, path: prettyPath(meta.path) },
    lastEvent: events[0] || null,
  };
}

/* ------------------------------------------------------------------ */
/* System metadata                                                     */
/* ------------------------------------------------------------------ */

function readOsRelease() {
  const out = {};
  try {
    const text = fs.readFileSync('/etc/os-release', 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^([A-Z_]+)=(.*)$/);
      if (!match) continue;
      out[match[1]] = match[2].replace(/^"|"$/g, '');
    }
  } catch { /* ignore */ }
  return out;
}

const TERMINAL_CHOICES = [
  'kitty', 'foot', 'alacritty', 'wezterm', 'konsole',
  'gnome-terminal', 'kgx', 'xfce4-terminal', 'xterm',
];

function detectTerminal() {
  const kitty = commandExists('kitty');
  const envTerminal = path.basename(String(process.env.TERMINAL || '').trim());
  const candidates = [
    ...(envTerminal ? [envTerminal] : []),
    ...TERMINAL_CHOICES,
  ];
  const preferred = candidates.find((bin) => commandExists(bin)) || null;
  return { kitty, preferred, available: Boolean(preferred) };
}

export async function getMeta() {
  const st = await getState();
  const [pacmanV, yayV] = await Promise.all([
    run(PACMAN, ['--version'], { timeout: 3000 }),
    commandExists(YAY) ? run(YAY, ['--version'], { timeout: 3000 }) : Promise.resolve(null),
  ]);
  const osRelease = readOsRelease();
  const repos = readSyncRepos().map((repo) => ({
    ...repo,
    count: st.catalog.repoCounts.get(repo.name) || 0,
  }));
  for (const [name, count] of st.catalog.repoCounts) {
    if (!repos.some((repo) => repo.name === name)) {
      repos.push({ name, count, lastSync: null, lastSyncIso: null });
    }
  }
  repos.sort((a, b) => a.name.localeCompare(b.name));

  return {
    system: {
      hostname: os.hostname(),
      user: os.userInfo().username,
      osName: osRelease.PRETTY_NAME || osRelease.NAME || 'Linux',
      osId: osRelease.ID || 'linux',
      kernel: os.release(),
      desktop: process.env.XDG_CURRENT_DESKTOP || '',
      session: process.env.XDG_SESSION_TYPE || '',
      arch: process.arch,
    },
    tools: {
      pacman: {
        available: commandExists(PACMAN),
        version: ((pacmanV.stdout + '\n' + pacmanV.stderr).split(/\r?\n/).find((line) => /Pacman v/i.test(line)) || pacmanV.stdout.split(/\r?\n/).find((line) => line.trim()) || '').trim(),
        path: PACMAN,
      },
      yay: {
        available: Boolean(yayV),
        version: ((yayV?.stdout || '').split(/\r?\n/)[0] || '').trim(),
        path: YAY,
      },
      terminal: detectTerminal(),
    },
    counts: st.counts,
    repos,
    generatedAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ */
/* Transactions                                                        */
/* ------------------------------------------------------------------ */

const jobs = new Map();
const JOB_TTL = 30 * 60 * 1000;

function pruneJobs() {
  const now = Date.now();
  for (const [id, job] of jobs) {
    if (now - job.createdAt > JOB_TTL) jobs.delete(id);
  }
}

function validPkgName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9@._+:-]{1,120}$/.test(name);
}

async function buildPlan(items) {
  if (!Array.isArray(items) || items.length === 0) throw httpError(400, 'The queue is empty');
  if (items.length > 80) throw httpError(400, 'Too many items in one transaction');
  const st = await getState();
  const removes = [];
  const upgrades = [];
  const installsOfficial = [];
  const installsAur = [];
  let upgradeAll = false;

  for (const raw of items) {
    const action = String(raw?.action || '');
    const name = String(raw?.name || '');
    if (action === 'upgrade-all') {
      upgradeAll = true;
      continue;
    }
    if (!validPkgName(name)) throw httpError(400, `Invalid package name: ${name || '(empty)'}`);
    if (action === 'remove') {
      if (!st.installedByName.has(name)) throw httpError(400, `${name} is not installed`);
      removes.push(name);
    } else if (action === 'upgrade') {
      if (!st.installedByName.has(name)) throw httpError(400, `${name} is not installed`);
      upgrades.push(name);
    } else if (action === 'install') {
      const inCatalog = st.catalog.byName.has(name);
      const source = raw.source === 'aur' ? 'aur' : (inCatalog ? 'official' : (raw.source === 'official' ? null : 'aur'));
      if (source === null) throw httpError(400, `${name} is not in the official repositories`);
      if (source === 'official') installsOfficial.push(name);
      else installsAur.push(name);
    } else {
      throw httpError(400, `Unknown action: ${action}`);
    }
  }

  const uniq = (list) => [...new Set(list)];
  const steps = [];
  if (removes.length) {
    const names = uniq(removes);
    steps.push({ kind: 'root', bin: 'pacman', args: ['-Rns', ...names], display: `sudo pacman -Rns ${names.join(' ')}` });
  }
  if (upgradeAll) {
    steps.push({ kind: 'user', bin: 'yay', args: ['-Syu'], display: 'yay -Syu' });
  } else if (upgrades.length) {
    const names = uniq(upgrades);
    steps.push({ kind: 'user', bin: 'yay', args: ['-S', '--needed', ...names], display: `yay -S --needed ${names.join(' ')}` });
  }
  if (installsOfficial.length) {
    const names = uniq(installsOfficial);
    steps.push({ kind: 'root', bin: 'pacman', args: ['-S', '--needed', ...names], display: `sudo pacman -S --needed ${names.join(' ')}` });
  }
  if (installsAur.length) {
    const names = uniq(installsAur);
    steps.push({ kind: 'user', bin: 'yay', args: ['-S', '--needed', ...names], display: `yay -S --needed ${names.join(' ')}` });
  }
  if (steps.length === 0) throw httpError(400, 'Nothing to do');
  return steps;
}

async function executeJob(job) {
  job.status = 'running';
  job.startedAt = Date.now();
  for (const step of job.steps) {
    const args = step.kind === 'root'
      ? ['-n', step.bin, ...step.args, '--noconfirm']
      : [...step.args, '--noconfirm'];
    const bin = step.kind === 'root' ? 'sudo' : step.bin;
    job.logs.push(`$ ${step.display}`);
    const code = await new Promise((resolve) => {
      let child;
      try {
        child = spawn(bin, args, {
          env: { ...process.env, LC_ALL: 'C', LANG: 'C' },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (err) {
        job.logs.push(`error: ${err?.message || err}`);
        resolve(-1);
        return;
      }
      const onData = (chunk) => {
        for (const line of chunk.toString('utf8').split(/\r?\n/)) {
          if (line.trim()) job.logs.push(line);
        }
        if (job.logs.length > 3000) job.logs.splice(0, job.logs.length - 3000);
      };
      child.stdout.on('data', onData);
      child.stderr.on('data', onData);
      child.on('error', (err) => {
        job.logs.push(`error: ${err?.message || err}`);
        resolve(-1);
      });
      child.on('close', (exitCode) => {
        job.logs.push(`[exit ${exitCode ?? 'null'}]`);
        resolve(exitCode ?? -1);
      });
    });
    job.exitCode = code;
    if (code !== 0) {
      job.status = 'error';
      job.finishedAt = Date.now();
      invalidateCaches();
      return;
    }
  }
  job.status = 'done';
  job.finishedAt = Date.now();
  invalidateCaches();
}

export async function createJob(body) {
  pruneJobs();
  const steps = await buildPlan(body?.items);
  const commands = steps.map((step) => step.display);
  const command = commands.join(' && ');
  const id = `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const sudoCheck = await run('sudo', ['-n', 'true'], { timeout: 2500 });
  const passwordless = sudoCheck.code === 0;
  const job = {
    id,
    status: passwordless ? 'running' : 'awaiting-auth',
    needsAuth: !passwordless,
    commands,
    command,
    steps,
    logs: [],
    createdAt: Date.now(),
    startedAt: null,
    finishedAt: null,
    exitCode: null,
    items: Array.isArray(body?.items) ? body.items.length : 0,
  };
  jobs.set(id, job);
  if (passwordless) {
    executeJob(job).catch((err) => {
      job.status = 'error';
      job.logs.push(`error: ${err?.message || err}`);
      job.finishedAt = Date.now();
    });
  }
  return { jobId: id, needsAuth: job.needsAuth, status: job.status, commands, command };
}

export function getJob(id) {
  pruneJobs();
  const job = jobs.get(id);
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    needsAuth: job.needsAuth,
    commands: job.commands,
    command: job.command,
    logs: job.logs,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    exitCode: job.exitCode,
    items: job.items,
  };
}

export function openJobInTerminal(id) {
  const job = jobs.get(id);
  if (!job) throw httpError(404, 'Job not found or expired');
  const terminal = detectTerminal();
  if (!terminal.preferred) {
    throw httpError(501, 'No supported terminal found. Copy the command and run it in your terminal.');
  }
  const bin = terminal.preferred;
  const title = 'Packages';
  const script = `${job.command}; echo; echo "Press Enter to close."; read _`;
  let args;
  if (bin === 'kitty') args = ['--hold', '--title', title, 'sh', '-c', script];
  else if (bin === 'foot') args = ['--hold', `--title=${title}`, 'sh', '-c', script];
  else if (bin === 'alacritty') args = ['--hold', '-t', title, '-e', 'sh', '-c', script];
  else if (bin === 'wezterm') args = ['start', '--always-new-process', '--', 'sh', '-c', script];
  else if (bin === 'konsole') args = ['--hold', '-p', `tabtitle=${title}`, '-e', 'sh', '-c', script];
  else if (bin === 'gnome-terminal') args = ['--title', title, '--', 'sh', '-c', script];
  else if (bin === 'kgx') args = ['--title', title, '--', 'sh', '-c', script];
  else if (bin === 'xfce4-terminal') args = ['--hold', '--title', title, '-x', 'sh', '-c', script];
  else args = ['-T', title, '-hold', '-e', 'sh', '-c', script];
  const child = spawn(bin, args, {
    detached: true,
    stdio: 'ignore',
    env: process.env,
  });
  child.on('error', () => { /* reported through job status if spawn fails */ });
  child.unref();
  job.status = 'handed-off';
  job.handedOffAt = Date.now();
  return { ok: true, jobId: job.id, terminal: bin };
}
