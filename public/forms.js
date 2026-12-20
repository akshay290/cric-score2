import { esc,icon,team,player,match,tour,crest,avatar,button,linkBtn } from './ui.js';
import { wicketTypes, extraNames, inningsState, oversText, isActive, isSingleBatter } from './engine.js';
const field=(label,name,control,hint='')=>`<label class="field"><span>${esc(label)}</span>${control}${hint?`<small>${esc(hint)}</small>`:''}</label>`;
const input=(name,value='',attrs='')=>`<input name="${name}" value="${esc(value)}" ${attrs}>`;
const options=(list,value)=>list.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(l)}</option>`).join('');
const select=(name,list,value='',attrs='')=>`<select name="${name}" ${attrs}>${options(list,value)}</select>`;
const area=(name,value='',attrs='')=>`<textarea name="${name}" ${attrs}>${esc(value)}</textarea>`;
const submit=(label,value='save')=>`<button type="submit" name="intent" value="${value}" class="btn btn-primary">${esc(label)}</button>`;
const form=(type,body,foot,attrs='')=>`<form data-form="${type}" ${attrs}><div class="form-body">${body}</div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${foot}</div></div></form>`;
export const localDate=(d=new Date())=>{const x=new Date(d);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,16);};
const dateInput=(value)=>input('date',localDate(value),'type="datetime-local" required');
export function lineupFields(s,id,name) {
  const t=s.teams.find(x=>x.id===id); if(!t) return '';
  const ids=t.playerIds.filter(pid=>isActive(s.players.find(p=>p.id===pid)));
  return `<details class="lineup-details"><summary>Playing XI · ${esc(t.name)} ${icon('chevron',15)}</summary><div class="lineup-list">${ids.map((pid,i)=>`<label><input type="checkbox" name="${name}" value="${pid}" ${i<11?'checked':''}>${esc(player(s,pid))}</label>`).join('')}</div><small>Select 2 to 11 players. Batting order follows the team roster.</small></details>`;
}
function matchForm(s,data) {
  if(s.teams.filter(isActive).length<2) return `<div class="form-body"><p>Create or restore at least two teams before starting a match.</p>${button('Add team','createTeam','plus')}</div>`;
  const t=tour(s,data.tournament), available=s.teams.filter(x=>isActive(x)&&(!t||t.teamIds.includes(x.id)));
  const a=available[0]?.id, b=available[1]?.id;
  const teams=available.map(x=>[x.id,x.name]);
  return form('createMatch',
    field('Tournament','tournamentId',select('tournamentId',[['','Friendly match'],...s.tournaments.filter(x=>isActive(x)||x.id===t?.id).map(x=>[x.id,x.name])],t?.id||'','data-match-tournament'))+
    `<div class="form-grid">${field('Team A','teamAId',select('teamAId',teams,a,'required data-match-team'))}${field('Team B','teamBId',select('teamBId',teams,b,'required data-match-team'))}</div>`+
    `<div data-lineups>${lineupFields(s,a,'lineupA')}${lineupFields(s,b,'lineupB')}</div>`+
    `<div class="form-grid">${field('Overs per side','overs',input('overs',t?.overs||20,'type="number" min="1" max="100" required'))}${field('Match date and time','date',dateInput(new Date()))}</div>`+
    field('Batting format','battingMode',select('battingMode',[['pairs','Standard (2 batters)'],['single','Single batter (1 batter at a time)']],'pairs'),'In single-batter mode, only one batter plays and strike stays with them until they are out.')+
    field('Ground or venue','venue',input('venue',t?.venue||'','required maxlength="100" placeholder="Enter ground name"'))+
    `<div class="form-grid">${field('Toss winner','tossWinnerId',select('tossWinnerId',teams,a,'data-toss-winner'))}${field('Elected to','tossDecision',select('tossDecision',[['bat','Bat first'],['bowl','Bowl first']],'bat'))}</div>`,
    submit('Schedule','schedule')+submit('Start match','start'));
}
function teamForm(s,id) {
  const t=s.teams.find(x=>x.id===id), activeRoster=t?t.playerIds.map(pid=>s.players.find(x=>x.id===pid)).filter(isActive):[];
  const roster=activeRoster.map(p=>p.name+' | '+p.role).join('\n');
  const captainChoices=[['','No captain'],...activeRoster.map(p=>[p.id,p.name])];
  return form(t?'editTeam':'createTeam',
    `<div class="form-grid">${field('Team name','name',input('name',t?.name||'','required maxlength="70" placeholder="e.g. Riverside XI"'))}${field('Short name','short',input('short',t?.short||'','maxlength="3" placeholder="e.g. RXI"'))}</div>`+
    `<div class="form-grid">${field('City','city',input('city',t?.city||'','required maxlength="60" placeholder="City"'))}${field('Team colour','color',input('color',t?.color||'#c7353e','type="color"'))}</div>`+
    field('Captain','captainId',select('captainId',captainChoices,t?.captainId||'','data-captain-select'),'Choose the team captain from the squad.')+
    field('Squad','roster',area('roster',roster,'rows="8" data-roster-input placeholder="Player name | Role&#10;Add one player per line"'),'Enter 2–20 players, one per line. Roles are optional.')+
    `<details class="lineup-details"><summary>Add existing players ${icon('chevron',15)}</summary><div class="lineup-list">${s.players.filter(p=>isActive(p)&&!t?.playerIds.includes(p.id)).map(p=>`<label><input type="checkbox" name="existingPlayers" value="${p.id}" data-existing-player data-player-name="${esc(p.name)}">${esc(p.name)}</label>`).join('')}</div></details>`,
    submit(t?'Save team':'Create team'),`data-id="${esc(id||'')}"`);
}
function tournamentForm(s,id) {
  const t=s.tournaments.find(x=>x.id===id);
  return form(t?'editTournament':'createTournament',
    field('Tournament name','name',input('name',t?.name||'','required maxlength="90" placeholder="e.g. Summer Cricket League"'))+
    `<div class="form-grid">${field('City','city',input('city',t?.city||'','required placeholder="City"'))}${t?'':field('Overs per side','overs',input('overs',20,'type="number" min="1" max="100" required'))}</div>`+
    field('Venue','venue',input('venue',t?.venue||'','required placeholder="Ground name"'))+
    (t?'':field('Start date','date',dateInput(new Date())))+
    `<div class="field"><span>Participating teams</span><div class="lineup-list">${s.teams.filter(team=>isActive(team)||t?.teamIds.includes(team.id)).map(team=>`<label><input type="checkbox" name="teamIds" value="${team.id}" ${t?.teamIds.includes(team.id)?'checked':''}>${esc(team.name)}${!isActive(team)?' (archived)':''}</label>`).join('')}</div><small>Select at least two teams.</small></div>
    ${t?'':'<label class="check-label"><input type="checkbox" name="generate" checked> Generate round-robin fixtures</label>'}`,submit(t?'Save tournament':'Create tournament'),`data-id="${esc(id||'')}"`);
}
function startForm(s,id) {
  const m=match(s,id); if(!m) return '';
  const ts=[m.teamAId,m.teamBId].map(x=>[x,team(s,x).name]);
  const winner=m.tossWinnerId||m.teamAId;
  const other=winner===m.teamAId?m.teamBId:m.teamAId;
  const batId=m.tossDecision==='bowl'?other:winner;
  const bowlId=batId===m.teamAId?m.teamBId:m.teamAId;
  const batLineup=(m.lineups?.[batId]||team(s,batId).playerIds||[]).map(pid=>[pid,player(s,pid)]);
  const bowlLineup=(m.lineups?.[bowlId]||team(s,bowlId).playerIds||[]).map(pid=>[pid,player(s,pid)]);
  const single=isSingleBatter(m);
  const openerFields=single
    ? field('Opening batter','striker',select('striker',[['','Select opening batter…'],...batLineup],'','required'))
    : `<div class="form-grid">${field('Opening striker','striker',select('striker',[['','Select striker…'],...batLineup],'','required'))}${field('Opening non-striker','nonStriker',select('nonStriker',[['','Select non-striker…'],...batLineup],'','required'))}</div>`;
  return form('startMatch',
    field('Toss winner','tossWinnerId',select('tossWinnerId',ts,winner,'data-start-toss'))+
    field('Elected to','tossDecision',select('tossDecision',[['bat','Bat first'],['bowl','Bowl first']],m.tossDecision,'data-start-toss'))+
    `<div data-start-players>${openerFields}`+
    field('Opening bowler','bowlerId',select('bowlerId',[['','Select opening bowler…'],...bowlLineup],'','required'))+`</div>`,
    submit('Start scoring'),`data-id="${id}"`);
}
function openerForm(s,id) {
  const m=match(s,id), st=inningsState(m,m.innings.length-1,s.teams);
  const single=isSingleBatter(m);
  const batChoices=st.battingOrder.map(pid=>[pid,player(s,pid)]);
  const bowlChoices=st.bowlingOrder.map(pid=>[pid,player(s,pid)]);
  const savedOpeners=st.openersSelected?m.innings.at(-1).openers:['',''];
  return form('openers',
    (single
      ? field('Opening batter','striker',select('striker',[['','Select opening batter…'],...batChoices],savedOpeners[0],'required'))
      : field('Opening striker','striker',select('striker',[['','Select striker…'],...batChoices],savedOpeners[0],'required'))+
        field('Opening non-striker','nonStriker',select('nonStriker',[['','Select non-striker…'],...batChoices],savedOpeners[1],'required')))+
    field('Opening bowler','bowlerId',select('bowlerId',[['','Select opening bowler…'],...bowlChoices],m.bowlerId||'','required')),
    submit('Start innings'),`data-id="${id}"`);
}
function ballForm(s,type,data) {
  const m=match(s,data.id), existing=type==='editBall'?m?.innings?.[data.innings]?.events?.[data.index]:null;
  const current=m?.innings?.length?inningsState(m,type==='editBall'?data.innings:m.innings.length-1,s.teams):null;
  const fielders=[['','Not recorded'],...(current?.bowlingOrder||[]).map(id=>[id,player(s,id)])];
  if(type==='shot') {
    const runs=Number(data.runs);
    return form('shot',`<p class="muted">Choose the direction of the ${runs===4?'boundary':'six'} on the field, or record it without a direction.</p><div class="shot-wheel"><div class="shot-center">PITCH</div>${['Straight','Cover','Point','Square','Fine','Leg','Midwicket','Mid-on'].map((n,i)=>`<button type="button" class="shot-option" style="--angle:${i*45}deg;--reverse:-${i*45}deg" data-action="shotDirection" data-value="${i*45}" aria-label="${n}">${n}</button>`).join('')}</div>
      <input type="hidden" name="direction" value=""><input type="hidden" name="runs" value="${runs}">`,submit('Record '+runs+' runs'),`data-id="${data.id}"`);
  }
  if(type==='extra') return form('extra',
    field('Extra type','extra',select('extra',[['wide','Wide'],['noBall','No ball'],['bye','Bye'],['legBye','Leg bye']],'wide','data-extra-type'))+
    `<div data-extra-runs>${field('Extra runs','extraRuns',select('extraRuns',[1,2,4].map(n=>[n,n]),1))}</div><div data-bat-runs hidden>${field('Runs off the bat','runs',select('runs',[0,1,2,4,6].map(n=>[n,n]),0))}</div>`,
    submit('Record extra'),`data-id="${data.id}"`);
  if(type==='wicket') {
    const single=isSingleBatter(m);
    const available=(current?.availableBatters||[]).map(id=>[id,player(s,id)]);
    const willAllOut=Boolean(current&&current.wickets+1>=current.maxWickets);
    const isFinalBall=Boolean(current&&current.balls+1>=m.overs*6);
    const hideNext=willAllOut||!available.length||isFinalBall;
    const nextBatterNote=willAllOut||!available.length
      ? '<div class="auth-note">This wicket will end the innings (all out).</div>'
      : isFinalBall
      ? '<div class="auth-note" data-final-ball-note>This is the final legal ball of the innings. Choose a wide or no-ball above to pick the next batter.</div>'
      : '';
    return form('wicket',
      field('Dismissal','wicket',select('wicket',wicketTypes.map(x=>[x,x]),'Caught'))+
      (single?'<input type="hidden" name="out" value="striker">':field('Batter dismissed','out',select('out',[['striker','Striker'],['nonStriker','Non-striker']],'striker')))+
      field('Delivery','extra',select('extra',[['','Legal delivery'],['wide','Wide'],['noBall','No ball'],['bye','Bye'],['legBye','Leg bye']],'','data-wicket-extra'))+
      field('Fielder','fielderId',select('fielderId',fielders,''))+
      `<div data-wicket-bat>${field('Completed bat runs','runs',select('runs',[0,1,2,4,6].map(n=>[n,n]),0),'Use completed runs for a run out.')}</div><div data-wicket-extras hidden>${field('Extra runs','extraRuns',select('extraRuns',[1,2,4].map(n=>[n,n]),1))}</div>`+
      `<div data-next-batter-wrap data-all-out="${willAllOut||!available.length?'1':'0'}" data-final-ball="${isFinalBall?'1':'0'}" ${hideNext?'hidden':''}>${field('Next batter','nextBatterId',select('nextBatterId',[['','Select next batter…'],...available],'',hideNext?'':'required'),'Choose which player comes in next.')}</div>`+
      nextBatterNote
      ,submit('Record wicket'),`data-id="${data.id}"`);
  }
  const e=existing||{};
  const single=isSingleBatter(m);
  let editNextChoices=[];
  if(m&&e.wicket) {
    const inn=m.innings?.[data.innings];
    const priorReplay={...m,innings:[...(m.innings||[]).slice(0,data.innings),{...inn,events:(inn?.events||[]).slice(0,data.index),forcedEnd:false}]};
    const priorState=inningsState(priorReplay,data.innings,s.teams);
    editNextChoices=(priorState?.availableBatters||[]).map(id=>[id,player(s,id)]);
  }
  return form('editBall',
    field('Bat runs','runs',select('runs',[0,1,2,4,6].map(n=>[n,n]),[0,1,2,4,6].includes(e.runs)?e.runs:0))+
    field('Extra','extra',select('extra',[['','None'],...Object.entries(extraNames).map(([v,l])=>[v,{wide:'Wide',noBall:'No ball',bye:'Bye',legBye:'Leg bye'}[v]])],e.extra||''))+
    field('Extra runs','extraRuns',select('extraRuns',[1,2,4].map(n=>[n,n]),[1,2,4].includes(e.extraRuns)?e.extraRuns:1))+
    field('Dismissal','wicket',select('wicket',[['','None'],...wicketTypes.map(x=>[x,x])],e.wicket||''))+
    (single?'<input type="hidden" name="out" value="striker">':field('Batter dismissed','out',select('out',[['striker','Striker'],['nonStriker','Non-striker']],e.out||'striker')))+
    field('Fielder','fielderId',select('fielderId',fielders,e.fielderId||''))+
    (editNextChoices.length?field('Next batter','nextBatterId',select('nextBatterId',[['','Auto (batting order)'],...editNextChoices],e.nextBatterId||'')):'')+
    input('direction',e.direction??'','type="hidden"'),
    submit('Save delivery'),`data-id="${data.id}" data-innings="${data.innings}" data-index="${data.index}"`);
}
function listingForm(s,type,id) {
  const l=s.listings.find(x=>x.id===id);
  return form(l?'editListing':'listing',(l?'':field('Listing type','type',select('type',['Grounds','Officials','Academies','Clubs'].map(x=>[x,x]),type?type[0].toUpperCase()+type.slice(1):'Grounds')))+
    field('Name','name',input('name',l?.name||'','required maxlength="80"'))+field('City','city',input('city',l?.city||'','required maxlength="60"'))+
    field('Description','description',area('description',l?.description||'','rows="3" maxlength="300"')),submit(l?'Save listing':'Add listing'),`data-id="${esc(id||'')}"`);
}
function playerForm(s,id) {
  const p=s.players.find(x=>x.id===id);
  return form(p?'editPlayer':'createPlayer',
    field('Player name','name',input('name',p?.name||'','required maxlength="70"'))+
    field('City','city',input('city',p?.city||'','required maxlength="60"'))+
    field('Playing role','role',select('role',['Batter','Bowler','All-rounder','Wicketkeeper'].map(x=>[x,x]),p?.role||'All-rounder'))+
    (p?'':field('Team','teamId',select('teamId',[['','Independent player'],...s.teams.filter(isActive).map(t=>[t.id,t.name])],''))),submit(p?'Save player':'Add player'),`data-id="${esc(id||'')}"`);
}
function profileForm(s,ui,id) {
  const p=s.profiles.find(x=>x.id===id);
  return form('profileForm',field('Display name','name',input('name',p?.name||'','required maxlength="70" placeholder="Your name"'))+
    field('City','city',input('city',p?.city||'','required maxlength="60" placeholder="Your city"'))+
    field('Link player profile','playerId',select('playerId',[['','No linked player'],...s.players.filter(x=>isActive(x)||x.id===p?.playerId).map(x=>[x.id,x.name+' · '+x.city])],p?.playerId||'')),
    submit(p?'Save profile':'Create profile'),`data-id="${esc(id||'')}"`);
}
function authModalBody(ui, data={}) {
  const setupAvailable=Boolean(ui.authStatus?.adminSetupAvailable);
  const tab=['login','signup','setupAdmin'].includes(data.tab)?data.tab:'login';
  const activeTab=(tab==='setupAdmin'&&!setupAvailable)?'login':tab;
  const tabs=`<div class="auth-tabs" role="tablist" aria-label="Account options">
    <button type="button" role="tab" aria-selected="${activeTab==='login'}" class="auth-tab ${activeTab==='login'?'active':''}" data-action="authTab" data-tab="login">Log in</button>
    <button type="button" role="tab" aria-selected="${activeTab==='signup'}" class="auth-tab ${activeTab==='signup'?'active':''}" data-action="authTab" data-tab="signup">Sign up</button>
    ${setupAvailable?`<button type="button" role="tab" aria-selected="${activeTab==='setupAdmin'}" class="auth-tab ${activeTab==='setupAdmin'?'active':''}" data-action="authTab" data-tab="setupAdmin">Admin setup</button>`:''}
  </div>`;
  const errorBox=data.error?`<div class="auth-error" role="alert" data-auth-error>${esc(data.error)}</div>`:`<div class="auth-error" role="alert" data-auth-error hidden></div>`;
  if(activeTab==='signup') {
    return `${tabs}<form data-form="signup"><div class="form-body">${errorBox}
      <div class="auth-note">Create a member account to follow teams, write community posts, cheer updates, and place demo store orders. Only an admin can manage matches, scoring, tournaments, teams, players, and listings.</div>
      ${field('Full name','name',input('name','','required maxlength="70" autocomplete="name" placeholder="Your name"'))}
      ${field('Email address','email',input('email','','type="email" required maxlength="160" autocomplete="email" placeholder="you@example.com"'))}
      ${field('City (optional)','city',input('city','','maxlength="60" placeholder="Your city"'))}
      ${field('Password','password',input('password','','type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="At least 8 characters"'))}
    </div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${submit('Create account')}</div></div></form>`;
  }
  if(activeTab==='setupAdmin') {
    return `${tabs}<form data-form="setupAdmin"><div class="form-body">${errorBox}
      <div class="auth-note"><strong>One-time admin setup:</strong> Claim the administrator account for this match centre. Once created, this setup tab closes permanently and only the admin can add, edit, archive, or delete teams and players.</div>
      ${field('Admin name','name',input('name','','required maxlength="70" autocomplete="name" placeholder="Administrator name"'))}
      ${field('Admin email','email',input('email','','type="email" required maxlength="160" autocomplete="email" placeholder="admin@example.com"'))}
      ${field('Password','password',input('password','','type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Choose a strong password (8+ chars)"'))}
    </div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${submit('Create admin account')}</div></div></form>`;
  }
  const setupHint=setupAvailable?`<div class="auth-note">No admin account has been set up yet. Use the <strong>Admin setup</strong> tab to claim admin access for managing existing teams and players.</div>`:'';
  return `${tabs}<form data-form="login"><div class="form-body">${errorBox}${setupHint}
    ${field('Email address','email',input('email','','type="email" required maxlength="160" autocomplete="email" placeholder="you@example.com"'))}
    ${field('Password','password',input('password','','type="password" required maxlength="128" autocomplete="current-password" placeholder="Your password"'))}
  </div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${submit('Log in')}</div></div></form>`;
}
export function modalView(s,ui,type,data={}) {
  let title='',body='',wide=false;
  const admin=ui.user?.role==='admin';
  if(type==='auth') {
    const tab=data.tab||'login';
    title=tab==='signup'?'Create an account':tab==='setupAdmin'?'Admin account setup':'Sign in';
    body=authModalBody(ui,data);
  } else if(type==='account') {
    const u=ui.user;
    if(!u) return modalView(s,ui,'auth',data);
    title='Your account';
    body=`<div class="form-body">
      <div class="account-summary">${avatar(u.name,44)}<div><b>${esc(u.name)} <span class="role-badge role-${u.role==='admin'?'admin':'user'}">${u.role==='admin'?'Admin':'User'}</span></b><small>${esc(u.email)}</small></div></div>
      ${u.role==='admin'
        ? `<div class="auth-note">You are signed in as <strong>Admin</strong>. You can add, edit, archive, restore, and delete teams, players, tournaments, and matches, and track logged-in users.</div><div class="panel-actions">${linkBtn("Who's logged in",'profile','users','btn btn-primary')}${linkBtn('Manage teams','network/teams','users','btn btn-outline')}${linkBtn('Manage players','network/players','user','btn btn-outline')}${linkBtn('Manage tournaments','tournaments','trophy','btn btn-outline')}${linkBtn('Manage matches','matches','ball','btn btn-outline')}</div>`
        : `<div class="auth-note">You are signed in as a regular member. You can follow teams and players, post and cheer in Chats, update your profile, and place demo store orders. Only an admin can manage matches, live scoring, tournaments, teams, players, and listings.</div>`}
      <div class="panel-actions">${linkBtn('My account','profile','user','btn btn-outline')}${button('Sign out','logout','','btn btn-danger-outline')}</div>
    </div>`;
  } else if(type==='confirmDeleteTeam') {
    const t=s.teams.find(x=>x.id===data.id);
    if(!t) return '';
    const matchCount=s.matches.filter(m=>m.teamAId===t.id||m.teamBId===t.id).length;
    title='Delete team';
    body=`<form data-form="deleteTeam" data-id="${esc(t.id)}"><div class="form-body">
      <p>What would you like to do with <strong>${esc(t.name)}</strong>?</p>
      ${matchCount
        ? `<div class="auth-note">This team appears in <strong>${matchCount}</strong> existing ${matchCount===1?'match':'matches'}. <strong>Archiving</strong> is recommended so historical scorecards remain intact.</div><label class="check-label"><input type="checkbox" name="force" value="1"> I understand — permanently delete this team anyway</label>`
        : `<p class="muted">Deleting permanently removes this team from the directory and unassigns its players from the team.</p>`}
    </div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${!isActive(t)?'':button('Archive instead','archiveTeam','','btn btn-outline',`data-id="${esc(t.id)}"`)}<button type="submit" class="btn btn-danger">Delete permanently</button></div></div></form>`;
  } else if(type==='confirmDeletePlayer') {
    const p=s.players.find(x=>x.id===data.id);
    if(!p) return '';
    title='Delete player';
    body=`<form data-form="deletePlayer" data-id="${esc(p.id)}"><div class="form-body">
      <p>Are you sure you want to remove <strong>${esc(p.name)}</strong>?</p>
      <p class="muted"><strong>Archive</strong> hides the player from directories while keeping old scorecards intact. <strong>Delete permanently</strong> removes the player record and removes them from team rosters.</p>
    </div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${!isActive(p)?'':button('Archive instead','archivePlayer','','btn btn-outline',`data-id="${esc(p.id)}"`)}<button type="submit" class="btn btn-danger">Delete permanently</button></div></div></form>`;
  } else if(type==='confirmDeleteTournament') {
    const t=s.tournaments.find(x=>x.id===data.id);
    if(!t) return '';
    const matchCount=s.matches.filter(m=>m.tournamentId===t.id).length;
    title='Delete tournament';
    body=`<form data-form="deleteTournament" data-id="${esc(t.id)}"><div class="form-body">
      <p>What would you like to do with <strong>${esc(t.name)}</strong>?</p>
      ${matchCount
        ? `<div class="auth-note">This tournament has <strong>${matchCount}</strong> linked ${matchCount===1?'match':'matches'}. <strong>Archiving</strong> is recommended so fixtures and scorecards remain intact.</div><label class="check-label"><input type="checkbox" name="force" value="1"> I understand — permanently delete this tournament</label><label class="check-label"><input type="checkbox" name="deleteMatches" value="1"> Also delete its ${matchCount} linked ${matchCount===1?'match':'matches'} (otherwise keep them as friendly matches)</label>`
        : `<p class="muted">Deleting permanently removes this tournament from the match centre.</p>`}
    </div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${!isActive(t)?'':button('Archive instead','archiveTournament','','btn btn-outline',`data-id="${esc(t.id)}"`)}<button type="submit" class="btn btn-danger">Delete permanently</button></div></div></form>`;
  } else if(type==='confirmDeleteMatch') {
    const m=match(s,data.id);
    if(!m) return '';
    const label=team(s,m.teamAId).name+' vs '+team(s,m.teamBId).name;
    title='Delete match';
    body=`<form data-form="deleteMatch" data-id="${esc(m.id)}"><div class="form-body">
      <p>What would you like to do with <strong>${esc(label)}</strong>?</p>
      <p class="muted"><strong>Archive</strong> hides the match from public lists and stats while keeping its scorecard intact. <strong>Delete permanently</strong> removes the match and its scorecard.</p>
    </div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${!isActive(m)?'':button('Archive instead','archiveMatch','','btn btn-outline',`data-id="${esc(m.id)}"`)}<button type="submit" class="btn btn-danger">Delete permanently</button></div></div></form>`;
  } else if(type==='confirmDeleteListing') {
    const l=s.listings.find(x=>x.id===data.id);
    if(!l) return '';
    title='Delete listing';
    body=`<form data-form="deleteListing" data-id="${esc(l.id)}"><div class="form-body">
      <p>What would you like to do with <strong>${esc(l.name)}</strong>?</p>
      <p class="muted"><strong>Archive</strong> hides this listing from directories and search while keeping it recoverable. <strong>Delete permanently</strong> removes it.</p>
    </div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button><div class="form-submit">${!isActive(l)?'':button('Archive instead','archiveListing','','btn btn-outline',`data-id="${esc(l.id)}"`)}<button type="submit" class="btn btn-danger">Delete permanently</button></div></div></form>`;
  } else if(type==='createMatch') {title='Create a match';body=admin?matchForm(s,data):`<div class="form-body"><div class="auth-error">Only an admin can create matches.</div></div>`;wide=true;}
  else if(type==='createTeam'||type==='editTeam') {
    title=type==='editTeam'?'Edit team':'Add a team';
    body=admin?teamForm(s,data.id):`<div class="form-body"><div class="auth-error">Only an admin can add or edit teams.</div></div>`;
  }
  else if(type==='createPlayer'||type==='editPlayer') {
    title=type==='editPlayer'?'Edit player':'Add a player';
    body=admin?playerForm(s,data.id):`<div class="form-body"><div class="auth-error">Only an admin can add or edit players.</div></div>`;
  }
  else if(type==='createTournament'||type==='editTournament') {
    title=type==='editTournament'?'Edit tournament':'Create a tournament';
    body=admin?tournamentForm(s,data.id):`<div class="form-body"><div class="auth-error">Only an admin can create or edit tournaments.</div></div>`;wide=true;
  }
  else if(type==='startMatch') {
    title='Start match';
    body=admin?startForm(s,data.id):`<div class="form-body"><div class="auth-error">Only an admin can start matches.</div></div>`;
  }
  else if(type==='openers') {
    const m=match(s,data.id);
    title=isSingleBatter(m)?'Set opening batter':'Set opening batters';
    body=admin?openerForm(s,data.id):`<div class="form-body"><div class="auth-error">Only an admin can score matches.</div></div>`;
  }
  else if(type==='nextBowler') {
    const m=match(s,data.id);
    if(!m) return '';
    const st=inningsState(m,m.innings.length-1,s.teams);
    const bowlTeam=team(s,st.bowlingTeamId);
    const nextOverNum=Math.floor(st.balls/6)+1;
    title=`Select next bowler · Over ${nextOverNum}`;
    const rows=st.bowlingOrder.map(pid=>{
      const blocked=st.blockedBowlerId===pid;
      const prev=st.lastCompletedBowlerId===pid;
      const b=st.bowling[pid]||{runs:0,balls:0,wickets:0};
      const sub=`${oversText(b.balls)} ov · ${b.runs} runs · ${b.wickets} wkts${blocked?' · 2 overs in a row (max)':prev?' · Bowled last over':''}`;
      return `<button type="button" class="profile-choice" data-action="pickNextBowler" data-id="${esc(m.id)}" data-bowler-id="${esc(pid)}" ${blocked?'disabled':''}>${avatar(player(s,pid),36)}<span><b>${esc(player(s,pid))}</b><small>${esc(sub)}</small></span>${blocked?'':icon('chevron',16)}</button>`;
    }).join('');
    body=admin
      ? `<div class="form-body"><p class="muted">Over ${Math.floor(st.balls/6)} complete. Choose the bowler for Over ${nextOverNum} (${esc(bowlTeam.name)}).</p><div class="profile-list">${rows}</div></div><div class="modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Cancel</button>${button('Undo last ball','undo','undo','btn btn-outline',`data-id="${esc(m.id)}"`)}</div>`
      : `<div class="form-body"><div class="auth-error">Only an admin can score matches.</div></div>`;
  }
  else if(['extra','wicket','editBall','shot'].includes(type)) {
    title={extra:'Record an extra',wicket:'Record a wicket',editBall:'Edit delivery',shot:'Shot direction'}[type];
    body=admin?ballForm(s,type,data):`<div class="form-body"><div class="auth-error">Only an admin can score matches.</div></div>`;
  }
  else if(type==='editMatch') {
    const m=match(s,data.id); title='Edit match details';
    body=admin?form('editMatch',field('Venue','venue',input('venue',m.venue,'required maxlength="100"'))+field('Date and time','date',dateInput(m.date))+(m.status==='upcoming'?field('Overs per side','overs',input('overs',m.overs,'type="number" min="1" max="100" required'))+field('Batting format','battingMode',select('battingMode',[['pairs','Standard (2 batters)'],['single','Single batter (1 batter at a time)']],isSingleBatter(m)?'single':'pairs')):''),submit('Save details'),`data-id="${m.id}"`):`<div class="form-body"><div class="auth-error">Only an admin can edit match details.</div></div>`;
  } else if(type==='stream') {
    const m=match(s,data.id); title='Attach a live stream';
    body=admin?form('stream',field('Public stream URL','url',input('url',m.streamUrl||'','type="url" placeholder="https://…"'),'Paste a link from your streaming provider. Clear the field to remove it.'),submit('Save link'),`data-id="${m.id}"`):`<div class="form-body"><div class="auth-error">Only an admin can update stream links.</div></div>`;
  } else if(type==='shareMatch') {
    title='Share match';const url=location.origin+location.pathname+'#match/'+data.id;
    body=`<div class="form-body"><p>Share this match page with spectators who can reach this server.</p><label class="field"><span>Match URL</span><input readonly value="${esc(url)}"></label><div class="panel-actions"><button class="btn btn-primary" data-action="copy" data-value="${esc(url)}">${icon('link',17)}Copy link</button>${button('Broadcast overlay','overlay','video','btn btn-outline',`data-id="${data.id}"`)}</div></div>`;
  } else if(type==='overlay') {
    title='Share match overlay';const url=location.origin+location.pathname+'#overlay/'+data.id;
    body=`<div class="form-body"><p>Use this page as a browser source in your broadcasting software. It updates as the score changes.</p><label class="field"><span>Overlay URL</span><input readonly value="${esc(url)}"></label><div class="panel-actions"><button class="btn btn-primary" data-action="copy" data-value="${esc(url)}">${icon('link',17)}Copy link</button><a class="btn btn-outline" href="#overlay/${data.id}">Open overlay</a></div></div>`;
  } else if(type==='endInnings') {
    title='End this innings?';
    body=admin?form('endInnings','<p>This closes the current innings at its recorded score.</p>',submit('End innings'),`data-id="${data.id}"`):`<div class="form-body"><div class="auth-error">Only an admin can score matches.</div></div>`;
  } else if(type==='listing'||type==='editListing') {
    title=type==='editListing'?'Edit listing':'Add a listing';
    body=admin?listingForm(s,data.type,data.id):`<div class="form-body"><div class="auth-error">Only an admin can add or edit listings.</div></div>`;
  }
  else if(type==='profile') {
    return modalView(s,ui,ui.user?'account':'auth',data);
  } else if(type==='newProfile'||type==='editProfile') {title=type==='newProfile'?'Create local profile':'Edit profile';body=profileForm(s,ui,type==='editProfile'?ui.profileId:null);wide=true;}
  else if(type==='post') {title='Write a community post';body=form('post',field('Your update','text',area('text','','required rows="5" maxlength="1000" placeholder="Share a cricket update…"')),submit('Publish post'));}
  else if(type==='search') {
    title='Search cricket';body=`<div class="form-body search-modal-body"><div class="search-input-wrap">${icon('search',20)}<input type="search" data-global-search placeholder="Search matches, teams, players…" autocomplete="off"></div><div class="search-results" data-search-results>${searchResults(s,'')}</div></div>`;wide=true;
  }
  else if(type==='pwaModal') {
    const pwa=ui.pwa||{};
    title='Install app & live alerts';
    const installSection=pwa.installed
      ? `<div class="pwa-status pwa-ok">${icon('check',17)}<span>Cric-Score is already installed on this device.</span></div>`
      : pwa.canInstall
      ? `<div class="pwa-card"><h4>Install Cric-Score</h4><p class="muted">Install directly to your home screen for full-screen live scoring and instant alerts.</p>${button('Install app','pwaTriggerInstall','download','btn btn-primary')}</div>`
      : pwa.isIOS
      ? `<div class="pwa-card"><h4>Install on iPhone / iPad</h4><ol class="pwa-steps"><li>Open this page in <strong>Safari</strong>.</li><li>Tap the <strong>Share</strong> button at the bottom toolbar.</li><li>Scroll down and tap <strong>Add to Home Screen</strong>.</li><li>Open Cric-Score from your home screen to enable push alerts (iOS 16.4+).</li></ol></div>`
      : `<div class="pwa-card"><h4>Install on Android or Desktop</h4><ol class="pwa-steps"><li>Open this page in <strong>Chrome</strong> or <strong>Edge</strong>.</li><li>Tap the menu (<strong>⋮</strong>) and select <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li><li>For a standalone Android <code>.apk</code>, enter your live app URL on <strong>pwabuilder.com</strong>.</li></ol></div>`;
    const pushSection=!pwa.pushSupported
      ? `<div class="auth-note">Push notifications require a modern browser over HTTPS (and on iPhone, iOS 16.4+ opened from the Home Screen).</div>`
      : !ui.user
      ? `<div class="pwa-card"><h4>Live push alerts</h4><p class="muted">Sign in to enable live notifications — match alerts are sent to all logged-in users.</p>${button('Sign in','auth','user','btn btn-primary')}</div>`
      : pwa.subscribed
      ? `<div class="pwa-status pwa-ok">${icon('bell',17)}<span>Live match alerts are <strong>enabled</strong> on this device.</span></div><div class="panel-actions">${button('Send test alert','pushTest','bell','btn btn-outline')}${button('Turn off alerts','pushUnsubscribe','','btn btn-danger-outline')}</div>`
      : `<div class="pwa-card"><h4>Live push alerts</h4><p class="muted">Get free instant notifications for match starts, wickets, 50s/100s, and final results.</p>${button('Enable live alerts','pushSubscribe','bell','btn btn-primary')}</div>`;
    body=`<div class="form-body">${installSection}${pushSection}</div><div class="modal-footer pwa-modal-footer"><button type="button" class="btn btn-outline" data-action="closeModal">Done</button></div>`;
  }
  else if(type==='cart') {title='Cricket store cart';body=cartView(ui);}
  else if(type==='info') {title=data.title;body=`<div class="form-body"><p>${esc(data.message)}</p></div>`;}
  return `<div class="modal-backdrop" data-backdrop><section class="modal ${wide?'modal-wide':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-heading"><h2>${esc(title)}</h2><button class="icon-button" data-action="closeModal" aria-label="Close dialog">${icon('close',20)}</button></div>${body}</section></div>`;
}
export function searchResults(s,q) {
  const query=q.trim().toLowerCase();
  const items=[
    ...s.matches.filter(isActive).map(m=>({name:team(s,m.teamAId).name+' vs '+team(s,m.teamBId).name,sub:'Match · '+m.status,route:'match/'+m.id,ic:'ball'})),
    ...s.tournaments.filter(isActive).map(t=>({name:t.name,sub:'Tournament · '+t.city,route:'tournament/'+t.id,ic:'trophy'})),
    ...s.teams.filter(isActive).map(t=>({name:t.name,sub:'Team · '+t.city,route:'team/'+t.id,ic:'shield'})),
    ...s.players.filter(isActive).map(p=>({name:p.name,sub:'Player · '+p.city,route:'player/'+p.id,ic:'user'})),
    ...s.listings.filter(isActive).map(l=>({name:l.name,sub:l.type+' · '+l.city,route:'listing/'+l.id,ic:'pin'}))
  ];
  const list=query?items.filter(i=>(i.name+' '+i.sub).toLowerCase().includes(query)).slice(0,25):items.slice(0,5);
  return `<div class="search-label">${query?'Results':'Explore matches and tournaments'}</div>${list.map(i=>`<a href="#${i.route}" class="search-result"><span>${icon(i.ic,19)}</span><div><b>${esc(i.name)}</b><small>${esc(i.sub)}</small></div>${icon('right',16)}</a>`).join('')||'<p class="muted">No results found.</p>'}`;
}
export const products=[
  {id:'bat',name:'English willow bat',category:'Bats',price:145,icon:'bat'},
  {id:'ball',name:'Red leather match ball',category:'Balls',price:18,icon:'ball'},
  {id:'gloves',name:'Batting gloves',category:'Protective gear',price:42,icon:'gloves'},
  {id:'pads',name:'Batting pads',category:'Protective gear',price:68,icon:'pads'}
];
function cartView(ui) {
  const items=products.filter(p=>ui.cart[p.id]>0);
  const total=items.reduce((a,p)=>a+p.price*ui.cart[p.id],0);
  return `<div class="form-body">${items.length?items.map(p=>`<div class="cart-row"><span><b>${esc(p.name)}</b><small>$${p.price} each</small></span><div class="quantity"><button data-action="cartMinus" data-id="${p.id}" aria-label="Remove one">−</button>${ui.cart[p.id]}<button data-action="cartPlus" data-id="${p.id}" aria-label="Add one">+</button></div></div>`).join(''):'<p>Your cart is empty.</p>'}${items.length?`<div class="cart-total">Total <b>$${total}</b></div><p class="muted">This workspace records a demo order. No payment is collected.</p><button class="btn btn-primary" data-action="placeOrder">Place demo order</button>`:''}</div>`;
}
