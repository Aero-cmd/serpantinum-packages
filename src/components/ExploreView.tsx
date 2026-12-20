import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { apiGet } from '../api';
import { formatCount, formatCompact, pluralize } from '../format';
import type {
  InstalledFilter, Meta, PackageItem, Scope, SearchResponse, SortOption, StackInfo, ThemeData, QueueItem, View,
} from '../types';
import { Highlight, freeTerms } from './Highlight';
import { Icon, type IconName } from './Icon';
import { PackageGlyph } from './PackageGlyph';

export type ExploreFilters = {
  installed?: 'true' | 'false' | null;
  repo?: string | null;
  upgradable?: boolean;
  orphan?: boolean;
};

export type ExploreRequest = {
  q: string;
  scope?: Scope;
  stack?: string | null;
  filters?: ExploreFilters;
  nonce: number;
};

type ExploreViewProps = {
  request: ExploreRequest;
  meta: Meta | null;
  stacks: StackInfo[];
  stacksLoading: boolean;
  theme: ThemeData;
  paletteLabel: string;
  previewing: boolean;
  queue: QueueItem[];
  refreshTick: number;
  onQueueInstall: (pkg: PackageItem) => void;
  onQueueInstallMany: (pkgs: PackageItem[], label: string) => void;
  onOpenDetail: (name: string, source?: 'official' | 'aur') => void;
  onOpenStack: (id: string) => void;
  onOpenSearch: (q: string, opts?: { scope?: Scope }) => void;
  onNavigate: (view: View, opts?: { filter?: InstalledFilter }) => void;
  onToast: (message: string) => void;
};

const RECENT_KEY = 'pkg.recent.v1';
const LIMIT_STEP = 60;

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}

function persistRecent(list: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch { /* ignore */ }
}

const SYNTAX_TIPS = ['repo:extra', 'installed:true', 'aur:', 'upgradable:true', '-debug'];

const STACK_ICON_MAP: Record<string, IconName> = {
  serpent: 'serpent',
  monitor: 'monitor',
  code: 'code',
  palette: 'palette',
  gamepad: 'gamepad',
  terminal: 'terminal',
  globe: 'globe',
};

function SkeletonRows() {
  return (
    <div className="pkg-list skeleton-list" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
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

export function ExploreView({
  request, meta, stacks, stacksLoading, theme, paletteLabel, previewing, queue, refreshTick,
  onQueueInstall, onQueueInstallMany, onOpenDetail, onOpenStack, onOpenSearch, onNavigate, onToast,
}: ExploreViewProps) {
  const [query, setQuery] = useState(request.q || '');
  const [debouncedQuery, setDebouncedQuery] = useState(request.q || '');
  const [scope, setScope] = useState<Scope>(request.scope || 'all');
  const [sort, setSort] = useState<SortOption>('relevance');
  const [filters, setFilters] = useState<ExploreFilters>(request.filters || {});
  const [activeStack, setActiveStack] = useState<string | null>(request.stack ?? null);
  const [limit, setLimit] = useState(LIMIT_STEP);
  const [results, setResults] = useState<PackageItem[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({ official: 0, aur: 0, installed: 0 });
  const [aur, setAur] = useState<{ queried: boolean; error: string | null; count: number }>({ queried: false, error: null, count: 0 });
  const [tookMs, setTookMs] = useState(0);
  const [stackInfo, setStackInfo] = useState<SearchResponse['stack'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [recent, setRecent] = useState<string[]>(() => loadRecent());

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const filtersKey = JSON.stringify(filters);
  const trimmedQuery = debouncedQuery.trim();
  const hasActiveFilters = Boolean(filters.installed || filters.repo || filters.upgradable || filters.orphan);
  const isHome = !activeStack && trimmedQuery === '' && !hasActiveFilters;
  const showResults = !isHome;
  const stackMeta = activeStack
    ? (stackInfo || stacks.find((stack) => stack.id === activeStack) || null)
    : null;

  useEffect(() => {
    if (request.nonce === 0) return;
    const nextQuery = request.q || '';
    setActiveStack(request.stack ?? null);
    setQuery(nextQuery);
    setDebouncedQuery(nextQuery);
    setScope(request.scope || 'all');
    setSort('relevance');
    setFilters(request.filters || {});
    setLimit(LIMIT_STEP);
    setSelectedIndex(-1);
    setError(null);
    setStackInfo(null);
  }, [request.nonce]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const focus = () => {
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('packages:focus-search', focus);
    return () => window.removeEventListener('packages:focus-search', focus);
  }, []);

  useEffect(() => {
    if (isHome) {
      setLoading(false);
      setError(null);
      setResults([]);
      setStackInfo(null);
      setSelectedIndex(-1);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams();
    params.set('limit', String(activeStack ? 200 : limit));
    if (activeStack) {
      params.set('stack', activeStack);
    } else {
      params.set('q', trimmedQuery);
      params.set('scope', scope);
      params.set('sort', sort);
      if (filters.installed) params.set('installed', filters.installed);
      if (filters.repo) params.set('repo', filters.repo);
      if (filters.upgradable) params.set('upgradable', 'true');
      if (filters.orphan) params.set('orphan', 'true');
    }

    setLoading(true);
    setError(null);
    apiGet<SearchResponse>(`/api/search?${params.toString()}`, controller.signal)
      .then((data) => {
        setResults(data.results);
        setTotal(data.total);
        setCounts(data.counts);
        setAur(data.aur);
        setTookMs(data.tookMs);
        setStackInfo(data.stack || null);
        setSelectedIndex(-1);
        setLoading(false);
        if (!activeStack && trimmedQuery.length >= 2 && !trimmedQuery.includes(':')) {
          setRecent((previous) => {
            if (previous[0] === trimmedQuery) return previous;
            const next = [trimmedQuery, ...previous.filter((entry) => entry !== trimmedQuery)].slice(0, 6);
            persistRecent(next);
            return next;
          });
        }
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setError((err as Error).message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [isHome, activeStack, trimmedQuery, scope, sort, filtersKey, limit, reloadNonce, refreshTick]);

  useEffect(() => {
    if (selectedIndex < 0) return;
    const node = listRef.current?.querySelector(`[data-index="${selectedIndex}"]`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const terms = useMemo(() => freeTerms(activeStack ? '' : trimmedQuery), [activeStack, trimmedQuery]);

  const clearSearch = () => {
    setQuery('');
    setDebouncedQuery('');
    setActiveStack(null);
    setFilters({});
    setSort('relevance');
    setScope('all');
    setLimit(LIMIT_STEP);
    setResults([]);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  };

  const clearFiltersOnly = () => {
    setFilters({});
    setScope('all');
    setLimit(LIMIT_STEP);
    setResults([]);
  };

  const updateFilters = (patch: Partial<ExploreFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
    setLimit(LIMIT_STEP);
    setResults([]);
    setSelectedIndex(-1);
  };

  const toggleInstalled = (value: 'true' | 'false') => {
    updateFilters({ installed: filters.installed === value ? null : value });
  };

  const appendTip = (token: string) => {
    const next = query.trim() ? `${query.trimEnd()} ${token} ` : `${token} `;
    setActiveStack(null);
    setQuery(next);
    inputRef.current?.focus();
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);
    if (activeStack) {
      setActiveStack(null);
      setStackInfo(null);
      setFilters({});
    }
    if (value.trim() !== trimmedQuery) {
      setResults([]);
      setSelectedIndex(-1);
      if (limit !== LIMIT_STEP) setLimit(LIMIT_STEP);
    }
  };

  const focusSearch = () => {
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const runRecent = (term: string) => {
    setActiveStack(null);
    setFilters({});
    setQuery(term);
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!showResults || results.length === 0) return;
    const target = event.target as HTMLElement;
    const tag = target.tagName;
    if (tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((index) => Math.min(results.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((index) => Math.max(0, index - 1));
    } else if (event.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;
      if (event.nativeEvent.isComposing) return;
      if (selectedIndex >= 0 || tag === 'INPUT') {
        event.preventDefault();
        const item = results[selectedIndex >= 0 ? selectedIndex : 0];
        if (item) onOpenDetail(item.name, item.source);
      }
    } else if ((event.key === 'i' || event.key === 'I') && tag !== 'INPUT' && selectedIndex >= 0) {
      event.preventDefault();
      const item = results[selectedIndex];
      if (item && !item.installed) onQueueInstall(item);
    } else if (event.key === 'Escape' && tag === 'INPUT') {
      if (query) {
        setQuery('');
        setActiveStack(null);
        setFilters({});
        setResults([]);
      }
    }
  };

  const queuedInstall = (name: string) => queue.some((item) => item.key === `install:${name}`);
  const featureStack = stacks.find((stack) => stack.featured) || stacks[0] || null;
  const otherStacks = stacks.filter((stack) => stack.id !== featureStack?.id);
  const missingInStack = results.filter((item) => !item.installed);
  const repoOptions = meta?.repos.map((repo) => repo.name) || [];

  const featuredAccent = (featureStack?.accent || 'mauve') as string;
  const featurePct = featureStack && featureStack.total > 0
    ? Math.round((featureStack.installedCount / featureStack.total) * 100)
    : 0;

  return (
    <div className="view explore-view" onKeyDown={handleKeyDown}>
      <div className="view-head">
        <div>
          <h1 className="view-title">Explore</h1>
          <p className="view-sub">
            Search every package on your system — official repositories through pacman, AUR through yay.
          </p>
        </div>
        <div className="view-head-side">
          {meta && (
            <span className="head-chip" title="Available official packages, AUR is searched live">
              <Icon name="database" size={13} /> {formatCount(meta.counts.available)} official
            </span>
          )}
          <button type="button" className="icon-btn bordered" onClick={() => onNavigate('system')} title="Package tooling and sync status" aria-label="Open system info">
            <Icon name="cpu" size={16} />
          </button>
        </div>
      </div>

      <section className="search-block">
        <div className={`search-box ${showResults ? 'has-results' : ''}`}>
          <span className="search-leading"><Icon name="search" size={19} /></span>
          <input
            ref={inputRef}
            type="text"
            className="search-input"
            value={query}
            onChange={(event) => handleQueryChange(event.target.value)}
            placeholder="Search packages, descriptions, repos… try “browser” or “repo:extra kitty”"
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-label="Search packages"
          />
          {loading && (
            <span className="search-spinner" aria-label="Searching">
              <Icon name="loader" size={16} className="spin" />
            </span>
          )}
          {query && (
            <button type="button" className="search-clear" onClick={clearSearch} aria-label="Clear search">
              <Icon name="x" size={15} />
            </button>
          )}
          <kbd className="kbd search-kbd">Ctrl K</kbd>
        </div>
        <div className="search-tips">
          <span className="tips-label">Syntax</span>
          {SYNTAX_TIPS.map((tip) => (
            <button key={tip} type="button" className="syntax-chip" onClick={() => appendTip(tip)}>{tip}</button>
          ))}
          <span className="tips-hint">Combine words and tokens. Use <code>-word</code> to exclude.</span>
        </div>
      </section>

      {showResults && !activeStack && (
        <section className="search-toolbar">
          <div className="scope-switch" role="tablist" aria-label="Search scope">
            {([
              { id: 'all', label: 'All', hint: meta ? `${formatCompact(meta.counts.available)}+` : '' },
              { id: 'official', label: 'Official', hint: meta ? formatCount(meta.counts.available) : '' },
              { id: 'aur', label: 'AUR', hint: 'yay' },
              { id: 'installed', label: 'Installed', hint: meta ? formatCount(meta.counts.installed) : '' },
            ] as { id: Scope; label: string; hint: string }[]).map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={scope === entry.id}
                className={`scope-btn ${scope === entry.id ? 'active' : ''}`}
                onClick={() => { setScope(entry.id); setLimit(LIMIT_STEP); setResults([]); }}
              >
                {entry.label}
                <span className="scope-hint">{entry.hint}</span>
              </button>
            ))}
          </div>

          <div className="toolbar-right">
            <label className="select-wrap" title="Filter by repository">
              <Icon name="database" size={13} />
              <select
                value={filters.repo || ''}
                onChange={(event) => updateFilters({ repo: event.target.value || null })}
                aria-label="Filter by repository"
              >
                <option value="">All repos</option>
                {repoOptions.map((repo) => <option key={repo} value={repo}>{repo}</option>)}
              </select>
              <Icon name="chevron-down" size={12} />
            </label>
            <label className="select-wrap" title="Sort results">
              <Icon name="list" size={13} />
              <select value={sort} onChange={(event) => setSort(event.target.value as SortOption)} aria-label="Sort results">
                <option value="relevance">Relevance</option>
                <option value="name">Name</option>
                <option value="repo">Repository</option>
                <option value="votes">AUR votes</option>
                <option value="popularity">AUR popularity</option>
              </select>
              <Icon name="chevron-down" size={12} />
            </label>
          </div>

          <div className="filter-row">
            <button type="button" className={`filter-chip ${filters.installed === 'true' ? 'active' : ''}`} onClick={() => toggleInstalled('true')}>
              <Icon name={filters.installed === 'true' ? 'check' : 'package'} size={12} /> Installed only
            </button>
            <button type="button" className={`filter-chip ${filters.installed === 'false' ? 'active' : ''}`} onClick={() => toggleInstalled('false')}>
              <Icon name={filters.installed === 'false' ? 'check' : 'download'} size={12} /> Not installed
            </button>
            <button type="button" className={`filter-chip ${filters.upgradable ? 'active' : ''}`} onClick={() => updateFilters({ upgradable: !filters.upgradable })}>
              <Icon name={filters.upgradable ? 'check' : 'arrow-up-circle'} size={12} /> Upgradable
            </button>
            <button type="button" className={`filter-chip ${filters.orphan ? 'active' : ''}`} onClick={() => updateFilters({ orphan: !filters.orphan })}>
              <Icon name={filters.orphan ? 'check' : 'layers'} size={12} /> Orphans
            </button>
            {(hasActiveFilters || scope !== 'all' || sort !== 'relevance') && (
              <button type="button" className="text-btn" onClick={clearFiltersOnly}>
                Reset filters
              </button>
            )}
          </div>
        </section>
      )}

      {!showResults && (
        <div className="home">
          <section className="hero">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className={`live-dot ${theme.connected ? 'on' : ''}`} />
                {theme.connected
                  ? previewing
                    ? `Previewing ${paletteLabel}`
                    : `Synced with ${theme.shellName || 'desktop'} · ${paletteLabel}`
                  : previewing
                    ? `Previewing ${paletteLabel}`
                    : `Standalone palette · ${paletteLabel}`}
              </div>
              <h2 className="hero-title">
                Find anything for Arch.<br />
                <span className="hero-accent">Keep your desktop’s skin.</span>
              </h2>
              <p className="hero-text">
                Search {meta ? formatCount(meta.counts.available) : 'thousands of'} official packages and the AUR through yay.
                Queue installs, review the exact command, then run them — in the colors your desktop already speaks.
              </p>
              <div className="hero-actions">
                <button type="button" className="btn primary" onClick={focusSearch}>
                  <Icon name="search" size={15} /> Search packages
                </button>
                <button type="button" className="btn ghost" onClick={() => onNavigate('installed', { filter: 'all' })}>
                  <Icon name="package" size={15} /> Installed
                  {meta && <span className="btn-count">{formatCount(meta.counts.installed)}</span>}
                </button>
              </div>
            </div>

            <div className="hero-panel">
              <div className="hero-panel-head">
                <span className="hero-panel-title">Theme preview</span>
                <span className={`chip ${theme.connected ? 'live' : ''}`}>
                  <span className={`live-dot ${theme.connected ? 'on' : ''}`} /> {theme.connected ? 'Live' : 'Local'}
                </span>
              </div>
              <div className="mirror" aria-hidden="true">
                <div className="mirror-bar">
                  <span className="mirror-dot" />
                  <span className="mirror-pill" />
                  <span className="mirror-pill accent" />
                  <span className="mirror-spacer" />
                  <span className="mirror-pill short" />
                </div>
                <div className="mirror-body">
                  <div className="mirror-side">
                    <span className="mirror-side-title" />
                    <span className="mirror-side-item on" />
                    <span className="mirror-side-item" />
                    <span className="mirror-side-item" />
                    <span className="mirror-side-item short" />
                  </div>
                  <div className="mirror-main">
                    <div className="mirror-heading" />
                    <div className="mirror-card">
                      <span className="mirror-swatch" />
                      <div className="mirror-lines"><i /><i /></div>
                      <span className="mirror-btn" />
                    </div>
                    <div className="mirror-card">
                      <span className="mirror-swatch alt" />
                      <div className="mirror-lines"><i /><i /></div>
                      <span className="mirror-btn ghost" />
                    </div>
                    <div className="mirror-card dim">
                      <span className="mirror-swatch third" />
                      <div className="mirror-lines"><i /><i /></div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="mirror-swatches" aria-hidden="true">
                {['mauve', 'blue', 'sapphire', 'teal', 'green', 'yellow', 'peach', 'pink', 'red'].map((token) => (
                  <span key={token} style={{ background: `var(--${token})` }} title={token} />
                ))}
              </div>
              <div className="mirror-meta">
                <span>{previewing ? paletteLabel : theme.sourceLabel}</span>
                <span>{theme.fontFamily}</span>
                <span>{theme.borderRadius}px radius</span>
              </div>
            </div>
          </section>

          {meta && (
            <section className="stat-grid" aria-label="System at a glance">
              <button type="button" className="stat-tile" onClick={() => onNavigate('installed', { filter: 'all' })}>
                <span className="stat-icon" style={{ '--glyph': 'var(--mauve)' } as CSSProperties}><Icon name="package" size={18} /></span>
                <span className="stat-text"><strong>{formatCount(meta.counts.installed)}</strong><span>Installed</span></span>
                <small>{meta.counts.explicit} explicit</small>
                <Icon name="arrow-right" size={14} />
              </button>
              <button type="button" className="stat-tile" onClick={() => onNavigate('upgrades')}>
                <span className="stat-icon" style={{ '--glyph': 'var(--green)' } as CSSProperties}><Icon name="arrow-up-circle" size={18} /></span>
                <span className="stat-text"><strong>{formatCount(meta.counts.upgradable)}</strong><span>Upgrades</span></span>
                <small>{meta.counts.upgradable > 0 ? 'ready to queue' : 'system up to date'}</small>
                <Icon name="arrow-right" size={14} />
              </button>
              <button type="button" className="stat-tile" onClick={() => onNavigate('installed', { filter: 'foreign' })}>
                <span className="stat-icon" style={{ '--glyph': 'var(--blue)' } as CSSProperties}><Icon name="sparkles" size={18} /></span>
                <span className="stat-text"><strong>{formatCount(meta.counts.foreign)}</strong><span>From AUR</span></span>
                <small>foreign packages</small>
                <Icon name="arrow-right" size={14} />
              </button>
              <button type="button" className="stat-tile" onClick={() => onNavigate('installed', { filter: 'orphans' })}>
                <span className="stat-icon" style={{ '--glyph': 'var(--peach)' } as CSSProperties}><Icon name="layers" size={18} /></span>
                <span className="stat-text"><strong>{formatCount(meta.counts.orphans)}</strong><span>Orphans</span></span>
                <small>review for cleanup</small>
                <Icon name="arrow-right" size={14} />
              </button>
            </section>
          )}

          {recent.length > 0 && (
            <div className="recent-row">
              <span className="recent-label"><Icon name="clock" size={13} /> Recent searches</span>
              {recent.map((term) => (
                <button key={term} type="button" className="chip" onClick={() => runRecent(term)}>{term}</button>
              ))}
            </div>
          )}

          <section className="stacks-section">
            <div className="section-head">
              <div>
                <h2>Stacks</h2>
                <p>Curated sets that fit how you use your desktop. Every package is checked against your live catalog.</p>
              </div>
              <span className="head-chip"><Icon name="gift" size={13} /> {stacks.length} collections</span>
            </div>

            {stacksLoading && stacks.length === 0 ? (
              <div className="stack-grid">
                {Array.from({ length: 4 }).map((_, index) => <div key={index} className="stack-card skeleton-card" />)}
              </div>
            ) : (
              <div className="stack-grid">
                {featureStack && (
                  <article
                    className="stack-card featured"
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenStack(featureStack.id)}
                    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpenStack(featureStack.id); } }}
                    style={{ '--stack-accent': `var(--${featuredAccent})` } as CSSProperties}
                  >
                    <div className="stack-featured-top">
                      <div className="stack-head">
                        <span className="stack-icon big" style={{ '--glyph': `var(--${featuredAccent})` } as CSSProperties}>
                          <Icon name={STACK_ICON_MAP[featureStack.icon] || 'serpent'} size={24} />
                        </span>
                        <div>
                          <span className="stack-kicker">Featured stack</span>
                          <h3>{featureStack.name}</h3>
                          <p>{featureStack.tagline}</p>
                        </div>
                      </div>
                      <div
                        className="stack-ring"
                        style={{ background: `conic-gradient(var(--${featuredAccent}) ${featurePct * 3.6}deg, color-mix(in srgb, var(--surface2) 55%, transparent) 0deg)` }}
                        aria-label={`${featurePct}% installed`}
                      >
                        <span><strong>{featurePct}%</strong><small>installed</small></span>
                      </div>
                    </div>
                    <div className="chip-wrap stack-chips featured-chips">
                      {featureStack.packages.map((pkg) => (
                        <button
                          key={pkg.name}
                          type="button"
                          className={`chip mini ${pkg.installed ? 'is-on' : ''}`}
                          onClick={(event) => { event.stopPropagation(); onOpenSearch(pkg.name); }}
                          title={pkg.description || pkg.name}
                        >
                          {pkg.installed && <Icon name="check" size={10} strokeWidth={2.4} />}
                          {pkg.name}
                        </button>
                      ))}
                    </div>
                    <div className="stack-foot">
                      <span><strong>{featureStack.installedCount}</strong> of {featureStack.total} installed{featureStack.installedCount === featureStack.total ? ' · complete' : ` · ${featureStack.total - featureStack.installedCount} missing`}</span>
                      <span className="stack-open">View stack <Icon name="arrow-right" size={14} /></span>
                    </div>
                  </article>
                )}

                {otherStacks.map((stack) => {
                  const pct = stack.total > 0 ? Math.round((stack.installedCount / stack.total) * 100) : 0;
                  return (
                    <article
                      key={stack.id}
                      className="stack-card"
                      role="button"
                      tabIndex={0}
                      onClick={() => onOpenStack(stack.id)}
                      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpenStack(stack.id); } }}
                      style={{ '--stack-accent': `var(--${stack.accent})` } as CSSProperties}
                    >
                      <div className="stack-head">
                        <span className="stack-icon" style={{ '--glyph': `var(--${stack.accent})` } as CSSProperties}>
                          <Icon name={STACK_ICON_MAP[stack.icon] || 'package'} size={19} />
                        </span>
                        <div>
                          <h3>{stack.name}</h3>
                          <p>{stack.tagline}</p>
                        </div>
                      </div>
                      <div className="stack-progress-row">
                        <span>{stack.installedCount} of {stack.total} installed</span>
                        <span className="mono">{pct}%</span>
                      </div>
                      <div className="progress" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
                      <div className="chip-wrap stack-chips">
                        {stack.packages.slice(0, 5).map((pkg) => (
                          <button
                            key={pkg.name}
                            type="button"
                            className={`chip mini ${pkg.installed ? 'is-on' : ''}`}
                            onClick={(event) => { event.stopPropagation(); onOpenSearch(pkg.name); }}
                            title={pkg.description || pkg.name}
                          >
                            {pkg.installed && <Icon name="check" size={10} strokeWidth={2.4} />}
                            {pkg.name}
                          </button>
                        ))}
                        {stack.packages.length > 5 && <span className="chip mini more">+{stack.packages.length - 5}</span>}
                      </div>
                      <div className="stack-foot">
                        <span>{stack.installedCount === stack.total && stack.total > 0 ? 'Complete' : `${stack.total - stack.installedCount} missing`}</span>
                        <span className="stack-open">View stack <Icon name="arrow-right" size={13} /></span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="home-footer-card">
            <div className="home-footer-icon"><Icon name="sliders" size={18} /></div>
            <div>
              <strong>New to the search syntax?</strong>
              <p>Mix tokens like <code>repo:extra</code>, <code>installed:true</code>, <code>aur:</code> and <code>-debug</code> with any words. Press <kbd className="kbd">?</kbd> for all shortcuts.</p>
            </div>
            <button type="button" className="btn ghost small" onClick={() => onNavigate('system')}>
              <Icon name="cpu" size={14} /> System info
            </button>
          </section>
        </div>
      )}

      {showResults && (
        <section className="results-section">
          <div className="results-head">
            <div className="results-title-wrap">
              {activeStack && (
                <button type="button" className="back-btn" onClick={clearSearch} title="Back to Explore">
                  <Icon name="arrow-right" size={14} className="flip-x" />
                </button>
              )}
              <div>
                <h2 className="results-title">
                  {activeStack && stackMeta
                    ? stackMeta.name
                    : trimmedQuery
                      ? <>Results for <span className="results-query">“{trimmedQuery}”</span></>
                      : 'Browse packages'}
                </h2>
                <p className="results-sub">
                  {activeStack && stackMeta ? (
                    <>
                      {stackMeta.tagline} · <strong>{stackMeta.installedCount}</strong> of {stackMeta.total} installed
                    </>
                  ) : (
                    <>
                      {loading && results.length === 0
                        ? 'Searching repositories…'
                        : `${formatCount(total)} ${pluralize(total, 'match', 'matches')} · ${formatCount(counts.official)} official · ${formatCount(counts.aur)} AUR${tookMs ? ` · ${tookMs} ms` : ''}`}
                    </>
                  )}
                </p>
              </div>
            </div>
            <div className="results-actions">
              {activeStack && stackMeta && missingInStack.length > 0 && (
                <button type="button" className="btn primary small" onClick={() => onQueueInstallMany(missingInStack, stackMeta.name)}>
                  <Icon name="plus" size={14} /> Queue missing ({missingInStack.length})
                </button>
              )}
              {!activeStack && (trimmedQuery || hasActiveFilters) && (
                <button type="button" className="btn ghost small" onClick={clearSearch}>
                  <Icon name="x" size={14} /> Clear
                </button>
              )}
              {activeStack && (
                <button type="button" className="btn ghost small" onClick={clearSearch}>
                  <Icon name="compass" size={14} /> Explore all
                </button>
              )}
            </div>
          </div>

          {activeStack && stackMeta && stackMeta.total > 0 && (
            <div className="stack-progress-bar">
              <div className="progress"><span style={{ width: `${Math.round((stackMeta.installedCount / stackMeta.total) * 100)}%` }} /></div>
              <span>{Math.round((stackMeta.installedCount / stackMeta.total) * 100)}% of the stack is installed</span>
            </div>
          )}

          {!activeStack && (
            <div className="result-status-line">
              {loading && results.length > 0 && (
                <span className="search-status"><Icon name="loader" size={13} className="spin" /> Updating results…</span>
              )}
              {!loading && scope !== 'official' && scope !== 'installed' && trimmedQuery.length >= 2 && aur.queried && aur.error && (
                <span className="search-status warn">
                  <Icon name="alert" size={13} /> AUR unavailable: {aur.error}
                  <button type="button" className="inline-link" onClick={() => setReloadNonce((value) => value + 1)}>Retry</button>
                </span>
              )}
              {!loading && scope !== 'official' && scope !== 'installed' && trimmedQuery.length >= 2 && aur.queried && !aur.error && (
                <span className="search-status ok">
                  <Icon name="check" size={13} /> AUR through yay · {aur.count} {pluralize(aur.count, 'result')}
                </span>
              )}
              {!loading && trimmedQuery.length === 1 && scope !== 'official' && scope !== 'installed' && (
                <span className="search-status">Type one more character to search the AUR.</span>
              )}
              {!loading && counts.installed > 0 && (
                <span className="search-status subtle"><Icon name="check" size={13} /> {counts.installed} already installed</span>
              )}
            </div>
          )}

          {error && (
            <div className="inline-alert error">
              <Icon name="alert" size={16} />
              <span>{error}</span>
              <button type="button" className="inline-link" onClick={() => setReloadNonce((value) => value + 1)}>Try again</button>
            </div>
          )}

          {loading && results.length === 0 && !error && <SkeletonRows />}

          {!loading && !error && results.length === 0 && (
            <div className="empty-card">
              <div className="empty-icon"><Icon name="search" size={26} /></div>
              <h3>No packages matched</h3>
              <p>
                {trimmedQuery
                  ? <>Nothing in {scope === 'installed' ? 'the installed set' : scope === 'aur' ? 'the AUR' : 'the repositories'} matched “{trimmedQuery}” with these filters.</>
                  : 'No packages match the active filters.'}
              </p>
              <div className="empty-actions">
                {(trimmedQuery || hasActiveFilters) && (
                  <button type="button" className="btn primary" onClick={clearSearch}>
                    <Icon name="x" size={15} /> Clear search and filters
                  </button>
                )}
                {scope === 'official' && trimmedQuery && (
                  <button type="button" className="btn ghost" onClick={() => { setScope('all'); setResults([]); }}>
                    <Icon name="sparkles" size={15} /> Also search AUR
                  </button>
                )}
                <button type="button" className="btn ghost" onClick={() => onToast('Try a shorter word, or use repo: to widen the search.')}>
                  <Icon name="help" size={15} /> Search tips
                </button>
              </div>
            </div>
          )}

          {results.length > 0 && (
            <div className={`pkg-list ${loading ? 'is-loading' : ''}`} ref={listRef} role="listbox" aria-label="Packages">
              {results.map((item, index) => {
                const selected = index === selectedIndex;
                const queued = queuedInstall(item.name);
                const fallbackDesc = item.description
                  || (item.source === 'aur' ? 'AUR package · description loads with details' : `Official package from the ${item.repo} repository`);
                return (
                  <div
                    key={`${item.source}:${item.name}`}
                    data-index={index}
                    role="option"
                    aria-selected={selected}
                    className={`pkg-row ${selected ? 'selected' : ''} ${item.installed ? 'installed' : ''}`}
                    onClick={() => onOpenDetail(item.name, item.source)}
                  >
                    <PackageGlyph name={item.name} description={item.description} />
                    <div className="pkg-main">
                      <div className="pkg-title-line">
                        <span className="pkg-name"><Highlight text={item.name} terms={terms} /></span>
                        <span className={`badge repo-badge ${item.source === 'aur' ? 'aur' : ''}`}>{item.source === 'aur' ? 'AUR' : item.repo}</span>
                        {item.installed && <span className="badge installed"><Icon name="check" size={11} strokeWidth={2.2} /> Installed</span>}
                        {item.upgradable && <span className="badge upgradable"><Icon name="arrow-up" size={11} /> {item.upgradeVersion}</span>}
                        {item.orphan && <span className="badge warn">Orphan</span>}
                        {item.outOfDate && <span className="badge danger">Out of date</span>}
                      </div>
                      <div className="pkg-desc"><Highlight text={fallbackDesc} terms={terms} /></div>
                    </div>
                    <div className="pkg-side">
                      <span className="pkg-version mono">{item.version}</span>
                      <span className="pkg-meta">
                        {item.source === 'aur'
                          ? `${item.votes} votes · ${item.popularity.toFixed(2)} pop`
                          : item.installed && item.installedSize
                            ? item.installedSize
                            : `official · ${item.repo}`}
                      </span>
                    </div>
                    <div className="pkg-actions">
                      {item.installed ? (
                        <button
                          type="button"
                          className="icon-btn subtle"
                          title="View details"
                          aria-label={`View details for ${item.name}`}
                          onClick={(event) => { event.stopPropagation(); onOpenDetail(item.name, item.source); }}
                        >
                          <Icon name="chevron-right" size={16} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`btn small ${queued ? 'queued' : ''}`}
                          disabled={queued}
                          onClick={(event) => { event.stopPropagation(); onQueueInstall(item); }}
                          title={queued ? 'Already in the install queue' : `Add ${item.name} to the install queue`}
                        >
                          <Icon name={queued ? 'check' : 'plus'} size={14} />
                          {queued ? 'Queued' : 'Add'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {results.length > 0 && !activeStack && (
            <div className="load-more-row">
              {results.length < total ? (
                <button type="button" className="btn ghost" onClick={() => setLimit((value) => value + LIMIT_STEP)} disabled={loading}>
                  <Icon name={loading ? 'loader' : 'chevron-down'} size={15} className={loading ? 'spin' : undefined} />
                  {loading ? 'Loading…' : `Show more · ${formatCount(total - results.length)} remaining`}
                </button>
              ) : (
                <span className="all-shown">All {formatCount(total)} {pluralize(total, 'result')} shown</span>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
