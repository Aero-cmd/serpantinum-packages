import { useEffect, useRef, useState } from 'react';
import { getJob, openJobTerminal } from '../api';
import { copyText } from '../clipboard';
import { formatRelative, stripAnsi } from '../format';
import type { Job, ToastItem } from '../types';
import { Icon } from './Icon';

export type JobModalState = {
  jobId: string;
  needsAuth: boolean;
  commands: string[];
  command: string;
  title: string;
};

type JobModalProps = {
  state: JobModalState;
  onClose: () => void;
  onFinished: (success: boolean) => void;
  onRefreshAfterHandoff: () => void;
  onToast: (message: string) => void;
  terminalName?: string;
};

export function JobModal({ state, onClose, onFinished, onRefreshAfterHandoff, onToast, terminalName }: JobModalProps) {
  const terminalLabel = terminalName || 'your terminal';
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const [opening, setOpening] = useState(false);
  const [copied, setCopied] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (state.needsAuth) return;
    let active = true;
    let timer = 0;
    const tick = async () => {
      try {
        const next = await getJob(state.jobId);
        if (!active) return;
        setJob(next);
        setError(null);
        if (next.status === 'running' || next.status === 'awaiting-auth') {
          timer = window.setTimeout(tick, 650);
        }
      } catch (err) {
        if (!active) return;
        setError((err as Error).message);
        timer = window.setTimeout(tick, 1600);
      }
    };
    tick();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [state.jobId, state.needsAuth]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [job?.logs.length]);

  const copyCommand = async () => {
    const ok = await copyText(state.command);
    if (ok) {
      setCopied(true);
      onToast('Command copied to clipboard');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      onToast('Could not copy the command');
    }
  };

  const openTerminal = async () => {
    setOpening(true);
    setError(null);
    try {
      await openJobTerminal(state.jobId);
      setOpened(true);
      onToast(`Opened ${terminalLabel}. Finish the transaction there.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOpening(false);
    }
  };

  const running = !state.needsAuth && (!job || job.status === 'running');
  const done = job?.status === 'done';
  const failed = job?.status === 'error';

  return (
    <div className="modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card job-modal" role="dialog" aria-modal="true" aria-label={state.title}>
        <header className="modal-head">
          <span className="modal-icon"><Icon name={state.needsAuth ? 'lock' : 'terminal'} size={19} /></span>
          <div className="modal-head-text">
            <h2>{state.needsAuth ? 'Finish in your terminal' : state.title}</h2>
            <p>
              {state.needsAuth
                ? 'Changing packages needs administrator rights. Run this command in a terminal and enter your password there.'
                : running
                  ? 'The transaction is running. Output appears below as it arrives.'
                  : done
                    ? 'Transaction finished. Refresh the package lists to see the result.'
                    : 'The transaction stopped with an error. Read the output below.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <Icon name="x" size={16} />
          </button>
        </header>

        {state.needsAuth ? (
          <>
            <div className="command-block">
              {state.commands.map((command, index) => (
                <div key={index} className="command-line">
                  <span className="command-prompt">$</span>
                  <code>{command}</code>
                </div>
              ))}
            </div>
            <div className="modal-note">
              <Icon name="info" size={14} />
              <span>
                {opened
                  ? `${terminalLabel} is open with this command. Finish there, then refresh the package data here.`
                  : `The command opens in ${terminalLabel}. You can also copy it and run it anywhere.`}
              </span>
            </div>
            {error && (
              <div className="inline-alert error">
                <Icon name="alert" size={15} />
                <span>{error}</span>
              </div>
            )}
            <footer className="modal-actions">
              <button type="button" className="btn ghost" onClick={onClose}>Close</button>
              <button type="button" className="btn ghost" onClick={copyCommand}>
                <Icon name={copied ? 'check' : 'copy'} size={15} /> {copied ? 'Copied' : 'Copy command'}
              </button>
              {opened ? (
                <button type="button" className="btn primary" onClick={onRefreshAfterHandoff}>
                  <Icon name="refresh" size={15} /> I ran it — refresh data
                </button>
              ) : (
                <button type="button" className="btn primary" onClick={openTerminal} disabled={opening}>
                  <Icon name={opening ? 'loader' : 'terminal'} size={15} className={opening ? 'spin' : undefined} />
                  {opening ? 'Opening…' : `Open in ${terminalLabel}`}
                </button>
              )}
            </footer>
          </>
        ) : (
          <>
            <div className="terminal-window">
              <div className="terminal-bar">
                <span className="terminal-dots"><i /><i /><i /></span>
                <span className="terminal-title">transaction · {state.jobId.slice(-6)}</span>
                <span className={`terminal-status ${done ? 'ok' : failed ? 'bad' : 'run'}`}>
                  {done ? 'done' : failed ? 'failed' : 'running'}
                </span>
              </div>
              <pre className="terminal-log" ref={logRef}>
                {job?.logs?.length
                  ? job.logs.map((line, index) => {
                    const clean = stripAnsi(line);
                    const cls = clean.startsWith('$ ') ? 'log-cmd' : clean.startsWith('[exit') ? 'log-exit' : 'log-line';
                    return <span key={index} className={cls}>{clean}{'\n'}</span>;
                  })
                  : <span className="log-muted">Waiting for output…</span>}
              </pre>
            </div>
            {error && (
              <div className="inline-alert error">
                <Icon name="alert" size={15} />
                <span>{error}</span>
              </div>
            )}
            <footer className="modal-actions">
              <button type="button" className="btn ghost" onClick={onClose}>
                {running ? 'Run in background' : 'Close'}
              </button>
              {(done || failed) && (
                <button type="button" className="btn primary" onClick={() => onFinished(done)}>
                  <Icon name="refresh" size={15} /> Refresh data
                </button>
              )}
            </footer>
          </>
        )}
      </section>
    </div>
  );
}

type ShortcutsModalProps = {
  onClose: () => void;
};

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ['Ctrl', 'K'], label: 'Focus the package search' },
  { keys: ['/'], label: 'Focus search when you are not typing' },
  { keys: ['↑', '↓'], label: 'Move through search results' },
  { keys: ['Enter'], label: 'Open the selected package' },
  { keys: ['I'], label: 'Queue the selected package for install' },
  { keys: ['Esc'], label: 'Close a panel, menu or dialog' },
  { keys: ['?'], label: 'Show this shortcut sheet' },
];

const SYNTAX: { token: string; label: string }[] = [
  { token: 'repo:extra', label: 'Limit to one repository' },
  { token: 'installed:true', label: 'Only installed packages' },
  { token: 'installed:false', label: 'Hide installed packages' },
  { token: 'aur:', label: 'Only AUR packages' },
  { token: 'upgradable:true', label: 'Only packages with updates' },
  { token: 'orphan:true', label: 'Only orphaned packages' },
  { token: '-debug', label: 'Exclude a word from results' },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card shortcuts-modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <header className="modal-head">
          <span className="modal-icon"><Icon name="keyboard" size={19} /></span>
          <div className="modal-head-text">
            <h2>Keyboard & search syntax</h2>
            <p>Drive the package manager without leaving the keyboard.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <Icon name="x" size={16} />
          </button>
        </header>
        <div className="shortcut-columns">
          <div>
            <h3 className="mini-heading">Shortcuts</h3>
            <div className="shortcut-list">
              {SHORTCUTS.map((shortcut) => (
                <div key={shortcut.label} className="shortcut-row">
                  <span className="shortcut-keys">
                    {shortcut.keys.map((key) => <kbd key={key} className="kbd">{key}</kbd>)}
                  </span>
                  <span>{shortcut.label}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="mini-heading">Search syntax</h3>
            <div className="shortcut-list">
              {SYNTAX.map((entry) => (
                <div key={entry.token} className="shortcut-row syntax-row">
                  <code className="syntax-token">{entry.token}</code>
                  <span>{entry.label}</span>
                </div>
              ))}
            </div>
            <p className="shortcut-foot">Combine tokens with words: <code>repo:extra browser -debug</code></p>
          </div>
        </div>
      </section>
    </div>
  );
}

type ToastsProps = {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
};

export function Toasts({ toasts, onDismiss }: ToastsProps) {
  return (
    <div className="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className="toast" role="status">
          <span className="toast-mark"><Icon name="check" size={13} strokeWidth={2.2} /></span>
          <span className="toast-message">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                toast.onAction?.();
                onDismiss(toast.id);
              }}
            >
              {toast.actionLabel}
            </button>
          )}
          <button type="button" className="toast-close" onClick={() => onDismiss(toast.id)} aria-label="Dismiss notification">
            <Icon name="x" size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function LastUpdated({ ms }: { ms: number | null | undefined }) {
  if (!ms) return null;
  return <span className="last-updated">Updated {formatRelative(ms)}</span>;
}
