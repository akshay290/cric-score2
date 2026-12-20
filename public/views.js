import { inningsState, oversText, rate, standings, eventLabel, isActive, isSingleBatter, battingModeLabel } from './engine.js';
import { BATTING_STATS, BOWLING_STATS, computePlayerStats, rankBatting, rankBowling, formatAverage } from './stats.js';
import { esc,icon,brand,crest,avatar,team,player,tour,match,statusPill,dateText,timeText,relativeDate,since,compName,matchCaption,button,linkBtn,empty,matchInfo,scoreLine,playerStats,chartSvg,sr,economy } from './ui.js';
const isAdmin = ui => ui.user?.role === 'admin';
const roleBadge = (role, isPrimary=false) => `<span class="role-badge role-${role==='admin'?'admin':'user'}">${role==='admin'?(isPrimary?'Primary admin':'Admin'):'User'}</span>`;
export function header(s,ui) {
  const section=ui.route.split('/')[0]||'matches', user=ui.user;
  const navLink=(label,route,active)=>`<a href="#${route}" class="nav-link ${active?'active':''}">${label}</a>`;
  const drop=(label,items,active)=>`<details class="nav-drop ${active?'selected':''}"><summary class="nav-link">${label} ${icon('chevron',14)}</summary><div class="drop-menu">${items.map(([n,r,ic])=>`<a href="#${r}">${icon(ic,17)}${n}</a>`).join('')}</div></details>`;
  const nav=navLink('Home','matches',['matches','match','score','overlay'].includes(section))+
    navLink('Tournaments','tournaments',['tournaments','tournament'].includes(section))+
    navLink('Stats','insights',section==='insights')+
    navLink('Chats','community',section==='community')+
    drop('More',[['Players','network/players','user'],['Teams','network/teams','users'],['Grounds','network/grounds','pin'],['Officials','network/officials','flag'],['Academies','network/academies','book'],['Clubs','network/clubs','shield'],['Cricket store','store','bag'],['Help centre','help','book']],['network','player','team','listing','store','help'].includes(section));
  const installed=Boolean(ui.pwa?.installed);
  const installBtn=installed?'':`<button class="icon-button install-btn" data-action="pwaInstall" aria-label="Install app" title="Install app">${icon('download',18)}<span>Install</span></button>`;
  const alertsBtn=`<button class="icon-button alerts-button ${ui.pwa?.subscribed?'alerts-on':''}" data-action="pwaModal" aria-label="Match alerts & app install" title="Match alerts & app install">${icon('bell',20)}</button>`;
  const accountBtn=user
    ? `<button class="profile-button" data-action="account" aria-label="Account menu">${avatar(user.name,27)}<span class="profile-name">${esc(user.name.split(' ')[0])}</span>${user.role==='admin'?roleBadge('admin'):''}</button>`
    : `<button class="profile-button" data-action="auth" aria-label="Sign in or sign up">Sign in</button>`;
  return `<header class="site-header"><div class="header-inner"><a class="brand" href="#matches" aria-label="Cric-Score home">${brand()}</a><nav class="desktop-nav" aria-label="Main navigation">${nav}</nav><div class="header-actions"><button class="icon-button search-button" data-action="search" aria-label="Search" title="Search (Ctrl+K)">${icon('search',21)}</button>${alertsBtn}${installBtn}${accountBtn}<button class="icon-button mobile-menu-button" data-action="mobileMenu" aria-label="Open navigation">${icon('menu',22)}</button></div></div><nav class="mobile-nav ${ui.mobileMenu?'open':''}">${nav}<button data-action="pwaModal" class="nav-link">${ui.pwa?.installed?'Match alerts':'Install app & alerts'}</button><button data-action="search" class="nav-link">Search</button>${user?`<button data-action="account" class="nav-link">Account (${esc(user.name)})</button>`:`<button data-action="auth" class="nav-link">Sign in / Sign up</button>`}</nav></header>`;
}
export function footer() {
  return `<footer class="site-footer"><div class="footer-inner"><a class="footer-brand" href="#matches">${brand()}</a><span>Community cricket match centre</span><div><a href="#help">Help centre</a><a href="#insights">Stats</a><a href="#profile">My profile</a></div></div><p>Local workspace · Sample cricket data</p></footer>`;
}
function hero(s,m) {
  const info=matchInfo(s,m), current=info.current;
  const pct=current?.target?Math.min(100,Math.round(current.runs/current.target*100)):Math.min(100,Math.round((current?.balls||0)/(m.overs*6)*100));
  return `<article class="featured"><div class="featured-content"><div class="feature-kicker">${statusPill('live')}<span class="kicker-divider"></span><span>${esc(matchCaption(s,m))}</span></div><div class="feature-scores">${scoreLine(s,m)}</div><div class="feature-bottom"><span class="chase-text">${icon('target',18)}${esc(info.note)}</span><a href="#match/${m.id}" class="feature-link">View scorecard ${icon('arrow',18)}</a></div></div><div class="feature-tag">${icon('spark',14)}Featured match</div><div class="feature-venue">${icon('pin',15)}${esc(m.venue)}</div><div class="feature-progress" style="--progress:${pct}%"></div></article>`;
}
export function matchCard(s,m,ui={}) {
  const info=matchInfo(s,m), arch=!isActive(m), admin=isAdmin(ui);
  const note=m.status==='live'?info.note:m.status==='completed'?m.result:m.venue;
  const adminControls=admin?`<div class="card-admin-actions">${arch?button('Restore','restoreMatch','check','btn btn-small btn-outline',`data-id="${m.id}"`):''}${button('Delete','confirmDeleteMatch','','btn btn-small btn-danger-outline',`data-id="${m.id}" aria-label="Delete match"`)}</div>`:'';
  return `<article class="match-card ${arch?'archived-card':''}"><div class="card-top">${statusPill(m.status)}${arch?'<span class="archived-pill">Archived</span>':''}<span class="card-date">${esc(relativeDate(m.date))}${m.status==='upcoming'?' · '+esc(timeText(m.date)):''}</span></div><a class="card-main" href="#match/${m.id}"><div class="competition">${esc(compName(s,m))} <span>·</span> Match ${String(m.number||1).padStart(2,'0')}</div><div class="card-scores">${scoreLine(s,m,true)}</div></a><div class="card-footer"><span>${icon(m.status==='upcoming'?'pin':m.status==='completed'?'trophy':'target',15)}${esc(note)}</span>${adminControls||`<a class="card-arrow" href="#match/${m.id}" aria-label="View match">${icon('arrow',17)}</a>`}</div></article>`;
}
export function tournamentCard(s,t,ui={}) {
  const ms=s.matches.filter(m=>m.tournamentId===t.id&&isActive(m)), live=ms.filter(m=>m.status==='live').length;
  const arch=!isActive(t), admin=isAdmin(ui);
  const adminControls=admin?`<div class="card-admin-actions">${arch?button('Restore','restoreTournament','check','btn btn-small btn-outline',`data-id="${t.id}"`):''}${button('Delete','confirmDeleteTournament','','btn btn-small btn-danger-outline',`data-id="${t.id}" aria-label="Delete ${esc(t.name)}"`)}</div>`:'';
  return `<article class="tournament-card ${arch?'archived-card':''}"><a href="#tournament/${t.id}" class="tournament-card-main"><div class="tournament-icon" style="--t-color:${esc(t.color||'#b6413c')}">${icon('trophy',25)}</div><div class="tournament-copy"><div class="tournament-label">Tournament ${live?`<span class="mini-live">· ${live} live</span>`:''}${arch?'<span class="archived-pill">Archived</span>':''}</div><h3>${esc(t.name)}</h3><p>${icon('pin',14)}${esc(t.city)} <span>·</span> ${t.teamIds.length} teams <span>·</span> ${t.overs} overs</p></div>${adminControls?'':`<span class="t-card-arrow">${icon('right',19)}</span>`}</a>${adminControls}</article>`;
}
const heading=(eyebrow,title,desc,action='')=>`<div class="page-heading"><div>${eyebrow?`<div class="eyebrow">${esc(eyebrow)}</div>`:''}<h1>${esc(title)}</h1><p>${esc(desc)}</p></div>${action}</div>`;
export function dashboard(s,ui) {
  const admin=isAdmin(ui), showArchived=admin&&Boolean(ui.showArchived);
  const activeMatches=s.matches.filter(isActive);
  const archivedCount=s.matches.filter(m=>!isActive(m)).length;
  const featured=activeMatches.find(m=>m.featured&&m.status==='live')||activeMatches.find(m=>m.status==='live');
  const filter=ui.matchFilter||'all', list=s.matches.filter(m=>(showArchived||isActive(m))&&m.id!==featured?.id);
  const filtered=list.filter(m=>filter==='all'||m.status===filter).sort((a,b)=>({live:0,upcoming:1,completed:2}[a.status]-{live:0,upcoming:1,completed:2}[b.status])||new Date(a.date)-new Date(b.date));
  const tabs=[['all','All'],['live','Live'],['upcoming','Upcoming'],['completed','Results']].map(([v,l])=>`<button class="filter-tab ${filter===v?'active':''}" data-action="matchFilter" data-value="${v}">${l}</button>`).join('');
  const adminBar=admin&&(archivedCount||showArchived)?`<div class="admin-bar"><div class="admin-bar-copy">${roleBadge('admin')}<span>Manage matches — archive records to hide them from public views or permanently delete them.</span></div>${button(showArchived?'Hide archived ('+archivedCount+')':'Show archived ('+archivedCount+')','toggleArchived','','btn btn-small btn-outline')}</div>`:'';
  return `<main class="main-wrap dashboard">${heading('','Live scores','Follow the latest scores, fixtures and results from your cricket community.',admin?button('Create match','createMatch','plus'):'')}${featured?hero(s,featured):''}
  <section class="section match-section"><div class="section-heading"><div><div class="eyebrow">MATCH CENTRE</div><h2>More matches</h2></div><div class="filter-tabs" aria-label="Filter matches">${tabs}</div></div>${adminBar}
  <div class="match-grid">${filtered.length?filtered.map(m=>matchCard(s,m,ui)).join(''):empty('No matches here yet',admin?'Try another filter or create a match.':'Try another filter to view matches.',admin?button('Create match','createMatch','plus'):'')}</div></section>
  <section class="section"><div class="section-heading"><div><div class="eyebrow">COMPETITIONS</div><h2>Tournament spotlight</h2></div>${linkBtn('View tournaments','tournaments','arrow','btn btn-quiet')}</div><div class="tournament-grid">${s.tournaments.filter(isActive).slice(0,3).map(t=>tournamentCard(s,t,ui)).join('')||empty('No tournaments yet','Create a competition to get started.')}</div></section></main>`;
}
function dismissal(s,b) {
  if(!b.out) return 'Not out';
  const bowler=b.bowlerId?player(s,b.bowlerId):'', fielder=b.fielderId?player(s,b.fielderId):'';
  if(b.out==='Caught'&&fielder) return 'c '+fielder+' b '+bowler;
  if(b.out==='Stumped'&&fielder) return 'st '+fielder+' b '+bowler;
  if(b.out==='Run out'&&fielder) return 'Run out ('+fielder+')';
  if(['Bowled','LBW','Hit wicket'].includes(b.out)&&bowler) return b.out+' · '+bowler;
  return b.out;
}
function scoreTable(s,st) {
  const batCap=team(s,st.battingTeamId).captainId, bowlCap=team(s,st.bowlingTeamId).captainId;
  const capTag=(pid,cap)=>pid&&pid===cap?'<span class="captain-badge" title="Captain">C</span>':'';
  const battingRows=st.battingOrder.filter(id=>st.batting[id].balls||st.batting[id].runs||st.batting[id].out||id===st.striker||id===st.nonStriker);
  const bowlRows=st.bowlingOrder.filter(id=>st.bowling[id].balls||st.bowling[id].runs||st.bowling[id].wickets);
  return `<div class="score-table-wrap"><div class="table-scroll"><table><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>
  ${battingRows.map(id=>{const b=st.batting[id];return `<tr><td><a href="#player/${id}">${esc(player(s,id))}</a>${capTag(id,batCap)}<small>${esc(dismissal(s,b))}${id===st.striker&&!st.finished?' · Striker':''}</small></td><td><b>${b.runs}</b></td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td><td>${sr(b.runs,b.balls)}</td></tr>`}).join('')}
  <tr><td>Extras</td><td colspan="5">${st.extras}</td></tr><tr class="total-row"><td>Total</td><td colspan="5">${st.runs}/${st.wickets} (${oversText(st.balls)} overs)</td></tr></tbody></table></div>
  <div class="table-subtitle">Bowling</div><div class="table-scroll"><table><thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Eco</th></tr></thead><tbody>${bowlRows.length?bowlRows.map(id=>{const b=st.bowling[id];return `<tr><td><a href="#player/${id}">${esc(player(s,id))}</a>${capTag(id,bowlCap)}</td><td>${oversText(b.balls)}</td><td>${b.maidens}</td><td>${b.runs}</td><td><b>${b.wickets}</b></td><td>${economy(b.runs,b.balls)}</td></tr>`}).join(''):'<tr><td colspan="6">No overs bowled yet.</td></tr>'}</tbody></table></div>
  ${st.falls.length?`<div class="fall-list"><b>Fall of wickets</b><p>${st.falls.map(f=>`${f.runs}-${f.wickets} (${esc(player(s,f.playerId))}, ${oversText(f.balls)} ov)`).join(' · ')}</p></div>`:''}</div>`;
}
export function matchPage(s,ui,id) {
  const m=match(s,id); if(!m) return missing();
  const info=matchInfo(s,m), tab=ui.route.split('/')[2]||'scorecard', arch=!isActive(m), admin=isAdmin(ui);
  const primary=admin?(m.status==='live'?linkBtn('Open scorer','score/'+m.id,'edit','btn btn-primary'):m.status==='upcoming'?button('Start match','startMatch','play','btn btn-primary',`data-id="${m.id}"`):linkBtn('Edit scorecard','score/'+m.id,'edit','btn btn-outline')):'';
  const adminActions=admin?`${arch?button('Restore match','restoreMatch','check','btn btn-outline',`data-id="${m.id}"`):button('Archive','archiveMatch','','btn btn-outline',`data-id="${m.id}"`)}${button('Delete match','confirmDeleteMatch','','btn btn-danger-outline',`data-id="${m.id}"`)}`:'';
  const controls=`<div class="panel-actions">${m.streamUrl?`<a class="btn btn-outline" href="${esc(m.streamUrl)}" target="_blank" rel="noopener">${icon('video',18)}Watch stream</a>`:''}${button('Share','shareMatch','link','btn btn-outline',`data-id="${m.id}"`)}${primary}${adminActions}</div>`;
  const tabs=[['scorecard','Scorecard'],['commentary','Commentary'],['highlights','Highlights'],['charts','Charts'],['details','Details']].map(([v,l])=>`<a class="content-tab ${tab===v?'active':''}" href="#match/${m.id}/${v}">${l}</a>`).join('');
  let body='';
  if(tab==='highlights') {
    const moments=info.states.flatMap((st,i)=>st.timeline.filter(e=>e.wicket||(!e.extra&&[4,6].includes(e.runs))).map(e=>({...e,innings:i}))).reverse();
    body=`<section class="panel"><div class="panel-heading"><h3>Match highlights</h3><span class="muted">Boundaries & wickets</span></div><div class="comment-list">${moments.map(e=>`<div class="comment-row"><span class="ball-label ${e.wicket?'wicket':'boundary'}">${esc(e.label)}</span><div><b>${esc(player(s,e.strikerId))}</b> · ${e.wicket?esc(e.wicket):e.total+' runs'}<small>Innings ${e.innings+1} · Over ${e.over+1} · ${e.score}/${e.wickets}</small></div></div>`).join('')||'<p class="muted">Boundaries and wickets will appear here.</p>'}</div></section>`;
  }
  if(tab==='scorecard') body=info.states.length?info.states.map((st,i)=>`<section class="panel innings-panel"><div class="panel-heading"><div><div class="eyebrow">INNINGS ${i+1}</div><h3>${esc(team(s,st.battingTeamId).name)}</h3></div><b>${st.runs}/${st.wickets}</b></div>${scoreTable(s,st)}</section>`).join(''):empty('Match has not started','The scorecard will appear once the match begins.');
  if(tab==='commentary') body=info.states.length?info.states.map((st,i)=>`<section class="panel"><div class="panel-heading"><h3>${esc(team(s,st.battingTeamId).name)} · Innings ${i+1}</h3></div><div class="comment-list">${st.timeline.slice().reverse().map(e=>`<div class="comment-row"><span class="ball-label ${e.wicket?'wicket':e.total>=4?'boundary':''}">${esc(e.label)}</span><div><b>${esc(player(s,e.strikerId))}</b> · ${e.wicket?esc(e.wicket):e.extra?esc(e.extra):e.total+' run'+(e.total===1?'':'s')}<small>Over ${Math.floor((e.balls-(e.legal?1:0))/6)} · ${e.score}/${e.wickets}</small></div></div>`).join('')||'<p class="muted">No deliveries yet.</p>'}</div></section>`).join(''):empty('No commentary yet','Commentary starts with the first delivery.');
  if(tab==='charts') body=info.states.length?info.states.map((st,i)=>`<section class="panel"><div class="panel-heading"><h3>${esc(team(s,st.battingTeamId).name)} · Innings ${i+1}</h3></div><div class="chart-grid">${[['runs','Runs per over'],['worm','Cumulative runs'],['wagon','Wagon wheel']].map(([t,l])=>`<div class="chart-box"><h4>${l}</h4>${chartSvg(s,m,i,t)}</div>`).join('')}</div></section>`).join(''):empty('No charts yet','Charts appear after scoring begins.');
  if(tab==='details') body=`<section class="panel"><div class="panel-heading"><h3>Match details</h3>${admin?button('Edit details','editMatch','edit','btn btn-outline',`data-id="${m.id}"`):''}</div><dl class="detail-list"><dt>Venue</dt><dd>${esc(m.venue)}</dd><dt>Date</dt><dd>${esc(dateText(m.date,{dateStyle:'full'}))} · ${esc(timeText(m.date))}</dd><dt>Format</dt><dd>${m.overs} overs · ${esc(battingModeLabel(m))}</dd><dt>Toss</dt><dd>${esc(team(s,m.tossWinnerId).name)} chose to ${m.tossDecision==='bowl'?'bowl':'bat'}</dd></dl><div class="panel-actions">${admin?button('Attach stream link','stream','video','btn btn-outline',`data-id="${m.id}"`)+' ':''}${button('Share overlay','overlay','link','btn btn-outline',`data-id="${m.id}"`)} ${button('Export scorecard','export','download','btn btn-outline',`data-id="${m.id}"`)}</div>${m.streamUrl?`<p><a href="${esc(m.streamUrl)}" target="_blank" rel="noopener">Watch stream ${icon('video',15)}</a></p>`:''}</section>`;
  return `<main class="main-wrap"><a class="back-link" href="#matches">${icon('back',16)}All matches</a><div class="detail-heading"><div><div class="eyebrow">MATCH CENTRE${arch?' · ARCHIVED':''}</div><h1>${esc(team(s,m.teamAId).name)} vs ${esc(team(s,m.teamBId).name)}</h1><p class="muted">${esc(matchCaption(s,m))}</p></div>${controls}</div><div class="detail-score"><div class="feature-kicker">${statusPill(m.status)}${arch?'<span class="archived-pill">Archived</span>':''}<span>${m.overs} overs${isSingleBatter(m)?' · Single batter':''}</span></div><div class="detail-score-lines">${scoreLine(s,m)}</div><div class="detail-score-note">${icon('target',17)}${esc(info.note)} <span>·</span> ${esc(m.venue)}</div></div><div class="content-tabs">${tabs}</div><div class="stack">${body}</div></main>`;
}
export function tournamentsPage(s,ui={}) {
  const admin=isAdmin(ui), showArchived=admin&&Boolean(ui.showArchived);
  const visible=s.tournaments.filter(t=>showArchived||isActive(t));
  const archivedCount=s.tournaments.filter(t=>!isActive(t)).length;
  const adminBar=admin
    ? `<div class="admin-bar"><div class="admin-bar-copy">${roleBadge('admin')}<span>Manage tournaments — archive competitions to hide them while keeping fixtures, or permanently delete them.</span></div>${archivedCount||showArchived?button(showArchived?'Hide archived ('+archivedCount+')':'Show archived ('+archivedCount+')','toggleArchived','','btn btn-small btn-outline'):''}</div>`
    : '';
  return `<main class="main-wrap">${heading('COMPETITIONS','Tournaments','Explore competitions, schedules and points tables.',admin?button('Create tournament','createTournament','plus'):'')}${adminBar}<div class="tournament-grid tournament-page-grid">${visible.map(t=>tournamentCard(s,t,ui)).join('')||empty('No tournaments yet',admin?'Create your first tournament.':'No tournaments are available yet.')}</div></main>`;
}
export function tournamentPage(s,ui,id) {
  const t=tour(s,id); if(!t) return missing();
  const admin=isAdmin(ui), showArchived=admin&&Boolean(ui.showArchived), arch=!isActive(t);
  const activeMatches=s.matches.filter(isActive);
  const ms=s.matches.filter(m=>m.tournamentId===id&&(showArchived||isActive(m))), tab=ui.route.split('/')[2]||'overview';
  const rows=standings(t,activeMatches,s.teams);
  const table=`<section class="panel"><div class="panel-heading"><h3>Points table</h3></div><div class="table-scroll"><table><thead><tr><th>Team</th><th>P</th><th>W</th><th>L</th><th>T</th><th>Pts</th><th>NRR</th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td><span class="inline-team"><small>${i+1}</small>${crest(team(s,r.id),30)}<a href="#team/${r.id}">${esc(team(s,r.id).name)}</a></span></td><td>${r.played}</td><td>${r.wins}</td><td>${r.losses}</td><td>${r.ties}</td><td><b>${r.points}</b></td><td>${r.nrr.toFixed(3)}</td></tr>`).join('')}</tbody></table></div></section>`;
  const fixtures=`<div class="match-grid">${ms.map(m=>matchCard(s,m,ui)).join('')||empty('No fixtures',admin?'Add a match to this tournament.':'No fixtures are scheduled yet.',admin?button('Create match','createMatch','plus','btn btn-primary',`data-tournament="${id}"`):'')}</div>`;
  const tabs=[['overview','Overview'],['fixtures','Fixtures'],['standings','Points table'],['stats','Stats']].map(([v,l])=>`<a href="#tournament/${id}/${v}" class="content-tab ${(tab===v||(v==='stats'&&tab==='leaders'))?'active':''}">${l}</a>`).join('');
  let body=tab==='fixtures'?fixtures:tab==='standings'?table:(tab==='stats'||tab==='leaders')?statsSection(s,ms,ui,t.name):`${table}<div class="section-heading"><h2>Fixtures</h2></div>${fixtures}`;
  const adminActions=admin?`${button('Edit tournament','editTournament','edit','btn btn-outline',`data-id="${id}"`)}${button('Add match','createMatch','plus','btn btn-primary',`data-tournament="${id}"`)}${arch?button('Restore tournament','restoreTournament','check','btn btn-outline',`data-id="${id}"`):button('Archive','archiveTournament','','btn btn-outline',`data-id="${id}"`)}${button('Delete tournament','confirmDeleteTournament','','btn btn-danger-outline',`data-id="${id}"`)}`:'';
  const actions=adminActions?`<div class="panel-actions">${adminActions}</div>`:'';
  return `<main class="main-wrap"><a class="back-link" href="#tournaments">${icon('back',16)}All tournaments</a>${heading(arch?'TOURNAMENT · ARCHIVED':'TOURNAMENT',t.name,t.city+' · '+t.teamIds.length+' teams · '+t.overs+' overs',actions)}<div class="content-tabs">${tabs}</div><div class="stack">${body}</div></main>`;
}
function statsSection(s,ms=s.matches,ui={},scopeLabel='All matches') {
  const group=ui.statsGroup==='bowling'?'bowling':'batting';
  const list=group==='bowling'?BOWLING_STATS:BATTING_STATS;
  const fallback=list[0].id;
  const category=list.some(x=>x.id===ui.statsCategory)?ui.statsCategory:fallback;
  const meta=list.find(x=>x.id===category)||list[0];
  const { batting, bowling }=computePlayerStats(ms,s.teams,s.players);
  const rows=group==='bowling'?rankBowling(bowling,category):rankBatting(batting,category);

  const groupSwitch=`<div class="stats-switch" role="tablist" aria-label="Stats group">
    <button type="button" role="tab" aria-selected="${group==='batting'}" class="filter-tab ${group==='batting'?'active':''}" data-action="statsGroup" data-value="batting">Batting (${BATTING_STATS.length})</button>
    <button type="button" role="tab" aria-selected="${group==='bowling'}" class="filter-tab ${group==='bowling'?'active':''}" data-action="statsGroup" data-value="bowling">Bowling (${BOWLING_STATS.length})</button>
  </div>`;
  const chips=`<div class="stats-categories" role="tablist" aria-label="${group==='batting'?'Batting stats':'Bowling stats'}">${list.map(item=>`<button type="button" role="tab" aria-selected="${item.id===category}" class="stat-cat-btn ${item.id===category?'active':''}" data-action="statsCategory" data-value="${item.id}">${esc(item.label)}</button>`).join('')}</div>`;

  const hi=key=>meta.primary===key?' class="stat-highlight"':'';
  let tableHtml='';
  if(group==='batting') {
    if(!rows.length) tableHtml=`<div class="stats-empty">${esc(meta.empty)}</div>`;
    else {
      const bodyRows=rows.slice(0,25).map((r,i)=>`<tr>
        <td class="stat-rank">${i+1}</td>
        <td><a href="#player/${r.id}">${esc(r.name)}</a>${r.teamShort?`<small>${esc(r.teamShort)}</small>`:''}</td>
        <td>${r.matches}</td>
        <td>${r.innings}</td>
        <td${hi('runs')}>${r.runs}</td>
        <td${hi('highest')}>${esc(r.highestText)}</td>
        <td${hi('average')}>${formatAverage(r.average)}</td>
        <td${hi('strikeRate')}>${r.strikeRate.toFixed(1)}</td>
        <td${hi('hundreds')}>${r.hundreds}</td>
        <td${hi('fifties')}>${r.fifties}</td>
        <td${hi('nineties')}>${r.nineties}</td>
        <td${hi('fours')}>${r.fours}</td>
        <td${hi('sixes')}>${r.sixes}</td>
      </tr>`).join('');
      tableHtml=`<div class="table-scroll"><table><thead><tr>
        <th>#</th><th>Player</th><th>Mat</th><th>Inns</th>
        <th${hi('runs')}>Runs</th><th${hi('highest')}>HS</th><th${hi('average')}>Avg</th><th${hi('strikeRate')}>SR</th>
        <th${hi('hundreds')}>100s</th><th${hi('fifties')}>50s</th><th${hi('nineties')}>90s</th>
        <th${hi('fours')}>4s</th><th${hi('sixes')}>6s</th>
      </tr></thead><tbody>${bodyRows}</tbody></table></div>`;
    }
  } else {
    if(!rows.length) tableHtml=`<div class="stats-empty">${esc(meta.empty)}</div>`;
    else {
      const bodyRows=rows.slice(0,25).map((r,i)=>`<tr>
        <td class="stat-rank">${i+1}</td>
        <td><a href="#player/${r.id}">${esc(r.name)}</a>${r.teamShort?`<small>${esc(r.teamShort)}</small>`:''}</td>
        <td>${r.matches}</td>
        <td>${r.innings}</td>
        <td>${esc(r.overs)}</td>
        <td>${r.runs}</td>
        <td${hi('wickets')}>${r.wickets}</td>
        <td${hi('bestFigures')}>${esc(r.bestFiguresText)}</td>
        <td${hi('average')}>${formatAverage(r.average)}</td>
        <td${hi('economy')}>${formatAverage(r.economy)}</td>
        <td${hi('strikeRate')}>${formatAverage(r.strikeRate)}</td>
        <td${hi('fiveWickets')}>${r.fiveWickets}</td>
      </tr>`).join('');
      tableHtml=`<div class="table-scroll"><table><thead><tr>
        <th>#</th><th>Player</th><th>Mat</th><th>Inns</th><th>O</th><th>R</th>
        <th${hi('wickets')}>Wkts</th><th${hi('bestFigures')}>BBI</th><th${hi('average')}>Avg</th>
        <th${hi('economy')}>Econ</th><th${hi('strikeRate')}>SR</th><th${hi('fiveWickets')}>5W</th>
      </tr></thead><tbody>${bodyRows}</tbody></table></div>`;
    }
  }

  return `<section class="panel stats-panel"><div class="panel-heading stats-heading"><div><div class="eyebrow">${esc(scopeLabel.toUpperCase())}</div><h3>${esc(meta.label)}</h3></div>${groupSwitch}</div>${chips}${tableHtml}</section>`;
}
export function isFollowing(s,ui,target) {return s.follows.some(f=>f.actor===ui.actor&&f.target===target);}
const followBtn=(s,ui,id)=>button(isFollowing(s,ui,id)?'Following':'Follow','follow',isFollowing(s,ui,id)?'check':'plus','btn btn-small btn-outline',`data-id="${esc(id)}"`);
export function networkPage(s,ui) {
  const type=ui.route.split('/')[1]||'players', types=['players','teams','grounds','officials','academies','clubs'];
  const admin=isAdmin(ui), showArchived=admin&&Boolean(ui.showArchived);
  const tabs=types.map(t=>`<a href="#network/${t}" class="content-tab ${t===type?'active':''}">${t[0].toUpperCase()+t.slice(1)}</a>`).join('');
  let cards='', archivedCount=0;
  if(type==='players') {
    const visible=s.players.filter(p=>showArchived||isActive(p));
    archivedCount=s.players.filter(p=>!isActive(p)).length;
    cards=visible.map(p=>{
      const arch=!isActive(p);
      const adminControls=admin?`<div class="card-admin-actions">${arch?button('Restore','restorePlayer','check','btn btn-small btn-outline',`data-id="${p.id}"`):''}${button('Delete','confirmDeletePlayer','','btn btn-small btn-danger-outline',`data-id="${p.id}" aria-label="Delete ${esc(p.name)}"`)}</div>`:'';
      return `<article class="directory-card ${arch?'archived-card':''}" data-filter="${esc(p.name+' '+p.city+' '+p.role)}">${avatar(p.name,52)}<div class="directory-copy"><a href="#player/${p.id}"><h3>${esc(p.name)}${arch?'<span class="archived-pill">Archived</span>':''}</h3></a><p>${esc(p.role)} · ${esc(p.teamId?team(s,p.teamId).name:'Independent player')}</p></div>${adminControls||followBtn(s,ui,p.id)}</article>`;
    }).join('');
  } else if(type==='teams') {
    const visible=s.teams.filter(t=>showArchived||isActive(t));
    archivedCount=s.teams.filter(t=>!isActive(t)).length;
    cards=visible.map(t=>{
      const arch=!isActive(t);
      const adminControls=admin?`<div class="card-admin-actions">${arch?button('Restore','restoreTeam','check','btn btn-small btn-outline',`data-id="${t.id}"`):''}${button('Delete','confirmDeleteTeam','','btn btn-small btn-danger-outline',`data-id="${t.id}" aria-label="Delete ${esc(t.name)}"`)}</div>`:'';
      return `<article class="directory-card ${arch?'archived-card':''}" data-filter="${esc(t.name+' '+t.city)}">${crest(t,52)}<div class="directory-copy"><a href="#team/${t.id}"><h3>${esc(t.name)}${arch?'<span class="archived-pill">Archived</span>':''}</h3></a><p>${esc(t.city)} · ${t.playerIds.filter(id=>isActive(s.players.find(p=>p.id===id))).length} players${t.captainId&&s.players.some(p=>p.id===t.captainId&&isActive(p))?' · C: '+esc(player(s,t.captainId)):''}</p></div>${adminControls||followBtn(s,ui,t.id)}</article>`;
    }).join('');
  } else {
    const all=s.listings.filter(l=>l.type.toLowerCase()===type);
    const visible=all.filter(l=>showArchived||isActive(l));
    archivedCount=all.filter(l=>!isActive(l)).length;
    cards=visible.map(l=>{
      const arch=!isActive(l);
      const adminControls=admin?`<div class="card-admin-actions">${arch?button('Restore','restoreListing','check','btn btn-small btn-outline',`data-id="${l.id}"`):''}${button('Delete','confirmDeleteListing','','btn btn-small btn-danger-outline',`data-id="${l.id}" aria-label="Delete ${esc(l.name)}"`)}</div>`:'';
      return `<article class="directory-card ${arch?'archived-card':''}" data-filter="${esc(l.name+' '+l.city)}"><span class="listing-icon">${icon(type==='grounds'?'pin':type==='officials'?'flag':'book',24)}</span><div class="directory-copy"><a href="#listing/${l.id}"><h3>${esc(l.name)}${arch?'<span class="archived-pill">Archived</span>':''}</h3></a><p>${esc(l.city)} · ${esc(l.type)}</p></div>${adminControls||icon('right',17)}</article>`;
    }).join('');
  }
  const action=admin?(type==='teams'?button('Add team','createTeam','plus'):type==='players'?button('Add player','createPlayer','plus'):button('Add listing','listing','plus','btn btn-primary',`data-type="${type}"`)):'';
  const adminBar=admin
    ? `<div class="admin-bar"><div class="admin-bar-copy">${roleBadge('admin')}<span>Manage ${esc(type)} — you can archive records to hide them from public views or permanently delete them.</span></div>${archivedCount||showArchived?button(showArchived?'Hide archived ('+archivedCount+')':'Show archived ('+archivedCount+')','toggleArchived','','btn btn-small btn-outline'):''}</div>`
    : `<div class="admin-bar"><div class="admin-bar-copy">${icon('shield',16)}<span>Only an admin can add, edit, or remove ${esc(type)}.</span></div>${!ui.user?button('Admin sign in','auth','','btn btn-small btn-outline'):''}</div>`;
  return `<main class="main-wrap">${heading('CRICKET NETWORK','Network','Find players, teams and cricket resources.',action)}<div class="content-tabs">${tabs}</div>${adminBar}<div class="directory-search">${icon('search',18)}<input type="search" placeholder="Filter ${esc(type)}" aria-label="Filter ${esc(type)}" data-directory-filter></div><div class="directory-grid">${cards||empty('No listings yet','Nothing to show here yet.')}</div><p id="filter-empty" class="muted" hidden>No matching results.</p></main>`;
}
export function playerPage(s,ui,id) {
  const p=s.players.find(x=>x.id===id); if(!p) return missing();
  const st=playerStats(s,id), t=team(s,p.teamId), arch=!isActive(p), admin=isAdmin(ui);
  const stats=[['Matches',st.matches],['Runs',st.runs],['Highest',st.highest],['Wickets',st.wickets],['Strike rate',sr(st.runs,st.balls)],['Economy',economy(st.conceded,st.bowled)]];
  const adminActions=admin?`${button('Edit player','editPlayer','edit','btn btn-outline',`data-id="${id}"`)}${arch?button('Restore player','restorePlayer','check','btn btn-outline',`data-id="${id}"`):button('Archive','archivePlayer','','btn btn-outline',`data-id="${id}"`)}${button('Delete player','confirmDeletePlayer','','btn btn-danger-outline',`data-id="${id}"`)}`:'';
  const isCap=Boolean(p.teamId&&t.captainId===p.id);
  return `<main class="main-wrap"><a class="back-link" href="#network/players">${icon('back',16)}Players</a><section class="profile-hero">${avatar(p.name,76)}<div><div class="eyebrow">PLAYER PROFILE${arch?' · ARCHIVED':''}</div><h1>${esc(p.name)}${isCap?'<span class="captain-badge" title="Team Captain">Captain</span>':''}</h1><p>${esc(p.role)} · ${esc(p.city)}${p.teamId?` · <a href="#team/${t.id}">${esc(t.name)}</a>`:''}</p></div><div class="panel-actions">${followBtn(s,ui,id)}${adminActions}</div></section><div class="stat-grid">${stats.map(([l,v])=>`<div class="stat-box"><small>${l}</small><strong>${v}</strong></div>`).join('')}</div><section class="panel"><div class="panel-heading"><h3>Batting & bowling</h3></div><dl class="detail-list"><dt>Fours</dt><dd>${st.fours}</dd><dt>Sixes</dt><dd>${st.sixes}</dd><dt>Balls faced</dt><dd>${st.balls}</dd><dt>Overs bowled</dt><dd>${oversText(st.bowled)}</dd></dl></section></main>`;
}
export function teamPage(s,ui,id) {
  const t=s.teams.find(x=>x.id===id); if(!t) return missing();
  const arch=!isActive(t), admin=isAdmin(ui), showArchived=admin&&Boolean(ui.showArchived);
  const ms=s.matches.filter(m=>(m.teamAId===id||m.teamBId===id)&&(showArchived||isActive(m)));
  const capActive=t.captainId&&isActive(s.players.find(p=>p.id===t.captainId));
  const adminActions=admin?`${button('Edit team','editTeam','edit','btn btn-outline',`data-id="${id}"`)}${arch?button('Restore team','restoreTeam','check','btn btn-outline',`data-id="${id}"`):button('Archive','archiveTeam','','btn btn-outline',`data-id="${id}"`)}${button('Delete team','confirmDeleteTeam','','btn btn-danger-outline',`data-id="${id}"`)}`:'';
  return `<main class="main-wrap"><a class="back-link" href="#network/teams">${icon('back',16)}Teams</a><section class="profile-hero">${crest(t,78)}<div><div class="eyebrow">TEAM PROFILE${arch?' · ARCHIVED':''}</div><h1>${esc(t.name)}</h1><p>${esc(t.city)} · ${t.playerIds.length} players${capActive?` · Captain: <a href="#player/${t.captainId}">${esc(player(s,t.captainId))}</a>`:''}</p></div><div class="panel-actions">${followBtn(s,ui,id)}${adminActions}</div></section><section class="section"><div class="section-heading"><h2>Squad</h2></div><div class="directory-grid">${t.playerIds.filter(pid=>isActive(s.players.find(p=>p.id===pid))).map(pid=>{const p=s.players.find(x=>x.id===pid);return p?`<a class="directory-card" href="#player/${pid}">${avatar(p.name)}<div class="directory-copy"><h3>${esc(p.name)}${t.captainId===pid?'<span class="captain-badge" title="Captain">C</span>':''}</h3><p>${esc(p.role)}</p></div>${icon('right',16)}</a>`:'';}).join('')||'<p class="muted">No active players in this squad.</p>'}</div></section><section class="section"><div class="section-heading"><h2>Matches</h2></div><div class="match-grid">${ms.map(m=>matchCard(s,m,ui)).join('')||empty('No matches yet','Create a match for this team.')}</div></section></main>`;
}
export function listingPage(s,id,ui={}) {
  const l=s.listings.find(x=>x.id===id); if(!l) return missing();
  const arch=!isActive(l), admin=isAdmin(ui);
  const actions=admin?`<div class="panel-actions">${button('Edit listing','editListing','edit','btn btn-outline',`data-id="${id}"`)}${arch?button('Restore','restoreListing','check','btn btn-outline',`data-id="${id}"`):button('Archive','archiveListing','','btn btn-outline',`data-id="${id}"`)}${button('Delete','confirmDeleteListing','','btn btn-danger-outline',`data-id="${id}"`)}</div>`:'';
  return `<main class="main-wrap"><a class="back-link" href="#network/${l.type.toLowerCase()}">${icon('back',16)}Network</a>${heading(arch?l.type+' · ARCHIVED':l.type,l.name,l.city,actions)}<section class="panel"><div class="panel-heading"><h3>About</h3></div><p>${esc(l.description||'No description added.')}</p></section></main>`;
}
export function communityPage(s,ui) {
  return `<main class="main-wrap narrow-wrap">${heading('CHATS','Chats','Share match updates and chat with your cricket community.',button('Write a post','post','plus'))}<div class="stack">${s.posts.map(p=>`<article class="panel post-card"><div class="post-header">${avatar(p.author,44)}<div><b>${esc(p.author)}</b><small>${since(p.date)}</small></div></div><p>${esc(p.text)}</p><button class="like-button ${p.likes.includes(ui.actor)?'liked':''}" data-action="like" data-id="${p.id}">${icon('heart',17)} ${p.likes.length} ${p.likes.length===1?'cheer':'cheers'}</button></article>`).join('')||empty('No posts yet','Share the first update.')}</div></main>`;
}
export function insightsPage(s,ui={}) {
  const activeMatches=s.matches.filter(isActive);
  const live=activeMatches.filter(m=>m.status==='live').length, done=activeMatches.filter(m=>m.status==='completed').length;
  const totals=activeMatches.flatMap(m=>(m.innings||[]).map((_,i)=>inningsState(m,i,s.teams)));
  const runs=totals.reduce((a,b)=>a+b.runs,0), wickets=totals.reduce((a,b)=>a+b.wickets,0);
  return `<main class="main-wrap">${heading('OVERALL STATS','Stats','Batting and bowling records across all active matches and tournaments.')}<div class="stat-grid">${[['Live matches',live],['Completed',done],['Runs scored',runs],['Wickets',wickets]].map(([l,v])=>`<div class="stat-box"><small>${l}</small><strong>${v}</strong></div>`).join('')}</div>${statsSection(s,activeMatches,ui,'Overall')}</main>`;
}
export function profilePage(s,ui) {
  const u=ui.user;
  const pwaPanel=`<section class="panel"><div class="panel-heading"><h3>App & live alerts</h3>${icon('bell',18)}</div><p>${u?.role==='admin'?'Install Cric-Score on your phone home screen to get free instant alerts for match starts, wickets, 50s/100s, results, and whenever a user logs in or signs up.':'Sign in and install Cric-Score on your phone home screen to get free instant alerts for match starts, wickets, 50s/100s, and results — sent to all logged-in users.'}</p><div class="panel-actions" style="margin-top:12px">${button(ui.pwa?.installed?'Manage live alerts':'Install app & alerts','pwaModal','phone','btn btn-outline')}</div></section>`;
  if(!u) return `<main class="main-wrap">${heading('ACCOUNT','My account','Sign in or create an account to participate in this match centre.')}${empty('Not signed in','Log in to follow teams, write community posts, and cheer updates. Only admins can manage matches, scoring, tournaments, teams, players, and listings.',button('Sign in / Sign up','auth','user'))}${pwaPanel}</main>`;
  const follows=s.follows.filter(f=>f.actor===u.id);
  let activeUsersPanel='', manageAdminsPanel='';
  if(u.role==='admin') {
    const info=ui.adminUsers;
    const alertBanner=info&&info.adminAlertSubscribers===0
      ? `<div class="auth-note admin-alert-note"><span>Turn on push alerts on this device to receive instant notifications whenever a user signs up or logs in.</span>${button('Enable alerts','pwaModal','bell','btn btn-small btn-primary')}</div>`
      : '';
    const summary=info
      ? `<div class="stat-grid admin-user-stats"><div class="stat-box"><small>Logged in now</small><strong>${info.activeUsers.length}</strong></div><div class="stat-box"><small>Active sessions</small><strong>${info.totalSessions}</strong></div><div class="stat-box"><small>Admin alert devices</small><strong>${info.adminAlertSubscribers}</strong></div></div>`
      : '';
    const activeList=info
      ? (info.activeUsers.length
        ? `<div class="active-users-list">${info.activeUsers.map(au=>`<div class="active-user-row">${avatar(au.name,38)}<div class="active-user-copy"><b>${esc(au.name)} ${roleBadge(au.role,au.isPrimaryAdmin)}</b><small>${esc(au.email)}${au.city?' · '+esc(au.city):''}</small></div><div class="active-user-meta"><span class="online-pill"><i></i>Active</span><small>${au.sessionCount} ${au.sessionCount===1?'device':'devices'} · ${esc(since(au.lastSeenAt))}</small></div></div>`).join('')}</div>`
        : `<p class="muted">No active sessions right now.</p>`)
      : (ui.adminUsersError?`<div class="auth-error">${esc(ui.adminUsersError)}</div>`:`<p class="muted">Loading logged-in users…</p>`);
    const recentList=info?.recentLogins?.length
      ? `<div class="table-subtitle">Recent sign-ins</div><div class="recent-logins-list">${info.recentLogins.slice(0,12).map(ev=>`<div class="recent-login-row"><span class="login-event-tag ${ev.eventType==='signup'?'tag-signup':'tag-login'}">${ev.eventType==='signup'?'New signup':'Log in'}</span><div class="recent-login-copy"><b>${esc(ev.name)}</b><small>${esc(ev.email)}</small></div><span class="recent-login-time">${esc(since(ev.createdAt))}</span></div>`).join('')}</div>`
      : '';
    activeUsersPanel=`<section class="panel admin-users-panel"><div class="panel-heading"><div><div class="eyebrow">ADMIN MONITOR</div><h3>Currently logged-in users</h3></div>${button('Refresh','refreshAdminUsers','','btn btn-small btn-outline')}</div>${alertBanner}${summary}${activeList}${recentList}</section>`;
    if(u.isPrimaryAdmin) {
      const users=info?.users||[];
      const userRows=users.length
        ? `<div class="active-users-list">${users.map(usr=>{
            const isTargetAdmin=usr.role==='admin';
            const control=usr.isPrimaryAdmin||usr.id===u.id
              ? `<span class="muted">Owner</span>`
              : isTargetAdmin
              ? button('Remove admin','setAdminRole','','btn btn-small btn-danger-outline',`data-id="${esc(usr.id)}" data-admin="0"`)
              : button('Make admin','setAdminRole','','btn btn-small btn-outline',`data-id="${esc(usr.id)}" data-admin="1"`);
            return `<div class="active-user-row">${avatar(usr.name,38)}<div class="active-user-copy"><b>${esc(usr.name)} ${roleBadge(usr.role,usr.isPrimaryAdmin)}</b><small>${esc(usr.email)}${usr.city?' · '+esc(usr.city):''}</small></div><div class="active-user-meta">${control}</div></div>`;
          }).join('')}</div>`
        : (ui.adminUsersError?`<div class="auth-error">${esc(ui.adminUsersError)}</div>`:`<p class="muted">Loading users…</p>`);
      manageAdminsPanel=`<section class="panel admin-users-panel"><div class="panel-heading"><div><div class="eyebrow">PERMISSIONS</div><h3>Manage admins</h3></div>${button('Refresh','refreshAdminUsers','','btn btn-small btn-outline')}</div><p class="muted" style="margin-bottom:12px">Promote members to admin or remove admin access. Added admins get all admin permissions except adding or removing admins.</p>${userRows}</section>`;
    } else {
      manageAdminsPanel=`<section class="panel"><div class="panel-heading"><h3>Admin permissions</h3>${roleBadge('admin')}</div><p class="muted">You have full admin access for matches, live scoring, tournaments, teams, players, and listings. Only the primary admin can add or remove other admins.</p></section>`;
    }
  }
  const adminPanel=u.role==='admin'?`<section class="panel"><div class="panel-heading"><h3>Admin data management</h3>${roleBadge('admin',u.isPrimaryAdmin)}</div><p>Manage teams, players, tournaments, and matches — archive records to preserve old scorecards, or permanently delete them.</p><div class="panel-actions" style="margin-top:12px">${linkBtn('Manage teams ('+s.teams.length+')','network/teams','users','btn btn-outline')}${linkBtn('Manage players ('+s.players.length+')','network/players','user','btn btn-outline')}${linkBtn('Manage tournaments ('+s.tournaments.length+')','tournaments','trophy','btn btn-outline')}${linkBtn('Manage matches ('+s.matches.length+')','matches','ball','btn btn-outline')}</div></section>`:'';
  return `<main class="main-wrap">${heading('ACCOUNT','My account','Manage your account and activity.')}<section class="profile-hero">${avatar(u.name,76)}<div><h2>${esc(u.name)} ${roleBadge(u.role,u.isPrimaryAdmin)}</h2><p>${esc(u.email)}${u.city?' · '+esc(u.city):''}</p></div><div class="panel-actions">${button('Sign out','logout','user','btn btn-outline')}</div></section><div class="stat-grid">${[['Following',follows.length],['Posts',s.posts.filter(x=>x.actor===u.id).length],['Active teams',s.teams.filter(isActive).length],['Active players',s.players.filter(isActive).length]].map(([l,v])=>`<div class="stat-box"><small>${l}</small><strong>${v}</strong></div>`).join('')}</div>${manageAdminsPanel}${activeUsersPanel}${pwaPanel}${adminPanel}</main>`;
}
export function helpPage() {
  const qa=[['How do I score a match?','Sign in as an admin, create or select two teams, then create a match and start it. Open the scorer from the match page to record runs, extras and wickets.'],['Who can add or edit matches, scoring, tournaments, teams, players, and listings?','Only the administrator account can create, edit, score, archive, restore, or delete matches, tournaments, teams, players, and network listings. Regular signed-up users can follow teams/players, write and cheer community posts, update their profile, and place demo store orders.'],['How do I delete existing teams, players, tournaments, or matches?','Sign in as an admin, open the item card or detail page, and choose Archive or Delete. Archiving hides a record while keeping past scorecards intact; Delete removes it permanently.'],['How do I correct a delivery?','Admins can use Undo in the scorer for the latest delivery, or edit an earlier ball from the delivery log.'],['How are tournament points calculated?','A win earns 2 points and a tie earns 1 point per team. Net run rate uses runs per over for and against, with all-out innings counted at the full allocation.'],['Where is my data saved?','The server saves all match data, user accounts, and sessions in data/cricket.sqlite. Existing teams and players are preserved.']];
  return `<main class="main-wrap narrow-wrap">${heading('SUPPORT','Help centre','Guides for scoring and managing your cricket workspace.')}<div class="stack">${qa.map(([q,a])=>`<details class="panel faq"><summary>${esc(q)}${icon('chevron',17)}</summary><p>${esc(a)}</p></details>`).join('')}</div></main>`;
}
export function missing(){return `<main class="main-wrap">${empty('Page not found','This page is unavailable.',linkBtn('Back to scores','matches','back','btn btn-primary'))}</main>`;}
