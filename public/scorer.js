import { inningsState, oversText, rate, eventLabel } from './engine.js';
import { esc,icon,crest,team,player,match,matchInfo,statusPill,matchCaption,button,linkBtn,empty,sr,economy } from './ui.js';
export function scorerPage(s,ui,id) {
  const m=match(s,id); if(!m) return empty('Match not found','Return to the match centre.');
  if(ui.user?.role!=='admin') return `<main class="main-wrap">${empty('Admin access required','Only an admin can start matches or record live scores.',linkBtn('Back to match','match/'+id,'back','btn btn-primary'))}</main>`;
  if(m.status==='upcoming') return `<main class="main-wrap">${empty('Match has not started','Start the match to open the scorer.',button('Start match','startMatch','play','btn btn-primary',`data-id="${id}"`))}</main>`;
  const st=inningsState(m,m.innings.length-1,s.teams);
  const logIndex=ui.scoreLog?.id===id&&m.innings[ui.scoreLog.index]?ui.scoreLog.index:m.innings.length-1;
  const log=inningsState(m,logIndex,s.teams);
  const batId=st.battingTeamId, batTeam=team(s,batId), bowlTeam=team(s,st.bowlingTeamId);
  const last=st.timeline.slice(-12), isLive=m.status==='live';
  const currentOver=last.filter(e=>e.over===Math.floor(Math.max(0,st.balls-(st.balls%6===0?1:0))/6));
  const bowler=st.bowling[st.currentBowlerId]||{runs:0,balls:0,wickets:0};
  const batterRow=(pid,striker)=>{const b=st.batting[pid]||{runs:0,balls:0,fours:0,sixes:0};return `<div class="scorer-player"><span class="strike-mark">${striker?'●':''}</span><span>${esc(player(s,pid))}</span><b>${b.runs}</b><small>(${b.balls})</small></div>`};
  const delivery=e=>`<span class="ball-label ${e.wicket?'wicket':e.total>=4?'boundary':e.extra?'extra':''}">${esc(e.label)}</span>`;
  const runs=[0,1,2,4,6].map(n=>`<button class="run-key ${n===4||n===6?'run-boundary':''}" data-action="scoreRun" data-value="${n}" data-id="${id}" ${isLive?'':'disabled'}>${n}<small>${n===0?'Dot':n===4?'Four':n===6?'Six':'Run'+(n===1?'':'s')}</small></button>`).join('');
  return `<main class="main-wrap scorer-wrap"><a class="back-link" href="#match/${id}">${icon('back',16)}Match scorecard</a><div class="detail-heading"><div><div class="eyebrow">SCORING DESK</div><h1>Live scorer</h1><p class="muted">${esc(matchCaption(s,m))}</p></div>${statusPill(m.status)}</div>
  <div class="scorer-layout"><section class="panel scorer-main"><div class="scorer-score"><div>${crest(batTeam,50)}<div><small>Innings ${m.innings.length}</small><h2>${esc(batTeam.name)}</h2></div></div><strong>${st.runs}/${st.wickets}<small>${oversText(st.balls)} ov</small></strong></div>
  <div class="scorer-metrics"><span>Run rate <b>${rate(st.runs,st.balls)}</b></span><span>Overs <b>${oversText(st.balls)}/${m.overs}</b></span>${st.target?`<span>Target <b>${st.target}</b></span>`:''}</div>
  ${isLive?(st.needsInningsSetup?`<form class="scorer-setup" data-form="openers" data-id="${id}">
    <div class="auth-note"><strong>Innings ${m.innings.length} setup:</strong> Select the opening batters for <strong>${esc(batTeam.name)}</strong> and the opening bowler for <strong>${esc(bowlTeam.name)}</strong> before recording the first delivery.</div>
    <div class="form-grid" style="margin-top:12px">
      <label class="field"><span>Opening striker</span><select name="striker" required><option value="">Select striker…</option>${st.battingOrder.map(pid=>`<option value="${pid}" ${st.openersSelected&&m.innings.at(-1).openers[0]===pid?'selected':''}>${esc(player(s,pid))}</option>`).join('')}</select></label>
      <label class="field"><span>Opening non-striker</span><select name="nonStriker" required><option value="">Select non-striker…</option>${st.battingOrder.map(pid=>`<option value="${pid}" ${st.openersSelected&&m.innings.at(-1).openers[1]===pid?'selected':''}>${esc(player(s,pid))}</option>`).join('')}</select></label>
    </div>
    <label class="field" style="margin-top:10px"><span>Opening bowler · ${esc(bowlTeam.name)}</span><select name="bowlerId" required><option value="">Select opening bowler…</option>${st.bowlingOrder.map(pid=>`<option value="${pid}" ${m.bowlerId===pid?'selected':''}>${esc(player(s,pid))}</option>`).join('')}</select></label>
    <div class="panel-actions" style="margin-top:14px"><button type="submit" class="btn btn-primary">Confirm openers & bowler</button>${m.innings.length>1?button('Undo last ball of 1st innings','undo','undo','btn btn-outline',`data-id="${id}"`):''}</div>
  </form>`:`<div class="scorer-players">${batterRow(st.striker,true)}${batterRow(st.nonStriker,false)}</div>
  <div class="scorer-controls"><div class="panel-heading"><h3>Record delivery</h3><label class="check-label"><input type="checkbox" data-track-direction ${ui.trackDirection?'checked':''}> Shot direction</label></div><div class="run-keys">${runs}</div>
  <div class="scorer-actions">${button('Extras','extra','plus','btn btn-outline',`data-id="${id}"`)}${button('Wicket','wicket','flag','btn btn-wicket',`data-id="${id}"`)}${button('Swap strike','swap','swap','btn btn-outline',`data-id="${id}"`)}${button('Undo','undo','undo','btn btn-outline',`data-id="${id}"`)}</div></div>
  <div class="bowler-control"><label for="bowler-select">Current bowler <small>· ${esc(bowlTeam.name)}</small></label><select id="bowler-select" data-bowler data-id="${id}" ${st.overStarted?'disabled':''}>${st.bowlingOrder.map(pid=>{const blocked=!st.overStarted&&st.balls>0&&st.balls%6===0&&st.timeline.at(-1)?.bowlerId===pid;return `<option value="${pid}" ${pid===st.currentBowlerId?'selected':''} ${blocked?'disabled':''}>${esc(player(s,pid))}${blocked?' (bowled last over)':''}</option>`;}).join('')}</select><p class="muted">${oversText(bowler.balls)} ov · ${bowler.runs} runs · ${bowler.wickets} wickets${st.overStarted?' · Bowler locked for this over':' · Select before first ball of this over'}</p></div>
  <div class="panel-actions">${!m.innings.at(-1).events.length?button('Change openers & bowler','openers','users','btn btn-outline',`data-id="${id}"`):''}${button('End innings','endInnings','check','btn btn-outline',`data-id="${id}"`)}</div>`):`<div class="result-banner">${icon('trophy',20)}${esc(m.result||'Match complete')}</div>${button('Undo last delivery','undo','undo','btn btn-outline',`data-id="${id}"`)}`}</section>
  <aside class="stack"><section class="panel"><div class="panel-heading"><h3>Recent deliveries</h3></div><div class="ball-strip">${(currentOver.length?currentOver:last).map(delivery).join('')||'<span class="muted">No balls yet</span>'}</div></section>
  <section class="panel"><div class="panel-heading"><h3>Delivery log</h3>${m.innings.length>1?`<select class="log-select" data-log-innings aria-label="Delivery log innings">${m.innings.map((_,i)=>`<option value="${i}" ${i===logIndex?'selected':''}>Innings ${i+1}</option>`).join('')}</select>`:''}</div><div class="delivery-log">${log.timeline.slice().reverse().map(e=>`<div class="log-row">${delivery(e)}<span>${oversText(e.balls-(e.legal?1:0))} · ${esc(player(s,e.strikerId))}</span>${button('','editBall','edit','icon-button',`aria-label="Edit delivery" data-id="${id}" data-index="${e.eventIndex}" data-innings="${logIndex}"`)}</div>`).join('')||'<p class="muted">No deliveries recorded.</p>'}</div></section></aside></div></main>`;
}
export function overlayPage(s,id) {
  const m=match(s,id); if(!m) return '<p>Match not found.</p>';
  const info=matchInfo(s,m), c=info.current;
  return `<div class="broadcast-overlay"><div class="overlay-label">${m.status==='live'?'LIVE':m.status.toUpperCase()}</div><div class="overlay-team">${crest(info.rows[0].team,35)}<b>${esc(info.rows[0].team.short)}</b><strong>${c?c.runs+'/'+c.wickets:'–'}</strong></div><div class="overlay-note">${c?oversText(c.balls)+' ov':'Scheduled'} · ${esc(info.note)}</div></div>`;
}
