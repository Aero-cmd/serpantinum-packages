export type ColorTokens = {
  base: string;
  mantle: string;
  crust: string;
  text: string;
  subtext0: string;
  subtext1: string;
  surface0: string;
  surface1: string;
  surface2: string;
  overlay0: string;
  overlay1: string;
  overlay2: string;
  blue: string;
  sapphire: string;
  peach: string;
  green: string;
  red: string;
  mauve: string;
  pink: string;
  yellow: string;
  maroon: string;
  teal: string;
};

export type ThemeFile = {
  id: string;
  label: string;
  path: string;
  exists: boolean;
  mtime: number | null;
  mtimeIso: string | null;
  size: number;
  watched: boolean;
};

export type ThemePreset = {
  name: string;
  colors: ColorTokens;
  dark: boolean;
};

export type ThemeData = {
  connected: boolean;
  shellName: string;
  shellDetected: string;
  sourceLabel: string;
  colors: ColorTokens;
  matugenColors: ColorTokens | null;
  matugenAvailable: boolean;
  matugenActive: boolean;
  mode: 'light' | 'dark';
  light: boolean;
  fontFamily: string;
  borderRadius: number;
  elementOpacity: number;
  blurBackground: boolean;
  blurStyle: string;
  glassStrength: number;
  christmasDecorations: boolean;
  activePreset: string;
  matugen: boolean;
  apps: string[];
  wallpaper: { url: string; mtime: number; mtimeIso: string; size: number } | null;
  wallpaperUrl: string | null;
  files: ThemeFile[];
  presets: ThemePreset[];
  generatedAt: number;
};

export type PackageSource = 'official' | 'aur';

export type PackageItem = {
  name: string;
  source: PackageSource;
  repo: string;
  version: string;
  description: string;
  installed: boolean;
  installedVersion: string | null;
  upgradable: boolean;
  upgradeVersion: string | null;
  explicit: boolean;
  foreign: boolean;
  orphan: boolean;
  installedSize: string | null;
  installedSizeBytes: number;
  votes: number;
  popularity: number;
  age: string | null;
  outOfDate: boolean;
};

export type StackPackage = {
  name: string;
  repo: string;
  source: string;
  installed: boolean;
  description: string;
  version: string;
  installedVersion: string | null;
};

export type StackInfo = {
  id: string;
  name: string;
  tagline: string;
  icon: string;
  accent: string;
  featured: boolean;
  total: number;
  installedCount: number;
  packages: StackPackage[];
};

export type SearchResponse = {
  query: string;
  scope: string;
  sort: string;
  stack?: StackInfo;
  results: PackageItem[];
  total: number;
  offset: number;
  limit: number;
  counts: { official: number; aur: number; installed: number };
  aur: { queried: boolean; error: string | null; count: number };
  tookMs: number;
};

export type InstalledRow = {
  name: string;
  version: string;
  repo: string;
  source: string;
  description: string;
  url: string;
  installedSize: string | null;
  installedSizeBytes: number;
  installDate: string | null;
  installDateMs: number | null;
  reason: string;
  explicit: boolean;
  foreign: boolean;
  orphan: boolean;
  upgradable: boolean;
  upgradeVersion: string | null;
  installed: boolean;
};

export type InstalledResponse = {
  results: InstalledRow[];
  total: number;
  offset: number;
  limit: number;
  filter: string;
  sort: string;
  counts: {
    all: number;
    explicit: number;
    deps: number;
    foreign: number;
    orphans: number;
    upgradable: number;
  };
  summary: { installedBytes: number };
};

export type OptDep = {
  name: string;
  raw: string;
  description: string;
  installed: boolean;
};

export type PackageDetails = Omit<PackageItem, 'outOfDate'> & {
  url: string;
  licenses: string[];
  groups: string[];
  provides: string[];
  depends: string[];
  optDepends: OptDep[];
  conflicts: string[];
  replaces: string[];
  makeDepends: string[];
  checkDepends: string[];
  downloadSize: string | null;
  downloadSizeBytes: number | null;
  packager: string;
  buildDate: string | null;
  buildDateMs: number | null;
  installDate: string | null;
  installDateMs: number | null;
  reason: 'explicit' | 'dependency' | null;
  requiredBy: string[];
  optionalFor: string[];
  maintainer: string;
  outOfDate: string | null;
  firstSubmitted: string | null;
  lastModified: string | null;
  aurUrl: string;
  keywords: string[];
  arch: string;
  latestVersion: string;
  command: string;
  removeCommand: string;
};

export type Meta = {
  system: {
    hostname: string;
    user: string;
    osName: string;
    osId: string;
    kernel: string;
    desktop: string;
    session: string;
    arch: string;
  };
  tools: {
    pacman: { available: boolean; version: string; path: string };
    yay: { available: boolean; version: string; path: string };
    terminal: { kitty: boolean; preferred: string | null; available: boolean };
  };
  counts: {
    available: number;
    installed: number;
    explicit: number;
    dependencies: number;
    foreign: number;
    orphans: number;
    upgradable: number;
    installedBytes: number;
  };
  repos: { name: string; count: number; lastSync: number | null; lastSyncIso: string | null }[];
  generatedAt: number;
};

export type UpgradeItem = {
  name: string;
  oldVersion: string;
  newVersion: string;
  repo: string;
  source: string;
  description: string;
  installedSize: string | null;
  installedSizeBytes: number;
};

export type UpgradesResponse = {
  upgrades: UpgradeItem[];
  total: number;
  countsOfficial: number;
  countsAur: number;
  aurChecked: boolean;
  aurError: string | null;
  repos: { name: string; lastSync: number | null; lastSyncIso: string | null }[];
  dbLastSync: number | null;
  checkedAt: number;
};

export type ActivityEvent = {
  id: string;
  ts: number;
  date: string;
  time: string;
  action: 'installed' | 'upgraded' | 'removed' | 'reinstalled';
  name: string;
  version: string;
  oldVersion: string | null;
  newVersion: string;
};

export type ActivityResponse = {
  events: ActivityEvent[];
  totalEvents: number;
  counts: Record<string, number>;
  meta: { path: string; exists: boolean; size: number; mtime: number | null };
  lastEvent: ActivityEvent | null;
};

export type QueueAction = 'install' | 'remove' | 'upgrade' | 'upgrade-all';

export type QueueItem = {
  key: string;
  action: QueueAction;
  name: string;
  source: 'official' | 'aur' | 'yay';
  version?: string;
  description?: string;
  repo?: string;
};

export type JobStartResponse = {
  jobId: string;
  needsAuth: boolean;
  status: string;
  commands: string[];
  command: string;
};

export type Job = {
  id: string;
  status: string;
  needsAuth: boolean;
  commands: string[];
  command: string;
  logs: string[];
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  exitCode: number | null;
  items: number;
};

export type View = 'explore' | 'installed' | 'upgrades' | 'queue' | 'activity' | 'system';
export type Scope = 'all' | 'official' | 'aur' | 'installed';
export type SortOption = 'relevance' | 'name' | 'repo' | 'votes' | 'popularity';
export type InstalledFilter = 'all' | 'explicit' | 'deps' | 'foreign' | 'orphans' | 'upgradable';
export type InstalledSort = 'name' | 'size' | 'date' | 'repo';

export type ToastItem = {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};
