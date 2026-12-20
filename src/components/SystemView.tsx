import { formatBytes, formatCount, formatRelative } from '../format';
import type { Meta, StackInfo, ThemeData } from '../types';
import type { Appearance, ResolvedPalette } from '../theme';
import { Icon } from './Icon';

type SystemViewProps = {
  meta: Meta | null;
  theme: ThemeData;
  live: boolean;
  palette: ResolvedPalette;
  previewing: boolean;
  appearance: Appearance;
  stacks: StackInfo[];
  refreshTick: number;
  onRefresh: () => void;
  onOpenThemeMenu: () => void;
  onOpenStack: (id: string) => void;
  onNavigate: (view: 'installed' | 'explore' | 'activity', filter?: 'orphans' | 'foreign') => void;
};

export function SystemView({
  meta, theme, live, palette, previewing, appearance, stacks, refreshTick, onRefresh, onOpenThemeMenu, onOpenStack, onNavigate,
}: SystemViewProps) {
  const core = stacks.find((stack) => stack.id === 'serpantinum');
  const filesFound = theme.files.filter((file) => file.exists).length;
  const connected = live && theme.connected;

  if (!meta) {
    return (
      <div className="view system-view">
        <div className="view-head">
          <div>
            <h1 className="view-title">System</h1>
            <p className="view-sub">Package tooling, repositories and the desktop theme link.</p>
          </div>
        </div>
        <div className="system-grid">
          {Array.from({ length: 4 }).map((_, index) => <div key={index} className="settings-card skeleton-card tall" />)}
        </div>
      </div>
    );
  }

  const explicitPct = meta.counts.installed > 0 ? Math.round((meta.counts.explicit / meta.counts.installed) * 100) : 0;
  const terminal = meta.tools.terminal;
  const terminalTool = terminal.kitty ? { name: 'kitty', ok: true } : terminal.preferred ? { name: terminal.preferred, ok: true } : { name: 'terminal', ok: false };
  const themeStage = theme.shellName ? `${theme.shellName} shell` : 'desktop theme';

  return (
    <div className="view system-view">
      <div className="view-head">
        <div>
          <h1 className="view-title">System</h1>
          <p className="view-sub">Package tooling, repositories and the desktop theme link.</p>
        </div>
        <div className="view-head-side">
          <button type="button" className="btn ghost small" onClick={onRefresh}>
            <Icon name="refresh" size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="system-grid">
        <section className="settings-card">
          <header className="settings-card-head">
            <span className="settings-card-icon"><Icon name="terminal" size={17} /></span>
            <div>
              <h2>Package tooling</h2>
              <p>What this app calls to read and change packages.</p>
            </div>
          </header>
          <div className="settings-rows">
            <div className="setting-row">
              <span className="setting-row-icon"><Icon name="database" size={16} /></span>
              <div className="setting-row-text">
                <strong>pacman</strong>
                <span>{meta.tools.pacman.version || 'Package manager'} · {meta.tools.pacman.path}</span>
              </div>
              <span className={`status-pill ${meta.tools.pacman.available ? 'ok' : 'bad'}`}>
                <span className="status-dot" /> {meta.tools.pacman.available ? 'ready' : 'missing'}
              </span>
            </div>
            <div className="setting-row">
              <span className="setting-row-icon"><Icon name="sparkles" size={16} /></span>
              <div className="setting-row-text">
                <strong>yay</strong>
                <span>{meta.tools.yay.version || 'AUR helper not found'} · {meta.tools.yay.path}</span>
              </div>
              <span className={`status-pill ${meta.tools.yay.available ? 'ok' : 'bad'}`}>
                <span className="status-dot" /> {meta.tools.yay.available ? 'AUR ready' : 'missing'}
              </span>
            </div>
            <div className="setting-row">
              <span className="setting-row-icon"><Icon name="keyboard" size={16} /></span>
              <div className="setting-row-text">
                <strong>{terminalTool.name}</strong>
                <span>Terminal handoff for transactions that need your password</span>
              </div>
              <span className={`status-pill ${terminalTool.ok ? 'ok' : 'warn'}`}>
                <span className="status-dot" /> {terminalTool.ok ? 'ready' : 'not found'}
              </span>
            </div>
            <div className="setting-row">
              <span className="setting-row-icon"><Icon name="monitor" size={16} /></span>
              <div className="setting-row-text">
                <strong>{meta.system.osName}</strong>
                <span>{meta.system.kernel} · {meta.system.desktop || 'no desktop'} / {meta.system.session || 'session'}</span>
              </div>
              <span className="status-pill neutral">{meta.system.arch}</span>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <header className="settings-card-head">
            <span className="settings-card-icon"><Icon name="database" size={17} /></span>
            <div>
              <h2>Repositories</h2>
              <p>{formatCount(meta.counts.available)} official packages across {meta.repos.length} repositories.</p>
            </div>
          </header>
          <div className="repo-list">
            {meta.repos.map((repo) => (
              <div key={repo.name} className="repo-row">
                <span className="repo-icon"><Icon name="database" size={15} /></span>
                <div className="repo-text">
                  <strong>{repo.name}</strong>
                  <span>{formatCount(repo.count)} packages</span>
                </div>
                <span className="repo-sync" title={repo.lastSyncIso || undefined}>
                  {repo.lastSync ? `synced ${formatRelative(repo.lastSync)}` : 'no local db'}
                </span>
              </div>
            ))}
          </div>
          <p className="settings-note">
            <Icon name="info" size={13} />
            Update checks use these local sync databases. Run <code>yay -Sy</code> in a terminal to fetch fresh package lists.
          </p>
        </section>

        <section className="settings-card">
          <header className="settings-card-head">
            <span className="settings-card-icon"><Icon name="activity" size={17} /></span>
            <div>
              <h2>Installation health</h2>
              <p>{formatBytes(meta.counts.installedBytes)} on disk across {formatCount(meta.counts.installed)} packages.</p>
            </div>
          </header>
          <div className="health-bar-wrap">
            <div className="health-labels">
              <span><strong>{formatCount(meta.counts.explicit)}</strong> explicit</span>
              <span><strong>{formatCount(meta.counts.dependencies)}</strong> dependencies</span>
            </div>
            <div className="health-bar" aria-hidden="true">
              <span className="explicit" style={{ width: `${explicitPct}%` }} />
              <span className="deps" style={{ width: `${100 - explicitPct}%` }} />
            </div>
          </div>
          <div className="health-grid">
            <div className="health-stat"><span>Explicit</span><strong>{formatCount(meta.counts.explicit)}</strong></div>
            <div className="health-stat"><span>Dependencies</span><strong>{formatCount(meta.counts.dependencies)}</strong></div>
            <div className="health-stat"><span>Foreign / AUR</span><strong>{formatCount(meta.counts.foreign)}</strong></div>
            <div className="health-stat"><span>Orphans</span><strong>{formatCount(meta.counts.orphans)}</strong></div>
            <div className="health-stat"><span>Upgradable</span><strong>{formatCount(meta.counts.upgradable)}</strong></div>
            <div className="health-stat"><span>Total size</span><strong>{formatBytes(meta.counts.installedBytes)}</strong></div>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn ghost small" onClick={() => onNavigate('installed', 'orphans')}>
              <Icon name="layers" size={14} /> Review orphans ({meta.counts.orphans})
            </button>
            <button type="button" className="btn ghost small" onClick={() => onNavigate('installed', 'foreign')}>
              <Icon name="sparkles" size={14} /> View foreign ({meta.counts.foreign})
            </button>
            <button type="button" className="btn ghost small" onClick={() => onNavigate('activity')}>
              <Icon name="history" size={14} /> Open activity
            </button>
          </div>
        </section>

        <section className="settings-card serp-link-card">
          <header className="settings-card-head">
            <span className="settings-card-icon"><Icon name="palette" size={17} /></span>
            <div>
              <h2>{theme.shellName ? `${theme.shellName} theme link` : 'Desktop theme link'}</h2>
              <p>
                {connected
                  ? theme.shellName === 'Serpantinum'
                    ? 'Live. Palette, font, radius and wallpaper follow the shell as it changes.'
                    : `Live. Palette, font, radius and wallpaper follow ${theme.shellName} as it changes.`
                  : theme.connected
                    ? 'Theme files found. Waiting for the live stream to reconnect.'
                    : 'No supported theme files found. Using the built-in fallback palette, or pick a preset in Appearance.'}
              </p>
            </div>
            <span className={`status-pill ${connected ? 'ok' : theme.connected ? 'warn' : 'neutral'}`}>
              <span className="status-dot" /> {connected ? 'live sync' : live ? (theme.connected ? 'offline' : 'standalone') : 'reconnecting'}
            </span>
          </header>

          <div className="shell-summary-row">
            <div><span>Palette</span><strong>{previewing ? palette.label : theme.sourceLabel}</strong></div>
            <div><span>Mode</span><strong>{palette.light ? 'Light' : 'Dark'}</strong></div>
            <div><span>Font</span><strong>{theme.fontFamily}</strong></div>
            <div><span>Radius</span><strong>{theme.borderRadius} px</strong></div>
          </div>
          {previewing && (
            <div className="inline-alert warn compact">
              <Icon name="eye" size={14} />
              <span>Previewing {palette.label} in this app only. Your desktop theme is unchanged.</span>
            </div>
          )}

          <div className="settings-rows">
            {theme.files.map((file) => (
              <div key={file.id} className="setting-row file-row">
                <span className={`setting-row-icon ${file.exists ? '' : 'missing'}`}><Icon name={file.id === 'wallpaper' ? 'monitor' : 'sliders'} size={16} /></span>
                <div className="setting-row-text">
                  <strong>{file.label}</strong>
                  <code title={file.path}>{file.path}</code>
                </div>
                <span className="file-row-side">
                  <span className={`status-pill ${file.exists ? 'ok' : 'bad'}`}><span className="status-dot" /> {file.exists ? 'found' : 'missing'}</span>
                  <small>{file.exists ? formatRelative(file.mtime) : '—'}</small>
                </span>
              </div>
            ))}
          </div>

          <div className="shell-detail-chips">
            <span className="chip"><Icon name="palette" size={12} /> {formatCount(theme.presets.length)} presets</span>
            {theme.matugenAvailable && <span className="chip"><Icon name="sparkles" size={12} /> Matugen {theme.matugenActive ? 'active' : 'ready'}</span>}
            {theme.christmasDecorations && <span className="chip"><Icon name="snow" size={12} /> Festive decorations on</span>}
            <span className="chip"><Icon name="eye" size={12} /> {theme.elementOpacity}% element opacity</span>
            <span className="chip"><Icon name="refresh" size={12} /> {filesFound}/{theme.files.length} files watched</span>
          </div>

          <div className="settings-actions">
            <button type="button" className="btn primary small" onClick={onOpenThemeMenu}>
              <Icon name="palette" size={14} /> Open appearance
            </button>
            <button type="button" className="btn ghost small" onClick={() => onOpenStack('serpantinum')}>
              <Icon name="serpent" size={14} /> Serpantinum core
              {core && <span className="btn-count">{core.installedCount}/{core.total}</span>}
            </button>
            <button type="button" className="btn ghost small" onClick={() => onNavigate('explore')}>
              <Icon name="compass" size={14} /> Explore packages
            </button>
          </div>
        </section>
      </div>

      <footer className="system-foot">
        <span><Icon name="package" size={14} /> Arch package manager · local app · reads pacman, yay and desktop theme files</span>
        <span>appearance: {appearance.mode === 'preset' ? appearance.preset : appearance.mode} · refreshed {formatRelative(meta.generatedAt)}</span>
      </footer>
    </div>
  );
}
