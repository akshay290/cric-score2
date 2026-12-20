import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function launch(dir, extraEnv = {}) {
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: root,
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', CRICKET_DATA_DIR: dir, ADMIN_EMAIL: '', ADMIN_PASSWORD: '', ...extraEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '', errors = '';
  child.stderr.on('data', chunk => { errors += chunk; });
  const url = await new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => { child.kill(); reject(new Error('Server did not start: ' + errors)); }, 20000);
    child.stdout.on('data', chunk => {
      output += chunk;
      const m = output.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (m) { clearTimeout(timer); resolveUrl(m[0]); }
    });
    child.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited ' + code + ': ' + errors)); });
  });
  return { child, url };
}

async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill();
  await exited;
}

test('workspace persists changes across server restarts with admin auth and delete support', { timeout: 60000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'cricket-scorer-test-'));
  let running;
  try {
    running = await launch(dir);
    const initial = await (await fetch(running.url + '/api/state')).json();
    assert.ok(initial.state.matches.length > 0);
    const initialPlayerCount = initial.state.players.length;

    // Unauthenticated mutations and push enrollment/testing are blocked
    const unauth = await fetch(running.url + '/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'createPlayer', payload: { name: 'Blocked', city: 'Pune', role: 'Bowler' } }),
    });
    assert.equal(unauth.status, 401);

    const unauthPushSub = await fetch(running.url + '/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: 'https://push.example.com/anon', keys: { p256dh: 'abc', auth: 'def' } }),
    });
    assert.equal(unauthPushSub.status, 401);

    const unauthPushTest = await fetch(running.url + '/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: 'https://push.example.com/anon', keys: { p256dh: 'abc', auth: 'def' } }),
    });
    assert.equal(unauthPushTest.status, 401);

    // One-time admin setup succeeds, emits HttpOnly partitioned cookie, and locks itself
    const adminRes = await fetch(running.url + '/api/auth/setup-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Club Admin', email: 'admin@club.test', password: 'StrongAdminPassword1!' }),
    });
    assert.equal(adminRes.status, 201);
    const setCookieHeader = adminRes.headers.get('set-cookie') || '';
    assert.match(setCookieHeader, /HttpOnly/);
    assert.match(setCookieHeader, /Secure/);
    assert.match(setCookieHeader, /SameSite=None/);
    assert.match(setCookieHeader, /Partitioned/);
    const adminCookie = setCookieHeader.split(';')[0];
    const { token: adminToken, user: adminUser } = await adminRes.json();
    assert.equal(adminUser.role, 'admin');

    const secondSetup = await fetch(running.url + '/api/auth/setup-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Intruder', email: 'evil@club.test', password: 'AnotherPassword1!' }),
    });
    assert.equal(secondSetup.status, 409);

    // Admin can create player
    const response = await fetch(running.url + '/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ type: 'createPlayer', payload: { name: 'Test Player', city: 'Pune', role: 'Bowler' } }),
    });
    assert.equal(response.status, 200);
    const { result } = await response.json();

    // CLI archive, restore, and delete continue to work
    const manage = (...args) => execFileSync(process.execPath, ['manage-data.mjs', ...args], { cwd: root, env: { ...process.env, CRICKET_DATA_DIR: dir }, stdio: 'pipe' });
    manage('archive', 'player', result.id);
    const archived = await (await fetch(running.url + '/api/state')).json();
    assert.ok(archived.state.players.find(p => p.id === result.id).archivedAt);
    manage('restore', 'player', result.id);
    const restoredPlayer = await (await fetch(running.url + '/api/state')).json();
    assert.equal(restoredPlayer.state.players.find(p => p.id === result.id).archivedAt, undefined);

    // Restart preserves both data and admin account
    await stop(running.child);
    running = await launch(dir);
    const restored = await (await fetch(running.url + '/api/state')).json();
    assert.equal(restored.state.players.find(p => p.id === result.id).name, 'Test Player');
    assert.equal(restored.state.players.length, initialPlayerCount + 1);

    // Existing admin session survives restart via Bearer token and via cookie
    const me = await (await fetch(running.url + '/api/auth/me', { headers: { Authorization: 'Bearer ' + adminToken } })).json();
    assert.equal(me.user.email, 'admin@club.test');
    assert.equal(me.adminSetupAvailable, false);
    const meCookieRes = await fetch(running.url + '/api/auth/me', { headers: { Cookie: adminCookie } });
    assert.match(meCookieRes.headers.get('set-cookie') || '', /Expires=/);
    const meCookie = await meCookieRes.json();
    assert.equal(meCookie.user.email, 'admin@club.test');

    // Cookie-authenticated mutations require same-origin Origin or X-Requested-With header
    const csrfBlocked = await fetch(running.url + '/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ type: 'deletePlayer', payload: { id: result.id } }),
    });
    assert.equal(csrfBlocked.status, 403);

    // Admin deletes player permanently via cookie-authenticated API with X-Requested-With
    const del = await fetch(running.url + '/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-Requested-With': 'Cric-Score' },
      body: JSON.stringify({ type: 'deletePlayer', payload: { id: result.id } }),
    });
    assert.equal(del.status, 200);
    const afterDelete = await (await fetch(running.url + '/api/state')).json();
    assert.equal(afterDelete.state.players.find(p => p.id === result.id), undefined);
    assert.equal(afterDelete.state.players.length, initialPlayerCount);

    // Regular user signs up and primary admin promotes, checks delegated access, blocks role management, then removes admin access
    const memberRes = await fetch(running.url + '/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Co Admin', email: 'coadmin@club.test', password: 'MemberPassword1!' }),
    });
    assert.equal(memberRes.status, 201);
    const { token: memberToken, user: memberUser } = await memberRes.json();

    const activePrimary = await (await fetch(running.url + '/api/admin/active-users', {
      headers: { Authorization: 'Bearer ' + adminToken },
    })).json();
    assert.equal(activePrimary.canManageAdmins, true);
    assert.ok(activePrimary.users.some(u => u.id === memberUser.id));

    const promoteRes = await fetch(running.url + '/api/admin/users/role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ userId: memberUser.id, makeAdmin: true }),
    });
    assert.equal(promoteRes.status, 200);
    assert.equal((await promoteRes.json()).user.role, 'admin');

    // Delegated admin can view active users and create a player, but cannot manage admin roles
    const activeCoAdmin = await (await fetch(running.url + '/api/admin/active-users', {
      headers: { Authorization: 'Bearer ' + memberToken },
    })).json();
    assert.equal(activeCoAdmin.canManageAdmins, false);
    assert.deepEqual(activeCoAdmin.users, []);

    const coRoleBlocked = await fetch(running.url + '/api/admin/users/role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + memberToken },
      body: JSON.stringify({ userId: adminUser.id, makeAdmin: false }),
    });
    assert.equal(coRoleBlocked.status, 403);

    const demoteRes = await fetch(running.url + '/api/admin/users/role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ userId: memberUser.id, makeAdmin: false }),
    });
    assert.equal(demoteRes.status, 200);
    assert.equal((await demoteRes.json()).user.role, 'user');

    // Logout revokes cookie session and clears the cookie
    const logoutRes = await fetch(running.url + '/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie, 'X-Requested-With': 'Cric-Score' },
      body: JSON.stringify({}),
    });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get('set-cookie') || '', /Max-Age=0/);
    const afterLogout = await (await fetch(running.url + '/api/auth/me', { headers: { Cookie: adminCookie } })).json();
    assert.equal(afterLogout.user, null);

    const home = await fetch(running.url + '/');
    assert.match(await home.text(), /Cricket Match Centre/);
  } finally {
    if (running) await stop(running.child);
    if (resolve(dir).startsWith(resolve(tmpdir()) + '\\') || resolve(dir).startsWith(resolve(tmpdir()) + '/')) rmSync(dir, { recursive: true, force: true });
  }
});
