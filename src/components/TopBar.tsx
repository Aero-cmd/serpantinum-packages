import { useEffect, useState } from 'react';
import type { Meta, ThemeData } from '../types';
import type { Appearance, ResolvedPalette } from '../theme';
import { formatClock, formatDay } from '../format';
import { Icon, Logo } from './Icon';

type TopBarProps = {
  theme: ThemeData;
  palette: ResolvedPalette;
  live: boolean;
  appearance: Appearance;
  meta: Meta | null;
  themeMenuOpen: boolean;
  onToggleThemeMenu: () => void;
  onFocusSearch: () => void;
  onOpenShortcuts: () => void;
};

export function TopBar({
  theme, palette, live, appearance, meta, themeMenuOpen, onToggleThemeMenu, onFocusSearch, onOpenShortcuts,
}: TopBarProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const previewing = palette.preview;
  const shellName = theme.shellName || 'desktop theme';
  let syncLabel = 'Standalone palette';
  if (previewing) syncLabel = `Preview · ${palette.label.replace(' preset', '')}`;
  else if (live && theme.connected) syncLabel = `Live · ${shellName}`;
  else if (theme.connected) syncLabel = `Theme · ${shellName}`;
  else if (!live) syncLabel = 'Reconnecting…';

  const isAppWindow = new URLSearchParams(window.location.search).get('app') === '1';
  const closeApp = async () => {
    if (window.packagesApp?.isElectron) {
      window.packagesApp.close();
      return;
    }
    try {
      const res = await fetch('/api/app/close', { method: 'POST' });
      const data = await res.json() as { closed?: number };
      if ((data.closed || 0) > 0) return;
    } catch { /* the app window is already closing */ }
    window.close();
  };

  return (
    <header className="topbar">
      <div className="bar-pill brand-pill">
        <Logo size={26} />
        <span className="brand-name">Packages</span>
        <span className="brand-sub">for {theme.shellName || 'Arch Linux'}</span>
      </div>

      <button type="button" className="bar-pill search-pill" onClick={onFocusSearch} aria-label="Search packages">
        <Icon name="search" size={15} />
        <span className="search-pill-text">
          Search {meta ? meta.counts.available.toLocaleString('en-US') : 'every'} packages, repos, AUR…
        </span>
        <kbd className="kbd">Ctrl K</kbd>
      </button>

      <div className="bar-right">
        <button
          type="button"
          className={`bar-pill sync-pill ${themeMenuOpen ? 'open' : ''}`}
          onClick={onToggleThemeMenu}
          aria-expanded={themeMenuOpen}
          aria-haspopup="dialog"
          title="Appearance and desktop theme sync"
        >
          <span className="sync-swatches" aria-hidden="true">
            <span style={{ background: palette.colors.mauve }} />
            <span style={{ background: palette.colors.blue }} />
            <span style={{ background: palette.colors.green }} />
          </span>
          <span className="sync-label">
            <span className={`live-dot ${live && theme.connected ? 'on' : ''}`} />
            <span className="sync-text">{syncLabel}</span>
          </span>
          <Icon name="chevron-down" size={14} />
        </button>

        <button type="button" className="bar-pill icon-pill" onClick={onOpenShortcuts} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
          <Icon name="keyboard" size={16} />
        </button>

        <div className="bar-pill clock-pill" aria-label="Current time">
          <span className="clock-time">{formatClock(now)}</span>
          <span className="clock-date">{formatDay(now)}</span>
        </div>

        {isAppWindow && (
          <button
            type="button"
            className="bar-pill close-pill"
            onClick={() => void closeApp()}
            title="Close Packages"
            aria-label="Close Packages"
          >
            <Icon name="x" size={14} />
          </button>
        )}
      </div>
    </header>
  );
}
