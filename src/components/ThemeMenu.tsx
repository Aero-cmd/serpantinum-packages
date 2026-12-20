import { useEffect } from 'react';
import type { ColorTokens, ThemeData } from '../types';
import type { Appearance } from '../theme';
import { formatRelative } from '../format';
import { Icon } from './Icon';

type ThemeMenuProps = {
  theme: ThemeData;
  appearance: Appearance;
  live: boolean;
  onChangeAppearance: (appearance: Appearance) => void;
  onClose: () => void;
};

const DOT_TOKENS: (keyof ColorTokens)[] = ['mauve', 'blue', 'green', 'peach', 'pink', 'teal'];

function PresetPreview({ colors }: { colors: ColorTokens }) {
  return (
    <div className="preset-preview" style={{ background: colors.base }}>
      <div className="preset-mini" style={{ background: colors.surface0 }}>
        <div className="preset-mini-row">
          <span style={{ background: colors.mauve }} />
          <span style={{ background: colors.text }} />
        </div>
        <span className="preset-mini-line" style={{ background: colors.subtext0 }} />
      </div>
      <div className="preset-dots">
        {DOT_TOKENS.map((token) => (
          <span key={token} style={{ background: colors[token] }} />
        ))}
      </div>
    </div>
  );
}

export function ThemeMenu({ theme, appearance, live, onChangeAppearance, onClose }: ThemeMenuProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const previewing = appearance.mode !== 'shell';
  const presets = theme.presets.slice(0, 24);
  const shellSelected = appearance.mode === 'shell';
  const matugenSelected = appearance.mode === 'matugen';
  const filesFound = theme.files.filter((file) => file.exists).length;
  const shellName = theme.shellName || 'desktop';
  const statusText = live && theme.connected
    ? `Connected to ${shellName}`
    : theme.connected
      ? 'Theme files found'
      : 'Standalone palette';

  return (
    <>
      <div className="popover-scrim" onMouseDown={onClose} />
      <section className="theme-menu" role="dialog" aria-label="Appearance and shell sync">
        <header className="tm-head">
          <div>
            <h2>Appearance</h2>
            <p>
              {previewing
                ? 'Previewing a palette. Your desktop is not changed.'
                : theme.connected
                  ? `Following ${shellName} in real time.`
                  : 'No supported theme files found. Using the built-in palette.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close appearance menu">
            <Icon name="x" size={16} />
          </button>
        </header>

        <div className="tm-sync-card">
          <div className="tm-sync-top">
            <span className="tm-sync-title">
              <span className={`live-dot ${live && theme.connected ? 'on' : ''}`} />
              {statusText}
            </span>
            <span className={`chip ${live && theme.connected ? 'live' : ''}`}>{live ? 'Live' : 'Reconnecting'}</span>
          </div>
          <div className="tm-sync-grid">
            <div><span>Palette</span><strong>{theme.sourceLabel}</strong></div>
            <div><span>Mode</span><strong>{theme.mode}</strong></div>
            <div><span>Font</span><strong>{theme.fontFamily}</strong></div>
            <div><span>Radius</span><strong>{theme.borderRadius} px</strong></div>
          </div>
          <div className="tm-files">
            {theme.files.map((file) => (
              <div key={file.id} className={`tm-file ${file.exists ? '' : 'missing'}`}>
                <span className={`file-dot ${file.exists ? 'ok' : ''}`} />
                <span className="tm-file-label">{file.label}</span>
                <code title={file.path}>{file.path}</code>
                <span className="tm-file-time">{file.exists ? formatRelative(file.mtime) : 'missing'}</span>
              </div>
            ))}
          </div>
          <div className="tm-watch-note">
            <Icon name="refresh" size={12} />
            Watching {filesFound} theme {filesFound === 1 ? 'file' : 'files'} · changes apply instantly
            {theme.christmasDecorations ? ' · festive decorations on' : ''}
          </div>
        </div>

        <div className="tm-section-head">
          <h3>Source</h3>
          <span>Synced from your desktop</span>
        </div>
        <div className="tm-source-grid">
          <button
            type="button"
            className={`source-tile ${shellSelected ? 'selected' : ''}`}
            onClick={() => onChangeAppearance({ mode: 'shell' })}
          >
            <PresetPreview colors={theme.colors} />
            <span className="source-tile-text">
              <strong>{theme.connected ? `${shellName} live` : 'Standalone'}</strong>
              <small>{theme.sourceLabel}</small>
            </span>
            {shellSelected && <span className="tile-check"><Icon name="check" size={12} strokeWidth={2.4} /></span>}
          </button>
          <button
            type="button"
            className={`source-tile ${matugenSelected ? 'selected' : ''}`}
            onClick={() => theme.matugenAvailable && onChangeAppearance({ mode: 'matugen' })}
            disabled={!theme.matugenAvailable}
            title={theme.matugenAvailable ? 'Preview the Matugen wallpaper palette' : 'No Matugen colors file found'}
          >
            <PresetPreview colors={theme.matugenColors || theme.colors} />
            <span className="source-tile-text">
              <strong>Matugen</strong>
              <small>{theme.matugenAvailable ? 'Wallpaper colors' : 'Not available'}</small>
            </span>
            {matugenSelected && <span className="tile-check"><Icon name="check" size={12} strokeWidth={2.4} /></span>}
          </button>
        </div>

        <div className="tm-section-head">
          <h3>Presets</h3>
          <span>{theme.shellDetected === 'Serpantinum' ? `${theme.presets.length} from Serpantinum` : `${theme.presets.length} available`}</span>
        </div>
        <div className="tm-preset-grid">
          {presets.map((preset) => {
            const selected = appearance.mode === 'preset' && appearance.preset === preset.name;
            return (
              <button
                key={preset.name}
                type="button"
                className={`preset-tile ${selected ? 'selected' : ''}`}
                onClick={() => onChangeAppearance({ mode: 'preset', preset: preset.name })}
                title={`Preview ${preset.name}`}
              >
                <PresetPreview colors={preset.colors} />
                <span className="preset-name">{preset.name}</span>
                {selected && <span className="tile-check"><Icon name="check" size={11} strokeWidth={2.4} /></span>}
              </button>
            );
          })}
        </div>
        {theme.presets.length > presets.length && (
          <p className="tm-more-note">Showing {presets.length} of {theme.presets.length} presets.</p>
        )}

        <footer className="tm-foot">
          <span>
            {previewing
              ? 'Preview only. Your desktop keeps its own theme.'
              : theme.connected
                ? 'Colors, font, radius and wallpaper follow your desktop.'
                : 'Built-in palette. Pick a preset or keep this fallback.'}
          </span>
          {previewing && (
            <button type="button" className="btn small primary" onClick={() => onChangeAppearance({ mode: 'shell' })}>
              Back to desktop
            </button>
          )}
        </footer>
      </section>
    </>
  );
}
