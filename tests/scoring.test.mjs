import test from 'node:test';
import assert from 'node:assert/strict';
import { startMatch,appendBall,undoBall,inningsState,standings,oversText } from '../public/engine.js';
import { applyAction } from '../actions.mjs';
function fixture() {
  const teams=[
    {id:'a',name:'A',short:'A',playerIds:['a1','a2','a3','a4']},
    {id:'b',name:'B',short:'B',playerIds:['b1','b2','b3','b4']}
  ];
  const m={id:'m',teamAId:'a',teamBId:'b',overs:1,tossWinnerId:'a',tossDecision:'bat',status:'upcoming',revision:0,
    lineups:{a:teams[0].playerIds,b:teams[1].playerIds},bowlingOptions:{a:['a3','a4'],b:['b3','b4']},innings:[]};
  const players=teams.flatMap(t=>t.playerIds.map(id=>({id,name:id,teamId:t.id,role:'All-rounder'})));
  const state={teams,players,matches:[m],tournaments:[],listings:[],profiles:[],posts:[],follows:[],orders:[]};
  startMatch(m); return {m,teams,state};
}
test('extras, strike and bowling figures follow legal deliveries',()=>{
  const {m,teams}=fixture();
  appendBall(m,{runs:1},teams);
  appendBall(m,{runs:0,extra:'wide',extraRuns:2},teams);
  appendBall(m,{runs:4,extra:'noBall'},teams);
  appendBall(m,{runs:0,extra:'bye',extraRuns:1},teams);
  const s=inningsState(m,0,teams);
  assert.equal(s.runs,9); assert.equal(s.balls,2); assert.equal(s.extras,4);
  assert.equal(s.batting.a1.runs,5); assert.equal(s.batting.a2.runs,0);
  assert.equal(s.bowling.b3.runs,8); assert.equal(s.bowling.b3.wides,2);
  assert.equal(s.striker,'a2'); assert.equal(oversText(s.balls),'0.2');
});
test('over rotation, target, result and undo across innings',()=>{
  const {m,teams}=fixture();
  for(let i=0;i<6;i++)appendBall(m,{runs:1},teams);
  assert.equal(m.innings.length,2);
  assert.equal(inningsState(m,1,teams).target,7);
  appendBall(m,{runs:6},teams);
  appendBall(m,{runs:1},teams);
  assert.equal(m.status,'completed'); assert.match(m.result,/B won by 3 wickets/);
  undoBall(m,teams);
  assert.equal(m.status,'live'); assert.equal(inningsState(m,1,teams).runs,6);
  undoBall(m,teams); undoBall(m,teams);
  assert.equal(m.innings.length,1); assert.equal(inningsState(m,0,teams).balls,5);
});
test('wickets, run outs and manual end can be undone',()=>{
  const {m,teams,state}=fixture();
  appendBall(m,{runs:0,wicket:'Caught',fielderId:'b1'},teams);
  appendBall(m,{runs:1,wicket:'Run out',out:'nonStriker',fielderId:'b2'},teams);
  const s=inningsState(m,0,teams);
  assert.equal(s.wickets,2); assert.equal(s.bowling.b3.wickets,1);
  assert.equal(s.batting.a1.fielderId,'b1');
  applyAction(state,'endInnings',{id:'m',revision:m.revision});
  assert.equal(m.innings.length,2);
  undoBall(m,teams);
  assert.equal(m.innings.length,1); assert.equal(inningsState(m,0,teams).wickets,2);
  assert.equal(inningsState(m,0,teams).finished,false);
});
test('opening batters and bowler can be selected',()=>{
  const {m,teams,state}=fixture();
  applyAction(state,'openers',{id:'m',revision:m.revision,openers:['a3','a4']});
  applyAction(state,'bowler',{id:'m',revision:m.revision,bowlerId:'b4'});
  appendBall(m,{runs:2},teams);
  const s=inningsState(m,0,teams);
  assert.equal(s.batting.a3.runs,2);assert.equal(s.bowling.b4.runs,2);
  assert.throws(()=>applyAction(state,'openers',{id:'m',openers:['a1','a2']}),/before/);
});
test('editing and revision checks preserve match history',()=>{
  const {m,teams,state}=fixture();
  appendBall(m,{runs:1},teams);appendBall(m,{runs:4},teams);
  assert.throws(()=>applyAction(state,'ball',{id:'m',revision:0,ball:{runs:1}}),/changed/);
  applyAction(state,'editBall',{id:'m',revision:m.revision,inningsIndex:0,eventIndex:0,ball:{runs:2}});
  assert.equal(inningsState(m,0,teams).runs,6);
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:4,wicket:'Caught'}}),/run out/);
});
test('tournament scheduling and points table',()=>{
  const {m,teams,state}=fixture();
  const t=applyAction(state,'createTournament',{name:'Cup',city:'Pune',venue:'Oval',overs:1,date:new Date().toISOString(),teamIds:['a','b'],generate:true});
  const scheduled=state.matches.find(x=>x.tournamentId===t.id);
  assert.equal(scheduled.status,'upcoming');
  m.tournamentId=t.id;
  for(let i=0;i<6;i++)appendBall(m,{runs:1},teams);
  for(let i=0;i<6;i++)appendBall(m,{runs:0},teams);
  const rows=standings(state.tournaments[0],state.matches,teams);
  assert.equal(rows[0].id,'a');assert.equal(rows[0].points,2);assert.equal(rows[0].nrr,6);
});
test('team and player creation keeps roster references',()=>{
  const {state}=fixture();
  const p=applyAction(state,'createPlayer',{name:'New Player',city:'Pune',role:'Bowler'});
  const t=applyAction(state,'createTeam',{name:'New Team',city:'Pune',short:'NT',color:'#c7363e',captainId:p.id,roster:[{id:p.id,name:'New Player',role:'Bowler'},{name:'Second Player',role:'Batter'}]});
  assert.equal(state.teams.find(x=>x.id===t.id).playerIds[0],p.id);
  assert.equal(state.teams.find(x=>x.id===t.id).captainId,p.id);
  assert.equal(state.players.find(x=>x.id===p.id).teamId,t.id);
  // Creating a team with a captain chosen by name also works
  const t2=applyAction(state,'createTeam',{name:'Captain Team',city:'Pune',short:'CT',color:'#c7363e',captainId:'name:Skipper',roster:[{name:'Skipper',role:'Batter'},{name:'Mate',role:'Bowler'}]});
  const created=state.teams.find(x=>x.id===t2.id);
  assert.equal(state.players.find(x=>x.id===created.captainId)?.name,'Skipper');
  // Deleting the captain clears captainId on the team
  applyAction(state,'deletePlayer',{id:p.id});
  assert.equal(state.teams.find(x=>x.id===t.id).captainId,null);
});
test('only 0, 1, 2, 4, 6 bat runs and 1, 2, 4 extra runs are allowed',()=>{
  const {m,state}=fixture();
  applyAction(state,'openers',{id:'m',openers:['a1','a2'],bowlerId:'b3'});
  for(const bad of [3,5,7,-1]){
    assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:bad}}),/0, 1, 2, 4, or 6/);
  }
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{extra:'wide',extraRuns:3}}),/1, 2, or 4/);
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{extra:'bye',extraRuns:5}}),/1, 2, or 4/);
  for(const ok of [0,1,2,4,6]){
    applyAction(state,'ball',{id:'m',ball:{runs:ok}});
  }
  assert.equal(inningsState(m,0,state.teams).runs,13);
});
test('bowler is locked during an over, prompted after each over, and can bowl up to 2 overs in a row',()=>{
  const {m,teams,state}=fixture();
  m.overs=3;
  applyAction(state,'openers',{id:'m',openers:['a1','a2']});
  // Can change before the first ball
  applyAction(state,'bowler',{id:'m',bowlerId:'b4'});
  // A wide starts the over — bowler must now be locked
  applyAction(state,'ball',{id:'m',ball:{extra:'wide',extraRuns:1}});
  assert.equal(inningsState(m,0,teams).overStarted,true);
  assert.throws(()=>applyAction(state,'bowler',{id:'m',bowlerId:'b3'}),/once the over has started/);
  // Legal deliveries keep bowler locked until over completes
  for(let i=0;i<5;i++) applyAction(state,'ball',{id:'m',ball:{runs:1}});
  assert.equal(inningsState(m,0,teams).overStarted,true);
  assert.throws(()=>applyAction(state,'bowler',{id:'m',bowlerId:'b3'}),/once the over has started/);
  // 6th legal ball completes over 1 — next bowler prompt activates and blocks ball 1 of over 2
  applyAction(state,'ball',{id:'m',ball:{runs:0}});
  let s=inningsState(m,0,teams);
  assert.equal(s.overStarted,false);
  assert.equal(s.needsNextBowler,true);
  assert.equal(s.lastCompletedBowlerId,'b4');
  assert.equal(s.blockedBowlerId,null);
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:1}}),/select the next bowler/);
  // Same bowler (b4) CAN bowl a 2nd consecutive over
  applyAction(state,'bowler',{id:'m',bowlerId:'b4'});
  assert.equal(inningsState(m,0,teams).needsNextBowler,false);
  assert.equal(inningsState(m,0,teams).currentBowlerId,'b4');
  // Complete over 2 with b4 — now b4 is blocked from bowling a 3rd consecutive over
  for(let i=0;i<6;i++) applyAction(state,'ball',{id:'m',ball:{runs:0}});
  s=inningsState(m,0,teams);
  assert.equal(s.needsNextBowler,true);
  assert.equal(s.blockedBowlerId,'b4');
  assert.throws(()=>applyAction(state,'bowler',{id:'m',bowlerId:'b4'}),/2 overs in a row/);
  // Choosing another bowler (b3) unlocks over 3
  applyAction(state,'bowler',{id:'m',bowlerId:'b3'});
  assert.equal(inningsState(m,0,teams).needsNextBowler,false);
  assert.equal(inningsState(m,0,teams).currentBowlerId,'b3');
});
test('wicket requires choosing the next batter (out of order supported) and restores cleanly on undo',()=>{
  const {m,teams,state}=fixture();
  applyAction(state,'openers',{id:'m',openers:['a1','a2'],bowlerId:'b3'});
  // Missing nextBatterId is rejected when another batter is needed
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:0,wicket:'Caught',fielderId:'b1'}}),/select the next batter/);
  // Batter already at the crease is rejected
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:0,wicket:'Caught',fielderId:'b1',nextBatterId:'a2'}}),/available next batter/);
  // Scorer selects a4 instead of a3
  applyAction(state,'ball',{id:'m',ball:{runs:0,wicket:'Caught',fielderId:'b1',nextBatterId:'a4'}});
  let s=inningsState(m,0,teams);
  assert.equal(s.striker,'a4');
  assert.deepEqual(s.availableBatters,['a3']);
  // Already dismissed batter cannot be selected again
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:0,wicket:'Bowled',nextBatterId:'a1'}}),/available next batter/);
  // Next wicket sends in a3
  applyAction(state,'ball',{id:'m',ball:{runs:0,wicket:'Bowled',nextBatterId:'a3'}});
  s=inningsState(m,0,teams);
  assert.equal(s.striker,'a3');
  assert.deepEqual(s.availableBatters,[]);
  // Final wicket (all out) does not require nextBatterId
  applyAction(state,'ball',{id:'m',ball:{runs:0,wicket:'LBW'}});
  assert.equal(m.innings.length,2);
  // Undo restores previous wicket state & available batters accurately
  undoBall(m,teams);
  undoBall(m,teams);
  s=inningsState(m,0,teams);
  assert.equal(s.striker,'a4');
  assert.deepEqual(s.availableBatters,['a3']);
  undoBall(m,teams);
  s=inningsState(m,0,teams);
  assert.equal(s.striker,'a1');
  assert.deepEqual(s.availableBatters,['a3','a4']);
});
test('both 1st and 2nd innings require selecting opening batters and bowler before first delivery',()=>{
  const {m,teams,state}=fixture();
  // 1st innings blocks ball 1 until openers & bowler are chosen
  assert.equal(inningsState(m,0,teams).needsInningsSetup,true);
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:1}}),/opening batters/);
  applyAction(state,'openers',{id:'m',openers:['a2','a1']});
  assert.equal(inningsState(m,0,teams).needsInningsSetup,true);
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:1}}),/opening bowler/);
  applyAction(state,'bowler',{id:'m',bowlerId:'b4'});
  assert.equal(inningsState(m,0,teams).needsInningsSetup,false);
  // Complete 1st innings
  for(let i=0;i<6;i++) applyAction(state,'ball',{id:'m',ball:{runs:1}});
  assert.equal(m.innings.length,2);
  // 2nd innings also blocks ball 1 until openers & bowler are chosen
  assert.equal(inningsState(m,1,teams).needsInningsSetup,true);
  assert.throws(()=>applyAction(state,'ball',{id:'m',ball:{runs:1}}),/opening batters/);
  applyAction(state,'openers',{id:'m',openers:['b3','b1'],bowlerId:'a2'});
  assert.equal(inningsState(m,1,teams).needsInningsSetup,false);
  applyAction(state,'ball',{id:'m',ball:{runs:2}});
  const s2=inningsState(m,1,teams);
  assert.equal(s2.batting.b3.runs,2);
  assert.equal(s2.bowling.a2.runs,2);
});
test('single-batter mode keeps one batter on strike until out and uses full roster for all-out',()=>{
  const {state}=fixture();
  const created=applyAction(state,'createMatch',{teamAId:'a',teamBId:'b',overs:2,venue:'Local Ground',battingMode:'single',lineupA:['a1','a2','a3'],lineupB:['b1','b2','b3'],tossWinnerId:'a',tossDecision:'bat'});
  const m=state.matches.find(x=>x.id===created.id);
  assert.equal(m.battingMode,'single');
  applyAction(state,'startMatch',{id:m.id,tossWinnerId:'a',tossDecision:'bat',openers:['a2'],bowlerId:'b1'});
  let s=inningsState(m,0,state.teams);
  assert.equal(s.singleBatter,true);
  assert.equal(s.striker,'a2');
  assert.equal(s.nonStriker,null);
  assert.equal(s.maxWickets,3);
  assert.deepEqual(s.availableBatters,['a1','a3']);
  // Manual swap is blocked in single-batter mode
  assert.throws(()=>applyAction(state,'ball',{id:m.id,ball:{kind:'swap'}}),/does not rotate/);
  // Odd runs do NOT rotate strike
  applyAction(state,'ball',{id:m.id,ball:{runs:1}});
  assert.equal(inningsState(m,0,state.teams).striker,'a2');
  // Complete the over with singles — end of over also does NOT rotate strike
  for(let i=0;i<5;i++) applyAction(state,'ball',{id:m.id,ball:{runs:1}});
  s=inningsState(m,0,state.teams);
  assert.equal(s.balls,6);
  assert.equal(s.striker,'a2');
  assert.equal(s.batting.a2.runs,6);
  // Start next over with a different bowler
  applyAction(state,'bowler',{id:m.id,bowlerId:'b2'});
  // Wicket requires choosing next batter; nonStriker is ignored in single mode
  assert.throws(()=>applyAction(state,'ball',{id:m.id,ball:{runs:0,wicket:'Caught'}}),/select the next batter/);
  applyAction(state,'ball',{id:m.id,ball:{runs:0,wicket:'Caught',out:'nonStriker',nextBatterId:'a3'}});
  s=inningsState(m,0,state.teams);
  assert.equal(s.striker,'a3');
  assert.equal(s.batting.a2.out,'Caught');
  assert.deepEqual(s.availableBatters,['a1']);
  // Second wicket leaves last batter (a1) still batting alone (not all out at 2/3)
  applyAction(state,'ball',{id:m.id,ball:{runs:0,wicket:'Bowled',nextBatterId:'a1'}});
  s=inningsState(m,0,state.teams);
  assert.equal(s.wickets,2);
  assert.equal(s.finished,false);
  assert.equal(s.striker,'a1');
  // Final wicket (3rd of 3) ends the innings without needing nextBatterId
  applyAction(state,'ball',{id:m.id,ball:{runs:0,wicket:'LBW'}});
  assert.equal(m.innings.length,2);
  // 2nd innings also uses 1 opening batter + opening bowler
  applyAction(state,'openers',{id:m.id,openers:['b3'],bowlerId:'a1'});
  applyAction(state,'ball',{id:m.id,ball:{runs:6}});
  applyAction(state,'ball',{id:m.id,ball:{runs:1}});
  assert.equal(m.status,'completed');
  assert.match(m.result,/B won by 3 wickets/);
});

