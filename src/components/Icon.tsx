import type { ReactNode } from 'react';

export type IconName =
  | 'search' | 'x' | 'compass' | 'package' | 'arrow-up-circle' | 'layers' | 'clock' | 'cpu'
  | 'palette' | 'check' | 'plus' | 'minus' | 'download' | 'trash' | 'refresh' | 'chevron-down'
  | 'chevron-right' | 'arrow-right' | 'external' | 'terminal' | 'copy' | 'info' | 'alert'
  | 'sparkles' | 'star' | 'shield' | 'code' | 'gamepad' | 'music' | 'film' | 'globe' | 'wrench'
  | 'zap' | 'gift' | 'sliders' | 'keyboard' | 'loader' | 'git-branch' | 'activity' | 'circle-check'
  | 'circle-alert' | 'database' | 'monitor' | 'command' | 'filter' | 'calendar' | 'flame'
  | 'snow' | 'serpent' | 'arrow-up' | 'arrow-down' | 'circle' | 'dot' | 'sun' | 'moon' | 'grid'
  | 'list' | 'history' | 'help' | 'user' | 'lock' | 'box' | 'play' | 'chevron-up' | 'circle-x'
  | 'arrow-up-right' | 'eye' | 'tag' | 'folder';

const ICONS: Record<IconName, ReactNode> = {
  search: (<><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4.5 4.5" /></>),
  x: (<path d="M6 6l12 12M18 6 6 18" />),
  compass: (<><circle cx="12" cy="12" r="9" /><path d="m16 8-2.5 5.5L8 16l2.5-5.5L16 8Z" /></>),
  package: (<><path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" /><path d="M3.3 8.3 12 13l8.7-4.7" /><path d="M12 13v8" /></>),
  'arrow-up-circle': (<><circle cx="12" cy="12" r="9" /><path d="m8 12 4-4 4 4" /><path d="M12 16V8" /></>),
  layers: (<><path d="m12 2 10 5-10 5L2 7l10-5Z" /><path d="m2 12 10 5 10-5" /><path d="m2 17 10 5 10-5" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>),
  cpu: (<><rect x="6" y="6" width="12" height="12" rx="2" /><rect x="9.5" y="9.5" width="5" height="5" rx="1" /><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>),
  palette: (<><path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H13a2 2 0 0 1 0-4h4a4 4 0 0 0 4-4c0-3.3-4-6-9-6Z" /><circle cx="7.5" cy="11" r="1" fill="currentColor" stroke="none" /><circle cx="10" cy="7.5" r="1" fill="currentColor" stroke="none" /><circle cx="14" cy="7.5" r="1" fill="currentColor" stroke="none" /><circle cx="17" cy="10.5" r="1" fill="currentColor" stroke="none" /></>),
  check: (<path d="m5 12.5 4.5 4.5L19 7" />),
  plus: (<path d="M12 5v14M5 12h14" />),
  minus: (<path d="M5 12h14" />),
  download: (<><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M4 20h16" /></>),
  trash: (<><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="m6 7 1 13h10l1-13" /><path d="M10 11v5M14 11v5" /></>),
  refresh: (<><path d="M20 11a8 8 0 0 0-14.9-3" /><path d="M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.9 3" /><path d="M20 20v-4h-4" /></>),
  'chevron-down': (<path d="m6 9 6 6 6-6" />),
  'chevron-up': (<path d="m6 15 6-6 6 6" />),
  'chevron-right': (<path d="m9 6 6 6-6 6" />),
  'arrow-right': (<><path d="M4 12h16" /><path d="m13 5 7 7-7 7" /></>),
  'arrow-up-right': (<><path d="M7 17 17 7" /><path d="M8 7h9v9" /></>),
  external: (<><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>),
  terminal: (<><path d="m4 17 6-5-6-5" /><path d="M12 19h8" /></>),
  copy: (<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></>),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" /></>),
  alert: (<><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 9v5" /><path d="M12 17h.01" /></>),
  sparkles: (<><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></>),
  star: (<path d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8L12 3Z" />),
  shield: (<path d="m12 3 8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z" />),
  code: (<><path d="m8 7-5 5 5 5" /><path d="m16 7 5 5-5 5" /><path d="m14 4-4 16" /></>),
  gamepad: (<><rect x="2" y="7" width="20" height="11" rx="5" /><path d="M7 10v5M4.5 12.5h5" /><circle cx="16" cy="11" r="1" fill="currentColor" stroke="none" /><circle cx="18.5" cy="13.5" r="1" fill="currentColor" stroke="none" /></>),
  music: (<><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>),
  film: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4" /></>),
  globe: (<><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c3 3 3 15 0 18" /><path d="M12 3c-3 3-3 15 0 18" /></>),
  wrench: (<path d="M14.5 6.5a4.5 4.5 0 0 0-6 6L3 18l3 3 5.5-5.5a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.5-3.5Z" />),
  zap: (<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />),
  gift: (<><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v8h14v-8" /><path d="M12 8v12" /><path d="M12 8c-2-4-6-4-6-1.5S9 8 12 8Z" /><path d="M12 8c2-4 6-4 6-1.5S15 8 12 8Z" /></>),
  sliders: (<><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4" /><circle cx="16" cy="6" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="14" cy="18" r="2" /></>),
  keyboard: (<><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" /></>),
  loader: (<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />),
  'git-branch': (<><circle cx="6" cy="5" r="2.5" /><circle cx="6" cy="19" r="2.5" /><circle cx="18" cy="8" r="2.5" /><path d="M6 7.5v9" /><path d="M18 10.5c0 4-6 3-10 5.5" /></>),
  activity: (<path d="M3 12h4l3-8 4 16 3-8h4" />),
  'circle-check': (<><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>),
  'circle-alert': (<><circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16h.01" /></>),
  'circle-x': (<><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></>),
  database: (<><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5" /><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" /></>),
  monitor: (<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>),
  command: (<path d="M9 6V5a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v14a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6Z" />),
  filter: (<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" />),
  calendar: (<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></>),
  flame: (<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3 0-6 1-9Z" />),
  snow: (<><path d="M12 2v20M4 6l16 12M20 6 4 18" /><path d="m9 4 3 2 3-2M9 20l3-2 3 2" /></>),
  serpent: (<><path d="M6 9c0-3.5 12-3.5 12 0s-12 3-12 6 12 3.5 12 0" /><circle cx="16.5" cy="8" r="1.2" fill="currentColor" stroke="none" /></>),
  'arrow-up': (<><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></>),
  'arrow-down': (<><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></>),
  circle: (<circle cx="12" cy="12" r="9" />),
  dot: (<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />),
  sun: (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" /></>),
  moon: (<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z" />),
  grid: (<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>),
  list: (<><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>),
  history: (<><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>),
  help: (<><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1.2-1.5 2.5" /><path d="M12 17h.01" /></>),
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></>),
  lock: (<><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>),
  box: (<><rect x="3" y="3" width="18" height="18" rx="3" /><path d="m8 12 3 3 5-6" /></>),
  play: (<path d="M7 4v16l13-8L7 4Z" />),
  eye: (<><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>),
  tag: (<><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9Z" /><circle cx="8" cy="8" r="1.5" /></>),
  folder: (<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />),
};

type IconProps = {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
};

export function Icon({ name, size = 18, strokeWidth = 1.8, className }: IconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size, borderRadius: Math.max(6, Math.round(size * 0.3)) }}>
      <Icon name="serpent" size={Math.round(size * 0.68)} strokeWidth={2.1} />
    </span>
  );
}
