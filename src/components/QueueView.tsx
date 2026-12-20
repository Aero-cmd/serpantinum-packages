import { useState, type CSSProperties } from 'react';
import { copyText } from '../clipboard';
import type { QueueItem } from '../types';
import { Icon, type IconName } from './Icon';
import { PackageGlyph } from './PackageGlyph';

type QueueViewProps = {
  queue: QueueItem[];
  onRemove: (key: string) => void;
  onClear: () => void;
  onRun: () => void;
  onOpenSearch: (query: string) => void;
  onNavigateExplore: () => void;
  onToast: (message: string) => void;
  terminalName?: string;
};

type GroupDef = {
  key: string;
  title: string;
  hint: string;
  icon: IconName;
  accent: string;
  items: QueueItem[];
  command: string;
};

export function QueueView({
  queue, onRemove, onClear, onRun, onOpenSearch, onNavigateExplore, onToast, terminalName,
}: QueueViewProps) {
  const [copied, setCopied] = useState(false);

  const removes = queue.filter((item) => item.action === 'remove');
  const upgradeAll = queue.filter((item) => item.action === 'upgrade-all');
  const upgrades = queue.filter((item) => item.action === 'upgrade');
  const installsOfficial = queue.filter((item) => item.action === 'install' && item.source !== 'aur');
  const installsAur = queue.filter((item) => item.action === 'install' && item.source === 'aur');

  const names = (items: QueueItem[]) => items.map((item) => item.name).join(' ');
  const groups: GroupDef[] = [];
  if (removes.length > 0) {
    groups.push({
      key: 'remove', title: 'Remove', hint: 'Removes packages and dependencies nothing else needs.', icon: 'trash', accent: 'red',
      items: removes, command: `sudo pacman -Rns ${names(removes)}`,
    });
  }
  if (upgradeAll.length > 0) {
    groups.push({
      key: 'upgrade-all', title: 'Full upgrade', hint: 'Updates every official and AUR package with yay.', icon: 'arrow-up-circle', accent: 'green',
      items: upgradeAll, command: 'yay -Syu',
    });
  } else if (upgrades.length > 0) {
    groups.push({
      key: 'upgrade', title: 'Upgrade packages', hint: 'Updates the selected packages to their newest version.', icon: 'arrow-up', accent: 'blue',
      items: upgrades, command: `yay -S --needed ${names(upgrades)}`,
    });
  }
  if (installsOfficial.length > 0) {
    groups.push({
      key: 'install-official', title: 'Install from official repos', hint: 'Installs through pacman with administrator rights.', icon: 'database', accent: 'mauve',
      items: installsOfficial, command: `sudo pacman -S --needed ${names(installsOfficial)}`,
    });
  }
  if (installsAur.length > 0) {
    groups.push({
      key: 'install-aur', title: 'Install from AUR', hint: 'Builds and installs with yay.', icon: 'sparkles', accent: 'sapphire',
      items: installsAur, command: `yay -S --needed ${names(installsAur)}`,
    });
  }

  const commands = groups.map((group) => group.command);
  const fullCommand = commands.join(' && ');
  const installCount = installsOfficial.length + installsAur.length;

  const copyCommand = async () => {
    const ok = await copyText(fullCommand);
    if (ok) {
      setCopied(true);
      onToast('Transaction command copied');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onToast('Could not copy the command');
    }
  };

  if (queue.length === 0) {
    return (
      <div className="view queue-view">
        <div className="view-head">
          <div>
            <h1 className="view-title">Queue</h1>
            <p className="view-sub">Batch changes, review the exact commands, then run them in one transaction.</p>
          </div>
        </div>
        <div className="empty-card queue-empty">
          <div className="empty-icon"><Icon name="layers" size={28} /></div>
          <h3>Your queue is empty</h3>
          <p>Add packages from Explore, Installed or Upgrades. Nothing changes on your system until you run the queue.</p>
          <div className="empty-actions">
            <button type="button" className="btn primary" onClick={onNavigateExplore}>
              <Icon name="compass" size={15} /> Explore packages
            </button>
            <button type="button" className="btn ghost" onClick={() => window.dispatchEvent(new Event('packages:focus-search'))}>
              <Icon name="search" size={15} /> Search with Ctrl K
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="view queue-view">
      <div className="view-head">
        <div>
          <h1 className="view-title">Queue</h1>
          <p className="view-sub">
            {queue.length} {queue.length === 1 ? 'item' : 'items'} ready · review the commands, then run the whole transaction.
          </p>
        </div>
        <div className="view-head-side">
          <button type="button" className="btn ghost small" onClick={onClear}>
            <Icon name="trash" size={14} /> Clear queue
          </button>
        </div>
      </div>

      <div className="queue-layout">
        <div className="queue-groups">
          {groups.map((group) => (
            <section key={group.key} className="queue-group" style={{ '--group-accent': `var(--${group.accent})` } as CSSProperties}>
              <header className="queue-group-head">
                <span className="queue-group-icon"><Icon name={group.icon} size={16} /></span>
                <div>
                  <h2>{group.title}</h2>
                  <p>{group.hint}</p>
                </div>
                <span className="count-chip">{group.items.length}</span>
              </header>
              <div className="queue-group-command"><span className="prompt">$</span> {group.command}</div>
              <div className="queue-items">
                {group.items.map((item) => (
                  <div key={item.key} className="queue-item">
                    {item.action === 'upgrade-all' ? (
                      <span className="pkg-glyph pkg-glyph-md" style={{ '--glyph': 'var(--green)' } as CSSProperties} aria-hidden="true">
                        <Icon name="package" size={19} />
                      </span>
                    ) : (
                      <PackageGlyph name={item.name} description={item.description} />
                    )}
                    <div className="queue-item-main">
                      <div className="pkg-title-line">
                        <button
                          type="button"
                          className="queue-item-name"
                          onClick={() => item.action !== 'upgrade-all' && onOpenSearch(item.name)}
                          disabled={item.action === 'upgrade-all'}
                        >
                          {item.action === 'upgrade-all' ? 'All available upgrades' : item.name}
                        </button>
                        {item.action === 'install' && (
                          <span className={`badge repo-badge ${item.source === 'aur' ? 'aur' : ''}`}>{item.source === 'aur' ? 'AUR' : (item.repo || 'official')}</span>
                        )}
                        {item.action === 'remove' && <span className="badge danger">remove</span>}
                        {item.action === 'upgrade' && <span className="badge upgradable">upgrade</span>}
                        {item.action === 'upgrade-all' && <span className="badge upgradable">yay -Syu</span>}
                      </div>
                      <div className="pkg-desc">
                        {item.action === 'upgrade-all'
                          ? 'One command updates every installed package from the repositories and the AUR.'
                          : item.description || (item.action === 'remove' ? 'Will be removed with unneeded dependencies.' : 'Queued package')}
                      </div>
                    </div>
                    {item.version && <span className="pkg-version mono">{item.version}</span>}
                    <button
                      type="button"
                      className="icon-btn subtle danger-hover"
                      onClick={() => onRemove(item.key)}
                      title="Remove from queue"
                      aria-label={`Remove ${item.name} from queue`}
                    >
                      <Icon name="x" size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="queue-preview">
          <div className="queue-preview-card">
            <header className="queue-preview-head">
              <div>
                <span className="eyebrow">Command preview</span>
                <h2>One transaction</h2>
              </div>
              <button type="button" className="icon-btn bordered" onClick={copyCommand} title="Copy command" aria-label="Copy transaction command">
                <Icon name={copied ? 'check' : 'copy'} size={15} />
              </button>
            </header>

            <div className="terminal-window">
              <div className="terminal-bar">
                <span className="terminal-dots"><i /><i /><i /></span>
                <span className="terminal-title">transaction.sh</span>
                <span className="terminal-status run">preview</span>
              </div>
              <pre className="terminal-log static">
                {groups.map((group) => (
                  <span key={group.key} className="log-block">
                    <span className="log-comment"># {group.title}</span>
                    <span className="log-cmd"><span className="prompt">$</span> {group.command}</span>
                  </span>
                ))}
              </pre>
            </div>

            <div className="queue-summary">
              <div><span>Install</span><strong>{installCount}</strong></div>
              <div><span>Upgrade</span><strong>{upgradeAll.length > 0 ? 'all' : upgrades.length}</strong></div>
              <div><span>Remove</span><strong>{removes.length}</strong></div>
            </div>

            <div className="queue-note">
              <Icon name="lock" size={14} />
              <p>
                These commands need administrator rights. <strong>Run transaction</strong> checks for passwordless sudo first.
                If a password is needed, it opens {terminalName || 'your terminal'} so you can confirm and type it there.
              </p>
            </div>

            <button type="button" className="btn primary queue-run-btn" onClick={() => onRun()}>
              <Icon name="play" size={15} /> Run transaction
            </button>
            <button type="button" className="btn ghost queue-clear-btn" onClick={onClear}>
              <Icon name="trash" size={14} /> Clear queue
            </button>
            <p className="queue-foot-note">Nothing runs until you press Run transaction.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
