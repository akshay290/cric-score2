import test from 'node:test';
import assert from 'node:assert/strict';
import { computePlayerStats, rankBatting, rankBowling, BATTING_STATS, BOWLING_STATS } from '../public/stats.js';

function makeBalls(count, runs, bowlerId, extra = null, wicket = null) {
  return Array.from({ length: count }, () => ({ runs, extra, wicket, bowlerId }));
}

test('stats module exposes all 9 batting and 6 bowling categories', () => {
  assert.deepEqual(
    BATTING_STATS.map(s => s.label),
    [
      'Most Runs',
      'Highest Scores',
      'Best Batting Average',
      'Best Batting Strike Rate',
      'Most Hundreds',
      'Most Fifties',
      'Most Fours',
      'Most Sixes',
      'Most Nineties',
    ],
  );
  assert.deepEqual(
    BOWLING_STATS.map(s => s.label),
    [
      'Most Wickets',
      'Best Bowling Average',
      'Best Bowling',
      'Most 5 Wickets Haul',
      'Best Economy',
      'Best Bowling Strike Rate',
    ],
  );
});

test('computes and ranks batting and bowling stats accurately across matches', () => {
  const teams = [
    { id: 'tA', name: 'Team Alpha', short: 'TMA', playerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'] },
    { id: 'tB', name: 'Team Beta', short: 'TMB', playerIds: ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'] },
  ];
  const players = [
    ...teams[0].playerIds.map(id => ({ id, name: 'Player ' + id, teamId: 'tA' })),
    ...teams[1].playerIds.map(id => ({ id, name: 'Player ' + id, teamId: 'tB' })),
  ];

  // Match 1:
  // p1 scores 100 (16 sixes + 1 four = 100 runs in 17 balls? even simpler: 16 sixes + 1 four = 100)
  // p2 scores 92 not out? No, let's give p1 102 (17 sixes, out), p2 92 (15 sixes + 2 singles, out), and b1 gets 5 wickets!
  const innings1Events = [
    // Over 1 (balls 1-6): p1 strikes 6, 6, 6, 6, 6, 6 (36 runs, over rotates -> p2 strikes)
    ...makeBalls(6, 6, 'b1'),
    // Over 2 (balls 7-12): p2 strikes 6, 6, 6, 6, 6, 6 (36 runs, rotates -> p1)
    ...makeBalls(6, 6, 'b2'),
    // Over 3 (balls 13-18): p1 strikes 6, 6, 6, 6, 6, 6 (36 -> p1 at 72, rotates -> p2)
    ...makeBalls(6, 6, 'b1'),
    // Over 4 (balls 19-24): p2 strikes 6, 6, 6, 6, 6, 6 (36 -> p2 at 72, rotates -> p1)
    ...makeBalls(6, 6, 'b2'),
    // Over 5 (balls 25-30): p1 strikes 6, 6, 6, 6, 6, 4 (34 -> p1 at 106, 17 sixes, 1 four, rotates -> p2)
    ...makeBalls(5, 6, 'b2'),
    { runs: 4, extra: null, wicket: null, bowlerId: 'b2' },
    // Over 6 (balls 31-36): p2 strikes 6, 6, 6, 2, then W (p2 out on 92!), then p3 out, then p4 out, p5 out, p6 out? Let's keep 1 legal over cleanly:
    // b1 bowls 5 wickets in this innings: p2(92), p3(0), p4(0), p5(0), p6(0) — Wait: b1 gets 5w haul!
    { runs: 6, extra: null, wicket: null, bowlerId: 'b1' },
    { runs: 6, extra: null, wicket: null, bowlerId: 'b1' },
    { runs: 6, extra: null, wicket: null, bowlerId: 'b1' },
    { runs: 2, extra: null, wicket: null, bowlerId: 'b1' },
    { runs: 0, extra: null, wicket: 'Bowled', bowlerId: 'b1' }, // p2 out on 92 (50s=1, 90s=1)
    { runs: 0, extra: null, wicket: 'Bowled', bowlerId: 'b1' }, // p3 out on 0
    // Over 7: p4/p5/p6 are dismissed (p1 stays not out on 106*!)
    { runs: 0, extra: null, wicket: 'Bowled', out: 'nonStriker', bowlerId: 'b1' }, // p4 out on 0
    { runs: 0, extra: null, wicket: 'Bowled', out: 'nonStriker', bowlerId: 'b1' }, // p5 out on 0
    { runs: 0, extra: null, wicket: 'Bowled', out: 'nonStriker', bowlerId: 'b1' }, // p6 out on 0 (all out!)
  ];

  // Match 2: p1 scores 50 not out (12 fours + 2 singles? No, 12 fours + 2 ones = 50), p1 stays not out
  const match2Events = [
    ...makeBalls(6, 4, 'b2'), // p1 = 24
    ...makeBalls(6, 0, 'b1'), // p2 = 0 (maiden for b1)
    ...makeBalls(6, 4, 'b2'), // p1 = 48
    { runs: 0, extra: null, wicket: 'Run out', bowlerId: 'b1' }, // run out shouldn't credit bowler!
    { runs: 2, extra: null, wicket: null, bowlerId: 'b1' }, // p3 = 2
  ];

  const matches = [
    {
      id: 'm1',
      tournamentId: 'tr1',
      teamAId: 'tA',
      teamBId: 'tB',
      overs: 20,
      status: 'completed',
      innings: [{ battingTeamId: 'tA', openers: ['p1', 'p2'], events: innings1Events }],
    },
    {
      id: 'm2',
      tournamentId: 'tr2',
      teamAId: 'tA',
      teamBId: 'tB',
      overs: 20,
      status: 'live',
      innings: [{ battingTeamId: 'tA', openers: ['p1', 'p2'], events: match2Events }],
    },
  ];

  // Overall stats (both matches)
  const overall = computePlayerStats(matches, teams, players);
  const p1 = overall.batting.find(r => r.id === 'p1');
  const p2 = overall.batting.find(r => r.id === 'p2');
  assert.equal(p1.runs, 154); // 106 + 48
  assert.equal(p1.hundreds, 1);
  assert.equal(p1.fifties, 0);
  assert.equal(p1.sixes, 17);
  assert.equal(p1.fours, 13); // 1 + 12
  assert.equal(p1.highest, 106);
  assert.equal(p1.highestNotOut, true);
  assert.equal(p1.highestText, '106*');
  assert.equal(p1.average, null); // never dismissed across either match

  assert.equal(p2.runs, 92);
  assert.equal(p2.fifties, 1);
  assert.equal(p2.nineties, 1);
  assert.equal(p2.dismissals, 2); // bowled in m1, run out in m2
  assert.equal(p2.average, 46);

  assert.equal(rankBatting(overall.batting, 'mostRuns')[0].id, 'p1');
  assert.equal(rankBatting(overall.batting, 'highestScores')[0].id, 'p1');
  assert.equal(rankBatting(overall.batting, 'bestBattingAverage')[0].id, 'p2');
  assert.equal(rankBatting(overall.batting, 'mostHundreds')[0].id, 'p1');
  assert.equal(rankBatting(overall.batting, 'mostFifties')[0].id, 'p2');
  assert.equal(rankBatting(overall.batting, 'mostNineties')[0].id, 'p2');
  assert.equal(rankBatting(overall.batting, 'mostFours')[0].id, 'p1');
  assert.equal(rankBatting(overall.batting, 'mostSixes')[0].id, 'p1');
  assert.equal(rankBatting(overall.batting, 'bestBattingStrikeRate')[0].id, 'p1');
  assert.ok(rankBatting(overall.batting, 'bestBattingStrikeRate')[0].strikeRate > 450);

  // Bowling overall
  const b1 = overall.bowling.find(r => r.id === 'b1');
  const b2 = overall.bowling.find(r => r.id === 'b2');
  assert.equal(b1.wickets, 5); // run out excluded
  assert.equal(b1.fiveWickets, 1);
  assert.equal(b1.bestFiguresText, '5/92');
  assert.equal(b1.balls, 29); // 6+6+6+3 + 6+2
  assert.equal(b1.runs, 94); // m1: 36+36+20=92, m2: 2
  assert.equal(b2.wickets, 0);

  assert.equal(rankBowling(overall.bowling, 'mostWickets')[0].id, 'b1');
  assert.equal(rankBowling(overall.bowling, 'mostFiveWickets')[0].id, 'b1');
  assert.equal(rankBowling(overall.bowling, 'bestBowling')[0].bestFiguresText, '5/92');
  assert.equal(rankBowling(overall.bowling, 'bestBowlingAverage')[0].id, 'b1');
  assert.equal(rankBowling(overall.bowling, 'bestBowlingStrikeRate')[0].id, 'b1');
  assert.equal(rankBowling(overall.bowling, 'bestEconomy')[0].id, 'b1');

  // Tournament-scoped stats (tr1 only)
  const tr1Only = computePlayerStats(matches.filter(m => m.tournamentId === 'tr1'), teams, players);
  assert.equal(tr1Only.batting.find(r => r.id === 'p1').runs, 106);
  assert.equal(tr1Only.batting.find(r => r.id === 'p1').fours, 1);
  assert.equal(tr1Only.bowling.find(r => r.id === 'b1').runs, 92);
});
