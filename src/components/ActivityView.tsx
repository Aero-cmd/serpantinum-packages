import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { apiGet } from '../api';
import { dayLabel, formatCount, formatDate, formatRelative, formatTimeOfDay, pluralize } from '../format';
import type { ActivityEvent, ActivityResponse } from '../types';
import { Icon, type IconName } from './Icon';

type ActivityViewProps = {
  refreshTick: number;
  onOpenSearch: (query: string) => void;
};

type ActionKey = 'all' | 'installed' | 'upgraded' | 'removed' | 'reinstalled';

const ACTION_META: Record<ActivityEvent['action'], { label: string; icon: IconName; accent: string }> = {
  installed: { label: 'Installed', icon: 'plus', accent: 'green' },
  upgraded: { label: 'Upgraded', icon: 'arrow-up', accent: 'blue' },
  removed: { label: 'Removed', icon: 'minus', accent: 'red' },
  reinstalled: { label: 'Reinstalled', icon: 'refresh', accent: 'peach' },
};

const FILTERS: { key: ActionKey; label: string; accent: string }[] = [
  { key: 'all', label: 'All events', accent: 'mauve' },
  { key: 'installed', label: 'Installed', accent: 'green' },
  { key: 'upgraded', label: 'Upgraded', accent: 'blue' },
  { key: 'removed', label: 'Removed', accent: 'red' },
  { key: 'reinstalled', label: 'Reinstalled', accent: 'peach' },
];

export function ActivityView({ refreshTick, onOpenSearch }: ActivityViewProps) {
  const [data, setData] = useState<ActivityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [filter, setFilter] = useState<ActionKey>('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [limit, setLimit] = useState(120);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiGet<ActivityResponse>('/api/activity', controller.signal)
      .then((result) => {
        setData(result);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setError((err as Error).message);
        setLoading(false);
      });
    return () => controller.abort();
  }, [refreshTick, reloadNonce]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 160);
    return () => window.clearTimeout(timer);
  }, [query]);

  const filtered = useMemo(() => {
    const events = data?.events || [];
    const q = debouncedQuery.trim().toLowerCase();
    return events.filter((event) => {
      if (filter !== 'all' && event.action !== filter) return false;
      if (q && !event.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, filter, debouncedQuery]);

  const visible = filtered.slice(0, limit);
  const groups = useMemo(() => {
    const map = new Map<string, ActivityEvent[]>();
    for (const event of visible) {
      const list = map.get(event.date);
      if (list) list.push(event);
      else map.set(event.date, [event]);
    }
    return [...map.entries()].map(([date, events]) => ({ date, events }));
  }, [visible]);

  const counts = data?.counts || {};
  const filterCount = (key: ActionKey) => (key === 'all' ? (data?.totalEvents ?? 0) : (counts[key] ?? 0));
  const selectedFilter = FILTERS.find((entry) => entry.key === filter) || FILTERS[0];

  return (
    <div className="view activity-view">
      <div className="view-head">
        <div>
          <h1 className="view-title">Activity</h1>
          <p className="view-sub">
            Package history from <code>{data?.meta.path || '/var/log/pacman.log'}</code>
            {data?.meta.mtime ? ` · last written ${formatRelative(data.meta.mtime)}` : ''}
          </p>
        </div>
        <div className="view-head-side">
          <button type="button" className="btn ghost small" onClick={() => setReloadNonce((value) => value + 1)} disabled={loading}>
            <Icon name={loading ? 'loader' : 'refresh'} size={14} className={loading ? 'spin' : undefined} /> Refresh log
          </button>
        </div>
      </div>

      {error && (
        <div className="inline-alert error">
          <Icon name="alert" size={16} />
          <span>Could not read the package log: {error}</span>
          <button type="button" className="inline-link" onClick={() => setReloadNonce((value) => value + 1)}>Try again</button>
        </div>
      )}

      <section className="installed-tiles activity-tiles" aria-label="Activity filters">
        {FILTERS.map((entry) => (
          <button
            key={entry.key}
            type="button"
            className={`installed-tile ${filter === entry.key ? 'active' : ''}`}
            onClick={() => { setFilter(entry.key); setLimit(120); }}
            style={{ '--glyph': `var(--${entry.accent})` } as CSSProperties}
          >
            <span className="installed-tile-icon">
              <Icon name={entry.key === 'all' ? 'activity' : ACTION_META[entry.key].icon} size={17} />
            </span>
            <span className="installed-tile-text">
              <strong>{formatCount(filterCount(entry.key))}</strong>
              <span>{entry.label}</span>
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
            onChange={(event) => { setQuery(event.target.value); setLimit(120); }}
            placeholder="Filter events by package name…"
            spellCheck={false}
            autoComplete="off"
            aria-label="Filter activity by package name"
          />
          {query && (
            <button type="button" className="icon-btn tiny" onClick={() => setQuery('')} aria-label="Clear activity search">
              <Icon name="x" size={13} />
            </button>
          )}
        </div>
        <div className="toolbar-right">
          <span className="activity-count">
            {formatCount(filtered.length)} {pluralize(filtered.length, 'event')} · showing {formatCount(Math.min(limit, filtered.length))}
          </span>
          {(filter !== 'all' || query) && (
            <button type="button" className="text-btn" onClick={() => { setFilter('all'); setQuery(''); }}>
              Reset
            </button>
          )}
          <button type="button" className="icon-btn bordered" onClick={() => setReloadNonce((value) => value + 1)} title="Refresh log" aria-label="Refresh log">
            <Icon name={loading ? 'loader' : 'refresh'} size={15} className={loading ? 'spin' : undefined} />
          </button>
        </div>
      </section>

      {loading && !data && (
        <div className="timeline">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="timeline-row skeleton-row">
              <div className="skeleton skeleton-glyph" />
              <div className="skeleton skeleton-line" />
            </div>
          ))}
        </div>
      )}

      {data && visible.length === 0 && (
        <div className="empty-card">
          <div className="empty-icon"><Icon name="history" size={26} /></div>
          <h3>No events found</h3>
          <p>
            {query.trim() || filter !== 'all'
              ? `No ${filter === 'all' ? '' : `${selectedFilter.label.toLowerCase()} `}events match the current filter.`
              : 'pacman.log has no install, upgrade or removal records yet.'}
          </p>
          {(filter !== 'all' || query) && (
            <div className="empty-actions">
              <button type="button" className="btn primary" onClick={() => { setFilter('all'); setQuery(''); }}>
                <Icon name="x" size={15} /> Show all events
              </button>
            </div>
          )}
        </div>
      )}

      {groups.length > 0 && (
        <div className="timeline">
          {groups.map((group) => (
            <section key={group.date} className="timeline-group">
              <header className="timeline-day">
                <span className="timeline-day-label">{dayLabel(group.date)}</span>
                <span className="timeline-day-date">{formatDate(new Date(`${group.date}T12:00:00`).getTime())}</span>
                <span className="timeline-day-line" />
                <span className="timeline-day-count">{group.events.length} {pluralize(group.events.length, 'event')}</span>
              </header>
              <div className="timeline-card">
                {group.events.map((event) => {
                  const meta = ACTION_META[event.action];
                  return (
                    <div key={event.id} className="timeline-row">
                      <span className="timeline-time mono">{event.time.slice(0, 8)}</span>
                      <span className="timeline-icon" style={{ '--glyph': `var(--${meta.accent})` } as CSSProperties}>
                        <Icon name={meta.icon} size={14} strokeWidth={2} />
                      </span>
                      <div className="timeline-main">
                        <button type="button" className="timeline-name" onClick={() => onOpenSearch(event.name)} title={`Search ${event.name}`}>
                          {event.name}
                        </button>
                        <span className="timeline-version mono">
                          {event.action === 'upgraded' && event.oldVersion
                            ? <>{event.oldVersion} <Icon name="arrow-right" size={11} /> {event.newVersion}</>
                            : event.newVersion}
                        </span>
                      </div>
                      <span className={`timeline-action accent-${meta.accent}`}>{meta.label}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          {visible.length < filtered.length && (
            <div className="load-more-row">
              <button type="button" className="btn ghost" onClick={() => setLimit((value) => value + 120)}>
                <Icon name="chevron-down" size={15} /> Show older events · {formatCount(filtered.length - visible.length)} remaining
              </button>
            </div>
          )}
          {visible.length >= filtered.length && (data?.totalEvents ?? 0) > 0 && (
            <div className="load-more-row">
              <span className="all-shown">End of the visible log · {formatCount(filtered.length)} {pluralize(filtered.length, 'event')}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
