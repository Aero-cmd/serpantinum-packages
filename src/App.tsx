import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { apiGet, startJob } from './api';
import { ActivityView } from './components/ActivityView';
import { DetailPanel } from './components/DetailPanel';
import { ExploreView, type ExploreFilters, type ExploreRequest } from './components/ExploreView';
import { Icon } from './components/Icon';
import { InstalledView, type InstalledRequest } from './components/InstalledView';
import { JobModal, ShortcutsModal, Toasts, type JobModalState } from './components/Modals';
import { QueueView } from './components/QueueView';
import { Sidebar } from './components/Sidebar';
import { SystemView } from './components/SystemView';
import { ThemeMenu } from './components/ThemeMenu';
import { TopBar } from './components/TopBar';
import { UpgradesView } from './components/UpgradesView';
import { applyTheme, DEFAULT_THEME, loadAppearance, resolvePalette, saveAppearance, type Appearance } from './theme';
import type {
  InstalledFilter, Meta, QueueItem, Scope, StackInfo, ThemeData, ToastItem, View,
} from './types';

const QUEUE_KEY = 'pkg.queue.v1';

type QueueAddPackage = {
  name: string;
  source: string;
  version?: string;
  description?: string;
  repo?: string;
  foreign?: boolean;
};

function loadQueue(): QueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is QueueItem => (
      item && typeof item.key === 'string' && typeof item.name === 'string'
      && ['install', 'remove', 'upgrade', 'upgrade-all'].includes(item.action)
      && ['official', 'aur', 'yay'].includes(item.source)
    ));
  } catch {
    return [];
  }
}

function saveQueue(queue: QueueItem[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch { /* ignore */ }
}

const SNOW = Array.from({ length: 18 }, (_, index) => ({
  left: `${(index * 37 + 9) % 100}%`,
  delay: `${(index % 7) * 0.85}s`,
  duration: `${10 + (index % 5) * 2.6}s`,
  size: `${2 + (index % 3) * 1.4}px`,
  opacity: 0.32 + (index % 4) * 0.15,
}));

export default function App() {
  const [view, setView] = useState<View>('explore');
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [stacks, setStacks] = useState<StackInfo[]>([]);
  const [stacksLoading, setStacksLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);

  const [theme, setTheme] = useState<ThemeData>(DEFAULT_THEME);
  const [live, setLive] = useState(false);
  const [appearance, setAppearanceState] = useState<Appearance>(() => loadAppearance());
  const palette = useMemo(() => resolvePalette(theme, appearance), [theme, appearance]);

  const [exploreRequest, setExploreRequest] = useState<ExploreRequest>({ q: '', scope: 'all', stack: null, nonce: 0 });
  const [installedRequest, setInstalledRequest] = useState<InstalledRequest>({ filter: undefined, nonce: 0 });
  const [selected, setSelected] = useState<{ name: string; source?: 'official' | 'aur' } | null>(null);

  const [queue, setQueue] = useState<QueueItem[]>(() => loadQueue());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(0);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [jobModal, setJobModal] = useState<JobModalState | null>(null);

  /* ----------------------------- Theme sync ----------------------------- */

  useEffect(() => {
    let cancelled = false;
    apiGet<ThemeData>('/api/theme')
      .then((data) => {
        if (cancelled) return;
        setTheme(data);
        setLive(true);
      })
      .catch(() => { /* stream may still connect */ });

    const source = new EventSource('/api/theme/stream');
    const onTheme = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as ThemeData;
        if (cancelled) return;
        setTheme(data);
        setLive(true);
      } catch { /* ignore malformed event */ }
    };
    source.addEventListener('theme', onTheme as EventListener);
    source.onopen = () => { if (!cancelled) setLive(true); };
    source.onerror = () => { if (!cancelled) setLive(false); };
    return () => {
      cancelled = true;
      source.removeEventListener('theme', onTheme as EventListener);
      source.close();
    };
  }, []);

  useEffect(() => {
    applyTheme(theme, appearance);
  }, [theme, appearance]);

  useEffect(() => {
    if (theme.generatedAt === 0) return;
    if (appearance.mode === 'preset' && appearance.preset && !theme.presets.some((preset) => preset.name === appearance.preset)) {
      setAppearanceState({ mode: 'shell' });
      saveAppearance({ mode: 'shell' });
    }
    if (appearance.mode === 'matugen' && !theme.matugenAvailable) {
      setAppearanceState({ mode: 'shell' });
      saveAppearance({ mode: 'shell' });
    }
  }, [theme, appearance]);

  const updateAppearance = useCallback((next: Appearance) => {
    setAppearanceState(next);
    saveAppearance(next);
  }, []);

  /* ------------------------------ Meta/stacks --------------------------- */

  const refreshMetaAndStacks = useCallback(() => {
    setRefreshTick((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiGet<Meta>('/api/meta')
      .then((data) => {
        if (cancelled) return;
        setMeta(data);
        setMetaError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setMetaError((err as Error).message);
      });
    setStacksLoading(true);
    apiGet<{ stacks: StackInfo[] }>('/api/stacks')
      .then((data) => {
        if (cancelled) return;
        setStacks(data.stacks);
        setStacksLoading(false);
      })
      .catch(() => {
        if (!cancelled) setStacksLoading(false);
      });
    return () => { cancelled = true; };
  }, [refreshTick]);

  /* ------------------------------- Toasts ------------------------------- */

  const dismissToast = useCallback((id: number) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((message: string, actionLabel?: string, onAction?: () => void) => {
    const id = ++toastId.current;
    setToasts((previous) => [...previous.slice(-2), { id, message, actionLabel, onAction }]);
    window.setTimeout(() => {
      setToasts((previous) => previous.filter((toast) => toast.id !== id));
    }, 3800);
  }, []);

  /* ----------------------------- Navigation ----------------------------- */

  const focusSearch = useCallback(() => {
    setSelected(null);
    setThemeMenuOpen(false);
    setView('explore');
    window.setTimeout(() => window.dispatchEvent(new Event('packages:focus-search')), 40);
  }, []);

  const navigate = useCallback((next: View, opts?: { filter?: InstalledFilter }) => {
    setSelected(null);
    if (next === 'installed') {
      setInstalledRequest({ filter: opts?.filter, nonce: Date.now() });
    } else if (next === 'explore') {
      setExploreRequest({ q: '', scope: 'all', stack: null, filters: undefined, nonce: Date.now() });
    }
    setView(next);
  }, []);

  const openSearch = useCallback((q: string, opts?: { scope?: Scope; filters?: ExploreFilters }) => {
    setSelected(null);
    setView('explore');
    setExploreRequest({
      q,
      scope: opts?.scope ?? 'all',
      stack: null,
      filters: opts?.filters,
      nonce: Date.now(),
    });
  }, []);

  const openStackView = useCallback((id: string) => {
    setSelected(null);
    setView('explore');
    setExploreRequest({ q: '', scope: 'all', stack: id, filters: undefined, nonce: Date.now() });
  }, []);

  const openInstalled = useCallback((filter?: InstalledFilter) => {
    setSelected(null);
    setView('installed');
    setInstalledRequest({ filter, nonce: Date.now() });
  }, []);

  const openDetail = useCallback((name: string, source?: 'official' | 'aur') => {
    setSelected({ name, source });
  }, []);

  /* -------------------------------- Queue ------------------------------- */

  useEffect(() => {
    saveQueue(queue);
  }, [queue]);

  const viewQueue = useCallback(() => setView('queue'), []);

  const queueInstall = useCallback((pkg: QueueAddPackage) => {
    const key = `install:${pkg.name}`;
    if (queue.some((item) => item.key === key)) {
      showToast(`${pkg.name} is already in the queue`, 'View queue', viewQueue);
      return;
    }
    setQueue((previous) => {
      if (previous.some((item) => item.key === key)) return previous;
      const cleaned = previous.filter((item) => !(item.action === 'remove' && item.name === pkg.name));
      return [...cleaned, {
        key,
        action: 'install',
        name: pkg.name,
        source: pkg.source === 'aur' ? 'aur' : 'official',
        version: pkg.version,
        description: pkg.description,
        repo: pkg.repo,
      }];
    });
    showToast(`${pkg.name} added to the install queue`, 'View queue', viewQueue);
  }, [queue, showToast, viewQueue]);

  const queueInstallMany = useCallback((packages: QueueAddPackage[], label: string) => {
    const fresh = packages.filter((pkg) => !queue.some((item) => item.key === `install:${pkg.name}`));
    if (fresh.length === 0) {
      showToast(`Every missing package in ${label} is already queued`, 'View queue', viewQueue);
      return;
    }
    setQueue((previous) => {
      let next = [...previous];
      for (const pkg of fresh) {
        const key = `install:${pkg.name}`;
        if (next.some((item) => item.key === key)) continue;
        next = next.filter((item) => !(item.action === 'remove' && item.name === pkg.name));
        next.push({
          key,
          action: 'install',
          name: pkg.name,
          source: pkg.source === 'aur' ? 'aur' : 'official',
          version: pkg.version,
          description: pkg.description,
          repo: pkg.repo,
        });
      }
      return next;
    });
    showToast(`${fresh.length} ${fresh.length === 1 ? 'package' : 'packages'} from ${label} queued`, 'View queue', viewQueue);
  }, [queue, showToast, viewQueue]);

  const queueRemove = useCallback((pkg: QueueAddPackage) => {
    const key = `remove:${pkg.name}`;
    if (queue.some((item) => item.key === key)) {
      showToast(`${pkg.name} is already queued for removal`, 'View queue', viewQueue);
      return;
    }
    setQueue((previous) => {
      if (previous.some((item) => item.key === key)) return previous;
      const cleaned = previous.filter((item) => !((item.action === 'install' || item.action === 'upgrade') && item.name === pkg.name));
      return [...cleaned, {
        key,
        action: 'remove',
        name: pkg.name,
        source: 'official',
        version: pkg.version,
        description: pkg.description,
        repo: pkg.repo,
      }];
    });
    showToast(`${pkg.name} queued for removal`, 'View queue', viewQueue);
  }, [queue, showToast, viewQueue]);

  const queueUpgrade = useCallback((pkg: QueueAddPackage) => {
    if (queue.some((item) => item.key === 'upgrade-all:system')) {
      showToast('A full upgrade is already in the queue', 'View queue', viewQueue);
      return;
    }
    const key = `upgrade:${pkg.name}`;
    if (queue.some((item) => item.key === key)) {
      showToast(`${pkg.name} is already queued for upgrade`, 'View queue', viewQueue);
      return;
    }
    setQueue((previous) => {
      if (previous.some((item) => item.key === key || item.key === 'upgrade-all:system')) return previous;
      const cleaned = previous.filter((item) => !(item.action === 'install' && item.name === pkg.name));
      return [...cleaned, {
        key,
        action: 'upgrade',
        name: pkg.name,
        source: pkg.source === 'aur' ? 'aur' : 'official',
        version: pkg.version,
        description: pkg.description,
        repo: pkg.repo,
      }];
    });
    showToast(`${pkg.name} queued for upgrade`, 'View queue', viewQueue);
  }, [queue, showToast, viewQueue]);

  const queueUpgradeAll = useCallback(() => {
    if (queue.some((item) => item.key === 'upgrade-all:system')) {
      showToast('A full upgrade is already in the queue', 'View queue', viewQueue);
      return;
    }
    setQueue((previous) => {
      const cleaned = previous.filter((item) => item.action !== 'upgrade' && item.action !== 'upgrade-all');
      return [...cleaned, {
        key: 'upgrade-all:system',
        action: 'upgrade-all',
        name: 'system',
        source: 'yay',
        description: 'All available upgrades',
      }];
    });
    showToast('Full upgrade queued — review it in the Queue', 'View queue', viewQueue);
  }, [queue, showToast, viewQueue]);

  const removeFromQueue = useCallback((key: string) => {
    setQueue((previous) => previous.filter((item) => item.key !== key));
  }, []);

  const clearQueue = useCallback(() => {
    setQueue((previous) => {
      if (previous.length > 0) showToast('Queue cleared');
      return [];
    });
  }, [showToast]);

  const runQueue = useCallback(async () => {
    if (queue.length === 0) return;
    const items = queue.map((item) => ({ action: item.action, name: item.name, source: item.source }));
    try {
      const { status, data } = await startJob(items);
      setJobModal({
        jobId: data.jobId,
        needsAuth: Boolean(data.needsAuth) || status === 412,
        commands: data.commands,
        command: data.command,
        title: 'Running transaction',
      });
    } catch (err) {
      showToast((err as Error).message || 'Could not start the transaction');
    }
  }, [queue, showToast]);

  const handleJobFinished = useCallback((success: boolean) => {
    setJobModal(null);
    if (success) setQueue([]);
    refreshMetaAndStacks();
    showToast(success ? 'Transaction finished. Package lists refreshed.' : 'Transaction failed. The queue was kept for review.');
  }, [refreshMetaAndStacks, showToast]);

  const handleHandoffRefresh = useCallback(() => {
    setJobModal(null);
    setQueue([]);
    refreshMetaAndStacks();
    showToast('Package lists refreshed.');
  }, [refreshMetaAndStacks, showToast]);

  /* ---------------------------- Global keys ----------------------------- */

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (jobModal || shortcutsOpen) return;
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target && (
        target.tagName === 'INPUT' || target.tagName === 'TEXTAREA'
        || target.tagName === 'SELECT' || target.isContentEditable
      ));
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        focusSearch();
        return;
      }
      if (event.key === '/' && !typing) {
        event.preventDefault();
        focusSearch();
        return;
      }
      if (event.key === '?' && !typing) {
        event.preventDefault();
        setThemeMenuOpen(false);
        setShortcutsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusSearch, jobModal, shortcutsOpen]);

  const handleSystemNavigate = useCallback((target: 'installed' | 'explore' | 'activity', filter?: 'orphans' | 'foreign') => {
    if (target === 'installed') {
      openInstalled(filter || 'all');
    } else {
      navigate(target);
    }
  }, [navigate, openInstalled]);

  const terminalName = meta?.tools.terminal.preferred || (meta?.tools.terminal.kitty ? 'kitty' : undefined);

  return (
    <div className="app">
      <div className="app-backdrop" aria-hidden="true">
        {theme.wallpaperUrl ? (
          <div className="wallpaper" style={{ backgroundImage: `url("${theme.wallpaperUrl}")` }} />
        ) : (
          <div className="wallpaper fallback" />
        )}
        <div className="backdrop-tint" />
        {theme.christmasDecorations && (
          <div className="snow-layer">
            {SNOW.map((flake, index) => (
              <span
                key={index}
                style={{
                  left: flake.left,
                  width: flake.size,
                  height: flake.size,
                  opacity: flake.opacity,
                  animationDelay: flake.delay,
                  animationDuration: flake.duration,
                } as CSSProperties}
              />
            ))}
          </div>
        )}
      </div>

      <TopBar
        theme={theme}
        palette={palette}
        live={live}
        appearance={appearance}
        meta={meta}
        themeMenuOpen={themeMenuOpen}
        onToggleThemeMenu={() => setThemeMenuOpen((open) => !open)}
        onFocusSearch={focusSearch}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {metaError && !meta && (
        <div className="inline-alert error app-alert">
          <Icon name="alert" size={16} />
          <span>{metaError}</span>
          <button type="button" className="inline-link" onClick={refreshMetaAndStacks}>Retry</button>
        </div>
      )}

      <div className="shell">
        <Sidebar
          view={view}
          meta={meta}
          theme={theme}
          palette={palette}
          live={live}
          queueCount={queue.length}
          stacks={stacks}
          onNavigate={navigate}
          onFocusSearch={focusSearch}
          onOpenStack={openStackView}
        />

        <main className="main" id="main-content">
          {view === 'explore' && (
            <ExploreView
              request={exploreRequest}
              meta={meta}
              stacks={stacks}
              stacksLoading={stacksLoading}
              theme={theme}
              paletteLabel={palette.label}
              previewing={palette.preview}
              queue={queue}
              refreshTick={refreshTick}
              onQueueInstall={queueInstall}
              onQueueInstallMany={queueInstallMany}
              onOpenDetail={openDetail}
              onOpenStack={openStackView}
              onOpenSearch={openSearch}
              onNavigate={navigate}
              onToast={showToast}
            />
          )}

          {view === 'installed' && (
            <InstalledView
              request={installedRequest}
              queue={queue}
              refreshTick={refreshTick}
              onOpenDetail={openDetail}
              onQueueRemove={queueRemove}
              onQueueUpgrade={queueUpgrade}
              onNavigate={(next) => navigate(next)}
              onToast={showToast}
            />
          )}

          {view === 'upgrades' && (
            <UpgradesView
              queue={queue}
              refreshTick={refreshTick}
              onQueueUpgrade={queueUpgrade}
              onQueueUpgradeAll={queueUpgradeAll}
              onOpenDetail={openDetail}
              onNavigateExplore={() => navigate('explore')}
              terminalName={terminalName}
            />
          )}

          {view === 'queue' && (
            <QueueView
              queue={queue}
              onRemove={removeFromQueue}
              onClear={clearQueue}
              onRun={runQueue}
              onOpenSearch={openSearch}
              onNavigateExplore={() => navigate('explore')}
              onToast={showToast}
              terminalName={terminalName}
            />
          )}

          {view === 'activity' && (
            <ActivityView
              refreshTick={refreshTick}
              onOpenSearch={openSearch}
            />
          )}

          {view === 'system' && (
            <SystemView
              meta={meta}
              theme={theme}
              live={live}
              palette={palette}
              previewing={palette.preview}
              appearance={appearance}
              stacks={stacks}
              refreshTick={refreshTick}
              onRefresh={refreshMetaAndStacks}
              onOpenThemeMenu={() => setThemeMenuOpen(true)}
              onOpenStack={openStackView}
              onNavigate={handleSystemNavigate}
            />
          )}
        </main>

        {selected && (
          <DetailPanel
            selected={selected}
            queue={queue}
            refreshTick={refreshTick}
            onClose={() => setSelected(null)}
            onQueueInstall={queueInstall}
            onQueueRemove={queueRemove}
            onQueueUpgrade={queueUpgrade}
            onOpenSearch={openSearch}
            onToast={showToast}
          />
        )}
      </div>

      {themeMenuOpen && (
        <ThemeMenu
          theme={theme}
          appearance={appearance}
          live={live}
          onChangeAppearance={updateAppearance}
          onClose={() => setThemeMenuOpen(false)}
        />
      )}

      {jobModal && (
        <JobModal
          state={jobModal}
          onClose={() => setJobModal(null)}
          onFinished={handleJobFinished}
          onRefreshAfterHandoff={handleHandoffRefresh}
          onToast={showToast}
          terminalName={terminalName}
        />
      )}

      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}

      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
