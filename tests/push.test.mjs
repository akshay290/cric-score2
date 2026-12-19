import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createPushStore, validateSubscription, buildMatchNotifications } from '../push.mjs';

function makeValidSub(endpoint = 'https://fcm.googleapis.com/fcm/send/abc123') {
  return {
    endpoint,
    keys: {
      p256dh: 'BOkExamplePublicKeyBase64ValueForTesting123456',
      auth: 'ExampleAuthSecret123',
    },
  };
}

test('validateSubscription accepts HTTPS subscriptions and rejects invalid ones', () => {
  const valid = validateSubscription(makeValidSub());
  assert.equal(valid.endpoint, 'https://fcm.googleapis.com/fcm/send/abc123');
  assert.throws(() => validateSubscription(makeValidSub('http://insecure.example.com/push')), /HTTPS/);
  assert.throws(() => validateSubscription({ endpoint: 'https://ok.example.com/p', keys: {} }), /keys/);
  assert.throws(() => validateSubscription(null), /Invalid/);
});

test('createPushStore persists VAPID keys, stores subscriptions, broadcasts, and prunes expired endpoints', async () => {
  const db = new DatabaseSync(':memory:');
  const delivered = [];
  const store = createPushStore(db, {}, async (sub, body) => {
    if (sub.endpoint.includes('expired')) {
      throw Object.assign(new Error('Gone'), { statusCode: 410 });
    }
    delivered.push({ endpoint: sub.endpoint, payload: JSON.parse(body) });
  });

  const pub1 = store.getPublicKey();
  assert.ok(pub1.length > 20);

  // Re-opening against the same DB preserves the generated VAPID keypair
  const reopened = createPushStore(db, {}, async () => {});
  assert.equal(reopened.getPublicKey(), pub1);

  store.saveSubscription(makeValidSub('https://push.example.com/active'));
  store.saveSubscription(makeValidSub('https://push.example.com/expired'));
  assert.equal(store.subscriberCount(), 2);

  const stats = await store.broadcast({ title: 'WICKET!', body: 'Test update', url: '/#match/m1' });
  assert.equal(stats.sent, 1);
  assert.equal(stats.pruned, 1);
  assert.equal(stats.failed, 0);
  assert.equal(store.subscriberCount(), 1);
  assert.equal(delivered[0].payload.title, 'WICKET!');

  store.removeSubscription('https://push.example.com/active');
  assert.equal(store.subscriberCount(), 0);
});

test('buildMatchNotifications triggers on start, wickets, milestones, and results', () => {
  const teams = [
    { id: 'tA', name: 'Team Khushbu', short: 'TKB', playerIds: ['p1', 'p2'] },
    { id: 'tB', name: 'Team Ashok', short: 'TAJ', playerIds: ['b1', 'b2'] },
  ];
  const players = [
    { id: 'p1', name: 'Akshay' },
    { id: 'p2', name: 'Vikky' },
  ];
  const baseMatch = {
    id: 'm1',
    teamAId: 'tA',
    teamBId: 'tB',
    overs: 10,
    status: 'live',
    result: '',
    innings: [{ battingTeamId: 'tA', openers: ['p1', 'p2'], events: [] }],
  };

  // Start match
  const startAlerts = buildMatchNotifications(
    'startMatch',
    { teams, players, matches: [{ ...baseMatch, status: 'upcoming' }] },
    { teams, players, matches: [baseMatch] },
    { id: 'm1' },
  );
  assert.equal(startAlerts.length, 1);
  assert.equal(startAlerts[0].title, 'Match started!');

  // Fifty milestone: Over 1 has 6x6 by p1 (36 runs, rotates to p2), Over 2 starts with 1 by p2 (back to p1), then 2x6 by p1 (48 runs) -> +4 = 52
  const fiftyEvents = [
    ...Array.from({ length: 6 }, () => ({ runs: 6, bowlerId: 'b1' })),
    { runs: 1, bowlerId: 'b1' },
    { runs: 6, bowlerId: 'b1' },
    { runs: 6, bowlerId: 'b1' },
  ];
  const prevFifty = { ...baseMatch, innings: [{ battingTeamId: 'tA', openers: ['p1', 'p2'], events: fiftyEvents }] };
  const nextFifty = { ...baseMatch, innings: [{ battingTeamId: 'tA', openers: ['p1', 'p2'], events: [...fiftyEvents, { runs: 4, bowlerId: 'b1' }] }] };
  const fiftyAlerts = buildMatchNotifications(
    'ball',
    { teams, players, matches: [prevFifty] },
    { teams, players, matches: [nextFifty] },
    { id: 'm1' },
  );
  assert.equal(fiftyAlerts.length, 1);
  assert.match(fiftyAlerts[0].title, /FIFTY! Akshay/);

  // Wicket alert
  const nextWicket = { ...baseMatch, innings: [{ battingTeamId: 'tA', openers: ['p1', 'p2'], events: [{ runs: 0, wicket: 'Bowled', bowlerId: 'b1' }] }] };
  const wicketAlerts = buildMatchNotifications(
    'ball',
    { teams, players, matches: [baseMatch] },
    { teams, players, matches: [nextWicket] },
    { id: 'm1' },
  );
  assert.equal(wicketAlerts.length, 1);
  assert.match(wicketAlerts[0].title, /WICKET! Akshay/);

  // Match completed alert
  const completed = { ...baseMatch, status: 'completed', result: 'Team Khushbu won by 10 runs' };
  const resultAlerts = buildMatchNotifications(
    'ball',
    { teams, players, matches: [baseMatch] },
    { teams, players, matches: [completed] },
    { id: 'm1' },
  );
  assert.equal(resultAlerts.length, 1);
  assert.equal(resultAlerts[0].body, 'Team Khushbu won by 10 runs');
});

test('broadcastToAdmins delivers alerts strictly to admin-linked subscriptions and clears on logout', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, role TEXT NOT NULL);
    INSERT INTO users (id, role) VALUES ('u-admin', 'admin'), ('u-member', 'user');
  `);
  const delivered = [];
  const store = createPushStore(db, {}, async (sub, body) => {
    delivered.push({ endpoint: sub.endpoint, payload: JSON.parse(body) });
  });

  store.saveSubscription(makeValidSub('https://push.example.com/admin'), 'u-admin');
  store.saveSubscription(makeValidSub('https://push.example.com/member'), 'u-member');
  store.saveSubscription(makeValidSub('https://push.example.com/anon'), null);

  assert.equal(store.subscriberCount(), 3);
  assert.equal(store.adminSubscriberCount(), 1);

  const stats = await store.broadcastToAdmins({ title: 'User logged in', body: 'Member signed in.' });
  assert.equal(stats.sent, 1);
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].endpoint, 'https://push.example.com/admin');

  // Regular user cannot unlink admin's push subscription
  store.clearSubscriptionUser('https://push.example.com/admin', 'u-member');
  assert.equal(store.adminSubscriberCount(), 1);

  // Admin logout unlinks only the admin's subscription
  store.clearSubscriptionUser('https://push.example.com/admin', 'u-admin');
  assert.equal(store.adminSubscriberCount(), 0);
  assert.equal(store.subscriberCount(), 3);
});

