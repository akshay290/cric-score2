import * as webpush from 'web-push';
import { inningsState, oversText, teamFor, playerName } from './public/engine.js';

export function validateSubscription(sub) {
  if (!sub || typeof sub !== 'object') throw new Error('Invalid push subscription.');
  const endpoint = String(sub.endpoint || '').trim();
  let parsed;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error('Invalid push endpoint URL.');
  }
  if (parsed.protocol !== 'https:') throw new Error('Push endpoint must use HTTPS.');
  if (endpoint.length > 2048) throw new Error('Push endpoint is too long.');
  const p256dh = String(sub.keys?.p256dh || '').trim();
  const auth = String(sub.keys?.auth || '').trim();
  if (!p256dh || !auth || p256dh.length > 512 || auth.length > 256) {
    throw new Error('Push subscription keys are missing or invalid.');
  }
  return {
    endpoint,
    keys: { p256dh, auth },
  };
}

export function createPushStore(db, env = {}, sender = null) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      keys_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      user_id TEXT
    );
  `);

  const subCols = db.prepare('PRAGMA table_info(push_subscriptions)').all();
  if (!subCols.some(c => c.name === 'user_id')) {
    db.exec('ALTER TABLE push_subscriptions ADD COLUMN user_id TEXT');
  }

  const readConfig = db.prepare('SELECT value FROM push_config WHERE key = ?');
  const writeConfig = db.prepare('INSERT OR REPLACE INTO push_config (key, value) VALUES (?, ?)');
  const upsertSub = db.prepare('INSERT OR REPLACE INTO push_subscriptions (endpoint, keys_json, created_at, user_id) VALUES (?, ?, ?, ?)');
  const clearSubUser = db.prepare('UPDATE push_subscriptions SET user_id = NULL WHERE endpoint = ? AND user_id = ?');
  const removeSub = db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?');
  const listSubs = db.prepare('SELECT endpoint, keys_json FROM push_subscriptions');
  const countSubs = db.prepare('SELECT COUNT(*) AS count FROM push_subscriptions');

  let publicKey = String(env.VAPID_PUBLIC_KEY || '').trim();
  let privateKey = String(env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(env.VAPID_SUBJECT || 'mailto:admin@cric-score.local').trim();

  if (!publicKey || !privateKey) {
    const storedPub = readConfig.get('vapid_public_key')?.value;
    const storedPriv = readConfig.get('vapid_private_key')?.value;
    if (storedPub && storedPriv) {
      publicKey = storedPub;
      privateKey = storedPriv;
    } else {
      const generated = webpush.generateVAPIDKeys();
      publicKey = generated.publicKey;
      privateKey = generated.privateKey;
      writeConfig.run('vapid_public_key', publicKey);
      writeConfig.run('vapid_private_key', privateKey);
    }
  }

  const sendFn =
    sender ||
    ((sub, payloadJson) =>
      webpush.sendNotification(sub, payloadJson, {
        vapidDetails: { subject, publicKey, privateKey },
        TTL: 3600,
      }));

  async function sendToRows(rows, payload) {
    if (!rows.length) return { sent: 0, failed: 0, pruned: 0 };
    const body = JSON.stringify(payload);
    let sent = 0;
    let failed = 0;
    let pruned = 0;
    await Promise.all(
      rows.map(async row => {
        const sub = { endpoint: row.endpoint, keys: JSON.parse(row.keys_json) };
        try {
          await sendFn(sub, body);
          sent++;
        } catch (err) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            removeSub.run(row.endpoint);
            pruned++;
          } else {
            failed++;
          }
        }
      }),
    );
    return { sent, failed, pruned };
  }

  return {
    getPublicKey() {
      return publicKey;
    },
    subscriberCount() {
      return Number(countSubs.get()?.count || 0);
    },
    loggedInSubscriberCount() {
      try {
        const row = db.prepare(`
          SELECT COUNT(DISTINCT ps.endpoint) AS count
          FROM push_subscriptions ps
          JOIN sessions s ON s.user_id = ps.user_id
          WHERE s.expires_at > ?
        `).get(Date.now());
        return Number(row?.count || 0);
      } catch {
        return 0;
      }
    },
    adminSubscriberCount() {
      try {
        const row = db.prepare(`
          SELECT COUNT(DISTINCT ps.endpoint) AS count
          FROM push_subscriptions ps
          JOIN users u ON u.id = ps.user_id
          JOIN sessions s ON s.user_id = u.id
          WHERE u.role = 'admin' AND s.expires_at > ?
        `).get(Date.now());
        return Number(row?.count || 0);
      } catch {
        return 0;
      }
    },
    saveSubscription(raw, userId = null) {
      const sub = validateSubscription(raw);
      const cleanUserId = typeof userId === 'string' && userId.trim() ? userId.trim() : null;
      upsertSub.run(sub.endpoint, JSON.stringify(sub.keys), new Date().toISOString(), cleanUserId);
      return { ok: true, count: Number(countSubs.get()?.count || 0) };
    },
    clearSubscriptionUser(endpoint, userId) {
      const cleanEndpoint = String(endpoint || '').trim();
      const cleanUserId = typeof userId === 'string' ? userId.trim() : '';
      if (cleanEndpoint && cleanUserId) clearSubUser.run(cleanEndpoint, cleanUserId);
    },
    removeSubscription(endpoint) {
      const clean = String(endpoint || '').trim();
      if (clean) removeSub.run(clean);
      return { ok: true, count: Number(countSubs.get()?.count || 0) };
    },
    async sendToOne(rawSub, payload) {
      const sub = validateSubscription(rawSub);
      const body = JSON.stringify(payload);
      try {
        await sendFn(sub, body);
        return { ok: true };
      } catch (err) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          removeSub.run(sub.endpoint);
        }
        throw err;
      }
    },
    async broadcast(payload) {
      return sendToRows(listSubs.all(), payload);
    },
    async broadcastToLoggedIn(payload) {
      try {
        const rows = db.prepare(`
          SELECT DISTINCT ps.endpoint, ps.keys_json
          FROM push_subscriptions ps
          JOIN sessions s ON s.user_id = ps.user_id
          WHERE s.expires_at > ?
        `).all(Date.now());
        return await sendToRows(rows, payload);
      } catch {
        return { sent: 0, failed: 0, pruned: 0 };
      }
    },
    async broadcastToAdmins(payload) {
      try {
        const rows = db.prepare(`
          SELECT DISTINCT ps.endpoint, ps.keys_json
          FROM push_subscriptions ps
          JOIN users u ON u.id = ps.user_id
          JOIN sessions s ON s.user_id = u.id
          WHERE u.role = 'admin' AND s.expires_at > ?
        `).all(Date.now());
        return await sendToRows(rows, payload);
      } catch {
        return { sent: 0, failed: 0, pruned: 0 };
      }
    },
  };
}

export function buildMatchNotifications(type, prevState, nextState, payload = {}) {
  const notifications = [];
  if (type === 'startMatch' && payload.id) {
    const m = nextState.matches.find(x => x.id === payload.id);
    if (m) {
      const teamA = teamFor(nextState.teams, m.teamAId).name;
      const teamB = teamFor(nextState.teams, m.teamBId).name;
      notifications.push({
        title: 'Match started!',
        body: `${teamA} vs ${teamB} is now live (${m.overs} overs).`,
        url: `/#match/${m.id}`,
        tag: `match-start-${m.id}`,
      });
    }
    return notifications;
  }

  if (type !== 'ball' || !payload.id) return notifications;
  const prevMatch = prevState?.matches?.find(x => x.id === payload.id);
  const nextMatch = nextState?.matches?.find(x => x.id === payload.id);
  if (!prevMatch || !nextMatch) return notifications;

  const teamA = teamFor(nextState.teams, nextMatch.teamAId).name;
  const teamB = teamFor(nextState.teams, nextMatch.teamBId).name;

  // Check if match just completed
  if (prevMatch.status !== 'completed' && nextMatch.status === 'completed') {
    notifications.push({
      title: `${teamA} vs ${teamB} — Result`,
      body: nextMatch.result || 'Match completed.',
      url: `/#match/${nextMatch.id}`,
      tag: `match-result-${nextMatch.id}`,
    });
    return notifications;
  }

  const inningsIndex = Math.max(0, (prevMatch.innings?.length || 1) - 1);
  const prevInnings = prevMatch.innings?.[inningsIndex] ? inningsState(prevMatch, inningsIndex, prevState.teams) : null;
  const nextInnings = nextMatch.innings?.[inningsIndex] ? inningsState(nextMatch, inningsIndex, nextState.teams) : null;
  if (!prevInnings || !nextInnings) return notifications;

  const battingTeam = teamFor(nextState.teams, nextInnings.battingTeamId).name;
  const scoreLine = `${battingTeam} ${nextInnings.runs}/${nextInnings.wickets} (${oversText(nextInnings.balls)} ov)`;

  // Wicket alert
  if (nextInnings.wickets > prevInnings.wickets) {
    const latestFall = nextInnings.falls.at(-1);
    const batter = latestFall ? playerName(nextState.players, latestFall.playerId) : 'Batter';
    notifications.push({
      title: `WICKET! ${batter} out`,
      body: scoreLine,
      url: `/#match/${nextMatch.id}`,
      tag: `match-wicket-${nextMatch.id}`,
    });
    return notifications;
  }

  // Batter 50 / 100 milestone alert
  for (const [id, curr] of Object.entries(nextInnings.batting)) {
    const before = prevInnings.batting[id];
    if (!before) continue;
    const batter = playerName(nextState.players, id);
    if (before.runs < 100 && curr.runs >= 100) {
      notifications.push({
        title: `CENTURY! ${batter} (${curr.runs})`,
        body: scoreLine,
        url: `/#match/${nextMatch.id}`,
        tag: `milestone-${nextMatch.id}-${id}-100`,
      });
    } else if (before.runs < 50 && curr.runs >= 50) {
      notifications.push({
        title: `FIFTY! ${batter} (${curr.runs})`,
        body: scoreLine,
        url: `/#match/${nextMatch.id}`,
        tag: `milestone-${nextMatch.id}-${id}-50`,
      });
    }
  }

  return notifications;
}
