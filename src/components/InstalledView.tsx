import { useEffect, useState, type CSSProperties } from 'react';
import { apiGet } from '../api';
import { formatBytes, formatCount, formatDate, pluralize } from '../format';
import type { InstalledFilter, InstalledResponse, InstalledRow, InstalledSort, QueueItem } from '../types';
import { Icon, type IconName } from './Icon';
import { PackageGlyph } from './PackageGlyph';

export type InstalledRequest = {
  filter?: InstalledFilter;
  nonce: number;
};

type InstalledViewProps = {
  request: InstalledRequest;
  queue: QueueItem[];
  refreshTick: number;
  onOpenDetail: (name: string, source?: 'official' | 'aur') => void;
  onQueueRemove: (pkg: InstalledRow) => void;
  onQueueUpgrade: (pkg: InstalledRow) => void;
  onNavigate: (view: 'upgrades') => void;
  onToast: (message: string) => void;
};

const TILES: { key: InstalledFilter; label: string; icon: IconName; accent: string }[] = [
  { key: 'all', label: 'All packages', icon: 'package', accent: 'mauve' },
  { key: 'explicit', label: 'Explicit', icon: 'user', accent: 'blue' },
  { key: 'deps', label: 'Dependencies', icon: 'git-branch', accent: 'teal' },
  { key: 'foreign', label: 'From AUR', icon: 'sparkles', accent: 'sapphire' },
  { key: 'orphans', label: 'Orphans', icon: 'layers', accent: 'peach' },
  { key: 'upgradable', label: 'Upgradable', icon: 'arrow-up-circle', accent: 'green' },
];

function filterTitle(filter: InstalledFilter): string {
  switch (filter) {
    case 'explicit': return 'Explicitly installed packages';
    case 'deps': return 'Installed as dependencies';
    case 'foreign': return 'Foreign packages';
    case 'orphans': return 'Orphaned packages';
    case 'upgradable': return 'Packages with updates';
    default: return 'All installed packages';
  }
}

function filterBlurb(filter: InstalledFilter): string {
  switch (filter) {
    case 'explicit': return 'Packages you asked for directly. They stay until you remove them.';
    case 'deps': return 'Packages pulled in by other packages. Removing every parent can turn them into orphans.';
    case 'foreign': return 'Packages that do not come from a pacman sync repository, usually built from the AUR with yay.';
    case 'orphans': return 'Installed as dependencies, but nothing needs them now. Review before removing.';
    case 'upgradable': return 'Newer versions are waiting in your synced databases or the AUR.';
    default: return 'Everything pacman reports as installed on this system.';
  }
}

function InstalledSkeleton() {
  return (
    <div className="pkg-list skeleton-list" aria-hidden="true">
      {Array.from({ length: 7 }).map((_, index) => (
        <div key={index} className="pkg-row skeleton-row">
          <div className="skeleton skeleton-glyph" />
          <div className="pkg-main">
            <div className="skeleton skeleton-title" />
            <div className="skeleton skeleton-line" />
          </div>
          <div className="skeleton skeleton-side" />
        </div>
      ))}
    </div>
  );
}

export function InstalledView({
  request, queue, refreshTick, onOpenDetail, onQueueRemove, onQueueUpgrade, onNavigate,
}: InstalledViewProps) {
  const [filter, setFilter] = useState<InstalledFilter>(request.filter || 'all');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sort, setSort] = useState<InstalledSort>('name');
  const [limit, setLimit] = useState(80);
  const [results, setResults] = useState<InstalledRow[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<InstalledResponse['counts']>({
    all: 0, explicit: 0, deps: 0, foreign: 0, orphans: 0, upgradable: 0,
  });
  const [summary, setSummary] = useState({ installedBytes: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (request.nonce === 0) return;
    setFilter(request.filter || 'all');
    setQuery('');
    setDebouncedQuery('');
    setSort('name');
    setLimit(80);
    setResults([]);
    setInitialized(true);
  }, [request.nonce]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (debouncedQuery.trim() !== query.trim()) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      filter,
      sort,
      limit: String(limit),
      q: debouncedQuery.trim(),
    });
    setLoading(true);
    setError(null);
    apiGet<InstalledResponse>(`/api/installed?${params.toString()}`, controller.signal)
      .then((data) => {
        setResults(data.results);
        setTotal(data.total);
        setCounts(data.counts);
        setSummary(data.summary);
        setLoading(false);
        setInitialized(true);
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setError((err as Error).message);
        setLoading(false);
        setInitialized(true);
      });
    return () => controller.abort();
  }, [debouncedQuery, query, filter, sort, limit, refreshTick, reloadNonce]);

  const chooseFilter = (next: InstalledFilter) => {
    setFilter(next);
    setLimit(80);
    setResults([]);
  };

  const clear = () => {
    setFilter('all');
    setQuery('');
    setDebouncedQuery('');
    setSort('name');
    setLimit(80);
    setResults([]);
  };

  const queuedRemove = (name: string) => queue.some((item) => item.key === `remove:${name}`);
  const queuedUpgrade = (name: string) => queue.some((item) => item.key === `upgrade:${name}`);
  const upgradeAllQueued = queue.some((item) => item.key === 'upgrade-all:system');
  const hasActiveSearch = query.trim().length > 0 || filter !== 'all';

  return (
    <div className="view installed-view">
      <div className="view-head">
        <div>
          <h1 className="view-title">Installed</h1>
          <p className="view-sub">
            {formatCount(counts.all)} packages · {formatBytes(summary.installedBytes)} on disk · read from <code>pacman -Qi</code>
          </p>
        </div>
        <div className="view-head-side">
          <button type="button" className="btn ghost small" onClick={() => setReloadNonce((value) => value + 1)} disabled={loading}>
            <Icon name={loading ? 'loader' : 'refresh'} size={14} className={loading ? 'spin' : undefined} /> Refresh
          </button>
          <button type="button" className="btn ghost small" onClick={() => onNavigate('upgrades')}>
            <Icon name="arrow-up-circle" size={14} /> Upgrades
            {counts.upgradable > 0 && <span className="btn-count accent">{counts.upgradable}</span>}
          </button>
        </div>
      </div>

      <section className="installed-tiles" aria-label="Installed package filters">
        {TILES.map((tile) => (
          <button
            key={tile.key}
            type="button"
            className={`installed-tile ${filter === tile.key ? 'active' : ''}`}
            onClick={() => chooseFilter(tile.key)}
            style={{ '--glyph': `var(--${tile.accent})` } as CSSProperties}
          >
            <span className="installed-tile-icon"><Icon name={tile.icon} size={17} /></span>
            <span className="installed-tile-text">
              <strong>{formatCount(counts[tile.key])}</strong>
              <span>{tile.label}</span>
            </span>
          </button>
        ))}
      </section>

      <section className="installed-toolbar">
        <div className="toolbar-search">
          <Icon name="search" size={15} />
          <input
            type="text"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setLimit(80); }}
            placeholder="Filter installed packages by name or description…"
            spellCheck={false}
            autoComplete="off"
            aria-label="Filter installed packages"
          />
          {loading && <Icon name="loader" size={14} className="spin" />}
          {query && (
            <button type="button" className="icon-btn tiny" onClick={() => setQuery('')} aria-label="Clear filter text">
              <Icon name="x" size={13} />
            </button>
          )}
        </div>
        <div className="toolbar-right">
          <label className="select-wrap" title="Sort installed packages">
            <Icon name="list" size={13} />
            <select value={sort} onChange={(event) => { setSort(event.target.value as InstalledSort); setLimit(80); setResults([]); }} aria-label="Sort installed packages">
              <option value="name">Name</option>
              <option value="size">Installed size</option>
              <option value="date">Install date</option>
              <option value="repo">Repository</option>
            </select>
            <Icon name="chevron-down" size={12} />
          </label>
          {hasActiveSearch && (
            <button type="button" className="text-btn" onClick={clear}>Reset</button>
          )}
        </div>
      </section>

      <div className="filter-note">
        <span className={`filter-note-dot ${filter !== 'all' ? 'on' : ''}`} />
        <div>
          <strong>{filterTitle(filter)}</strong>
          <p>{filterBlurb(filter)}</p>
        </div>
        <span className="filter-note-count">{loading && results.length === 0 ? 'Loading…' : `${formatCount(total)} ${pluralize(total, 'package')}`}</span>
      </div>

      {error && (
        <div className="inline-alert error">
          <Icon name="alert" size={16} />
          <span>{error}</span>
          <button type="button" className="inline-link" onClick={() => setReloadNonce((value) => value + 1)}>Try again</button>
        </div>
      )}

      {loading && results.length === 0 && !error && <InstalledSkeleton />}

      {!loading && !error && results.length === 0 && initialized && (
        <div className="empty-card">
          <div className="empty-icon"><Icon name="package" size={26} /></div>
          <h3>No installed packages here</h3>
          <p>
            {query.trim()
              ? <>No installed package matched “{query.trim()}”{filter !== 'all' ? ` in “${filterTitle(filter).toLowerCase()}”` : ''}.</>
              : filter === 'upgradable'
                ? 'No updates are waiting in your synced databases or the AUR.'
                : filter === 'foreign'
                  ? 'Every installed package comes from a sync repository.'
                  : filter === 'orphans'
                    ? 'No orphans right now. Every dependency is needed by something.'
                    : 'This filter has no packages.'}
          </p>
          <div className="empty-actions">
            {hasActiveSearch && (
              <button type="button" className="btn primary" onClick={clear}>
                <Icon name="x" size={15} /> Show all installed packages
              </button>
            )}
            <button type="button" className="btn ghost" onClick={() => onNavigate('upgrades')}>
              <Icon name="arrow-up-circle" size={15} /> Open upgrades
            </button>
          </div>
        </div>
      )}

      {results.length > 0 && (
        <div className={`pkg-list installed-list ${loading ? 'is-loading' : ''}`}>
          {results.map((item) => {
            const isQueuedRemove = queuedRemove(item.name);
            const isQueuedUpgrade = queuedUpgrade(item.name);
            return (
              <div
                key={item.name}
                className="pkg-row installed-row"
                onClick={() => onOpenDetail(item.name, item.foreign ? 'aur' : 'official')}
              >
                <PackageGlyph name={item.name} description={item.description} />
                <div className="pkg-main">
                  <div className="pkg-title-line">
                    <span className="pkg-name">{item.name}</span>
                    <span className={`badge repo-badge ${item.foreign ? 'aur' : ''}`}>{item.foreign ? 'AUR' : item.repo}</span>
                    {item.orphan && <span className="badge warn">Orphan</span>}
                    {item.upgradable && <span className="badge upgradable"><Icon name="arrow-up" size={11} /> {item.upgradeVersion}</span>}
                    {isQueuedRemove && <span className="badge danger">Removal queued</span>}
                  </div>
                  <div className="pkg-desc">{item.description || 'No description available.'}</div>
                  <div className="pkg-submeta">
                    <span className={`reason-pill ${item.explicit ? 'explicit' : ''}`}>{item.explicit ? 'Explicit' : 'Dependency'}</span>
                    <span>{item.installedSize || '—'}</span>
                    {item.installDateMs && <span>installed {formatDate(item.installDateMs)}</span>}
                  </div>
                </div>
                <div className="pkg-side">
                  <span className="pkg-version mono">{item.version}</span>
                  <span className="pkg-meta">{item.foreign ? 'foreign' : 'official'}</span>
                </div>
                <div className="pkg-actions">
                  {item.upgradable && (
                    <button
                      type="button"
                      className={`btn small ${isQueuedUpgrade || upgradeAllQueued ? 'queued' : ''}`}
                      disabled={isQueuedUpgrade || upgradeAllQueued}
                      onClick={(event) => { event.stopPropagation(); onQueueUpgrade(item); }}
                      title={isQueuedUpgrade || upgradeAllQueued ? 'Upgrade already queued' : `Queue upgrade to ${item.upgradeVersion}`}
                    >
                      <Icon name={isQueuedUpgrade || upgradeAllQueued ? 'check' : 'arrow-up'} size={13} />
                      {isQueuedUpgrade || upgradeAllQueued ? 'Queued' : 'Upgrade'}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`icon-btn subtle danger-hover ${isQueuedRemove ? 'is-queued' : ''}`}
                    disabled={isQueuedRemove}
                    onClick={(event) => { event.stopPropagation(); onQueueRemove(item); }}
                    title={isQueuedRemove ? 'Removal already queued' : `Queue removal of ${item.name}`}
                    aria-label={isQueuedRemove ? 'Removal already queued' : `Queue removal of ${item.name}`}
                  >
                    <Icon name={isQueuedRemove ? 'check' : 'trash'} size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn subtle"
                    onClick={(event) => { event.stopPropagation(); onOpenDetail(item.name, item.foreign ? 'aur' : 'official'); }}
                    title="View details"
                    aria-label={`View details for ${item.name}`}
                  >
                    <Icon name="chevron-right" size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {results.length > 0 && (
        <div className="load-more-row">
          {results.length < total ? (
            <button type="button" className="btn ghost" onClick={() => setLimit((value) => value + 80)} disabled={loading}>
              <Icon name={loading ? 'loader' : 'chevron-down'} size={15} className={loading ? 'spin' : undefined} />
              {loading ? 'Loading…' : `Show more · ${formatCount(total - results.length)} remaining`}
            </button>
          ) : (
            <span className="all-shown">All {formatCount(total)} {pluralize(total, 'package')} shown</span>
          )}
        </div>
      )}
    </div>
  );
}
