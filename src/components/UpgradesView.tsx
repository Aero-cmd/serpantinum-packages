import { useEffect, useState } from 'react';
import { apiGet } from '../api';
import { formatCount, formatRelative, formatTimeOfDay, pluralize } from '../format';
import type { QueueItem, UpgradesResponse } from '../types';
import { Icon } from './Icon';
import { PackageGlyph } from './PackageGlyph';

type UpgradesViewProps = {
  queue: QueueItem[];
  refreshTick: number;
  onQueueUpgrade: (item: UpgradesResponse['upgrades'][number]) => void;
  onQueueUpgradeAll: () => void;
  onOpenDetail: (name: string, source?: 'official' | 'aur') => void;
  onNavigateExplore: () => void;
  terminalName?: string;
};

export function UpgradesView({
  queue, refreshTick, onQueueUpgrade, onQueueUpgradeAll, onOpenDetail, onNavigateExplore, terminalName,
}: UpgradesViewProps) {
  const [data, setData] = useState<UpgradesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiGet<UpgradesResponse>('/api/upgrades', controller.signal)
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

  const upgradeAllQueued = queue.some((item) => item.key === 'upgrade-all:system');
  const queuedUpgrade = (name: string) => queue.some((item) => item.key === `upgrade:${name}`);
  const upgrades = data?.upgrades || [];

  return (
    <div className="view upgrades-view">
      <div className="view-head">
        <div>
          <h1 className="view-title">Upgrades</h1>
          <p className="view-sub">
            Checked against your synced repositories with pacman and the AUR through yay.
          </p>
        </div>
        <div className="view-head-side">
          <button type="button" className="btn ghost small" onClick={() => setReloadNonce((value) => value + 1)} disabled={loading}>
            <Icon name={loading ? 'loader' : 'refresh'} size={14} className={loading ? 'spin' : undefined} />
            {loading ? 'Scanning…' : 'Rescan'}
          </button>
        </div>
      </div>

      {error && (
        <div className="inline-alert error">
          <Icon name="alert" size={16} />
          <span>Update check failed: {error}</span>
          <button type="button" className="inline-link" onClick={() => setReloadNonce((value) => value + 1)}>Try again</button>
        </div>
      )}

      {loading && !data && (
        <div className="upgrade-hero skeleton-card tall" aria-hidden="true">
          <div className="skeleton skeleton-glyph big" />
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-line" />
        </div>
      )}

      {data && (
        <>
          {data.total === 0 ? (
            <section className="upgrade-hero ok">
              <div className="upgrade-hero-art">
                <span className="upgrade-big-icon"><Icon name="circle-check" size={36} strokeWidth={1.6} /></span>
              </div>
              <div className="upgrade-hero-text">
                <span className="eyebrow"><span className="live-dot on" /> All clear</span>
                <h2>Your system is up to date</h2>
                <p>
                  Neither the synced pacman databases nor yay report a newer version.
                  {data.dbLastSync ? ` Last database sync: ${formatRelative(data.dbLastSync)}.` : ''}
                </p>
                <div className="upgrade-meta-row">
                  <span className="chip"><Icon name="database" size={12} /> {data.repos.length} repos synced</span>
                  <span className="chip"><Icon name={data.aurChecked ? 'check' : 'alert'} size={12} /> AUR {data.aurChecked ? 'checked via yay' : 'not checked'}</span>
                  <span className="chip"><Icon name="clock" size={12} /> scanned at {formatTimeOfDay(data.checkedAt)}</span>
                </div>
                {data.aurError && (
                  <div className="inline-alert warn compact">
                    <Icon name="alert" size={14} />
                    <span>AUR check: {data.aurError}</span>
                  </div>
                )}
              </div>
              <div className="upgrade-hero-side">
                <button type="button" className="btn ghost" onClick={() => setReloadNonce((value) => value + 1)}>
                  <Icon name="refresh" size={15} /> Scan again
                </button>
              </div>
            </section>
          ) : (
            <section className="upgrade-hero ready">
              <div className="upgrade-hero-art">
                <span className="upgrade-big-icon"><Icon name="arrow-up-circle" size={36} strokeWidth={1.6} /></span>
              </div>
              <div className="upgrade-hero-text">
                <span className="eyebrow"><span className="live-dot on" /> Updates ready</span>
                <h2>{formatCount(data.total)} {pluralize(data.total, 'update')} ready</h2>
                <p>Queue one package or move the whole system forward. Nothing runs until you press Run transaction.</p>
                <div className="upgrade-meta-row">
                  <span className="chip"><Icon name="star" size={12} /> {formatCount(data.countsOfficial)} official</span>
                  {data.countsAur > 0 && <span className="chip"><Icon name="sparkles" size={12} /> {formatCount(data.countsAur)} AUR</span>}
                  <span className="chip"><Icon name="clock" size={12} /> scanned at {formatTimeOfDay(data.checkedAt)}</span>
                </div>
                {data.aurError && (
                  <div className="inline-alert warn compact">
                    <Icon name="alert" size={14} />
                    <span>AUR check: {data.aurError}</span>
                  </div>
                )}
              </div>
              <div className="upgrade-hero-side">
                <button
                  type="button"
                  className={`btn primary ${upgradeAllQueued ? 'is-queued' : ''}`}
                  disabled={upgradeAllQueued}
                  onClick={onQueueUpgradeAll}
                >
                  <Icon name={upgradeAllQueued ? 'check' : 'layers'} size={15} />
                  {upgradeAllQueued ? 'Full upgrade queued' : 'Queue all upgrades'}
                </button>
                <button type="button" className="btn ghost small" onClick={() => setReloadNonce((value) => value + 1)}>
                  <Icon name="refresh" size={14} /> Rescan
                </button>
              </div>
            </section>
          )}

          {upgrades.length > 0 && (
            <section className="upgrade-list-section">
              <div className="section-head compact">
                <div>
                  <h2>Available updates</h2>
                  <p>Old version → new version. Add individual packages or take everything with <code>yay -Syu</code>.</p>
                </div>
              </div>
              <div className="pkg-list upgrade-list">
                {upgrades.map((item) => {
                  const queued = queuedUpgrade(item.name) || upgradeAllQueued;
                  return (
                    <div
                      key={`${item.source}:${item.name}`}
                      className="pkg-row upgrade-row"
                      onClick={() => onOpenDetail(item.name, item.source === 'aur' ? 'aur' : undefined)}
                    >
                      <PackageGlyph name={item.name} description={item.description} />
                      <div className="pkg-main">
                        <div className="pkg-title-line">
                          <span className="pkg-name">{item.name}</span>
                          <span className={`badge repo-badge ${item.source === 'aur' ? 'aur' : ''}`}>{item.source === 'aur' ? 'AUR' : item.repo}</span>
                        </div>
                        <div className="pkg-desc">{item.description || 'Update available.'}</div>
                      </div>
                      <div className="version-change">
                        <span className="old-version mono">{item.oldVersion}</span>
                        <Icon name="arrow-right" size={13} />
                        <span className="new-version mono">{item.newVersion}</span>
                      </div>
                      <div className="pkg-actions">
                        <button
                          type="button"
                          className={`btn small ${queued ? 'queued' : ''}`}
                          disabled={queued}
                          onClick={(event) => { event.stopPropagation(); onQueueUpgrade(item); }}
                          title={upgradeAllQueued ? 'Covered by the full upgrade in your queue' : queued ? 'Already queued' : `Queue upgrade for ${item.name}`}
                        >
                          <Icon name={queued ? 'check' : 'plus'} size={14} />
                          {upgradeAllQueued ? 'Covered' : queued ? 'Queued' : 'Add'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="upgrade-info-grid">
            <div className="info-card">
              <span className="info-card-icon"><Icon name="database" size={18} /></span>
              <div>
                <h3>Where this list comes from</h3>
                <p>
                  Official updates come from <code>pacman -Qu</code>, using databases synced {data.dbLastSync ? formatRelative(data.dbLastSync) : 'never'}.
                  AUR updates come from <code>yay -Qua</code>. Sync the databases with <code>yay -Sy</code> to see newer versions.
                </p>
              </div>
            </div>
            <div className="info-card">
              <span className="info-card-icon"><Icon name="layers" size={18} /></span>
              <div>
                <h3>Preview before you run</h3>
                <p>
                  Every queued upgrade appears in the Queue with the exact command. Press <strong>Run transaction</strong> to open it in {terminalName || 'Kitty or your default terminal'} and confirm with your password.
                </p>
                <button type="button" className="text-btn" onClick={onNavigateExplore}>
                  Find more packages <Icon name="arrow-right" size={13} />
                </button>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
