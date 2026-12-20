import { useEffect, useRef, useState } from 'react';
import { apiGet } from '../api';
import { copyText } from '../clipboard';
import { depName, formatBytes, formatDate, formatRelative } from '../format';
import type { PackageDetails, QueueItem } from '../types';
import { Highlight } from './Highlight';
import { Icon } from './Icon';
import { PackageGlyph } from './PackageGlyph';

type SelectedPackage = { name: string; source?: 'official' | 'aur' };

type DetailPanelProps = {
  selected: SelectedPackage;
  queue: QueueItem[];
  refreshTick: number;
  onClose: () => void;
  onQueueInstall: (pkg: PackageDetails) => void;
  onQueueRemove: (pkg: PackageDetails) => void;
  onQueueUpgrade: (pkg: PackageDetails) => void;
  onOpenSearch: (query: string) => void;
  onToast: (message: string) => void;
};

function FactRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="fact-row">
      <span className="fact-label">{label}</span>
      <span className="fact-value">{children}</span>
    </div>
  );
}

export function DetailPanel({
  selected, queue, refreshTick, onClose, onQueueInstall, onQueueRemove, onQueueUpgrade, onOpenSearch, onToast,
}: DetailPanelProps) {
  const [data, setData] = useState<PackageDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const cacheRef = useRef<Map<string, PackageDetails>>(new Map());
  const closeRef = useRef<HTMLButtonElement>(null);

  const key = `${selected.source || ''}:${selected.name}`;

  useEffect(() => {
    cacheRef.current.clear();
  }, [refreshTick]);

  useEffect(() => {
    const cached = cacheRef.current.get(key);
    if (cached) {
      setData(cached);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setData(null);
    const query = selected.source ? `?source=${selected.source}` : '';
    apiGet<PackageDetails>(`/api/package/${encodeURIComponent(selected.name)}${query}`, controller.signal)
      .then((result) => {
        cacheRef.current.set(key, result);
        setData(result);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setError((err as Error).message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [key, reload, selected.name, selected.source]);

  useEffect(() => {
    closeRef.current?.focus();
  }, [key]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copy = async (text: string, message: string) => {
    const ok = await copyText(text);
    onToast(ok ? message : 'Could not copy to clipboard');
  };

  const queuedInstall = data ? queue.some((item) => item.key === `install:${data.name}`) : false;
  const queuedRemove = data ? queue.some((item) => item.key === `remove:${data.name}`) : false;
  const queuedUpgrade = data ? queue.some((item) => item.key === `upgrade:${data.name}`) : false;
  const upgradeAllQueued = queue.some((item) => item.key === 'upgrade-all:system');

  const command = data
    ? data.installed
      ? data.upgradable ? `yay -S --needed ${data.name}` : data.removeCommand
      : data.command
    : '';

  return (
    <>
      <div className="detail-scrim" onMouseDown={onClose} />
      <aside className="detail-panel" role="dialog" aria-modal="true" aria-label={`Details for ${selected.name}`}>
        <header className="detail-top">
          <span className="eyebrow">Package details</span>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close details">
            <Icon name="x" size={16} />
          </button>
        </header>

        {loading && (
          <div className="detail-loading">
            <div className="skeleton skeleton-glyph" />
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton skeleton-line short" />
            <div className="skeleton skeleton-card" />
            <div className="skeleton skeleton-card" />
          </div>
        )}

        {!loading && error && (
          <div className="detail-error">
            <div className="empty-icon"><Icon name="circle-alert" size={26} /></div>
            <h3>Could not load {selected.name}</h3>
            <p>{error}</p>
            <div className="detail-error-actions">
              <button type="button" className="btn primary" onClick={() => setReload((value) => value + 1)}>
                <Icon name="refresh" size={15} /> Try again
              </button>
              <button type="button" className="btn ghost" onClick={onClose}>Close</button>
            </div>
          </div>
        )}

        {!loading && !error && data && (
          <div className="detail-body">
            <div className="detail-hero">
              <PackageGlyph name={data.name} description={data.description} size="lg" />
              <div className="detail-hero-text">
                <h2>{data.name}</h2>
                <div className="badge-row">
                  <span className={`badge repo-badge ${data.source === 'aur' ? 'aur' : ''}`}>{data.source === 'aur' ? 'AUR' : data.repo}</span>
                  {data.installed && <span className="badge installed"><Icon name="check" size={11} /> Installed</span>}
                  {data.upgradable && <span className="badge upgradable"><Icon name="arrow-up" size={11} /> {data.upgradeVersion}</span>}
                  {data.orphan && <span className="badge warn">Orphan</span>}
                  {data.outOfDate && <span className="badge danger">Out of date</span>}
                </div>
              </div>
            </div>

            <p className="detail-desc">{data.description || 'No description available.'}</p>

            <div className="detail-actions">
              {!data.installed && (
                <button
                  type="button"
                  className={`btn primary grow ${queuedInstall ? 'is-queued' : ''}`}
                  disabled={queuedInstall}
                  onClick={() => onQueueInstall(data)}
                >
                  <Icon name={queuedInstall ? 'check' : 'plus'} size={15} />
                  {queuedInstall ? 'In install queue' : 'Add to install queue'}
                </button>
              )}
              {data.installed && data.upgradable && (
                <button
                  type="button"
                  className={`btn primary grow ${queuedUpgrade || upgradeAllQueued ? 'is-queued' : ''}`}
                  disabled={queuedUpgrade || upgradeAllQueued}
                  onClick={() => onQueueUpgrade(data)}
                >
                  <Icon name={queuedUpgrade || upgradeAllQueued ? 'check' : 'arrow-up'} size={15} />
                  {queuedUpgrade || upgradeAllQueued ? 'Upgrade queued' : 'Queue upgrade'}
                </button>
              )}
              {data.installed && (
                <button
                  type="button"
                  className={`btn danger-outline ${data.upgradable ? '' : 'grow'} ${queuedRemove ? 'is-queued' : ''}`}
                  disabled={queuedRemove}
                  onClick={() => onQueueRemove(data)}
                >
                  <Icon name={queuedRemove ? 'check' : 'trash'} size={15} />
                  {queuedRemove ? 'Removal queued' : 'Queue removal'}
                </button>
              )}
              <button type="button" className="icon-btn bordered" onClick={() => copy(data.name, `Copied “${data.name}”`)} title="Copy package name" aria-label="Copy package name">
                <Icon name="copy" size={15} />
              </button>
              {data.url && (
                <a className="icon-btn bordered" href={data.url} target="_blank" rel="noreferrer" title={data.url} aria-label="Open package website">
                  <Icon name="external" size={15} />
                </a>
              )}
            </div>

            <section className="detail-card">
              <FactRow label="Repository">
                <span className={`badge repo-badge ${data.source === 'aur' ? 'aur' : ''}`}>{data.source === 'aur' ? 'AUR' : data.repo}</span>
              </FactRow>
              <FactRow label="Version"><span className="mono">{data.version}</span></FactRow>
              {data.installed && data.installedVersion && data.installedVersion !== data.version && (
                <FactRow label="Installed"><span className="mono">{data.installedVersion}</span></FactRow>
              )}
              {data.downloadSize && <FactRow label="Download size">{data.downloadSize}</FactRow>}
              {data.installedSize && <FactRow label="Installed size">{data.installedSize}</FactRow>}
              {data.installed && data.installDate && <FactRow label="Installed on">{formatDate(data.installDateMs)}</FactRow>}
              {data.installed && data.reason && (
                <FactRow label="Install reason">{data.reason === 'explicit' ? 'Explicitly installed' : 'Installed as dependency'}</FactRow>
              )}
              {data.source === 'aur' && data.maintainer && <FactRow label="Maintainer">{data.maintainer}</FactRow>}
              {data.source === 'aur' && (
                <FactRow label="AUR votes">
                  <span className="mono">{data.votes}</span> votes · <span className="mono">{data.popularity.toFixed(2)}</span> popularity
                </FactRow>
              )}
              {data.source === 'aur' && data.lastModified && <FactRow label="Last modified">{data.lastModified}</FactRow>}
              {data.source === 'official' && data.buildDate && <FactRow label="Build date">{data.buildDate}</FactRow>}
              {data.licenses.length > 0 && <FactRow label="Licenses">{data.licenses.join(', ')}</FactRow>}
              {data.arch && <FactRow label="Architecture">{data.arch}</FactRow>}
              {data.url && (
                <FactRow label="Website">
                  <a className="text-link" href={data.url} target="_blank" rel="noreferrer">{data.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a>
                </FactRow>
              )}
            </section>

            <section className="detail-section">
              <div className="detail-section-head">
                <h3>Dependencies</h3>
                <span className="count-chip">{data.depends.length}</span>
              </div>
              {data.depends.length > 0 ? (
                <div className="chip-wrap">
                  {data.depends.map((dep) => (
                    <button key={dep} type="button" className="chip dep-chip" title={dep} onClick={() => onOpenSearch(depName(dep))}>
                      {depName(dep)}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="detail-muted">No dependencies. This package stands on its own.</p>
              )}
            </section>

            {data.source === 'aur' && data.makeDepends.length > 0 && (
              <section className="detail-section">
                <div className="detail-section-head">
                  <h3>Build dependencies</h3>
                  <span className="count-chip">{data.makeDepends.length}</span>
                </div>
                <div className="chip-wrap">
                  {data.makeDepends.map((dep) => (
                    <button key={dep} type="button" className="chip dep-chip" title={dep} onClick={() => onOpenSearch(depName(dep))}>
                      {depName(dep)}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {data.optDepends.length > 0 && (
              <section className="detail-section">
                <div className="detail-section-head">
                  <h3>Optional dependencies</h3>
                  <span className="count-chip">{data.optDepends.length}</span>
                </div>
                <div className="optdep-list">
                  {data.optDepends.map((dep) => (
                    <div key={dep.raw} className="optdep-row">
                      <button type="button" className="optdep-name" onClick={() => onOpenSearch(depName(dep.name))}>{dep.name}</button>
                      <span className="optdep-desc">{dep.description || 'Optional feature'}</span>
                      {dep.installed && <span className="badge installed tiny"><Icon name="check" size={10} /> Installed</span>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {data.installed && (
              <section className="detail-section">
                <div className="detail-section-head">
                  <h3>Required by</h3>
                  <span className="count-chip">{data.requiredBy.length}</span>
                </div>
                {data.requiredBy.length > 0 ? (
                  <div className="chip-wrap">
                    {data.requiredBy.map((dep) => (
                      <button key={dep} type="button" className="chip dep-chip" onClick={() => onOpenSearch(depName(dep))}>
                        {depName(dep)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="detail-muted">Nothing installed depends on this package.</p>
                )}
              </section>
            )}

            {(data.conflicts.length > 0 || data.replaces.length > 0 || data.provides.length > 0) && (
              <section className="detail-section">
                <div className="detail-section-head"><h3>Relations</h3></div>
                {data.provides.length > 0 && (
                  <div className="relation-row">
                    <span className="relation-label">Provides</span>
                    <div className="chip-wrap">{data.provides.map((entry) => <span key={entry} className="chip static">{entry}</span>)}</div>
                  </div>
                )}
                {data.conflicts.length > 0 && (
                  <div className="relation-row">
                    <span className="relation-label">Conflicts</span>
                    <div className="chip-wrap">{data.conflicts.map((entry) => <span key={entry} className="chip static danger">{entry}</span>)}</div>
                  </div>
                )}
                {data.replaces.length > 0 && (
                  <div className="relation-row">
                    <span className="relation-label">Replaces</span>
                    <div className="chip-wrap">{data.replaces.map((entry) => <span key={entry} className="chip static">{entry}</span>)}</div>
                  </div>
                )}
              </section>
            )}

            <section className="detail-command">
              <div className="detail-command-head">
                <span>Suggested command</span>
                <button type="button" className="icon-btn tiny" onClick={() => copy(command, 'Command copied')} title="Copy command" aria-label="Copy command">
                  <Icon name="copy" size={13} />
                </button>
              </div>
              <code><span className="prompt">$</span> {command}</code>
              <p>
                {data.source === 'aur'
                  ? 'AUR packages build with yay. Add it to the queue to review the full transaction.'
                  : 'Official packages install with pacman. Add it to the queue to review the full transaction.'}
              </p>
            </section>

            <p className="detail-foot">
              {data.installed
                ? `Installed ${data.installDateMs ? formatRelative(data.installDateMs) : 'on this system'}${data.installedSizeBytes ? ` · ${formatBytes(data.installedSizeBytes)} on disk` : ''}`
                : `Available from ${data.source === 'aur' ? 'the AUR' : `the ${data.repo} repository`}`}
            </p>
          </div>
        )}
      </aside>
    </>
  );
}
