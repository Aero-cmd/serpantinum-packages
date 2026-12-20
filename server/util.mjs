import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Run a command without a shell. Never rejects: returns stdout, stderr and exit code.
 */
export function run(cmd, args = [], opts = {}) {
  const { timeout = 15000, maxBytes = 8 * 1024 * 1024, env = {}, cwd } = opts;
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(cmd, args, {
        cwd,
        env: { ...process.env, LC_ALL: 'C', LANG: 'C', ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      resolve({ stdout: '', stderr: String(err?.message || err), code: -1, error: err?.code || 'SPAWN', timedOut: false });
      return;
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const append = (current, chunk) => {
      if (current.length >= maxBytes) return current;
      return current + chunk.toString('utf8').slice(0, maxBytes - current.length);
    };

    child.stdout.on('data', (chunk) => { stdout = append(stdout, chunk); });
    child.stderr.on('data', (chunk) => { stderr = append(stderr, chunk); });

    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
      setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* ignore */ } }, 1200).unref?.();
    }, timeout);

    const finish = (code, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout,
        stderr,
        code: typeof code === 'number' ? code : -1,
        error: error || null,
        timedOut,
      });
    };

    child.on('error', (err) => finish(-1, err?.code || 'ERROR'));
    child.on('close', (code) => finish(code, null));
  });
}

export function commandExists(cmd) {
  if (!cmd) return false;
  if (cmd.includes('/')) {
    try {
      fs.accessSync(cmd, fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  }
  const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    try {
      fs.accessSync(path.join(dir, cmd), fs.constants.X_OK);
      return true;
    } catch { /* keep looking */ }
  }
  return false;
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function prettyPath(filePath) {
  const home = process.env.HOME || '';
  if (home && filePath.startsWith(home)) return '~' + filePath.slice(home.length);
  return filePath;
}
