import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { prettyPath } from './util.mjs';

export const COLOR_TOKENS = [
  'base', 'mantle', 'crust', 'text', 'subtext0', 'subtext1',
  'surface0', 'surface1', 'surface2', 'overlay0', 'overlay1', 'overlay2',
  'blue', 'sapphire', 'peach', 'green', 'red', 'mauve', 'pink', 'yellow', 'maroon', 'teal',
];

const FALLBACK_COLORS = {
  base: '#1e1e2e', mantle: '#181825', crust: '#11111b', text: '#cdd6f4',
  subtext0: '#a6adc8', subtext1: '#bac2de', surface0: '#313244', surface1: '#45475a',
  surface2: '#585b70', overlay0: '#6c7086', overlay1: '#7f849c', overlay2: '#9399b2',
  blue: '#89b4fa', sapphire: '#74c7ec', peach: '#fab387', green: '#a6e3a1', red: '#f38ba8',
  mauve: '#cba6f7', pink: '#f5c2e7', yellow: '#f9e2af', maroon: '#eba0ac', teal: '#94e2d5',
};

const FALLBACK_LIGHT_COLORS = {
  base: '#eff1f5', mantle: '#e6e9ef', crust: '#dce0e8', text: '#4c4f69',
  subtext0: '#6c6f85', subtext1: '#5c5f77', surface0: '#ccd0da', surface1: '#bcc0cc',
  surface2: '#acb0be', overlay0: '#9ca0b0', overlay1: '#8c8fa1', overlay2: '#7c7f93',
  blue: '#1e66f5', sapphire: '#209fb5', peach: '#fe640b', green: '#40a02b', red: '#d20f39',
  mauve: '#8839ef', pink: '#ea76cb', yellow: '#df8e1d', maroon: '#e64553', teal: '#179299',
};

const FALLBACK_PRESETS = [
  { name: 'Mocha', colors: FALLBACK_COLORS },
  { name: 'Latte', colors: FALLBACK_LIGHT_COLORS },
  {
    name: 'Tokyo',
    colors: {
      base: '#1a1b26', mantle: '#16161e', crust: '#15161e', text: '#c0caf5', subtext0: '#a9b1d6',
      subtext1: '#9aa5ce', surface0: '#292e42', surface1: '#3b4261', surface2: '#414868',
      overlay0: '#565f89', overlay1: '#737aa2', overlay2: '#9099b2', blue: '#7aa2f7',
      sapphire: '#7dcfff', peach: '#ff9e64', green: '#9ece6a', red: '#f7768e', mauve: '#bb9af7',
      pink: '#ff75a0', yellow: '#e0af68', maroon: '#db4b4b', teal: '#73daca',
    },
  },
  {
    name: 'Nord',
    colors: {
      base: '#2e3440', mantle: '#242933', crust: '#1f242d', text: '#d8dee9', subtext0: '#d8dee9',
      subtext1: '#e5e9f0', surface0: '#3b4252', surface1: '#434c5e', surface2: '#4c566a',
      overlay0: '#606c80', overlay1: '#7b88a1', overlay2: '#97a2b8', blue: '#81a1c1',
      sapphire: '#88c0d0', peach: '#d08770', green: '#a3be8c', red: '#bf616a', mauve: '#b48ead',
      pink: '#d08770', yellow: '#ebcb8b', maroon: '#bf616a', teal: '#8fbcbb',
    },
  },
  {
    name: 'Dracula',
    colors: {
      base: '#282a36', mantle: '#1f202a', crust: '#191a21', text: '#f8f8f2', subtext0: '#bdc0d0',
      subtext1: '#d0d2de', surface0: '#44475a', surface1: '#52556b', surface2: '#6272a4',
      overlay0: '#6272a4', overlay1: '#7c8bbd', overlay2: '#98a5d0', blue: '#8be9fd',
      sapphire: '#8be9fd', peach: '#ffb86c', green: '#50fa7b', red: '#ff5555', mauve: '#bd93f9',
      pink: '#ff79c6', yellow: '#f1fa8c', maroon: '#ff5555', teal: '#8be9fd',
    },
  },
  {
    name: 'Amethyst',
    colors: {
      base: '#170f1a', mantle: '#110a12', crust: '#0a050a', text: '#f4e8fc', subtext0: '#cdbadc',
      subtext1: '#e1d1ec', surface0: '#25172b', surface1: '#34203b', surface2: '#452b4e',
      overlay0: '#6e4e7b', overlay1: '#866392', overlay2: '#9d79a8', blue: '#cba6f7',
      sapphire: '#b4befe', peach: '#f5c2e7', green: '#89b4fa', red: '#f38ba8', mauve: '#cba6f7',
      pink: '#f5c2e7', yellow: '#f9e2af', maroon: '#eba0ac', teal: '#94e2d5',
    },
  },
  {
    name: 'Amber',
    colors: {
      base: '#1f1208', mantle: '#170d06', crust: '#0f0904', text: '#fdeae0', subtext0: '#e0b497',
      subtext1: '#efcdb5', surface0: '#3b2210', surface1: '#543117', surface2: '#6d401e',
      overlay0: '#a66432', overlay1: '#c2783f', overlay2: '#dd8c4b', blue: '#fab387',
      sapphire: '#f9e2af', peach: '#fab387', green: '#a6e3a1', red: '#eba0ac', mauve: '#f38ba8',
      pink: '#f5c2e7', yellow: '#f9e2af', maroon: '#e64553', teal: '#94e2d5',
    },
  },
  {
    name: 'Rose Pine',
    colors: {
      base: '#191724', mantle: '#1f1d2e', crust: '#191724', text: '#e0def4', subtext0: '#908caa',
      subtext1: '#6e6a86', surface0: '#26233a', surface1: '#2a273f', surface2: '#44415a',
      overlay0: '#403d52', overlay1: '#524f67', overlay2: '#6e6a86', blue: '#9ccfd8',
      sapphire: '#31748f', peach: '#f6c177', green: '#31748f', red: '#eb6f92', mauve: '#c4a7e7',
      pink: '#ebbcba', yellow: '#f6c177', maroon: '#eb6f92', teal: '#9ccfd8',
    },
  },
];

const CURATED_ORDER = [
  'Mocha', 'Macchiato', 'Frappe', 'Latte', 'Tokyo', 'Tokyo Storm', 'Nord', 'Dracula',
  'Amethyst', 'Amber', 'Rose Pine', 'Everforest', 'Gruvbox', 'Kanagawa', 'Cyberpunk',
  'Ayu Dark', 'Catppuccin', 'Material Ocean', 'Palenight', 'One Dark', 'Monokai', 'Solarized',
];

const HOME = os.homedir();
const configHome = process.env.XDG_CONFIG_HOME || path.join(HOME, '.config');
const stateHome = process.env.XDG_STATE_HOME || path.join(HOME, '.local', 'state');
const cacheHome = process.env.XDG_CACHE_HOME || path.join(HOME, '.cache');
const dataHome = process.env.XDG_DATA_HOME || path.join(HOME, '.local', 'share');

export const configDir = process.env.NEST_SERPANTINUM_CONFIG || path.join(configHome, 'serpantinum');
export const stateDir = process.env.NEST_SERPANTINUM_STATE || path.join(stateHome, 'serpantinum');
export const cacheDir = process.env.NEST_SERPANTINUM_CACHE || path.join(cacheHome, 'serpantinum');

const settingsPath = path.join(configDir, 'settings.json');
const colorsPath = path.join(stateDir, 'qs_colors.json');
const matugenPath = path.join(stateDir, 'qs_matugen_colors.json');
const wallpaperDir = path.join(cacheDir, 'wallpaper');

const OTHER_SOURCE_PATHS = {
  matugen: [
    path.join(configHome, 'matugen', 'colors.json'),
    path.join(configHome, 'matugen', 'palette.json'),
    path.join(dataHome, 'matugen', 'colors.json'),
    path.join(cacheHome, 'matugen', 'colors.json'),
  ],
  wallust: [
    path.join(cacheHome, 'wallust', 'colors.json'),
    path.join(configHome, 'wallust', 'colors.json'),
    path.join(dataHome, 'wallust', 'colors.json'),
  ],
  wal: [
    path.join(cacheHome, 'wal', 'colors.json'),
    path.join(configHome, 'wal', 'colors.json'),
  ],
  gtkSettings: [
    path.join(configHome, 'gtk-3.0', 'settings.ini'),
    path.join(configHome, 'gtk-4.0', 'settings.ini'),
  ],
  kdeglobals: [path.join(configHome, 'kdeglobals')],
};

const WALLPAPER_CONFIGS = [
  path.join(configHome, 'omarchy', 'current', 'background'),
  path.join(configHome, 'hypr', 'hyprpaper.conf'),
  path.join(configHome, 'hypr', 'hyprlock.conf'),
  path.join(configHome, 'niri', 'config.kdl'),
  path.join(configHome, 'sway', 'config'),
  path.join(configHome, 'i3', 'config'),
];

function readJson(filePath) {
  try {
    const text = fs.readFileSync(filePath, 'utf8');
    if (!text.trim()) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function readText(filePath, maxBytes = 512 * 1024) {
  try {
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size > maxBytes) return null;
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function statSafe(filePath) {
  try {
    return fs.statSync(filePath);
  } catch {
    return null;
  }
}

function stripQuotes(value) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^["']|["']$/g, '');
}

export function expandHex(value) {
  if (typeof value !== 'string') return null;
  let text = value.trim().toLowerCase();
  if (!text) return null;
  const rgb = text.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*[\d.]+%?)?\s*\)$/);
  if (rgb) {
    const parts = rgb.slice(1, 4).map((part) => Math.max(0, Math.min(255, Number(part))));
    return '#' + parts.map((part) => part.toString(16).padStart(2, '0')).join('');
  }
  if (/^#[0-9a-f]{8}$/.test(text)) text = text.slice(0, 7);
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  if (/^#[0-9a-f]{3,4}$/.test(text)) {
    return '#' + text.slice(1, 4).split('').map((c) => c + c).join('');
  }
  if (/^[0-9a-f]{6}$/.test(text)) return `#${text}`;
  return null;
}

function toRgb(hex) {
  const value = expandHex(hex) || '#000000';
  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16),
  ];
}

function fromRgb(r, g, b) {
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((n) => n.toString(16).padStart(2, '0')).join('');
}

function mixHex(a, b, amount) {
  const A = toRgb(a);
  const B = toRgb(b);
  const t = Math.max(0, Math.min(1, amount));
  return fromRgb(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}

function shade(hex, amount) {
  return amount < 0 ? mixHex(hex, '#000000', -amount) : mixHex(hex, '#ffffff', amount);
}

export function isLightColor(hex) {
  const [r, g, b] = toRgb(expandHex(hex) || '#000000');
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.55;
}

export function normalizeColors(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const base = expandHex(source.base) || FALLBACK_COLORS.base;
  const defaults = isLightColor(base) ? FALLBACK_LIGHT_COLORS : FALLBACK_COLORS;
  const out = {};
  for (const token of COLOR_TOKENS) {
    out[token] = token === 'base' ? base : (expandHex(source[token]) || defaults[token]);
  }
  return out;
}

function neutralPalette(baseHex, textHex, accentHex, light) {
  const base = expandHex(baseHex) || (light ? FALLBACK_LIGHT_COLORS.base : FALLBACK_COLORS.base);
  const text = expandHex(textHex) || (isLightColor(base) ? FALLBACK_LIGHT_COLORS.text : FALLBACK_COLORS.text);
  const accent = expandHex(accentHex) || (isLightColor(base) ? FALLBACK_LIGHT_COLORS.mauve : FALLBACK_COLORS.mauve);
  const darkBase = isLightColor(base);
  const defaults = darkBase ? FALLBACK_LIGHT_COLORS : FALLBACK_COLORS;
  const direction = darkBase ? -1 : 1;
  const derived = {
    ...defaults,
    base,
    mantle: shade(base, 0.025 * direction),
    crust: shade(base, 0.05 * direction),
    text,
    subtext1: mixHex(text, base, 0.25),
    subtext0: mixHex(text, base, 0.4),
    surface0: mixHex(base, text, 0.08),
    surface1: mixHex(base, text, 0.13),
    surface2: mixHex(base, text, 0.19),
    overlay0: mixHex(base, text, 0.3),
    overlay1: mixHex(base, text, 0.4),
    overlay2: mixHex(base, text, 0.5),
    mauve: accent,
    pink: mixHex(accent, text, 0.2),
    blue: expandHex(accent) || defaults.blue,
    sapphire: mixHex(accent, defaults.sapphire, 0.4),
  };
  return normalizeColors(derived);
}

/* ------------------------- Generic palette extraction ------------------------ */

function unwrapPalette(raw) {
  if (!raw || typeof raw !== 'object') return { source: null, special: null };
  const special = raw.special && typeof raw.special === 'object' ? raw.special : null;
  let source = raw;
  if (raw.colors && typeof raw.colors === 'object') source = raw.colors;
  else if (raw.palette && typeof raw.palette === 'object') source = raw.palette;
  return { source, special };
}

function extractPalette(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { source, special } = unwrapPalette(raw);
  if (!source) return null;

  if (expandHex(source.base) && expandHex(source.text || source.foreground)) {
    return normalizeColors(source);
  }

  const matugenBase = expandHex(source.surface || source.background || source.surface_container);
  if (matugenBase && (source.primary || source.on_surface || source.secondary)) {
    const text = expandHex(source.on_surface || source.on_background || source.on_surface_variant);
    const mapped = {
      base: matugenBase,
      mantle: expandHex(source.surface_container_lowest || source.surface_dim) || shade(matugenBase, isLightColor(matugenBase) ? -0.02 : 0.02),
      crust: expandHex(source.surface_container_lowest) || shade(matugenBase, isLightColor(matugenBase) ? -0.04 : 0.04),
      text,
      subtext1: expandHex(source.on_surface) || text,
      subtext0: expandHex(source.on_surface_variant) || text,
      surface0: expandHex(source.surface_container || source.surface_container_low),
      surface1: expandHex(source.surface_container_high),
      surface2: expandHex(source.surface_container_highest),
      overlay0: expandHex(source.outline_variant || source.outline),
      overlay1: expandHex(source.outline),
      overlay2: expandHex(source.on_surface_variant),
      mauve: expandHex(source.primary),
      blue: expandHex(source.secondary),
      pink: expandHex(source.tertiary),
      teal: expandHex(source.tertiary),
      sapphire: expandHex(source.secondary),
      peach: expandHex(source.tertiary),
      red: expandHex(source.error),
      maroon: expandHex(source.error),
    };
    return normalizeColors(mapped);
  }

  const walSource = { ...source, ...(special || {}) };
  const walColors = {};
  for (let index = 0; index <= 15; index += 1) {
    walColors[`color${index}`] = expandHex(walSource[`color${index}`]);
  }
  const walBg = expandHex(walSource.background) || walColors.color0;
  const walFg = expandHex(walSource.foreground) || walColors.color7 || walColors.color15;
  if (walBg && walFg && Object.values(walColors).some(Boolean)) {
    const light = isLightColor(walBg);
    const direction = light ? -1 : 1;
    const mapped = {
      base: walBg,
      mantle: shade(walBg, 0.025 * direction),
      crust: shade(walBg, 0.05 * direction),
      text: walFg,
      subtext1: walColors.color15 || walFg,
      subtext0: walColors.color7 || mixHex(walFg, walBg, 0.3),
      surface0: walColors.color0 && walColors.color0 !== walBg ? walColors.color0 : mixHex(walBg, walFg, 0.08),
      surface1: mixHex(walBg, walFg, 0.13),
      surface2: mixHex(walBg, walFg, 0.19),
      overlay0: walColors.color8 || mixHex(walBg, walFg, 0.3),
      overlay1: mixHex(walBg, walFg, 0.4),
      overlay2: mixHex(walBg, walFg, 0.5),
      red: walColors.color1,
      green: walColors.color2,
      yellow: walColors.color3,
      blue: walColors.color4,
      mauve: walColors.color5,
      teal: walColors.color6,
      pink: walColors.color13 || walColors.color5,
      sapphire: walColors.color12 || walColors.color4,
      peach: walColors.color9 || walColors.color3,
      maroon: walColors.color1,
    };
    return normalizeColors(mapped);
  }

  // Bare colors file (for example a pywal 16-line palette).
  return null;
}

function parseIni(text) {
  const sections = { '': {} };
  let current = '';
  for (const line of String(text || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith(';')) continue;
    const section = trimmed.match(/^\[(.+)\]$/);
    if (section) {
      current = section[1].trim();
      sections[current] = sections[current] || {};
      continue;
    }
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    sections[current][key] = value;
  }
  return sections;
}

function gsettingsGet(schema, key) {
  try {
    const output = execFileSync('gsettings', ['get', schema, key], {
      timeout: 900,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return stripQuotes(output);
  } catch {
    return null;
  }
}

function scanJsonFiles(dir, depth = 0, results = []) {
  if (depth > 3 || results.length > 12) return results;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    if (results.length > 12) break;
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) scanJsonFiles(full, depth + 1, results);
    else if (/\.json$/i.test(entry.name) && /(color|palette|matugen|theme|scheme)/i.test(entry.name)) results.push(full);
  }
  return results;
}

function firstExisting(paths) {
  for (const filePath of paths) {
    const st = statSafe(filePath);
    if (st?.isFile()) return filePath;
  }
  return null;
}

function loadMatugenFile() {
  const fixed = firstExisting(OTHER_SOURCE_PATHS.matugen);
  if (fixed) return fixed;
  for (const dir of [
    path.join(configHome, 'matugen'),
    path.join(dataHome, 'matugen'),
    path.join(cacheHome, 'matugen'),
  ]) {
    const found = scanJsonFiles(dir).find((file) => {
      const data = readJson(file);
      return Boolean(data && extractPalette(data));
    });
    if (found) return found;
  }
  return null;
}

function loadWalFile(kind) {
  const fixed = firstExisting(OTHER_SOURCE_PATHS[kind]);
  if (fixed) return fixed;
  if (kind === 'wal') {
    const plain = path.join(cacheHome, 'wal', 'colors');
    if (statSafe(plain)?.isFile()) return plain;
  }
  return null;
}

function readWalPlain(filePath) {
  const lines = (readText(filePath) || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length < 6) return null;
  const colors = {};
  lines.slice(0, 16).forEach((line, index) => { colors[`color${index}`] = line; });
  return {
    special: { background: lines[0], foreground: lines[7] || lines[15] || lines[0], ...colors },
  };
}

function loadGtkInfo() {
  const ini = {};
  for (const filePath of OTHER_SOURCE_PATHS.gtkSettings) {
    const text = readText(filePath);
    if (!text) continue;
    const parsed = parseIni(text);
    Object.assign(ini, parsed['Settings'] || {});
  }
  const gtkThemeName = ini['gtk-theme-name'] || gsettingsGet('org.gnome.desktop.interface', 'gtk-theme');
  const preferDarkIni = /^(true|1|yes)$/i.test(String(ini['gtk-application-prefer-dark-theme'] || ''));
  const colorScheme = gsettingsGet('org.gnome.desktop.interface', 'color-scheme');
  const preferDark = preferDarkIni || /prefer-dark/i.test(colorScheme || '');
  const desktop = String(process.env.XDG_CURRENT_DESKTOP || process.env.DESKTOP_SESSION || '');
  const hasIni = Object.keys(ini).length > 0;
  const gnomeLike = /gnome|cinnamon|mate|unity|budgie|pantheon/i.test(desktop);
  const gtkFont = ini['gtk-font-name'] || gsettingsGet('org.gnome.desktop.interface', 'font-name') || '';
  const monoFont = gsettingsGet('org.gnome.desktop.interface', 'monospace-font-name') || '';
  const parseFont = (value) => String(value || '').replace(/\s+\d+(\.\d+)?$/, '').trim();
  const themeChanged = Boolean(gtkThemeName && !/^adwaita/i.test(gtkThemeName));
  const colorSchemeSet = Boolean(colorScheme && colorScheme !== 'default');
  const hasGtk = hasIni || gnomeLike || themeChanged || colorSchemeSet;
  const fontFamily = hasGtk ? (parseFont(gtkFont && !/^adwaita sans/i.test(gtkFont) ? gtkFont : '') || parseFont(gtkFont) || parseFont(monoFont) || '') : '';
  const themeName = gtkThemeName || '';
  const nameLight = /(^|[-_\s])(light|latte|white|day)([-_\s]|$)/i.test(themeName) || /^adwaita$/i.test(themeName);
  const themeLight = !preferDark && (nameLight || /prefer-light/i.test(colorScheme || ''));
  return { gtkThemeName: themeName, preferDark, colorScheme: colorScheme || '', fontFamily, hasGtk, light: themeLight };
}

function loadKdeInfo() {
  const filePath = firstExisting(OTHER_SOURCE_PATHS.kdeglobals);
  if (!filePath) return null;
  const ini = parseIni(readText(filePath) || '');
  const window = ini['Colors:Window'] || {};
  const selection = ini['Colors:Selection'] || {};
  const general = ini['General'] || {};
  const parseRgb = (value) => {
    if (!value) return null;
    const parts = String(value).split(',').map((part) => Number(part.trim()));
    if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
    return fromRgb(parts[0], parts[1], parts[2]);
  };
  const base = parseRgb(window.BackgroundNormal);
  const text = parseRgb(window.ForegroundNormal);
  if (!base) return null;
  const accent = parseRgb(selection.BackgroundNormal) || expandHex(general.AccentColor) || null;
  const font = String(general.font || '').split(',')[0].trim();
  return {
    filePath,
    colors: neutralPalette(base, text, accent, isLightColor(base)),
    fontFamily: font,
  };
}

/* ------------------------------- Wallpaper ---------------------------------- */

function expandHome(p) {
  return p.startsWith('~/') ? path.join(HOME, p.slice(2)) : p;
}

function fileResult(filePath) {
  if (!filePath) return null;
  let resolved = expandHome(filePath.replace(/^file:\/\//, '').replace(/^["']|["']$/g, ''));
  try { resolved = fs.realpathSync(resolved); } catch { /* keep original */ }
  const st = statSafe(resolved);
  if (st?.isFile() && st.size > 0) return { path: resolved, mtimeMs: st.mtimeMs, size: st.size };
  return null;
}

function pathsFromConfigs() {
  const out = [];
  const add = (value) => {
    if (!value) return;
    const clean = expandHome(String(value).trim().replace(/^["']|["']$/g, '').replace(/^file:\/\//, ''));
    if (/\.(png|jpe?g|webp|bmp|gif)$/i.test(clean)) out.push(clean);
  };

  const omarchy = WALLPAPER_CONFIGS[0];
  if (statSafe(omarchy)) {
    try { add(fs.realpathSync(omarchy)); } catch { add(omarchy); }
  }

  const hyprpaper = readText(path.join(configHome, 'hypr', 'hyprpaper.conf'));
  if (hyprpaper) {
    for (const line of hyprpaper.split(/\r?\n/)) {
      const match = line.match(/^\s*wallpaper\s*=\s*(?:[^,]*,\s*)?(.+?)\s*$/);
      if (match) add(match[1]);
      const preload = line.match(/^\s*preload\s*=\s*(.+?)\s*$/);
      if (preload) add(preload[1]);
    }
  }

  const hyprlock = readText(path.join(configHome, 'hypr', 'hyprlock.conf'));
  if (hyprlock) {
    for (const line of hyprlock.split(/\r?\n/)) {
      const match = line.match(/^\s*path\s*=\s*(.+?)\s*$/);
      if (match) add(match[1]);
    }
  }

  const niri = readText(path.join(configHome, 'niri', 'config.kdl'));
  if (niri) {
    for (const line of niri.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:path|url)\s+"([^"]+)"/);
      if (match) add(match[1]);
    }
  }

  for (const filePath of [path.join(configHome, 'sway', 'config'), path.join(configHome, 'i3', 'config')]) {
    const text = readText(filePath);
    if (!text) continue;
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:output\s+\S+\s+)?bg\s+(\S+)/) || line.match(/^\s*exec(?:_always)?\s+.*(?:swww\s+img|swaybg\s+(?:-i|-a\s+\S+\s+-i)|feh\s+--bg-fill)\s+(\S+)/);
      if (match) add(match[1]);
    }
  }
  return out;
}

function findWallpaper() {
  const candidates = [];
  const add = (value) => { const item = fileResult(value); if (item && !candidates.some((c) => c.path === item.path)) candidates.push(item); };

  for (const name of ['current_wallpaper.png', 'current_wallpaper.jpg', 'current_wallpaper.jpeg', 'current_wallpaper.webp']) {
    add(path.join(wallpaperDir, name));
  }
  try {
    for (const entry of fs.readdirSync(wallpaperDir)) {
      if (/^current_wallpaper.*\.(png|jpe?g|webp)$/i.test(entry)) add(path.join(wallpaperDir, entry));
    }
  } catch { /* no cache dir */ }

  for (const configPath of pathsFromConfigs()) add(configPath);
  return candidates[0] || null;
}

export function getWallpaperPath() {
  return findWallpaper()?.path || null;
}

export function getFontPath(kind = 'regular') {
  const file = kind === 'bold' ? 'AdwaitaMono-Bold.ttf' : 'AdwaitaMono-Regular.ttf';
  const candidates = [
    path.join('/usr/share/fonts/Adwaita', file),
    path.join(HOME, '.local/share/fonts/Adwaita', file),
    path.join('/usr/share/fonts/TTF', file),
    path.join('/usr/share/fonts/truetype/Adwaita', file),
  ];
  for (const candidate of candidates) {
    if (statSafe(candidate)?.isFile()) return candidate;
  }
  return null;
}

/* --------------------------------- Presets ---------------------------------- */

function findThemesDir() {
  if (process.env.NEST_SERPANTINUM_THEMES) {
    const dir = process.env.NEST_SERPANTINUM_THEMES;
    if (statSafe(dir)?.isDirectory()) return dir;
  }
  const versionsDir = path.join(HOME, '.local/share/serpantinum/versions');
  try {
    const versions = fs.readdirSync(versionsDir)
      .map((name) => ({ name, mtime: statSafe(path.join(versionsDir, name))?.mtimeMs || 0 }))
      .sort((a, b) => b.mtime - a.mtime);
    for (const version of versions) {
      const dir = path.join(versionsDir, version.name, 'src/assets/themes');
      if (statSafe(dir)?.isDirectory()) return dir;
    }
  } catch { /* fall through */ }
  return null;
}

let presetCache = null;

function loadPresets() {
  const themesDir = findThemesDir();
  if (presetCache && presetCache.dir === themesDir) return presetCache.presets;
  let presets = [];
  if (themesDir) {
    try {
      for (const file of fs.readdirSync(themesDir)) {
        if (!file.endsWith('.json')) continue;
        const data = readJson(path.join(themesDir, file));
        if (!data || typeof data !== 'object') continue;
        const rawColors = data.colors && typeof data.colors === 'object' ? data.colors : data;
        if (!rawColors.base || !rawColors.text) continue;
        const name = String(data.name || file.replace(/\.json$/i, '')).trim();
        if (!name) continue;
        presets.push({ name, colors: normalizeColors(rawColors) });
      }
    } catch { /* use fallback */ }
  }
  if (presets.length === 0) {
    presets = FALLBACK_PRESETS.map((preset) => ({ name: preset.name, colors: normalizeColors(preset.colors) }));
  }
  const rank = (name) => {
    const idx = CURATED_ORDER.indexOf(name);
    return idx === -1 ? 999 : idx;
  };
  presets.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
  presets = presets.map((preset) => ({ ...preset, dark: !isLightColor(preset.colors.base) }));
  presetCache = { dir: themesDir, presets };
  return presets;
}

function fileInfo(id, label, filePath, watched = true) {
  const st = statSafe(filePath);
  return {
    id,
    label,
    path: prettyPath(filePath),
    exists: Boolean(st?.isFile()),
    mtime: st?.mtimeMs || null,
    mtimeIso: st?.mtimeMs ? new Date(st.mtimeMs).toISOString() : null,
    size: st?.size || 0,
    watched,
  };
}

/* --------------------------------- Shell info ------------------------------- */

function detectShell(serpantinumPresent) {
  if (serpantinumPresent) return 'Serpantinum';
  const desktop = String(process.env.XDG_CURRENT_DESKTOP || '').trim();
  const parts = desktop.split(/[:;]/).map((part) => part.trim()).filter(Boolean);
  const known = parts.find((part) => !/^(wlroots|wayland|xdgcurrentdesktop)$/i.test(part));
  if (known) {
    if (/hyprland/i.test(known)) return 'Hyprland';
    if (/niri/i.test(known)) return 'niri';
    if (/sway/i.test(known)) return 'Sway';
    if (/gnome/i.test(known)) return 'GNOME';
    if (/kde/i.test(known)) return 'KDE Plasma';
    if (/xfce/i.test(known)) return 'Xfce';
    if (/cinnamon/i.test(known)) return 'Cinnamon';
    if (/mate/i.test(known)) return 'MATE';
    return known;
  }
  if (process.env.HYPRLAND_INSTANCE_SIGNATURE) return 'Hyprland';
  if (process.env.NIRI_SOCKET) return 'niri';
  if (process.env.SWAYSOCK) return 'Sway';
  if (process.env.KDE_FULL_SESSION) return 'KDE Plasma';
  if (process.env.GNOME_DESKTOP_SESSION_ID) return 'GNOME';
  if (process.env.WAYLAND_DISPLAY) return 'Wayland';
  return '';
}

/* --------------------------------- Compute ---------------------------------- */

function loadOtherSource() {
  const matugenFile = loadMatugenFile();
  const matugenData = matugenFile ? readJson(matugenFile) : null;
  const matugenColors = matugenData ? extractPalette(matugenData) : null;
  if (matugenColors) {
    return { kind: 'matugen', label: 'Matugen · wallpaper', colors: matugenColors, filePath: matugenFile, matugenColors };
  }

  for (const kind of ['wallust', 'wal']) {
    const filePath = loadWalFile(kind);
    if (!filePath) continue;
    const data = filePath.endsWith('colors') ? readWalPlain(filePath) : readJson(filePath);
    const colors = data ? extractPalette(data) : null;
    if (colors) {
      return {
        kind,
        label: kind === 'wallust' ? 'Wallust · wallpaper' : 'Pywal · wallpaper',
        colors,
        filePath,
        matugenColors: null,
      };
    }
  }

  const kde = loadKdeInfo();
  if (kde) {
    return { kind: 'kde', label: 'KDE Plasma colors', colors: kde.colors, filePath: kde.filePath, matugenColors: null, fontFamily: kde.fontFamily };
  }

  const gtk = loadGtkInfo();
  if (gtk.hasGtk) {
    const colors = gtk.light
      ? normalizeColors(FALLBACK_LIGHT_COLORS)
      : normalizeColors(FALLBACK_COLORS);
    const label = gtk.gtkThemeName ? `GTK · ${gtk.gtkThemeName}` : 'Desktop color scheme';
    const filePath = firstExisting(OTHER_SOURCE_PATHS.gtkSettings);
    return { kind: 'gtk', label, colors, filePath, matugenColors: null, fontFamily: gtk.fontFamily, gtkLight: gtk.light };
  }

  return null;
}

export function computeTheme() {
  const settings = readJson(settingsPath);
  const colorsFile = readJson(colorsPath);
  const matugenFile = readJson(matugenPath);
  const theme = settings && typeof settings.theme === 'object' ? settings.theme : {};
  const hasSettings = Boolean(settings);
  const matugenActive = Boolean(theme.matugen) && Boolean(matugenFile);
  const serpantinumPresent = hasSettings || Boolean(colorsFile) || Boolean(matugenFile);

  let liveRaw = null;
  let sourceKind = 'default';
  let sourceLabel = 'Default palette';
  let usedFile = null;
  let fallbackFont = '';

  if (matugenActive) {
    liveRaw = matugenFile;
    sourceKind = 'serpantinum-matugen';
    sourceLabel = 'Matugen · wallpaper';
    usedFile = matugenPath;
  } else if (theme.colors && typeof theme.colors === 'object') {
    liveRaw = theme.colors;
    sourceKind = 'serpantinum';
    sourceLabel = 'Shell palette';
    usedFile = settingsPath;
  } else if (colorsFile) {
    liveRaw = colorsFile;
    sourceKind = 'serpantinum';
    sourceLabel = 'Shell colors file';
    usedFile = colorsPath;
  } else if (matugenFile) {
    liveRaw = matugenFile;
    sourceKind = 'serpantinum-matugen';
    sourceLabel = 'Matugen colors';
    usedFile = matugenPath;
  } else {
    const other = loadOtherSource();
    if (other) {
      liveRaw = other.colors;
      sourceKind = other.kind;
      sourceLabel = other.label;
      usedFile = other.filePath;
      fallbackFont = other.fontFamily || '';
    }
  }

  const colors = normalizeColors(liveRaw || FALLBACK_COLORS);
  const detectedMatugen = matugenFile ? normalizeColors(extractPalette(matugenFile) || matugenFile) : null;
  const otherMatugen = !detectedMatugen ? (() => {
    const matugenSource = loadMatugenFile();
    const data = matugenSource ? readJson(matugenSource) : null;
    const extracted = data ? extractPalette(data) : null;
    return extracted ? { colors: extracted, path: matugenSource } : null;
  })() : null;
  const matugenColors = detectedMatugen || otherMatugen?.colors || null;
  const matugenAvailable = Boolean(matugenColors);
  const matugenFileResolved = matugenPathAndOther(detectedMatugen, otherMatugen);

  const wallpaper = findWallpaper();
  const shellDetected = detectShell(serpantinumPresent);
  const shellName = shellDetected || (sourceKind !== 'default' ? 'Desktop' : '');
  const connected = sourceKind !== 'default';
  const borderRadius = Number.isFinite(Number(theme.borderRadius)) ? Math.max(0, Math.min(64, Math.round(Number(theme.borderRadius)))) : 10;
  const elementOpacity = Number.isFinite(Number(theme.elementOpacity)) ? Math.max(0, Math.min(100, Number(theme.elementOpacity))) : 100;
  const fontFamily = typeof theme.fontFamily === 'string' && theme.fontFamily.trim()
    ? theme.fontFamily.trim()
    : (fallbackFont || 'Adwaita Mono');

  const files = [];
  const seen = new Set();
  const addFile = (id, label, filePath, watched = true) => {
    if (!filePath || seen.has(filePath)) return;
    seen.add(filePath);
    files.push(fileInfo(id, label, filePath, watched));
  };
  if (serpantinumPresent || shellDetected === 'Serpantinum') {
    addFile('settings', 'Shell settings', settingsPath);
    addFile('colors', 'Shell colors', colorsPath);
    addFile('matugen', 'Matugen colors', matugenPath);
  } else if (usedFile) {
    const label = sourceKind === 'matugen' ? 'Matugen colors'
      : sourceKind === 'wallust' ? 'Wallust colors'
        : sourceKind === 'wal' ? 'Pywal colors'
          : sourceKind === 'kde' ? 'KDE color scheme'
            : 'GTK settings';
    addFile(sourceKind, label, usedFile);
  }
  if (wallpaper) addFile('wallpaper', 'Current wallpaper', wallpaper.path);
  else if (serpantinumPresent || shellDetected === 'Serpantinum') addFile('wallpaper', 'Current wallpaper', path.join(wallpaperDir, 'current_wallpaper.png'));
  if (files.length === 0) {
    const gtkPath = firstExisting(OTHER_SOURCE_PATHS.gtkSettings) || OTHER_SOURCE_PATHS.gtkSettings[0];
    addFile('gtk', 'GTK settings', gtkPath);
  }

  return {
    connected,
    shellName,
    shellDetected,
    sourceLabel,
    colors,
    matugenColors,
    matugenAvailable,
    matugenActive,
    mode: theme.mode === 'light' || theme.mode === 'dark' ? theme.mode : (isLightColor(colors.base) ? 'light' : 'dark'),
    light: isLightColor(colors.base),
    fontFamily,
    borderRadius,
    elementOpacity,
    blurBackground: Boolean(theme.blurBackground),
    blurStyle: theme.blurStyle === 'liquid' ? 'liquid' : 'blur',
    glassStrength: Number.isFinite(Number(theme.glassStrength)) ? Number(theme.glassStrength) : 35,
    christmasDecorations: Boolean(theme.christmasDecorations),
    activePreset: typeof theme.activePreset === 'string' ? theme.activePreset : 'Matugen',
    matugen: Boolean(theme.matugen),
    apps: Array.isArray(theme.apps) ? theme.apps : [],
    wallpaper: wallpaper ? {
      url: `/api/wallpaper?v=${Math.round(wallpaper.mtimeMs)}`,
      mtime: wallpaper.mtimeMs,
      mtimeIso: new Date(wallpaper.mtimeMs).toISOString(),
      size: wallpaper.size,
    } : null,
    wallpaperUrl: wallpaper ? `/api/wallpaper?v=${Math.round(wallpaper.mtimeMs)}` : null,
    files,
    presets: loadPresets(),
    generatedAt: Date.now(),
  };
}

function matugenPathAndOther(serpantinumMatugen, otherMatugen) {
  if (serpantinumMatugen) return { kind: 'serpantinum', path: matugenPath };
  if (otherMatugen) return { kind: 'system', path: otherMatugen.path };
  return null;
}

function watchedPaths() {
  const list = [
    settingsPath, colorsPath, matugenPath,
    ...OTHER_SOURCE_PATHS.matugen,
    ...OTHER_SOURCE_PATHS.wallust,
    ...OTHER_SOURCE_PATHS.wal,
    ...OTHER_SOURCE_PATHS.gtkSettings,
    ...OTHER_SOURCE_PATHS.kdeglobals,
    ...WALLPAPER_CONFIGS,
    path.join(cacheHome, 'wal', 'colors'),
    path.join(configHome, 'matugen'),
    path.join(dataHome, 'matugen'),
    path.join(cacheHome, 'matugen'),
    path.join(cacheHome, 'wallust'),
    path.join(cacheHome, 'wal'),
  ];
  if (wallpaperDir && statSafe(wallpaperDir)) {
    try {
      for (const entry of fs.readdirSync(wallpaperDir)) {
        if (/^current_wallpaper.*\.(png|jpe?g|webp)$/i.test(entry)) list.push(path.join(wallpaperDir, entry));
      }
    } catch { /* ignore */ }
  }
  const extraMatugen = loadMatugenFile();
  if (extraMatugen) list.push(extraMatugen);
  return [...new Set(list)];
}

function themeSignature() {
  const paths = watchedPaths();
  return paths.map((p) => {
    const st = statSafe(p);
    return st ? `${st.mtimeMs}:${st.size}` : 'missing';
  }).join('|');
}

export function initThemeWatch(onChange) {
  let watchedKey = '';
  let last = '';
  let watchedPathsList = [];

  const refresh = () => {
    const nextPaths = watchedPaths();
    const key = nextPaths.join('|');
    if (key !== watchedKey) {
      for (const filePath of watchedPathsList) {
        if (!nextPaths.includes(filePath)) {
          try { fs.unwatchFile(filePath, handler); } catch { /* ignore */ }
        }
      }
      for (const filePath of nextPaths) {
        if (!watchedPathsList.includes(filePath)) {
          try { fs.watchFile(filePath, { interval: 1000, persistent: false }, handler); } catch { /* ignore unwatchable paths */ }
        }
      }
      watchedPathsList = nextPaths;
      watchedKey = key;
    }
    last = themeSignature();
  };

  const handler = () => {
    const next = themeSignature();
    if (next === last) return;
    refresh();
    try {
      onChange(computeTheme());
    } catch (err) {
      console.error('[theme] watcher failed:', err?.message || err);
    }
  };

  refresh();
  return () => {
    for (const filePath of watchedPathsList) {
      try { fs.unwatchFile(filePath, handler); } catch { /* ignore */ }
    }
  };
}
