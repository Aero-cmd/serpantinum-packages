/** Parsers for pacman / yay text output. */

export function compact(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

export function isNone(value) {
  const text = compact(value);
  return !text || text === 'None' || text === 'None.';
}

/** Parse `pacman -Qi` / `-Si` / `yay -Si` records into plain objects. */
export function parsePacmanRecords(text) {
  const records = [];
  let current = {};
  let lastKey = null;

  for (const rawLine of String(text || '').split(/\r?\n/)) {
    if (!rawLine.trim()) {
      if (Object.keys(current).length > 0) {
        records.push(current);
        current = {};
        lastKey = null;
      }
      continue;
    }

    const match = rawLine.match(/^([A-Za-z][A-Za-z0-9 ()\/-]*?)\s*:\s?(.*)$/);
    if (match && !/^\s/.test(rawLine)) {
      const key = match[1].trim();
      current[key] = match[2] ?? '';
      lastKey = key;
    } else if (lastKey && /^\s/.test(rawLine)) {
      current[lastKey] = `${current[lastKey]}\n${rawLine.trim()}`;
    }
  }

  if (Object.keys(current).length > 0) records.push(current);
  return records;
}

/** Split a space separated pacman field into a list. */
export function splitList(value) {
  if (isNone(value)) return [];
  return compact(value).split(/\s+/).filter(Boolean);
}

/** Parse Optional Deps into { name, description, installed, raw }. */
export function parseOptDeps(value) {
  if (isNone(value)) return [];
  const lines = String(value)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const out = [];
  for (const line of lines) {
    if (isNone(line)) continue;
    let installed = false;
    const text = line.replace(/\s*\[installed\]\s*$/i, () => {
      installed = true;
      return '';
    });
    const idx = text.indexOf(':');
    let name;
    let description;
    if (idx >= 0) {
      name = text.slice(0, idx).trim();
      description = text.slice(idx + 1).trim();
    } else {
      name = text.trim();
      description = '';
    }
    if (!name) continue;
    out.push({ name, raw: line, description, installed });
  }
  return out;
}

/** Convert "308.07 MiB" to bytes. */
export function parseSizeBytes(value) {
  if (!value) return null;
  const match = String(value).match(/([\d.]+)\s*(B|KiB|MiB|GiB|TiB)/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = match[2].toLowerCase();
  const factors = { b: 1, kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4 };
  return Math.round(amount * (factors[unit] ?? 1));
}

/** Parse pacman date strings such as "Fri 18 Dec 2026 01:23:39 PM GMT". */
export function parseDateMs(value) {
  if (!value) return null;
  const text = compact(value);
  if (!text || text === 'None') return null;
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? null : ms;
}

/** Strip version constraints from a dependency name. */
export function depName(entry) {
  return String(entry || '').trim().replace(/([<>=].*)$/, '').trim();
}

/** Parse "name old -> new" lines from pacman -Qu / yay -Qua. */
export function parseUpgradeLine(line) {
  const match = String(line || '').trim().match(/^(\S+)\s+(\S+)\s+->\s+(\S+)/);
  if (!match) return null;
  return { name: match[1], oldVersion: match[2], newVersion: match[3] };
}
