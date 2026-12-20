export const oversText = balls => Math.floor(balls / 6) + '.' + balls % 6;
export const isActive = item => Boolean(item && !item.archivedAt);
export const rate = (runs, balls) => balls ? (runs * 6 / balls).toFixed(2) : '0.00';
export const extraNames = { wide: 'Wd', noBall: 'Nb', bye: 'B', legBye: 'Lb' };
export const ALLOWED_BAT_RUNS = [0, 1, 2, 4, 6];
export const ALLOWED_EXTRA_RUNS = [1, 2, 4];
export const wicketTypes = ['Bowled', 'Caught', 'LBW', 'Run out', 'Stumped', 'Hit wicket'];
export const isSingleBatter = match => match?.battingMode === 'single';
export const battingModeLabel = match => isSingleBatter(match) ? 'Single batter' : 'Standard (2 batters)';
export function teamFor(teams, id) { return teams.find(t => t.id === id) || { id, name: 'Unknown team', short: 'UNK', playerIds: [] }; }
export function playerName(players, id) { return players.find(p => p.id === id)?.name || 'Unknown player'; }
export function lineup(match, teams, id) { return match.lineups?.[id] || teamFor(teams, id).playerIds || []; }
export function bowlingOptions(lineups, players) {
  const priority = { Bowler: 0, 'All-rounder': 1, Batter: 2, Wicketkeeper: 3 };
  return Object.fromEntries(Object.entries(lineups).map(([teamId, ids]) => {
    const sorted = ids.slice().sort((a,b) => (priority[players.find(p=>p.id===a)?.role] ?? 2) - (priority[players.find(p=>p.id===b)?.role] ?? 2));
    return [teamId, sorted.slice(0, 5)];
  }));
}
export function initialInnings(teamId) { return { battingTeamId: teamId, events: [] }; }
export function startMatch(match) {
  const winner = match.tossWinnerId || match.teamAId;
  const other = winner === match.teamAId ? match.teamBId : match.teamAId;
  const batting = match.tossDecision === 'bowl' ? other : winner;
  match.innings = [initialInnings(batting)];
  match.status = 'live'; match.bowlerId = null; match.result = ''; match.revision = (match.revision || 0) + 1;
}
export function eventLabel(e) {
  if (e.kind === 'swap') return 'Strike changed';
  const extra = extraNames[e.extra] || '';
  const value = e.extra ? (e.extra === 'wide' ? (e.extraRuns || 1) : e.extra === 'noBall' ? 1 + (e.runs || 0) : e.extraRuns || 1) : e.runs || 0;
  if (e.wicket) return 'W';
  if (extra) return (value > 1 ? value : '') + extra;
  return String(value);
}
export function inningsState(match, index, teams) {
  const innings = match.innings?.[index];
  if (!innings) return null;
  const battingTeamId = innings.battingTeamId;
  const bowlingTeamId = battingTeamId === match.teamAId ? match.teamBId : match.teamAId;
  const roster = lineup(match, teams, battingTeamId);
  const single = isSingleBatter(match);
  const openers = (innings.openers || []).filter(id => roster.includes(id));
  const openersSelected = single ? openers.length === 1 : (openers.length === 2 && openers[0] !== openers[1]);
  const battingOrder = openersSelected ? [...openers, ...roster.filter(id => !openers.includes(id))] : roster;
  const bowlingOrder = lineup(match, teams, bowlingTeamId);
  const batting = Object.fromEntries(battingOrder.map(id => [id, { id, runs: 0, balls: 0, fours: 0, sixes: 0, out: '' }]));
  const bowling = Object.fromEntries(bowlingOrder.map(id => [id, { id, balls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0, maidens: 0 }]));
  let striker = battingOrder[0], nonStriker = single ? null : battingOrder[1];
  const used = new Set([striker, nonStriker].filter(Boolean));
  let runs = 0, wickets = 0, balls = 0, extras = 0, lastBowler = null;
  const falls = [], timeline = [], overRuns = [], overBowlers = {}, overBowlerRuns = {}, shots = [];
  for (const [eventIndex, e] of (innings.events || []).entries()) {
    if (e.kind === 'swap') { if (!single) [striker, nonStriker] = [nonStriker, striker]; continue; }
    const beforeStriker = striker;
    const legal = !['wide', 'noBall'].includes(e.extra);
    const batRuns = e.extra && e.extra !== 'noBall' ? 0 : (e.runs || 0);
    const extraRuns = e.extra === 'wide' ? (e.extraRuns || 1) : e.extra === 'noBall' ? 1 : e.extra ? (e.extraRuns || 1) : 0;
    const total = batRuns + extraRuns;
    const bowlerId = e.bowlerId || bowlingOrder[0];
    lastBowler = bowlerId;
    runs += total; extras += extraRuns;
    if (legal) { balls++; if (batting[striker]) batting[striker].balls++; }
    if (batting[striker]) {
      batting[striker].runs += batRuns;
      if (batRuns === 4) batting[striker].fours++;
      if (batRuns === 6) batting[striker].sixes++;
    }
    if (bowling[bowlerId]) {
      const b = bowling[bowlerId];
      if (legal) b.balls++;
      if (!['bye', 'legBye'].includes(e.extra)) {
        b.runs += total;
        const overKey = Math.floor((balls - (legal ? 1 : 0)) / 6) + ':' + bowlerId;
        overBowlerRuns[overKey] = (overBowlerRuns[overKey] || 0) + total;
      }
      if (e.extra === 'wide') b.wides += extraRuns;
      if (e.extra === 'noBall') b.noBalls++;
    }
    if (e.wicket) {
      const dismissedRole = single ? 'striker' : e.out;
      const outId = dismissedRole === 'nonStriker' ? nonStriker : striker;
      if (outId && batting[outId]) {
        wickets++;
        batting[outId].out = e.wicket;
        batting[outId].bowlerId = bowlerId;
        batting[outId].fielderId = e.fielderId || null;
        if (bowling[bowlerId] && e.wicket !== 'Run out') bowling[bowlerId].wickets++;
        falls.push({ runs, wickets, balls, playerId: outId });
        const incoming = (e.nextBatterId && battingOrder.includes(e.nextBatterId) && !used.has(e.nextBatterId))
          ? e.nextBatterId
          : battingOrder.find(id => !used.has(id));
        if (incoming) used.add(incoming);
        if (dismissedRole === 'nonStriker') nonStriker = incoming;
        else striker = incoming;
      }
    }
    const running = e.extra === 'wide' ? extraRuns - 1 : e.extra === 'noBall' ? batRuns : e.extra ? extraRuns : batRuns;
    if (!single && running % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
    const overIndex = Math.floor((balls - (legal ? 1 : 0)) / 6);
    overRuns[overIndex] = (overRuns[overIndex] || 0) + total;
    overBowlers[overIndex] = bowlerId;
    timeline.push({ ...e, eventIndex, legal, total, score: runs, wickets, balls, over: overIndex, strikerId: beforeStriker, label: eventLabel(e), bowlerId });
    if (e.direction != null && batRuns > 0) shots.push({ direction: Number(e.direction), runs: batRuns, playerId: beforeStriker });
    if (!single && legal && balls % 6 === 0) [striker, nonStriker] = [nonStriker, striker];
  }
  for (const [key, value] of Object.entries(overBowlerRuns)) {
    const [over, id] = key.split(':');
    if (value === 0 && bowling[id] && balls >= (Number(over) + 1) * 6) bowling[id].maidens++;
  }
  const candidates = (match.bowlingOptions?.[bowlingTeamId] || bowlingOrder.slice(-5)).filter(id => bowlingOrder.includes(id));
  const rotation = candidates.length > 1 ? candidates : bowlingOrder;
  let defaultBowler = rotation[0] || bowlingOrder[0];
  if (balls > 0 && balls % 6 === 0 && lastBowler) {
    const idx = rotation.indexOf(lastBowler);
    defaultBowler = rotation[(idx + 1) % rotation.length] || lastBowler;
  } else if (lastBowler) defaultBowler = lastBowler;
  const currentBowlerId = (index === match.innings.length - 1 && match.bowlerId) || defaultBowler;
  const currentOver = Math.floor(balls / 6);
  const overStarted = timeline.some(e => e.over === currentOver);
  const isCurrentInnings = index === match.innings.length - 1;
  const overComplete = Boolean(timeline.length > 0 && balls > 0 && balls % 6 === 0 && !overStarted);
  const lastCompletedBowlerId = overComplete ? (overBowlers[currentOver - 1] || lastBowler || null) : null;
  const prevCompletedBowlerId = overComplete && currentOver >= 2 ? (overBowlers[currentOver - 2] || null) : null;
  const blockedBowlerId = (overComplete && lastCompletedBowlerId && prevCompletedBowlerId && lastCompletedBowlerId === prevCompletedBowlerId) ? lastCompletedBowlerId : null;
  const bowlerSelected = Boolean(!isCurrentInnings || match.bowlerId || timeline.some(e => e.over === currentOver));
  const needsInningsSetup = Boolean(isCurrentInnings && !timeline.length && (!openersSelected || !match.bowlerId));
  const target = index === 1 ? inningsState(match, 0, teams).runs + 1 : null;
  const maxWickets = single ? Math.max(1, battingOrder.length) : Math.max(1, battingOrder.length - 1);
  const allOut = wickets >= maxWickets;
  const availableBatters = battingOrder.filter(id => !used.has(id));
  const finished = Boolean(innings.forcedEnd || balls >= match.overs * 6 || allOut || (target != null && runs >= target));
  const needsNextBowler = Boolean(isCurrentInnings && !finished && overComplete && !match.bowlerId);
  return { battingTeamId, bowlingTeamId, battingOrder, bowlingOrder, batting, bowling, striker, nonStriker, currentBowlerId, runs, wickets, balls, extras, falls, timeline, overRuns, shots, target, allOut, finished, overStarted, overComplete, lastCompletedBowlerId, blockedBowlerId, availableBatters, openersSelected, bowlerSelected, needsInningsSetup, needsNextBowler, singleBatter: single, maxWickets };
}
export function matchResult(match, teams) {
  if (!match.innings || match.innings.length < 2) return '';
  const a = inningsState(match, 0, teams), b = inningsState(match, 1, teams);
  if (b.runs === a.runs) return 'Match tied';
  if (b.runs > a.runs) {
    const remaining = Math.max(0, (isSingleBatter(match) ? b.battingOrder.length : b.battingOrder.length - 1) - b.wickets);
    return teamFor(teams, b.battingTeamId).name + ' won by ' + remaining + ' wicket' + (remaining === 1 ? '' : 's');
  }
  return teamFor(teams, a.battingTeamId).name + ' won by ' + (a.runs - b.runs) + ' runs';
}
export function settleMatch(match, teams) {
  const i = match.innings.length - 1;
  const s = inningsState(match, i, teams);
  if (!s?.finished) { match.status = 'live'; match.result = ''; return; }
  if (i === 0) {
    const next = s.bowlingTeamId;
    match.innings.push(initialInnings(next)); match.bowlerId = null; match.status = 'live'; match.result = '';
  } else { match.status = 'completed'; match.result = matchResult(match, teams); match.bowlerId = null; }
}
export function appendBall(match, ball, teams) {
  if (match.status !== 'live') throw new Error('Start the match before scoring.');
  const i = match.innings.length - 1, s = inningsState(match, i, teams);
  if (!s || s.finished) throw new Error('This innings has ended.');
  const e = { ...ball, bowlerId: s.currentBowlerId };
  match.innings[i].events.push(e);
  if (e.kind !== 'swap' && !['wide', 'noBall'].includes(e.extra) && (s.balls + 1) % 6 === 0) match.bowlerId = null;
  settleMatch(match, teams);
  match.revision = (match.revision || 0) + 1;
}
export function undoBall(match, teams) {
  if (!match.innings?.length) throw new Error('There is no ball to undo.');
  if (match.innings.length > 1 && !match.innings.at(-1).events.length && !match.innings.at(-1).forcedEnd) match.innings.pop();
  const innings = match.innings.at(-1);
  if (innings.forcedEnd) delete innings.forcedEnd;
  else if (innings.events.length) innings.events.pop();
  else throw new Error('There is no ball to undo.');
  match.status = 'live'; match.result = ''; match.bowlerId = null;
  match.revision = (match.revision || 0) + 1;
}
export function standings(tournament, matches, teams) {
  const rows = (tournament.teamIds || []).map(id => ({ id, played: 0, wins: 0, losses: 0, ties: 0, points: 0, forRuns: 0, forBalls: 0, againstRuns: 0, againstBalls: 0, nrr: 0 }));
  for (const m of matches.filter(x => x.tournamentId === tournament.id && x.status === 'completed' && x.innings?.length === 2)) {
    const a = inningsState(m, 0, teams), b = inningsState(m, 1, teams);
    const x = rows.find(r => r.id === a.battingTeamId), y = rows.find(r => r.id === b.battingTeamId);
    if (!x || !y) continue;
    x.played++; y.played++;
    if (a.runs === b.runs) { x.ties++; y.ties++; x.points++; y.points++; }
    else { const win = a.runs > b.runs ? x : y, lose = win === x ? y : x; win.wins++; win.points += 2; lose.losses++; }
    const ab = a.allOut ? m.overs * 6 : a.balls, bb = b.allOut ? m.overs * 6 : b.balls;
    x.forRuns += a.runs; x.forBalls += ab; x.againstRuns += b.runs; x.againstBalls += bb;
    y.forRuns += b.runs; y.forBalls += bb; y.againstRuns += a.runs; y.againstBalls += ab;
  }
  for (const r of rows) r.nrr = (r.forBalls ? 6 * r.forRuns / r.forBalls : 0) - (r.againstBalls ? 6 * r.againstRuns / r.againstBalls : 0);
  return rows.sort((a,b) => b.points - a.points || b.nrr - a.nrr || b.wins - a.wins);
}
