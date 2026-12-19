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

    // Unauthenticated mutations are blocked
    const unauth = await fetch(running.url + '/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'createPlayer', payload: { name: 'Blocked', city: 'Pune', role: 'Bowler' } }),
    });
    assert.equal(unauth.status, 401);

    // One-time admin setup succeeds and locks itself
    const adminRes = await fetch(running.url + '/api/auth/setup-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Club Admin', email: 'admin@club.test', password: 'StrongAdminPassword1!' }),
    });
    assert.equal(adminRes.status, 201);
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

    // Existing admin session survives restart
    const me = await (await fetch(running.url + '/api/auth/me', { headers: { Authorization: 'Bearer ' + adminToken } })).json();
    assert.equal(me.user.email, 'admin@club.test');
    assert.equal(me.adminSetupAvailable, false);

    // Admin deletes player permanently via API
    const del = await fetch(running.url + '/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adminToken },
      body: JSON.stringify({ type: 'deletePlayer', payload: { id: result.id } }),
    });
    assert.equal(del.status, 200);
    const afterDelete = await (await fetch(running.url + '/api/state')).json();
    assert.equal(afterDelete.state.players.find(p => p.id === result.id), undefined);
    assert.equal(afterDelete.state.players.length, initialPlayerCount);

    const home = await fetch(running.url + '/');
    assert.match(await home.text(), /Cricket Match Centre/);
  } finally {
    if (running) await stop(running.child);
    if (resolve(dir).startsWith(resolve(tmpdir()) + '\\') || resolve(dir).startsWith(resolve(tmpdir()) + '/')) rmSync(dir, { recursive: true, force: true });
  }
});
