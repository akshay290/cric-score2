import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_COOKIE_NAME = 'cric_score_session';
const TOKEN_PATTERN = /^[A-Za-z0-9\-_]{20,200}$/;

export function extractBearerToken(authHeader) {
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_]{20,200})$/);
  return match ? match[1] : null;
}

export function extractCookieToken(cookieHeader, name = SESSION_COOKIE_NAME) {
  if (typeof cookieHeader !== 'string' || !cookieHeader) return null;
  const prefix = name + '=';
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed.startsWith(prefix)) continue;
    const value = trimmed.slice(prefix.length).trim();
    if (TOKEN_PATTERN.test(value)) return value;
  }
  return null;
}

export function buildSessionCookie(token, maxAgeMs = SESSION_TTL_MS) {
  const safeMaxAgeMs = Math.max(0, maxAgeMs);
  const maxAgeSec = Math.floor(safeMaxAgeMs / 1000);
  const expires = new Date(Date.now() + safeMaxAgeMs).toUTCString();
  return `${SESSION_COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${maxAgeSec}; Expires=${expires}`;
}

export function buildClearSessionCookie() {
  return `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

export const ADMIN_ONLY_ACTIONS = new Set([
  'createTeam',
  'editTeam',
  'archiveTeam',
  'restoreTeam',
  'deleteTeam',
  'createPlayer',
  'editPlayer',
  'archivePlayer',
  'restorePlayer',
  'deletePlayer',
  'createMatch',
  'startMatch',
  'ball',
  'undo',
  'bowler',
  'openers',
  'endInnings',
  'editBall',
  'editMatch',
  'stream',
  'archiveMatch',
  'restoreMatch',
  'deleteMatch',
  'createTournament',
  'editTournament',
  'archiveTournament',
  'restoreTournament',
  'deleteTournament',
  'listing',
  'editListing',
  'archiveListing',
  'restoreListing',
  'deleteListing',
]);

export const AUTH_REQUIRED_ACTIONS = new Set([
  ...ADMIN_ONLY_ACTIONS,
  'profile',
  'follow',
  'post',
  'like',
  'order',
]);

export function checkActionAccess(actionType, user) {
  if (!AUTH_REQUIRED_ACTIONS.has(actionType)) return { ok: true };
  if (!user) return { ok: false, status: 401, error: 'Please sign in to continue.' };
  if (ADMIN_ONLY_ACTIONS.has(actionType) && user.role !== 'admin') {
    return { ok: false, status: 403, error: 'Only an admin can manage matches, scoring, tournaments, teams, players, and listings.' };
  }
  return { ok: true };
}

export function normalizeEmail(raw) {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!email || email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  return email;
}

export function normalizeName(raw) {
  const name = String(raw ?? '').trim();
  if (!name || name.length > 70) {
    throw new Error('Name is required and must be under 71 characters.');
  }
  return name;
}

export function validatePassword(raw) {
  const password = String(raw ?? '');
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  if (password.length > 128) {
    throw new Error('Password must be under 129 characters.');
  }
  return password;
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt}$${Buffer.from(key).toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const derived = Buffer.from(await scryptAsync(String(password ?? ''), salt, 64));
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function safeEqualString(a, b) {
  const da = createHash('sha256').update(String(a ?? '')).digest();
  const db = createHash('sha256').update(String(b ?? '')).digest();
  return timingSafeEqual(da, db);
}

export function hashToken(token) {
  return createHash('sha256').update(String(token)).digest('hex');
}

export function publicUser(row) {
  if (!row) return null;
  const role = row.role === 'admin' ? 'admin' : 'user';
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role,
    isPrimaryAdmin: role === 'admin' && Boolean(row.is_primary_admin),
    city: row.city || '',
    playerId: row.player_id || null,
    createdAt: row.created_at,
  };
}

export function createAuthStore(db, env = process.env) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_primary_admin INTEGER NOT NULL DEFAULT 0,
      city TEXT NOT NULL DEFAULT '',
      player_id TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      last_seen_at TEXT,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS login_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all();
  if (!userCols.some(c => c.name === 'is_primary_admin')) {
    db.exec('ALTER TABLE users ADD COLUMN is_primary_admin INTEGER NOT NULL DEFAULT 0');
  }
  const sessionCols = db.prepare('PRAGMA table_info(sessions)').all();
  if (!sessionCols.some(c => c.name === 'last_seen_at')) {
    db.exec('ALTER TABLE sessions ADD COLUMN last_seen_at TEXT');
  }

  const qCountAdmins = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
  const qCountPrimaryAdmins = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND is_primary_admin = 1");
  const qFindFirstAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC, rowid ASC LIMIT 1");
  const qMarkPrimaryAdmin = db.prepare("UPDATE users SET role = 'admin', is_primary_admin = 1 WHERE id = ?");
  const qUpdateUserAdminRole = db.prepare('UPDATE users SET role = ? WHERE id = ?');
  const qFindUserByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
  const qFindUserById = db.prepare('SELECT * FROM users WHERE id = ?');
  const qInsertUser = db.prepare(
    'INSERT INTO users (id, name, email, password_hash, role, is_primary_admin, city, player_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const qUpdateUserRoleAndPassword = db.prepare(
    'UPDATE users SET role = ?, is_primary_admin = ?, password_hash = ?, name = ? WHERE id = ?'
  );
  const qInsertSession = db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
  );
  const qTouchSession = db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?');
  const qRefreshSession = db.prepare('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?');
  const qGetSession = db.prepare(
    'SELECT u.* , s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?'
  );
  const qDeleteSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const qDeleteExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  const qInsertLoginEvent = db.prepare('INSERT INTO login_events (user_id, event_type, created_at) VALUES (?, ?, ?)');
  const qPruneLoginEvents = db.prepare(
    'DELETE FROM login_events WHERE id NOT IN (SELECT id FROM login_events ORDER BY id DESC LIMIT 100)'
  );
  const qListActiveSessions = db.prepare(`
    SELECT
      u.id,
      u.name,
      u.email,
      u.role,
      u.is_primary_admin,
      u.city,
      COUNT(s.token_hash) AS session_count,
      MIN(s.created_at) AS signed_in_at,
      MAX(COALESCE(s.last_seen_at, s.created_at)) AS last_seen_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.expires_at > ?
    GROUP BY u.id
    ORDER BY last_seen_at DESC
  `);
  const qListRecentLogins = db.prepare(`
    SELECT
      e.id,
      e.user_id,
      e.event_type,
      e.created_at,
      u.name,
      u.email,
      u.role,
      u.is_primary_admin
    FROM login_events e
    JOIN users u ON u.id = e.user_id
    ORDER BY e.id DESC
    LIMIT 20
  `);
  const qListUsers = db.prepare(
    "SELECT id, name, email, role, is_primary_admin, city, player_id, created_at FROM users ORDER BY is_primary_admin DESC, CASE WHEN role = 'admin' THEN 0 ELSE 1 END, created_at ASC"
  );

  // Backfill primary admin on existing databases created before delegation support.
  const startupEnvPassword = String(env.ADMIN_PASSWORD ?? '').trim();
  const startupEnvEmail = startupEnvPassword ? (String(env.ADMIN_EMAIL ?? '').trim().toLowerCase() || 'admin@cric-score.local') : null;
  if (startupEnvEmail) {
    const envRow = qFindUserByEmail.get(startupEnvEmail);
    if (envRow) qMarkPrimaryAdmin.run(envRow.id);
  }
  if (Number(qCountPrimaryAdmins.get()?.count || 0) === 0) {
    const firstAdmin = qFindFirstAdmin.get();
    if (firstAdmin) qMarkPrimaryAdmin.run(firstAdmin.id);
  }

  // Simple in-memory rate limiter for auth endpoints
  const attempts = new Map();
  const RATE_WINDOW_MS = 10 * 60 * 1000;
  const MAX_ATTEMPTS = 20;

  function checkRateLimit(key) {
    const now = Date.now();
    const entry = attempts.get(key);
    if (!entry || now - entry.start > RATE_WINDOW_MS) {
      attempts.set(key, { start: now, count: 1 });
      return;
    }
    entry.count += 1;
    if (entry.count > MAX_ATTEMPTS) {
      throw Object.assign(new Error('Too many authentication attempts. Please wait a few minutes and try again.'), { status: 429 });
    }
  }

  function getEnvAdminConfig() {
    const password = String(env.ADMIN_PASSWORD ?? '').trim();
    if (!password) return null;
    const rawEmail = String(env.ADMIN_EMAIL ?? '').trim().toLowerCase();
    return {
      email: rawEmail || 'admin@cric-score.local',
      password,
    };
  }

  function hasAdmin() {
    if (getEnvAdminConfig()) return true;
    const row = qCountAdmins.get();
    return Number(row?.count || 0) > 0;
  }

  function status() {
    const envAdmin = getEnvAdminConfig();
    const dbAdminExists = Number(qCountAdmins.get()?.count || 0) > 0;
    return {
      adminConfigured: Boolean(envAdmin) || dbAdminExists,
      adminSetupAvailable: !envAdmin && !dbAdminExists,
      envAdminActive: Boolean(envAdmin),
    };
  }

  function recordLoginEvent(userId, eventType) {
    const cleanType = eventType === 'signup' ? 'signup' : 'login';
    qInsertLoginEvent.run(userId, cleanType, new Date().toISOString());
    qPruneLoginEvents.run();
  }

  function issueSession(userId, eventType = 'login') {
    const now = Date.now();
    const iso = new Date(now).toISOString();
    qDeleteExpired.run(now);
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    qInsertSession.run(tokenHash, userId, iso, now + SESSION_TTL_MS, iso);
    recordLoginEvent(userId, eventType);
    return token;
  }

  function getUserFromToken(token) {
    if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return null;
    const tokenHash = hashToken(token);
    const row = qGetSession.get(tokenHash);
    if (!row) return null;
    const now = Date.now();
    const expiresAt = Number(row.expires_at);
    if (expiresAt <= now) {
      qDeleteSession.run(tokenHash);
      return null;
    }
    const iso = new Date(now).toISOString();
    // Extend active sessions when under half the TTL remains so active users aren't dropped abruptly.
    if (expiresAt - now < SESSION_TTL_MS / 2) {
      qRefreshSession.run(iso, now + SESSION_TTL_MS, tokenHash);
    } else {
      qTouchSession.run(iso, tokenHash);
    }
    return publicUser(row);
  }

  function getUserFromHeader(authHeader) {
    const token = extractBearerToken(authHeader);
    return token ? getUserFromToken(token) : null;
  }

  function getAuthFromRequest(req) {
    const authHeader = req?.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.trim()) {
      const token = extractBearerToken(authHeader);
      const user = token ? getUserFromToken(token) : null;
      return { user, token, source: token ? 'bearer' : null };
    }
    const cookieToken = extractCookieToken(req?.headers?.cookie);
    if (cookieToken) {
      const user = getUserFromToken(cookieToken);
      return { user, token: cookieToken, source: 'cookie' };
    }
    return { user: null, token: null, source: null };
  }

  function revokeToken(token) {
    if (typeof token !== 'string' || !TOKEN_PATTERN.test(token)) return;
    qDeleteSession.run(hashToken(token));
  }

  function revokeHeader(authHeader) {
    const token = extractBearerToken(authHeader);
    if (token) revokeToken(token);
  }

  async function signup(payload, rateKey = 'global') {
    checkRateLimit('signup:' + rateKey);
    const name = normalizeName(payload?.name);
    const email = normalizeEmail(payload?.email);
    const password = validatePassword(payload?.password);
    const city = String(payload?.city ?? '').trim().slice(0, 60);
    const envAdmin = getEnvAdminConfig();
    if (envAdmin && safeEqualString(email, envAdmin.email)) {
      throw Object.assign(new Error('This email is reserved for the administrator.'), { status: 409 });
    }
    const existing = qFindUserByEmail.get(email);
    if (existing) {
      throw Object.assign(new Error('An account with this email already exists.'), { status: 409 });
    }
    const passwordHash = await hashPassword(password);
    const id = randomUUID();
    const createdAt = new Date().toISOString();
    // Self-registration always receives the non-privileged 'user' role.
    qInsertUser.run(id, name, email, passwordHash, 'user', 0, city, null, createdAt);
    const user = publicUser(qFindUserById.get(id));
    const token = issueSession(id, 'signup');
    return { user, token };
  }

  async function setupAdmin(payload, rateKey = 'global') {
    checkRateLimit('setup:' + rateKey);
    if (getEnvAdminConfig()) {
      throw Object.assign(new Error('Admin login is already configured via server environment variables.'), { status: 409 });
    }
    const name = normalizeName(payload?.name);
    const email = normalizeEmail(payload?.email);
    const password = validatePassword(payload?.password);
    const city = String(payload?.city ?? '').trim().slice(0, 60);
    const passwordHash = await hashPassword(password);

    db.exec('BEGIN IMMEDIATE');
    let id;
    try {
      if (Number(qCountAdmins.get()?.count || 0) > 0) {
        throw Object.assign(new Error('An admin account has already been set up. Please sign in instead.'), { status: 409 });
      }
      const existing = qFindUserByEmail.get(email);
      if (existing) {
        throw Object.assign(new Error('An account with this email already exists. Use a different email for the admin account.'), { status: 409 });
      }
      id = randomUUID();
      qInsertUser.run(id, name, email, passwordHash, 'admin', 1, city, null, new Date().toISOString());
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const user = publicUser(qFindUserById.get(id));
    const token = issueSession(id, 'signup');
    return { user, token };
  }

  async function login(payload, rateKey = 'global') {
    checkRateLimit('login:' + rateKey);
    const email = normalizeEmail(payload?.email);
    const password = String(payload?.password ?? '');
    if (!password) {
      throw Object.assign(new Error('Enter your password.'), { status: 400 });
    }

    const envAdmin = getEnvAdminConfig();
    if (envAdmin && safeEqualString(email, envAdmin.email)) {
      if (!safeEqualString(password, envAdmin.password)) {
        throw Object.assign(new Error('Invalid email or password.'), { status: 401 });
      }
      const existing = qFindUserByEmail.get(email);
      let userId;
      if (existing) {
        const syncedHash = await hashPassword(envAdmin.password);
        qUpdateUserRoleAndPassword.run('admin', 1, syncedHash, existing.name || 'Admin', existing.id);
        userId = existing.id;
      } else {
        userId = randomUUID();
        const syncedHash = await hashPassword(envAdmin.password);
        qInsertUser.run(userId, 'Admin', email, syncedHash, 'admin', 1, '', null, new Date().toISOString());
      }
      const user = publicUser(qFindUserById.get(userId));
      const token = issueSession(userId);
      return { user, token };
    }

    const row = qFindUserByEmail.get(email);
    if (!row) {
      // Run dummy scrypt work to reduce user-enumeration timing signal
      await verifyPassword(password, 'scrypt$00000000000000000000000000000000$' + '0'.repeat(128));
      throw Object.assign(new Error('Invalid email or password.'), { status: 401 });
    }
    const ok = await verifyPassword(password, row.password_hash);
    if (!ok) {
      throw Object.assign(new Error('Invalid email or password.'), { status: 401 });
    }
    const user = publicUser(row);
    const token = issueSession(row.id);
    return { user, token };
  }

  function listUsers() {
    return qListUsers.all().map(publicUser);
  }

  function setUserAdminRole(actorUser, targetUserId, makeAdmin) {
    if (!actorUser) {
      throw Object.assign(new Error('Please sign in to continue.'), { status: 401 });
    }
    if (actorUser.role !== 'admin' || !actorUser.isPrimaryAdmin) {
      throw Object.assign(new Error('Only the primary admin can add or remove admins.'), { status: 403 });
    }
    const cleanTargetId = String(targetUserId ?? '').trim();
    if (!cleanTargetId) {
      throw Object.assign(new Error('Choose a valid user.'), { status: 400 });
    }
    if (typeof makeAdmin !== 'boolean') {
      throw Object.assign(new Error('Specify whether to grant or remove admin access.'), { status: 400 });
    }
    const target = qFindUserById.get(cleanTargetId);
    if (!target) {
      throw Object.assign(new Error('User not found.'), { status: 404 });
    }
    if (target.id === actorUser.id) {
      throw Object.assign(new Error('You cannot change your own admin role.'), { status: 400 });
    }
    const envAdmin = getEnvAdminConfig();
    if (Boolean(target.is_primary_admin) || (envAdmin && safeEqualString(target.email, envAdmin.email))) {
      throw Object.assign(new Error('The primary admin cannot be removed.'), { status: 403 });
    }
    qUpdateUserAdminRole.run(makeAdmin ? 'admin' : 'user', target.id);
    return publicUser(qFindUserById.get(target.id));
  }

  function listActiveSessions() {
    const now = Date.now();
    qDeleteExpired.run(now);
    const activeUsers = qListActiveSessions.all(now).map(r => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role === 'admin' ? 'admin' : 'user',
      isPrimaryAdmin: r.role === 'admin' && Boolean(r.is_primary_admin),
      city: r.city || '',
      sessionCount: Number(r.session_count || 0),
      signedInAt: r.signed_in_at,
      lastSeenAt: r.last_seen_at,
    }));
    const totalSessions = activeUsers.reduce((sum, u) => sum + u.sessionCount, 0);
    const recentLogins = qListRecentLogins.all().map(r => ({
      id: Number(r.id),
      userId: r.user_id,
      name: r.name,
      email: r.email,
      role: r.role === 'admin' ? 'admin' : 'user',
      isPrimaryAdmin: r.role === 'admin' && Boolean(r.is_primary_admin),
      eventType: r.event_type === 'signup' ? 'signup' : 'login',
      createdAt: r.created_at,
    }));
    return { activeUsers, totalSessions, recentLogins };
  }

  return {
    hasAdmin,
    status,
    getUserFromToken,
    getUserFromHeader,
    getAuthFromRequest,
    revokeToken,
    revokeHeader,
    signup,
    setupAdmin,
    login,
    listUsers,
    setUserAdminRole,
    listActiveSessions,
  };
}
