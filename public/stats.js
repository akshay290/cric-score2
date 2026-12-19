import { inningsState, oversText, teamFor } from './engine.js';

export const BATTING_STATS = [
  { id: 'mostRuns', label: 'Most Runs', primary: 'runs', empty: 'No batting runs recorded yet.' },
  { id: 'highestScores', label: 'Highest Scores', primary: 'highest', empty: 'No batting scores recorded yet.' },
  { id: 'bestBattingAverage', label: 'Best Batting Average', primary: 'average', empty: 'No batting dismissals recorded yet.' },
  { id: 'bestBattingStrikeRate', label: 'Best Batting Strike Rate', primary: 'strikeRate', empty: 'No balls faced yet.' },
  { id: 'mostHundreds', label: 'Most Hundreds', primary: 'hundreds', empty: 'No hundreds (100+) recorded yet.' },
  { id: 'mostFifties', label: 'Most Fifties', primary: 'fifties', empty: 'No fifties (50–99) recorded yet.' },
  { id: 'mostFours', label: 'Most Fours', primary: 'fours', empty: 'No fours recorded yet.' },
  { id: 'mostSixes', label: 'Most Sixes', primary: 'sixes', empty: 'No sixes recorded yet.' },
  { id: 'mostNineties', label: 'Most Nineties', primary: 'nineties', empty: 'No nineties (90–99) recorded yet.' },
];

export const BOWLING_STATS = [
  { id: 'mostWickets', label: 'Most Wickets', primary: 'wickets', empty: 'No wickets recorded yet.' },
  { id: 'bestBowlingAverage', label: 'Best Bowling Average', primary: 'average', empty: 'No wickets recorded yet.' },
  { id: 'bestBowling', label: 'Best Bowling', primary: 'bestFigures', empty: 'No wickets recorded yet.' },
  { id: 'mostFiveWickets', label: 'Most 5 Wickets Haul', primary: 'fiveWickets', empty: 'No 5-wicket hauls recorded yet.' },
  { id: 'bestEconomy', label: 'Best Economy', primary: 'economy', empty: 'No overs bowled yet.' },
  { id: 'bestBowlingStrikeRate', label: 'Best Bowling Strike Rate', primary: 'strikeRate', empty: 'No wickets recorded yet.' },
];

export function formatAverage(val) {
  return val == null ? '—' : val.toFixed(2);
}

export function formatHighest(row) {
  return row.highest + (row.highestNotOut && row.highest > 0 ? '*' : '');
}

export function formatBestBowling(row) {
  return row.bestWickets > 0 ? `${row.bestWickets}/${row.bestRuns}` : '—';
}

export function computePlayerStats(matches, teams, players = []) {
  const batMap = new Map();
  const bowlMap = new Map();

  const playerMeta = id => {
    const p = players.find(x => x.id === id);
    return {
      name: p?.name || 'Unknown player',
      teamId: p?.teamId || null,
    };
  };

  const getBat = (id, teamId) => {
    if (!batMap.has(id)) {
      const meta = playerMeta(id);
      batMap.set(id, {
        id,
        name: meta.name,
        teamId: teamId || meta.teamId,
        matchesSet: new Set(),
        innings: 0,
        notOuts: 0,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        hundreds: 0,
        fifties: 0,
        nineties: 0,
        highest: 0,
        highestNotOut: false,
      });
    }
    const row = batMap.get(id);
    if (!row.teamId && teamId) row.teamId = teamId;
    return row;
  };

  const getBowl = (id, teamId) => {
    if (!bowlMap.has(id)) {
      const meta = playerMeta(id);
      bowlMap.set(id, {
        id,
        name: meta.name,
        teamId: teamId || meta.teamId,
        matchesSet: new Set(),
        innings: 0,
        balls: 0,
        runs: 0,
        wickets: 0,
        maidens: 0,
        fiveWickets: 0,
        bestWickets: 0,
        bestRuns: Infinity,
      });
    }
    const row = bowlMap.get(id);
    if (!row.teamId && teamId) row.teamId = teamId;
    return row;
  };

  for (const m of matches || []) {
    const inningsList = m.innings || [];
    for (let i = 0; i < inningsList.length; i++) {
      const st = inningsState(m, i, teams);
      if (!st) continue;
      const hasActivity = st.timeline.length > 0;

      for (const b of Object.values(st.batting)) {
        const active = b.balls > 0 || b.runs > 0 || Boolean(b.out) || (hasActivity && (b.id === st.striker || b.id === st.nonStriker));
        if (!active) continue;
        const row = getBat(b.id, st.battingTeamId);
        row.matchesSet.add(m.id);
        row.innings++;
        if (!b.out) row.notOuts++;
        row.runs += b.runs;
        row.balls += b.balls;
        row.fours += b.fours;
        row.sixes += b.sixes;
        if (b.runs >= 100) row.hundreds++;
        else if (b.runs >= 50) row.fifties++;
        if (b.runs >= 90 && b.runs < 100) row.nineties++;
        if (b.runs > row.highest || (b.runs === row.highest && !b.out)) {
          row.highest = b.runs;
          row.highestNotOut = !b.out;
        }
      }

      for (const b of Object.values(st.bowling)) {
        const active = b.balls > 0 || b.runs > 0 || b.wickets > 0 || b.wides > 0 || b.noBalls > 0;
        if (!active) continue;
        const row = getBowl(b.id, st.bowlingTeamId);
        row.matchesSet.add(m.id);
        row.innings++;
        row.balls += b.balls;
        row.runs += b.runs;
        row.wickets += b.wickets;
        row.maidens += b.maidens;
        if (b.wickets >= 5) row.fiveWickets++;
        if (b.wickets > row.bestWickets || (b.wickets === row.bestWickets && b.wickets > 0 && b.runs < row.bestRuns)) {
          row.bestWickets = b.wickets;
          row.bestRuns = b.runs;
        }
      }
    }
  }

  const batting = [...batMap.values()].map(r => {
    const dismissals = r.innings - r.notOuts;
    const team = r.teamId ? teamFor(teams, r.teamId) : null;
    return {
      id: r.id,
      name: r.name,
      teamId: r.teamId,
      teamShort: team?.short || '',
      teamName: team?.name || '',
      matches: r.matchesSet.size,
      innings: r.innings,
      notOuts: r.notOuts,
      dismissals,
      runs: r.runs,
      balls: r.balls,
      fours: r.fours,
      sixes: r.sixes,
      hundreds: r.hundreds,
      fifties: r.fifties,
      nineties: r.nineties,
      highest: r.highest,
      highestNotOut: r.highestNotOut,
      highestText: formatHighest(r),
      average: dismissals > 0 ? r.runs / dismissals : null,
      strikeRate: r.balls > 0 ? (r.runs * 100) / r.balls : 0,
    };
  });

  const bowling = [...bowlMap.values()].map(r => {
    const team = r.teamId ? teamFor(teams, r.teamId) : null;
    return {
      id: r.id,
      name: r.name,
      teamId: r.teamId,
      teamShort: team?.short || '',
      teamName: team?.name || '',
      matches: r.matchesSet.size,
      innings: r.innings,
      balls: r.balls,
      overs: oversText(r.balls),
      maidens: r.maidens,
      runs: r.runs,
      wickets: r.wickets,
      fiveWickets: r.fiveWickets,
      bestWickets: r.bestWickets,
      bestRuns: r.bestWickets > 0 ? r.bestRuns : null,
      bestFiguresText: formatBestBowling(r),
      average: r.wickets > 0 ? r.runs / r.wickets : null,
      economy: r.balls > 0 ? (r.runs * 6) / r.balls : null,
      strikeRate: r.wickets > 0 ? r.balls / r.wickets : null,
    };
  });

  return { batting, bowling };
}

export function rankBatting(rows, category) {
  switch (category) {
    case 'mostRuns':
      return rows.filter(r => r.runs > 0).sort((a, b) => b.runs - a.runs || b.highest - a.highest || b.strikeRate - a.strikeRate);
    case 'highestScores':
      return rows.filter(r => r.highest > 0).sort((a, b) => b.highest - a.highest || Number(b.highestNotOut) - Number(a.highestNotOut) || b.runs - a.runs);
    case 'bestBattingAverage':
      return rows.filter(r => r.average != null).sort((a, b) => b.average - a.average || b.runs - a.runs);
    case 'bestBattingStrikeRate':
      return rows.filter(r => r.balls > 0).sort((a, b) => b.strikeRate - a.strikeRate || b.runs - a.runs);
    case 'mostHundreds':
      return rows.filter(r => r.hundreds > 0).sort((a, b) => b.hundreds - a.hundreds || b.runs - a.runs);
    case 'mostFifties':
      return rows.filter(r => r.fifties > 0).sort((a, b) => b.fifties - a.fifties || b.runs - a.runs);
    case 'mostFours':
      return rows.filter(r => r.fours > 0).sort((a, b) => b.fours - a.fours || b.runs - a.runs);
    case 'mostSixes':
      return rows.filter(r => r.sixes > 0).sort((a, b) => b.sixes - a.sixes || b.runs - a.runs);
    case 'mostNineties':
      return rows.filter(r => r.nineties > 0).sort((a, b) => b.nineties - a.nineties || b.runs - a.runs);
    default:
      return rankBatting(rows, 'mostRuns');
  }
}

export function rankBowling(rows, category) {
  switch (category) {
    case 'mostWickets':
      return rows.filter(r => r.wickets > 0).sort((a, b) => b.wickets - a.wickets || (a.economy ?? 999) - (b.economy ?? 999) || a.runs - b.runs);
    case 'bestBowlingAverage':
      return rows.filter(r => r.average != null).sort((a, b) => a.average - b.average || b.wickets - a.wickets);
    case 'bestBowling':
      return rows.filter(r => r.bestWickets > 0).sort((a, b) => b.bestWickets - a.bestWickets || a.bestRuns - b.bestRuns || b.wickets - a.wickets);
    case 'mostFiveWickets':
      return rows.filter(r => r.fiveWickets > 0).sort((a, b) => b.fiveWickets - a.fiveWickets || b.wickets - a.wickets);
    case 'bestEconomy':
      return rows.filter(r => r.economy != null).sort((a, b) => a.economy - b.economy || b.wickets - a.wickets || b.balls - a.balls);
    case 'bestBowlingStrikeRate':
      return rows.filter(r => r.strikeRate != null).sort((a, b) => a.strikeRate - b.strikeRate || b.wickets - a.wickets);
    default:
      return rankBowling(rows, 'mostWickets');
  }
}
