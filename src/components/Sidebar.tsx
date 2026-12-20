import type { Meta, StackInfo, ThemeData, View } from '../types';
import type { ResolvedPalette } from '../theme';
import { Icon, Logo, type IconName } from './Icon';

type SidebarProps = {
  view: View;
  meta: Meta | null;
  theme: ThemeData;
  palette: ResolvedPalette;
  live: boolean;
  queueCount: number;
  stacks: StackInfo[];
  onNavigate: (view: View) => void;
  onFocusSearch: () => void;
  onOpenStack: (id: string) => void;
};

type NavEntry = {
  view: View;
  label: string;
  icon: IconName;
  count?: number;
  accentBadge?: boolean;
  hint?: string;
};

export function Sidebar({
  view, meta, theme, palette, live, queueCount, stacks, onNavigate, onFocusSearch, onOpenStack,
}: SidebarProps) {
  const discover: NavEntry[] = [
    { view: 'explore', label: 'Explore', icon: 'compass', hint: 'Search every package' },
    { view: 'installed', label: 'Installed', icon: 'package', count: meta?.counts.installed, hint: 'Packages on this system' },
    { view: 'upgrades', label: 'Upgrades', icon: 'arrow-up-circle', count: meta?.counts.upgradable ?? 0, hint: 'Available updates' },
    { view: 'queue', label: 'Queue', icon: 'layers', count: queueCount, accentBadge: queueCount > 0, hint: 'Pending transaction' },
  ];
  const system: NavEntry[] = [
    { view: 'activity', label: 'Activity', icon: 'history', hint: 'pacman.log timeline' },
    { view: 'system', label: 'System', icon: 'cpu', hint: 'Tools, repos and theme link' },
  ];

  const coreStack = stacks.find((stack) => stack.id === 'serpantinum');
  const coreTotal = coreStack?.total ?? 0;
  const coreInstalled = coreStack?.installedCount ?? 0;
  const corePct = coreTotal > 0 ? Math.round((coreInstalled / coreTotal) * 100) : 0;
  const user = meta?.system.user || 'user';
  const initial = user.slice(0, 1).toUpperCase();

  const renderItem = (entry: NavEntry) => {
    const active = view === entry.view;
    return (
      <button
        key={entry.view}
        type="button"
        className={`nav-item ${active ? 'active' : ''}`}
        onClick={() => onNavigate(entry.view)}
        title={entry.hint}
        aria-current={active ? 'page' : undefined}
      >
        <span className="nav-icon"><Icon name={entry.icon} size={17} /></span>
        <span className="nav-text">{entry.label}</span>
        {entry.count !== undefined && (
          <span className={`nav-badge ${entry.accentBadge ? 'accent' : ''}`}>{entry.count}</span>
        )}
      </button>
    );
  };

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="side-head">
        <span className="side-title">Packages</span>
        <button type="button" className="icon-btn side-search-btn" onClick={onFocusSearch} title="Search (Ctrl K)" aria-label="Search packages">
          <Icon name="search" size={16} />
        </button>
      </div>

      <nav className="side-nav">
        <div className="nav-label">Discover</div>
        {discover.map(renderItem)}
        <div className="nav-label">System</div>
        {system.map(renderItem)}
      </nav>

      <div className="side-spacer" />

      <button
        type="button"
        className="shell-card"
        onClick={() => (coreStack ? onOpenStack('serpantinum') : onNavigate('system'))}
        title={coreStack ? 'Open the Serpantinum core stack' : 'Open appearance and theme settings'}
      >
        <div className="shell-card-top">
          <span className="shell-card-logo"><Logo size={28} /></span>
          <span className="shell-card-titles">
            <strong>{theme.shellName || 'Desktop theme'}</strong>
            <small>
              {live && theme.connected
                ? 'Live theme sync'
                : theme.connected
                  ? 'Theme files found'
                  : live
                    ? 'Standalone palette'
                    : 'Reconnecting…'}
            </small>
          </span>
          <span className={`live-dot ${live && theme.connected ? 'on' : ''}`} />
        </div>
        <div className="shell-card-meta">
          {palette.preview ? `Previewing ${palette.label}` : theme.sourceLabel} · {theme.fontFamily} · {theme.borderRadius}px
        </div>
        <div className="shell-progress" aria-hidden="true">
          <span style={{ width: `${corePct}%` }} />
        </div>
        <div className="shell-card-foot">
          <span>{coreStack ? 'Core stack' : 'Appearance'}</span>
          <span>{coreTotal > 0 ? `${coreInstalled}/${coreTotal} installed` : 'Open settings'}</span>
        </div>
      </button>

      <div className="side-user">
        <span className="avatar" aria-hidden="true">{initial}</span>
        <span className="side-user-text">
          <strong>{user}</strong>
          <small>{meta ? `${meta.system.hostname} · ${meta.system.osName}` : 'Reading system…'}</small>
        </span>
      </div>
    </aside>
  );
}
