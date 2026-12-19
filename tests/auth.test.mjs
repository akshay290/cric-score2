import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createAuthStore, checkActionAccess, hashPassword, verifyPassword } from '../auth.mjs';
import { applyAction } from '../actions.mjs';

function makeAuthDb(env = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  const auth = createAuthStore(db, env);
  return { db, auth };
}

test('password hashing uses salted scrypt and verifies accurately', async () => {
  const h1 = await hashPassword('CorrectHorse99!');
  const h2 = await hashPassword('CorrectHorse99!');
  assert.notEqual(h1, h2);
  assert.equal(await verifyPassword('CorrectHorse99!', h1), true);
  assert.equal(await verifyPassword('WrongPassword!', h1), false);
});

test('self-signup always creates regular user role and cannot self-escalate', async () => {
  const { auth } = makeAuthDb();
  assert.equal(auth.status().adminSetupAvailable, true);
  const { user, token } = await auth.signup({
    name: 'Regular Player',
    email: 'USER@Example.com',
    password: 'MemberPassword1!',
    role: 'admin',
  });
  assert.equal(user.role, 'user');
  assert.equal(user.email, 'user@example.com');
  assert.equal(auth.getUserFromHeader('Bearer ' + token).id, user.id);

  // Regular user is denied team, player, match, scoring, tournament, and listing mutations
  for (const action of [
    'createTeam', 'editTeam', 'archiveTeam', 'restoreTeam', 'deleteTeam',
    'createPlayer', 'editPlayer', 'archivePlayer', 'restorePlayer', 'deletePlayer',
    'createMatch', 'startMatch', 'ball', 'undo', 'bowler', 'openers', 'endInnings', 'editBall', 'editMatch', 'stream',
    'archiveMatch', 'restoreMatch', 'deleteMatch',
    'createTournament', 'editTournament', 'archiveTournament', 'restoreTournament', 'deleteTournament',
    'listing', 'editListing', 'archiveListing', 'restoreListing', 'deleteListing',
  ]) {
    assert.equal(checkActionAccess(action, user).status, 403, `Expected 403 for ${action}`);
  }

  // Regular user is allowed social, profile, and demo order actions
  assert.equal(checkActionAccess('post', user).ok, true);
  assert.equal(checkActionAccess('follow', user).ok, true);
  assert.equal(checkActionAccess('like', user).ok, true);
  assert.equal(checkActionAccess('profile', user).ok, true);
  assert.equal(checkActionAccess('order', user).ok, true);

  // Guest gets 401
  assert.equal(checkActionAccess('createTeam', null).status, 401);
  assert.equal(checkActionAccess('createMatch', null).status, 401);
  assert.equal(checkActionAccess('ball', null).status, 401);
  assert.equal(checkActionAccess('createTournament', null).status, 401);
  assert.equal(checkActionAccess('listing', null).status, 401);
  assert.equal(checkActionAccess('deleteTournament', null).status, 401);
  assert.equal(checkActionAccess('deleteMatch', null).status, 401);
  assert.equal(checkActionAccess('post', null).status, 401);

  // Logout revokes token
  auth.revokeHeader('Bearer ' + token);
  assert.equal(auth.getUserFromHeader('Bearer ' + token), null);
});

test('admin setup locks permanently and env admin overrides setup', async () => {
  const { auth } = makeAuthDb();
  const admin = await auth.setupAdmin({ name: 'Owner', email: 'owner@club.com', password: 'OwnerPassword1!' });
  assert.equal(admin.user.role, 'admin');
  assert.equal(auth.status().adminSetupAvailable, false);
  await assert.rejects(() => auth.setupAdmin({ name: 'Second', email: 'second@club.com', password: 'SecondPassword1!' }), /already been set up/);
  for (const action of [
    'deleteTeam', 'createPlayer',
    'createMatch', 'startMatch', 'ball', 'undo', 'bowler', 'openers', 'endInnings', 'editBall', 'editMatch', 'stream',
    'archiveMatch', 'restoreMatch', 'deleteMatch',
    'createTournament', 'editTournament', 'archiveTournament', 'restoreTournament', 'deleteTournament',
    'listing', 'editListing',
  ]) {
    assert.equal(checkActionAccess(action, admin.user).ok, true, `Expected admin ok for ${action}`);
  }

  const envAuth = makeAuthDb({ ADMIN_EMAIL: 'boss@club.com', ADMIN_PASSWORD: 'EnvBossPassword1!' }).auth;
  assert.equal(envAuth.status().adminSetupAvailable, false);
  assert.equal(envAuth.status().envAdminActive, true);
  await assert.rejects(() => envAuth.setupAdmin({ name: 'Nope', email: 'nope@club.com', password: 'NopePassword1!' }), /environment variables/);
  const envLogin = await envAuth.login({ email: 'boss@club.com', password: 'EnvBossPassword1!' });
  assert.equal(envLogin.user.role, 'admin');
  await assert.rejects(() => envAuth.login({ email: 'boss@club.com', password: 'WrongPassword!' }), /Invalid/);
});

test('archive, restore, and delete actions clean references safely', () => {
  const state = {
    teams: [{ id: 't1', name: 'Alpha', short: 'ALP', city: 'Pune', playerIds: ['p1'] }],
    players: [{ id: 'p1', name: 'Player One', city: 'Pune', role: 'Batter', teamId: 't1' }],
    matches: [],
    tournaments: [{ id: 'tr1', name: 'Cup', teamIds: ['t1'] }],
    listings: [],
    profiles: [{ id: 'pr1', name: 'Profile', playerId: 'p1' }],
    posts: [],
    follows: [{ actor: 'u1', target: 'p1' }, { actor: 'u1', target: 't1' }],
    orders: [],
  };

  applyAction(state, 'archivePlayer', { id: 'p1' });
  assert.ok(state.players[0].archivedAt);
  applyAction(state, 'restorePlayer', { id: 'p1' });
  assert.equal(state.players[0].archivedAt, undefined);

  applyAction(state, 'deletePlayer', { id: 'p1' });
  assert.equal(state.players.length, 0);
  assert.deepEqual(state.teams[0].playerIds, []);
  assert.equal(state.profiles[0].playerId, null);
  assert.equal(state.follows.some(f => f.target === 'p1'), false);

  // Team referenced by match requires force flag to permanently delete
  state.matches.push({ id: 'm1', teamAId: 't1', teamBId: 't2' });
  assert.throws(() => applyAction(state, 'deleteTeam', { id: 't1' }), /Archive/);
  applyAction(state, 'deleteTeam', { id: 't1', force: true });
  assert.equal(state.teams.length, 0);
  assert.deepEqual(state.tournaments[0].teamIds, []);
  assert.equal(state.follows.some(f => f.target === 't1'), false);
});

test('admin archive, restore, and delete actions handle tournaments and matches safely', () => {
  const state = {
    teams: [{ id: 't1', name: 'Alpha' }, { id: 't2', name: 'Beta' }],
    players: [],
    tournaments: [
      { id: 'tr1', name: 'Summer Cup', teamIds: ['t1', 't2'] },
      { id: 'tr2', name: 'Winter Cup', teamIds: ['t1', 't2'] },
    ],
    matches: [
      { id: 'm1', tournamentId: 'tr1', teamAId: 't1', teamBId: 't2' },
      { id: 'm2', tournamentId: 'tr2', teamAId: 't1', teamBId: 't2' },
      { id: 'm3', tournamentId: null, teamAId: 't1', teamBId: 't2' },
    ],
    listings: [],
    profiles: [],
    posts: [],
    follows: [
      { actor: 'u1', target: 'tr1' },
      { actor: 'u1', target: 'tr2' },
      { actor: 'u1', target: 'm2' },
      { actor: 'u1', target: 'm3' },
    ],
    orders: [],
  };

  // Archive and restore tournament
  applyAction(state, 'archiveTournament', { id: 'tr1' });
  assert.ok(state.tournaments[0].archivedAt);
  applyAction(state, 'restoreTournament', { id: 'tr1' });
  assert.equal(state.tournaments[0].archivedAt, undefined);

  // Archive and restore match
  applyAction(state, 'archiveMatch', { id: 'm3' });
  assert.ok(state.matches.find(m => m.id === 'm3').archivedAt);
  applyAction(state, 'restoreMatch', { id: 'm3' });
  assert.equal(state.matches.find(m => m.id === 'm3').archivedAt, undefined);

  // Deleting tournament with linked matches requires force
  assert.throws(() => applyAction(state, 'deleteTournament', { id: 'tr1' }), /Archive/);

  // Force delete without deleteMatches keeps match as friendly (tournamentId = null)
  const r1 = applyAction(state, 'deleteTournament', { id: 'tr1', force: true });
  assert.equal(r1.removedMatches, 0);
  assert.equal(state.tournaments.some(t => t.id === 'tr1'), false);
  assert.equal(state.matches.find(m => m.id === 'm1').tournamentId, null);
  assert.equal(state.follows.some(f => f.target === 'tr1'), false);

  // Force delete with deleteMatches removes linked matches and their follows
  const r2 = applyAction(state, 'deleteTournament', { id: 'tr2', force: true, deleteMatches: true });
  assert.equal(r2.removedMatches, 1);
  assert.equal(state.tournaments.some(t => t.id === 'tr2'), false);
  assert.equal(state.matches.some(m => m.id === 'm2'), false);
  assert.equal(state.follows.some(f => f.target === 'tr2' || f.target === 'm2'), false);

  // Delete standalone match cleans follows
  applyAction(state, 'deleteMatch', { id: 'm3' });
  assert.equal(state.matches.some(m => m.id === 'm3'), false);
  assert.equal(state.follows.some(f => f.target === 'm3'), false);

  // Archive, restore, and delete listing (e.g., ground)
  state.listings.push({ id: 'g1', type: 'Grounds', name: 'Test Oval', city: 'Pune' });
  state.follows.push({ actor: 'u1', target: 'g1' });
  applyAction(state, 'archiveListing', { id: 'g1' });
  assert.ok(state.listings[0].archivedAt);
  applyAction(state, 'restoreListing', { id: 'g1' });
  assert.equal(state.listings[0].archivedAt, undefined);
  applyAction(state, 'deleteListing', { id: 'g1' });
  assert.equal(state.listings.length, 0);
  assert.equal(state.follows.some(f => f.target === 'g1'), false);
});

test('listActiveSessions tracks logged-in users, devices, recent logins, and omits sensitive fields', async () => {
  const { auth } = makeAuthDb();
  const admin = await auth.setupAdmin({ name: 'Boss', email: 'boss@club.com', password: 'BossPassword1!' });
  const m1 = await auth.signup({ name: 'Akshay', email: 'akshay@club.com', password: 'PlayerPassword1!' });
  const m1Second = await auth.login({ email: 'akshay@club.com', password: 'PlayerPassword1!' });

  let snapshot = auth.listActiveSessions();
  assert.equal(snapshot.activeUsers.length, 2);
  assert.equal(snapshot.totalSessions, 3);
  const akshayRow = snapshot.activeUsers.find(u => u.id === m1.user.id);
  assert.equal(akshayRow.sessionCount, 2);
  assert.equal(akshayRow.password_hash, undefined);
  assert.equal(akshayRow.token_hash, undefined);
  assert.equal(snapshot.recentLogins[0].eventType, 'login');
  assert.equal(snapshot.recentLogins[1].eventType, 'signup');
  assert.ok(snapshot.activeUsers.some(u => u.id === admin.user.id));

  // Logging out one device keeps the other active
  auth.revokeHeader('Bearer ' + m1.token);
  snapshot = auth.listActiveSessions();
  assert.equal(snapshot.activeUsers.find(u => u.id === m1.user.id).sessionCount, 1);

  // Logging out remaining device removes user from currently logged-in list
  auth.revokeHeader('Bearer ' + m1Second.token);
  snapshot = auth.listActiveSessions();
  assert.equal(snapshot.activeUsers.some(u => u.id === m1.user.id), false);
  assert.equal(snapshot.activeUsers.length, 1);
});
