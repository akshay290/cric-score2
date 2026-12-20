import 'dotenv/config';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { seedState } from './seed.mjs';
import { applyAction } from './actions.mjs';
import {
  createAuthStore,
  checkActionAccess,
  buildSessionCookie,
  buildClearSessionCookie,
  extractCookieToken,
} from './auth.mjs';
import { createPushStore, buildMatchNotifications } from './push.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const dataDir = resolve(process.env.CRICKET_DATA_DIR || join(root, 'data'));
mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(join(dataDir, 'cricket.sqlite'));
db.exec('PRAGMA foreign_keys = ON');
db.exec('CREATE TABLE IF NOT EXISTS app_state (id INTEGER PRIMARY KEY, body TEXT NOT NULL, revision INTEGER NOT NULL)');
const read = db.prepare('SELECT body, revision FROM app_state WHERE id=1');
const write = db.prepare('INSERT OR REPLACE INTO app_state(id,body,revision) VALUES(1,?,?)');
if (!read.get()) write.run(JSON.stringify(seedState()), 0);
let row = read.get(), state = JSON.parse(row.body), revision = row.revision;

const authStore = createAuthStore(db, process.env);
const pushStore = createPushStore(db, process.env);

const clients = new Set();
function publish() { for (const client of clients) client.write('data: ' + revision + '\n\n'); }
function syncFromDisk() {
  const current = read.get();
  if (current && current.revision > revision) {
    state = JSON.parse(current.body);
    revision = current.revision;
    publish();
  }
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};
const send = (res, status, body, extraHeaders = {}) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
};

function isValidCookieCsrf(req) {
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  let originHost;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const forwardedHost = String(req.headers['x-forwarded-host'] ?? '').split(',')[0].trim().toLowerCase();
  const host = String(req.headers.host ?? '').trim().toLowerCase();
  return Boolean(originHost && (originHost === forwardedHost || originHost === host));
}

async function readJson(req, maxBytes = 1000000) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > maxBytes) throw Object.assign(new Error('Request is too large.'), { status: 413 });
  }
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    throw Object.assign(new Error('Invalid JSON request body.'), { status: 400 });
  }
}

function clientRateKey(req) {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return forwarded || req.socket.remoteAddress || 'unknown';
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  // Auth endpoints
  if (url.pathname === '/api/auth/status' && req.method === 'GET') {
    return send(res, 200, authStore.status());
  }
  if (url.pathname === '/api/auth/me' && req.method === 'GET') {
    const auth = authStore.getAuthFromRequest(req);
    const extra = auth.source === 'cookie'
      ? { 'Set-Cookie': auth.user ? buildSessionCookie(auth.token) : buildClearSessionCookie() }
      : {};
    return send(res, 200, { user: auth.user, ...authStore.status() }, extra);
  }
  if (url.pathname === '/api/auth/signup' && req.method === 'POST') {
    try {
      const payload = await readJson(req, 16000);
      const prevCookieToken = extractCookieToken(req.headers.cookie);
      const session = await authStore.signup(payload, clientRateKey(req));
      if (prevCookieToken) authStore.revokeToken(prevCookieToken);
      if (session.user?.role !== 'admin') {
        pushStore.broadcastToAdmins({
          title: 'New user signed up!',
          body: `${session.user.name} (${session.user.email}) just joined and logged in.`,
          url: '/#profile',
          tag: `admin-login-${session.user.id}`,
        }).catch(() => {});
      }
      return send(res, 201, { ...session, ...authStore.status() }, { 'Set-Cookie': buildSessionCookie(session.token) });
    } catch (e) {
      return send(res, e.status || 400, { error: e.message || 'Could not create account.' });
    }
  }
  if (url.pathname === '/api/auth/setup-admin' && req.method === 'POST') {
    try {
      const payload = await readJson(req, 16000);
      const session = await authStore.setupAdmin(payload, clientRateKey(req));
      return send(res, 201, { ...session, ...authStore.status() }, { 'Set-Cookie': buildSessionCookie(session.token) });
    } catch (e) {
      return send(res, e.status || 400, { error: e.message || 'Could not set up admin account.' });
    }
  }
  if (url.pathname === '/api/auth/login' && req.method === 'POST') {
    try {
      const payload = await readJson(req, 16000);
      const prevCookieToken = extractCookieToken(req.headers.cookie);
      const session = await authStore.login(payload, clientRateKey(req));
      if (prevCookieToken) authStore.revokeToken(prevCookieToken);
      if (session.user?.role !== 'admin') {
        pushStore.broadcastToAdmins({
          title: 'User logged in',
          body: `${session.user.name} (${session.user.email}) just signed in.`,
          url: '/#profile',
          tag: `admin-login-${session.user.id}`,
        }).catch(() => {});
      }
      return send(res, 200, { ...session, ...authStore.status() }, { 'Set-Cookie': buildSessionCookie(session.token) });
    } catch (e) {
      return send(res, e.status || 401, { error: e.message || 'Unable to sign in.' });
    }
  }
  if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
    const auth = authStore.getAuthFromRequest(req);
    if (auth.source === 'cookie' && auth.user && !isValidCookieCsrf(req)) {
      return send(res, 403, { error: 'Invalid request origin.' });
    }
    try {
      const payload = await readJson(req, 8000);
      if (auth.user && payload?.pushEndpoint) {
        pushStore.clearSubscriptionUser(payload.pushEndpoint, auth.user.id);
      }
    } catch {}
    if (auth.token) authStore.revokeToken(auth.token);
    authStore.revokeHeader(req.headers.authorization);
    const cookieToken = extractCookieToken(req.headers.cookie);
    if (cookieToken) authStore.revokeToken(cookieToken);
    return send(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie() });
  }

  // Admin-only active user tracking endpoint
  if (url.pathname === '/api/admin/active-users' && req.method === 'GET') {
    const { user } = authStore.getAuthFromRequest(req);
    if (!user) return send(res, 401, { error: 'Please sign in as an admin to view active users.' });
    if (user.role !== 'admin') return send(res, 403, { error: 'Only an admin can view logged-in users.' });
    return send(res, 200, {
      ...authStore.listActiveSessions(),
      users: user.isPrimaryAdmin ? authStore.listUsers() : [],
      canManageAdmins: Boolean(user.isPrimaryAdmin),
      adminAlertSubscribers: pushStore.adminSubscriberCount(),
      serverTime: new Date().toISOString(),
    });
  }

  // Primary-admin-only endpoint to grant or revoke delegated admin access
  if (url.pathname === '/api/admin/users/role' && req.method === 'POST') {
    try {
      const auth = authStore.getAuthFromRequest(req);
      if (auth.source === 'cookie' && auth.user && !isValidCookieCsrf(req)) {
        return send(res, 403, { error: 'Invalid request origin.' });
      }
      if (!auth.user) return send(res, 401, { error: 'Please sign in to continue.' });
      if (auth.user.role !== 'admin' || !auth.user.isPrimaryAdmin) {
        return send(res, 403, { error: 'Only the primary admin can add or remove admins.' });
      }
      const payload = await readJson(req, 8000);
      const updated = authStore.setUserAdminRole(auth.user, payload?.userId, payload?.makeAdmin);
      return send(res, 200, { user: updated, users: authStore.listUsers() });
    } catch (e) {
      return send(res, e.status || 400, { error: e.message || 'Could not update admin access.' });
    }
  }

  // Web Push notification endpoints (free VAPID, no Play Store required)
  if (url.pathname === '/api/push/public-key' && req.method === 'GET') {
    return send(res, 200, {
      publicKey: pushStore.getPublicKey(),
      subscribers: pushStore.loggedInSubscriberCount(),
    });
  }
  if (url.pathname === '/api/push/subscribe' && req.method === 'POST') {
    try {
      const auth = authStore.getAuthFromRequest(req);
      if (auth.source === 'cookie' && auth.user && !isValidCookieCsrf(req)) {
        return send(res, 403, { error: 'Invalid request origin.' });
      }
      if (!auth.user) {
        return send(res, 401, { error: 'Please sign in to enable live notifications.' });
      }
      const payload = await readJson(req, 16000);
      const saved = pushStore.saveSubscription(payload, auth.user.id);
      return send(res, 201, saved);
    } catch (e) {
      return send(res, e.status || 400, { error: e.message || 'Could not enable notifications.' });
    }
  }
  if (url.pathname === '/api/push/unsubscribe' && req.method === 'POST') {
    try {
      const payload = await readJson(req, 8000);
      const removed = pushStore.removeSubscription(payload?.endpoint);
      return send(res, 200, removed);
    } catch (e) {
      return send(res, e.status || 400, { error: e.message || 'Could not disable notifications.' });
    }
  }
  if (url.pathname === '/api/push/test' && req.method === 'POST') {
    try {
      const auth = authStore.getAuthFromRequest(req);
      if (auth.source === 'cookie' && auth.user && !isValidCookieCsrf(req)) {
        return send(res, 403, { error: 'Invalid request origin.' });
      }
      if (!auth.user) {
        return send(res, 401, { error: 'Please sign in to send a test notification.' });
      }
      const payload = await readJson(req, 16000);
      await pushStore.sendToOne(payload, {
        title: 'Cric-Score alerts are live!',
        body: 'You will get instant updates for match starts, wickets, 50s/100s, and results.',
        url: '/#matches',
        tag: 'cric-score-test',
      });
      return send(res, 200, { ok: true });
    } catch (e) {
      return send(res, e.statusCode || e.status || 400, { error: e.message || 'Could not send test notification.' });
    }
  }

  // Public read endpoints (existing workspace data stays intact)
  if (url.pathname === '/api/state' && req.method === 'GET') {
    syncFromDisk();
    return send(res, 200, { state, revision });
  }
  if (url.pathname === '/api/events' && req.method === 'GET') {
    syncFromDisk();
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' });
    res.write('data: ' + revision + '\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  // Protected mutation endpoint
  if (url.pathname === '/api/action' && req.method === 'POST') {
    try {
      const auth = authStore.getAuthFromRequest(req);
      if (auth.source === 'cookie' && auth.user && !isValidCookieCsrf(req)) {
        return send(res, 403, { error: 'Invalid request origin.' });
      }
      const user = auth.user;
      const { type, payload } = await readJson(req, 1000000);
      if (typeof type !== 'string' || !type) {
        return send(res, 400, { error: 'Invalid action type.' });
      }
      const access = checkActionAccess(type, user);
      if (!access.ok) {
        return send(res, access.status, { error: access.error });
      }

      const safePayload = payload && typeof payload === 'object' ? { ...payload } : {};
      // Bind actor identity to authenticated user for social actions
      if (user && (type === 'follow' || type === 'like')) {
        safePayload.actor = user.id;
      }

      db.exec('BEGIN IMMEDIATE');
      let prev, next, result;
      try {
        syncFromDisk();
        prev = state;
        next = structuredClone(state);
        if (user && type === 'post') {
          safePayload.actor = user.id;
        }
        result = applyAction(next, type, safePayload);
        if (user && type === 'post' && result?.id) {
          const created = next.posts.find(x => x.id === result.id);
          if (created) created.author = user.name;
        }
        write.run(JSON.stringify(next), revision + 1);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      state = next;
      revision++;
      publish();
      const alerts = buildMatchNotifications(type, prev, next, safePayload);
      for (const alert of alerts) {
        pushStore.broadcastToLoggedIn(alert).catch(() => {});
      }
      return send(res, 200, { result, revision });
    } catch (e) {
      return send(res, e.status || 400, { error: e.message || 'Unable to save changes.' });
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed.' });
  const base = resolve(root, 'public');
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  } catch {
    return send(res, 400, { error: 'Bad request.' });
  }
  const filePath = resolve(base, '.' + decodedPath);
  if (!filePath.startsWith(base + sep) && filePath !== base) return send(res, 404, { error: 'Not found.' });
  if (!existsSync(filePath)) return send(res, 404, { error: 'Not found.' });
  try {
    const content = readFileSync(filePath);
    const headers = { 'Content-Type': mime[extname(filePath)] || 'application/octet-stream' };
    if (decodedPath === '/sw.js') {
      headers['Service-Worker-Allowed'] = '/';
      headers['Cache-Control'] = 'no-cache';
    } else if (decodedPath.endsWith('.html') || decodedPath.endsWith('.js')) {
      headers['Cache-Control'] = 'no-cache';
    }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    send(res, 404, { error: 'Not found.' });
  }
});

const heartbeat = setInterval(() => { for (const client of clients) client.write(': heartbeat\n\n'); }, 25000);
heartbeat.unref();
const syncTimer = setInterval(syncFromDisk, 2000);
syncTimer.unref();
const port = process.env.PORT === undefined ? 3000 : Number(process.env.PORT);
const host = process.env.HOST || '0.0.0.0';
server.listen(port, host, () => console.log('Cricket match centre running at http://' + host + ':' + server.address().port));
