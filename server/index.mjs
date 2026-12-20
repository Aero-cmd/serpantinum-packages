import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeTheme, initThemeWatch, getWallpaperPath, getFontPath,
} from './theme.mjs';
import {
  getMeta, getStacks, searchPackages, getInstalledList, getPackageDetails,
  getUpgrades, getActivity, createJob, getJob, openJobInTerminal,
} from './system.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT) > 0 ? Number(process.env.PORT) : 8787;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendError(res, err) {
  const status = Number(err?.status) || 500;
  const message = err?.message || 'Unexpected server error';
  if (status >= 500) console.error('[api]', err);
  sendJson(res, status, { error: message });
}

function closeAppWindow() {
  const stateBase = process.env.XDG_STATE_HOME || path.join(process.env.HOME || '', '.local', 'state');
  const appProfile = path.resolve(stateBase, 'serpantinum-packages', 'app-profile');
  let closed = 0;
  let entries = [];
  try {
    entries = fs.readdirSync('/proc');
  } catch {
    return { closed };
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    let args;
    try {
      args = fs.readFileSync(`/proc/${entry}/cmdline`, 'utf8').split('\0').filter(Boolean);
    } catch { continue; }
    const usesAppProfile = args.some((arg, index) => (
      (arg === '--profile' || arg === '-profile')
      && args[index + 1]
      && path.resolve(args[index + 1]) === appProfile
    )) || args.some((arg) => (
      arg.startsWith('--profile=') && path.resolve(arg.slice('--profile='.length)) === appProfile
    ));
    if (!usesAppProfile) continue;
    try {
      process.kill(Number(entry), 'SIGTERM');
      closed += 1;
    } catch { /* already gone */ }
  }
  return { closed };
}

function readJsonBody(req, limit = 512 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

/* ---------------------------- SSE ---------------------------------- */

const sseClients = new Set();

function sseWrite(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch { /* client went away */ }
}

function broadcastTheme(theme) {
  for (const res of sseClients) sseWrite(res, 'theme', theme);
}

initThemeWatch((theme) => broadcastTheme(theme));

/* --------------------------- Static files -------------------------- */

function serveFile(res, filePath, cacheControl = 'no-cache') {
  let st;
  try {
    st = fs.statSync(filePath);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }
  if (!st.isFile()) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': st.size,
    'Cache-Control': cacheControl,
  });
  fs.createReadStream(filePath).pipe(res);
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    sendJson(res, 404, { error: 'Frontend build not found. Run the Vite dev server or `npm run build`.' });
    return;
  }
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    sendJson(res, 400, { error: 'Bad path' });
    return;
  }
  const target = path.resolve(DIST, '.' + relative);
  if (!target.startsWith(DIST + path.sep) && target !== DIST) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }
  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    const hashed = relative.startsWith('/assets/');
    serveFile(res, target, hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    return;
  }
  serveFile(res, path.join(DIST, 'index.html'), 'no-cache');
}

/* ----------------------------- Routes ------------------------------ */

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;
  const method = req.method || 'GET';

  if (method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, { ok: true, time: Date.now() });
    return;
  }

  if (method === 'GET' && pathname === '/api/meta') {
    sendJson(res, 200, await getMeta());
    return;
  }

  if (method === 'GET' && pathname === '/api/theme') {
    sendJson(res, 200, computeTheme());
    return;
  }

  if (method === 'GET' && pathname === '/api/theme/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    res.write('retry: 2500\n\n');
    sseClients.add(res);
    sseWrite(res, 'theme', computeTheme());
    const heartbeat = setInterval(() => {
      try { res.write(': ping\n\n'); } catch { /* ignore */ }
    }, 20000);
    heartbeat.unref?.();
    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
    return;
  }

  if (method === 'GET' && pathname === '/api/wallpaper') {
    const wallpaper = getWallpaperPath();
    if (!wallpaper) {
      sendJson(res, 404, { error: 'No desktop wallpaper found' });
      return;
    }
    let mime = 'image/png';
    try {
      const fd = fs.openSync(wallpaper, 'r');
      const header = Buffer.alloc(12);
      fs.readSync(fd, header, 0, 12, 0);
      fs.closeSync(fd);
      if (header[0] === 0xff && header[1] === 0xd8) mime = 'image/jpeg';
      else if (header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') mime = 'image/webp';
    } catch { /* default png */ }
    const st = fs.statSync(wallpaper);
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': st.size,
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(wallpaper).pipe(res);
    return;
  }

  if (method === 'GET' && pathname.startsWith('/api/font/')) {
    const name = pathname.slice('/api/font/'.length);
    const kind = name === 'adwaita-mono-bold.ttf' ? 'bold' : name === 'adwaita-mono-regular.ttf' ? 'regular' : null;
    const fontPath = kind ? getFontPath(kind) : null;
    if (!fontPath) {
      sendJson(res, 404, { error: 'Font not available' });
      return;
    }
    serveFile(res, fontPath, 'public, max-age=86400');
    return;
  }

  if (method === 'GET' && pathname === '/api/stacks') {
    sendJson(res, 200, { stacks: await getStacks() });
    return;
  }

  if (method === 'GET' && pathname === '/api/search') {
    const params = Object.fromEntries(searchParams.entries());
    sendJson(res, 200, await searchPackages(params));
    return;
  }

  if (method === 'GET' && pathname === '/api/installed') {
    const params = Object.fromEntries(searchParams.entries());
    sendJson(res, 200, await getInstalledList(params));
    return;
  }

  if (method === 'GET' && pathname.startsWith('/api/package/')) {
    let name;
    try {
      name = decodeURIComponent(pathname.slice('/api/package/'.length));
    } catch {
      throw Object.assign(new Error('Bad package name'), { status: 400 });
    }
    const source = searchParams.get('source') || undefined;
    sendJson(res, 200, await getPackageDetails(name, source));
    return;
  }

  if (method === 'GET' && pathname === '/api/upgrades') {
    sendJson(res, 200, await getUpgrades());
    return;
  }

  if (method === 'GET' && pathname === '/api/activity') {
    sendJson(res, 200, await getActivity());
    return;
  }

  if (method === 'POST' && pathname === '/api/jobs') {
    const body = await readJsonBody(req);
    const result = await createJob(body);
    sendJson(res, result.needsAuth ? 412 : 202, result);
    return;
  }

  if (method === 'GET' && pathname.startsWith('/api/jobs/')) {
    const id = pathname.slice('/api/jobs/'.length);
    const job = getJob(id);
    if (!job) {
      sendJson(res, 404, { error: 'Job not found or expired' });
      return;
    }
    sendJson(res, 200, job);
    return;
  }

  if (method === 'POST' && pathname.startsWith('/api/jobs/') && pathname.endsWith('/terminal')) {
    const id = pathname.slice('/api/jobs/'.length, -'/terminal'.length);
    sendJson(res, 200, openJobInTerminal(id));
    return;
  }

  if (method === 'POST' && pathname === '/api/app/close') {
    sendJson(res, 200, { ok: true, ...closeAppWindow() });
    return;
  }

  sendJson(res, 404, { error: 'Unknown API route' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method not allowed' });
      return;
    }
    serveStatic(req, res, url.pathname);
  } catch (err) {
    if (res.headersSent) {
      try { res.end(); } catch { /* ignore */ }
      return;
    }
    sendError(res, err);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[server] Packages API listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  for (const client of sseClients) {
    try { client.end(); } catch { /* ignore */ }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 300).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
