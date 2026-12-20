import type { ColorTokens, ThemeData } from './types';

export const COLOR_TOKENS: (keyof ColorTokens)[] = [
  'base', 'mantle', 'crust', 'text', 'subtext0', 'subtext1',
  'surface0', 'surface1', 'surface2', 'overlay0', 'overlay1', 'overlay2',
  'blue', 'sapphire', 'peach', 'green', 'red', 'mauve', 'pink', 'yellow', 'maroon', 'teal',
];

export const FALLBACK_COLORS: ColorTokens = {
  base: '#1e1e2e', mantle: '#181825', crust: '#11111b', text: '#cdd6f4',
  subtext0: '#a6adc8', subtext1: '#bac2de', surface0: '#313244', surface1: '#45475a',
  surface2: '#585b70', overlay0: '#6c7086', overlay1: '#7f849c', overlay2: '#9399b2',
  blue: '#89b4fa', sapphire: '#74c7ec', peach: '#fab387', green: '#a6e3a1', red: '#f38ba8',
  mauve: '#cba6f7', pink: '#f5c2e7', yellow: '#f9e2af', maroon: '#eba0ac', teal: '#94e2d5',
};

export const DEFAULT_THEME: ThemeData = {
  connected: false,
  shellName: '',
  shellDetected: '',
  sourceLabel: 'Default palette',
  colors: FALLBACK_COLORS,
  matugenColors: null,
  matugenAvailable: false,
  matugenActive: false,
  mode: 'dark',
  light: false,
  fontFamily: 'Adwaita Mono',
  borderRadius: 10,
  elementOpacity: 100,
  blurBackground: false,
  blurStyle: 'blur',
  glassStrength: 35,
  christmasDecorations: false,
  activePreset: 'Matugen',
  matugen: false,
  apps: [],
  wallpaper: null,
  wallpaperUrl: null,
  files: [],
  presets: [],
  generatedAt: 0,
};

export type Appearance = {
  mode: 'shell' | 'matugen' | 'preset';
  preset?: string;
};

export type ResolvedPalette = {
  colors: ColorTokens;
  label: string;
  light: boolean;
  preview: boolean;
};

const APPEARANCE_KEY = 'pkg.appearance.v1';

export function loadAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    if (!raw) return { mode: 'shell' };
    const parsed = JSON.parse(raw) as Appearance;
    if (parsed && (parsed.mode === 'shell' || parsed.mode === 'matugen' || parsed.mode === 'preset')) {
      if (parsed.mode === 'preset' && !parsed.preset) return { mode: 'shell' };
      return parsed;
    }
  } catch { /* ignore */ }
  return { mode: 'shell' };
}

export function saveAppearance(appearance: Appearance): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
  } catch { /* ignore */ }
}

function hexToRgb(hex: string): [number, number, number] {
  const value = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '#000000';
  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16),
  ];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isLight(hex: string): boolean {
  return luminance(hex) > 0.42;
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

function bestInk(background: string, candidates: string[]): string {
  let best = candidates[0] || '#ffffff';
  let bestRatio = 0;
  for (const candidate of candidates) {
    const ratio = contrast(background, candidate);
    if (ratio > bestRatio) {
      bestRatio = ratio;
      best = candidate;
    }
  }
  return best;
}

export function resolvePalette(theme: ThemeData, appearance: Appearance): ResolvedPalette {
  if (appearance.mode === 'matugen' && theme.matugenColors) {
    return {
      colors: theme.matugenColors,
      label: 'Matugen · wallpaper',
      light: isLight(theme.matugenColors.base),
      preview: true,
    };
  }
  if (appearance.mode === 'preset' && appearance.preset) {
    const preset = theme.presets.find((entry) => entry.name === appearance.preset);
    if (preset) {
      return {
        colors: preset.colors,
        label: `${preset.name} preset`,
        light: isLight(preset.colors.base),
        preview: true,
      };
    }
  }
  return {
    colors: theme.colors,
    label: theme.sourceLabel,
    light: isLight(theme.colors.base),
    preview: false,
  };
}

export function applyTheme(theme: ThemeData, appearance: Appearance): ResolvedPalette {
  const palette = resolvePalette(theme, appearance);
  const root = document.documentElement;
  for (const token of COLOR_TOKENS) {
    root.style.setProperty(`--${token}`, palette.colors[token]);
  }

  const radius = Math.max(0, Math.min(64, theme.borderRadius));
  root.style.setProperty('--radius', `${radius}px`);
  root.style.setProperty('--radius-sm', `${Math.max(2, Math.round(radius * 0.6))}px`);
  root.style.setProperty('--radius-lg', `${Math.min(28, Math.max(10, Math.round(radius * 1.6)))}px`);
  root.style.setProperty('--radius-pill', '999px');

  const onAccent = bestInk(palette.colors.mauve, [palette.colors.crust, '#ffffff', '#111111', palette.colors.base]);
  root.style.setProperty('--on-accent', onAccent);
  root.style.setProperty('--on-blue', bestInk(palette.colors.blue, [palette.colors.crust, '#ffffff', '#111111']));
  root.style.setProperty('--on-danger', bestInk(palette.colors.red, [palette.colors.crust, '#ffffff', '#111111']));

  const font = (theme.fontFamily || 'Adwaita Mono').replace(/["']/g, '').trim() || 'Adwaita Mono';
  root.style.setProperty(
    '--font',
    `"${font}", "Adwaita Mono Web", "Adwaita Mono", "JetBrains Mono", "Iosevka Nerd Font", ui-monospace, monospace`,
  );

  root.dataset.mode = palette.light ? 'light' : 'dark';
  root.dataset.festive = theme.christmasDecorations ? 'true' : 'false';
  root.dataset.appearance = appearance.mode;
  root.style.colorScheme = palette.light ? 'light' : 'dark';

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', palette.colors.base);

  return palette;
}
