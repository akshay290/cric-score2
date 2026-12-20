import { header,footer,dashboard,matchPage,tournamentsPage,tournamentPage,networkPage,playerPage,teamPage,listingPage,communityPage,insightsPage,profilePage,helpPage,missing } from './views.js';
import { scorerPage,overlayPage } from './scorer.js';
import { storePage } from './store.js';
import { modalView,lineupFields,searchResults,products } from './forms.js';
import { match,esc } from './ui.js';
import { isActive, isSingleBatter, inningsState } from './engine.js';
const app=document.querySelector('#app'), modalRoot=document.querySelector('#modal-root'), toastEl=document.querySelector('#toast');
const read=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f;}catch{return f;}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch{}};
let guest=read('cricket-guest',null);
if(!guest){guest='guest-'+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2));save('cricket-guest',guest);}
const isStandaloneMode=()=>window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOSDevice=()=>/iphone|ipad|ipod/i.test(navigator.userAgent||'');
const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const ui={route:'',profileId:read('cricket-profile',null),actor:guest,user:null,adminUsers:null,adminUsersError:'',authStatus:{adminConfigured:true,adminSetupAvailable:false},showArchived:false,matchFilter:'all',statsGroup:'batting',statsCategory:'mostRuns',mobileMenu:false,modal:null,modalData:{},cart:read('cricket-cart',{}),trackDirection:read('cricket-direction',true),pwa:{installed:isStandaloneMode(),canInstall:false,isIOS:isIOSDevice(),pushSupported:pushSupported(),subscribed:false}};
let deferredInstallPrompt=null, swRegistration=null, authToken=null, state=null, revision=-1, busy=false, toastTimer, refreshPromise=null, previousFocus=null, adminPollTimer=null;
const offlineBanner=document.querySelector('#offline-banner');
function updateOfflineBanner(){if(offlineBanner) offlineBanner.hidden=navigator.onLine!==false;}
function urlBase64ToUint8Array(base64String){const padding='='.repeat((4-base64String.length%4)%4);const base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');const raw=atob(base64);const arr=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++) arr[i]=raw.charCodeAt(i);return arr;}
async function initPWA(){
  updateOfflineBanner();
  window.addEventListener('online',updateOfflineBanner);
  window.addEventListener('offline',updateOfflineBanner);
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstallPrompt=e;ui.pwa.canInstall=true;render();});
  window.addEventListener('appinstalled',()=>{deferredInstallPrompt=null;ui.pwa.canInstall=false;ui.pwa.installed=true;if(ui.modal==='pwaModal') replaceModal('pwaModal');render();toast('Cric-Score installed!');});
  if('serviceWorker' in navigator){
    try{
      swRegistration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
      swRegistration.update().catch(()=>{});
      if(pushSupported()){
        const sub=await swRegistration.pushManager.getSubscription();
        ui.pwa.subscribed=Boolean(sub);
      }
      render();
    }catch{}
  }
}
async function subscribePush(){
  if(!ui.user){replaceModal('auth',{tab:'login',error:'Please sign in to enable live notifications.'});return;}
  if(!pushSupported()){toast('Push notifications are not supported in this browser.');return;}
  try{
    const perm=await Notification.requestPermission();
    if(perm!=='granted'){toast('Notification permission was blocked.');return;}
    const reg=swRegistration||await navigator.serviceWorker.ready;
    swRegistration=reg;
    const keyRes=await fetch('/api/push/public-key');
    if(!keyRes.ok) throw new Error('Could not load push configuration.');
    const { publicKey }=await keyRes.json();
    const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(publicKey)});
    const saveRes=await fetch('/api/push/subscribe',{method:'POST',credentials:'same-origin',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify(sub.toJSON())});
    if(!saveRes.ok){const err=await saveRes.json().catch(()=>({}));throw new Error(err.error||'Could not enable notifications.');}
    ui.pwa.subscribed=true;
    if(isAdmin()) loadAdminUsers();
    if(ui.modal==='pwaModal') replaceModal('pwaModal');
    render();
    toast(isAdmin()?'Live match & login alerts enabled!':'Live match alerts enabled!');
  }catch(e){toast(e.message||'Could not enable notifications.');}
}
async function syncPushIdentity(){
  if(!ui.user||!pushSupported()) return;
  try{
    const reg=swRegistration||await navigator.serviceWorker.ready;
    swRegistration=reg;
    const sub=await reg.pushManager.getSubscription();
    if(!sub) return;
    await fetch('/api/push/subscribe',{method:'POST',credentials:'same-origin',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify(sub.toJSON())});
  }catch{}
}
async function loadAdminUsers(showToast=false){
  if(!isAdmin()){ui.adminUsers=null;ui.adminUsersError='';return;}
  try{
    const r=await fetch('/api/admin/active-users',{credentials:'same-origin',headers:authHeaders()});
    if(!r.ok){
      const err=await r.json().catch(()=>({}));
      ui.adminUsersError=err.error||'Could not load logged-in users.';
      render();return;
    }
    ui.adminUsers=await r.json();
    ui.adminUsersError='';
    if(route().split('/')[0]==='profile') render();
    if(showToast) toast('Active users updated.');
  }catch{
    ui.adminUsersError='Unable to load logged-in users.';
    if(route().split('/')[0]==='profile') render();
  }
}
async function setAdminRole(userId,makeAdmin){
  if(!ui.user?.isPrimaryAdmin){toast('Only the primary admin can add or remove admins.');return;}
  if(busy) return;
  busy=true;
  try{
    const r=await fetch('/api/admin/users/role',{method:'POST',credentials:'same-origin',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({userId,makeAdmin})});
    const data=await r.json().catch(()=>({}));
    if(!r.ok){toast(data.error||'Could not update admin access.');return;}
    if(ui.adminUsers&&Array.isArray(data.users)) ui.adminUsers={...ui.adminUsers,users:data.users};
    await loadAdminUsers();
    render();
    toast(makeAdmin?`${data.user?.name||'User'} is now an admin.`:`Removed admin access from ${data.user?.name||'user'}.`);
  }catch{toast('Unable to reach the server. Please try again.');}
  finally{busy=false;}
}
function syncAdminPoll(){
  clearInterval(adminPollTimer);adminPollTimer=null;
  if(isAdmin()&&route().split('/')[0]==='profile'){
    adminPollTimer=setInterval(()=>{if(isAdmin()&&route().split('/')[0]==='profile'&&!document.hidden) loadAdminUsers();},15000);
  }
}
async function unsubscribePush(){
  try{
    const reg=swRegistration||await navigator.serviceWorker.ready;
    const sub=await reg.pushManager.getSubscription();
    if(sub){
      await fetch('/api/push/unsubscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:sub.endpoint})}).catch(()=>{});
      await sub.unsubscribe();
    }
    ui.pwa.subscribed=false;
    if(ui.modal==='pwaModal') replaceModal('pwaModal');
    render();
    toast('Live match alerts turned off.');
  }catch(e){toast(e.message||'Could not turn off notifications.');}
}
async function testPush(){
  try{
    const reg=swRegistration||await navigator.serviceWorker.ready;
    const sub=await reg.pushManager.getSubscription();
    if(!sub){toast('Enable live alerts first.');return;}
    const r=await fetch('/api/push/test',{method:'POST',credentials:'same-origin',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify(sub.toJSON())});
    if(!r.ok){const err=await r.json().catch(()=>({}));throw new Error(err.error||'Could not send test alert.');}
    toast('Test alert sent!');
  }catch(e){toast(e.message||'Could not send test alert.');}
}
function authHeaders(extra={}){const h={...extra,'X-Requested-With':'Cric-Score'};if(authToken)h.Authorization='Bearer '+authToken;return h;}
function isAdmin(){return ui.user?.role==='admin';}
function updateActor(){if(!state?.profiles.some(p=>p.id===ui.profileId)) ui.profileId=null;ui.actor=ui.user?.id||ui.profileId||guest;}
function route(){return location.hash.slice(1)||'matches';}
function render(){
  if(!state) return;
  ui.route=route(); updateActor();
  const [section,id]=ui.route.split('/');
  document.body.classList.toggle('overlay-mode',section==='overlay');
  if(section==='overlay'){app.innerHTML=overlayPage(state,id);return;}
  let page;
  switch(section){
    case 'matches':page=dashboard(state,ui);break;
    case 'match':page=matchPage(state,ui,id);break;
    case 'score':page=scorerPage(state,ui,id);break;
    case 'tournaments':page=tournamentsPage(state,ui);break;
    case 'tournament':page=tournamentPage(state,ui,id);break;
    case 'network':page=networkPage(state,ui);break;
    case 'player':page=playerPage(state,ui,id);break;
    case 'team':page=teamPage(state,ui,id);break;
    case 'listing':page=listingPage(state,id,ui);break;
    case 'community':page=communityPage(state,ui);break;
    case 'insights':page=insightsPage(state,ui);break;
    case 'store':page=storePage(state,ui);break;
    case 'profile':page=profilePage(state,ui);break;
    case 'help':page=helpPage();break;
    default:page=missing();
  }
  app.innerHTML=header(state,ui)+page+footer();
}
async function loadAuth(){
  try{
    const r=await fetch('/api/auth/me',{credentials:'same-origin',headers:authHeaders()});
    if(!r.ok) return;
    const data=await r.json();
    ui.user=data.user||null;
    ui.authStatus={adminConfigured:Boolean(data.adminConfigured),adminSetupAvailable:Boolean(data.adminSetupAvailable),envAdminActive:Boolean(data.envAdminActive)};
    if(!ui.user) authToken=null;
  }catch{}
}
async function refresh(){
  if(refreshPromise) return refreshPromise;
  refreshPromise=(async()=>{
    const r=await fetch('/api/state'); if(!r.ok) throw new Error('Could not load the workspace.');
    const data=await r.json();
    if(data.revision>=revision){state=data.state;revision=data.revision;render();}
  })();
  try{await refreshPromise;}finally{refreshPromise=null;}
}
function toast(message){
  toastEl.textContent=message;toastEl.classList.add('show');clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toastEl.classList.remove('show'),3200);
}
function openModal(type,data={}){
  previousFocus=document.activeElement;ui.modal=type;ui.modalData=data;
  modalRoot.innerHTML=modalView(state,ui,type,data);document.body.classList.add('modal-open');
  const focus=modalRoot.querySelector('[data-global-search], input:not([type=hidden]):not([readonly]), textarea, select')||modalRoot.querySelector('button');
  focus?.focus();
}
function closeModal(){
  ui.modal=null;ui.modalData={};modalRoot.innerHTML='';document.body.classList.remove('modal-open');
  if(previousFocus?.isConnected) previousFocus.focus();previousFocus=null;
}
function replaceModal(type,data={}){closeModal();openModal(type,data);}
function go(path){if(route()===path){closeModal();render();return;}location.hash=path;}
function showAuthError(message){
  const el=modalRoot.querySelector('[data-auth-error]');
  if(el){el.textContent=message;el.hidden=false;}else toast(message);
}
window.addEventListener('hashchange',()=>{closeModal();ui.mobileMenu=false;if(isAdmin()&&route().split('/')[0]==='profile') loadAdminUsers();syncAdminPoll();render();window.scrollTo(0,0);});
async function act(type,payload={},opts={}){
  if(busy) return null;
  busy=true;
  const usedToken=authToken;
  try{
    const r=await fetch('/api/action',{method:'POST',credentials:'same-origin',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({type,payload})});
    const data=await r.json();
    if(r.status===401){
      if(usedToken===authToken){
        ui.user=null;authToken=null;ui.adminUsers=null;ui.adminUsersError='';syncAdminPoll();render();
        replaceModal('auth',{tab:'login',error:data.error||'Please sign in to continue.'});
      }
      return null;
    }
    if(!r.ok) throw new Error(data.error||'Could not save changes.');
    if(refreshPromise) await refreshPromise;
    await refresh();
    if(opts.close) closeModal();
    if(opts.message) toast(opts.message);
    return data.result||{};
  }catch(e){toast(e.message||'Could not save changes.');try{await refresh();}catch{}return null;}
  finally{busy=false;}
}
async function submitAuth(endpoint,payload,successMessage){
  if(busy) return;
  busy=true;
  try{
    const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'Cric-Score'},body:JSON.stringify(payload)});
    const data=await r.json();
    if(!r.ok){showAuthError(data.error||'Authentication failed.');return;}
    authToken=data.token||null;
    ui.user=data.user||null;
    ui.authStatus={adminConfigured:Boolean(data.adminConfigured),adminSetupAvailable:Boolean(data.adminSetupAvailable),envAdminActive:Boolean(data.envAdminActive)};
    await syncPushIdentity();
    if(isAdmin()) await loadAdminUsers();
    else {ui.adminUsers=null;ui.adminUsersError='';}
    syncAdminPoll();
    closeModal();
    render();
    toast(successMessage);
  }catch{showAuthError('Unable to reach the server. Please try again.');}
  finally{busy=false;}
}
function matchAction(id){const m=match(state,id);return {id,revision:m?.revision};}
function maybePromptNextBowler(id){
  if(!isAdmin()) return false;
  const m=match(state,id);
  if(!m||m.status!=='live'||!m.innings?.length) return false;
  const st=inningsState(m,m.innings.length-1,state.teams);
  if(st?.needsNextBowler){
    if(ui.modal==='nextBowler'&&ui.modalData?.id===id) return true;
    if(ui.modal) replaceModal('nextBowler',{id}); else openModal('nextBowler',{id});
    return true;
  }
  return false;
}
async function score(id,ball,close=false){
  if(ball?.kind!=='swap'&&maybePromptNextBowler(id)) return;
  const res=await act('ball',{...matchAction(id),ball},{close,message:''});
  if(!res) return;
  if(match(state,id)?.status==='completed') toast('Match completed.');
  else maybePromptNextBowler(id);
}
function updateLineups(){
  const form=modalRoot.querySelector('[data-form=createMatch]');if(!form)return;
  const a=form.elements.teamAId.value,b=form.elements.teamBId.value;
  form.querySelector('[data-lineups]').innerHTML=lineupFields(state,a,'lineupA')+lineupFields(state,b,'lineupB');
  const toss=form.querySelector('[data-toss-winner]'), old=toss.value;
  toss.innerHTML=[...new Set([a,b])].map(id=>`<option value="${esc(id)}">${esc(state.teams.find(t=>t.id===id)?.name)}</option>`).join('');
  if([...toss.options].some(o=>o.value===old))toss.value=old;
}
function updateTournament(){
  const form=modalRoot.querySelector('[data-form=createMatch]');if(!form)return;
  const id=form.elements.tournamentId.value, t=state.tournaments.find(x=>x.id===id&&isActive(x)), teams=state.teams.filter(x=>isActive(x)&&(!t||t.teamIds.includes(x.id)));
  for(const name of ['teamAId','teamBId']) form.elements[name].innerHTML=teams.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('');
  if(teams[1])form.elements.teamBId.value=teams[1].id;
  if(t){form.elements.overs.value=t.overs;form.elements.venue.value=t.venue;}
  updateLineups();
}
function updateCaptainOptions(){
  const form=modalRoot.querySelector('[data-form=createTeam],[data-form=editTeam]');if(!form)return;
  const sel=form.querySelector('[data-captain-select]');if(!sel)return;
  const prev=sel.value, teamId=form.dataset.id;
  const existingTeam=teamId?state.teams.find(t=>t.id===teamId):null;
  const seen=new Set(), opts=[['','No captain']];
  const rosterText=String(form.elements.roster?.value||'');
  for(const line of rosterText.split(/\r?\n/)) {
    const name=line.split('|')[0]?.trim();
    if(!name) continue;
    const key=name.toLowerCase();
    if(seen.has(key)) continue;
    seen.add(key);
    const matchPlayer=existingTeam?.playerIds.map(pid=>state.players.find(p=>p.id===pid)).find(p=>p&&p.name.toLowerCase()===key);
    opts.push([matchPlayer?matchPlayer.id:'name:'+name,name]);
  }
  for(const cb of form.querySelectorAll('[data-existing-player]:checked')) {
    const name=cb.dataset.playerName||state.players.find(p=>p.id===cb.value)?.name;
    if(!name||seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    opts.push([cb.value,name]);
  }
  sel.innerHTML=opts.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('');
  if([...sel.options].some(o=>o.value===prev)) sel.value=prev;
  else if(existingTeam?.captainId&&[...sel.options].some(o=>o.value===existingTeam.captainId)) sel.value=existingTeam.captainId;
}
function updateStartFormPlayers(){
  const form=modalRoot.querySelector('[data-form=startMatch]');if(!form)return;
  const wrap=form.querySelector('[data-start-players]');if(!wrap)return;
  const m=match(state,form.dataset.id);if(!m)return;
  const winner=form.elements.tossWinnerId.value||m.teamAId;
  const decision=form.elements.tossDecision.value==='bowl'?'bowl':'bat';
  const other=winner===m.teamAId?m.teamBId:m.teamAId;
  const batId=decision==='bowl'?other:winner;
  const bowlId=batId===m.teamAId?m.teamBId:m.teamAId;
  const batOpts=(m.lineups?.[batId]||state.teams.find(t=>t.id===batId)?.playerIds||[]).map(pid=>`<option value="${esc(pid)}">${esc(state.players.find(p=>p.id===pid)?.name||'Unknown player')}</option>`).join('');
  const bowlOpts=(m.lineups?.[bowlId]||state.teams.find(t=>t.id===bowlId)?.playerIds||[]).map(pid=>`<option value="${esc(pid)}">${esc(state.players.find(p=>p.id===pid)?.name||'Unknown player')}</option>`).join('');
  const openerHtml=isSingleBatter(m)
    ? `<label class="field"><span>Opening batter</span><select name="striker" required><option value="">Select opening batter…</option>${batOpts}</select></label>`
    : `<div class="form-grid"><label class="field"><span>Opening striker</span><select name="striker" required><option value="">Select striker…</option>${batOpts}</select></label><label class="field"><span>Opening non-striker</span><select name="nonStriker" required><option value="">Select non-striker…</option>${batOpts}</select></label></div>`;
  wrap.innerHTML=`${openerHtml}<label class="field"><span>Opening bowler</span><select name="bowlerId" required><option value="">Select opening bowler…</option>${bowlOpts}</select></label>`;
}
document.addEventListener('click',async e=>{
  const a=e.target.closest('[data-action]');
  if(!a){
    if(e.target.matches('[data-backdrop]'))closeModal();
    if(e.target.closest('a[href^="#"]')&&ui.modal)closeModal();
    if(!e.target.closest('.nav-drop'))document.querySelectorAll('.nav-drop[open]').forEach(d=>d.open=false);
    return;
  }
  if(a.disabled)return;
  e.preventDefault();
  const action=a.dataset.action,id=a.dataset.id;
  if(action==='closeModal'){closeModal();return;}
  if(action==='mobileMenu'){ui.mobileMenu=!ui.mobileMenu;render();return;}
  if(action==='matchFilter'){ui.matchFilter=a.dataset.value;render();return;}
  if(action==='statsGroup'){ui.statsGroup=a.dataset.value==='bowling'?'bowling':'batting';ui.statsCategory=ui.statsGroup==='bowling'?'mostWickets':'mostRuns';render();return;}
  if(action==='statsCategory'){ui.statsCategory=a.dataset.value;render();return;}
  if(action==='pwaInstall'){
    if(deferredInstallPrompt){
      await deferredInstallPrompt.prompt();
      const choice=await deferredInstallPrompt.userChoice;
      deferredInstallPrompt=null;ui.pwa.canInstall=false;
      if(choice.outcome==='accepted') ui.pwa.installed=true;
      render();return;
    }
    openModal('pwaModal');return;
  }
  if(action==='pwaTriggerInstall'){
    if(deferredInstallPrompt){
      await deferredInstallPrompt.prompt();
      const choice=await deferredInstallPrompt.userChoice;
      deferredInstallPrompt=null;ui.pwa.canInstall=false;
      if(choice.outcome==='accepted'){ui.pwa.installed=true;closeModal();}
      render();return;
    }
    replaceModal('pwaModal');return;
  }
  if(action==='pushSubscribe'){await subscribePush();return;}
  if(action==='pushUnsubscribe'){await unsubscribePush();return;}
  if(action==='pushTest'){await testPush();return;}
  if(action==='toggleArchived'){ui.showArchived=!ui.showArchived;render();return;}
  if(action==='authTab'){replaceModal('auth',{tab:a.dataset.tab||'login'});return;}
  if(action==='refreshAdminUsers'){await loadAdminUsers(true);return;}
  if(action==='setAdminRole'){await setAdminRole(id,a.dataset.admin==='1');return;}
  if(action==='logout'){
    let pushEndpoint=null;
    try{
      if(pushSupported()){
        const reg=swRegistration||await navigator.serviceWorker.ready;
        const sub=await reg.pushManager.getSubscription();
        pushEndpoint=sub?.endpoint||null;
      }
    }catch{}
    try{await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',headers:authHeaders({'Content-Type':'application/json'}),body:JSON.stringify({pushEndpoint})});}catch{}
    authToken=null;ui.user=null;ui.adminUsers=null;ui.adminUsersError='';ui.showArchived=false;syncAdminPoll();
    closeModal();render();toast('Signed out.');return;
  }
  if(action==='archiveTeam'){await act('archiveTeam',{id},{close:true,message:'Team archived.'});return;}
  if(action==='restoreTeam'){await act('restoreTeam',{id},{close:true,message:'Team restored.'});return;}
  if(action==='archivePlayer'){await act('archivePlayer',{id},{close:true,message:'Player archived.'});return;}
  if(action==='restorePlayer'){await act('restorePlayer',{id},{close:true,message:'Player restored.'});return;}
  if(action==='archiveTournament'){await act('archiveTournament',{id},{close:true,message:'Tournament archived.'});return;}
  if(action==='restoreTournament'){await act('restoreTournament',{id},{close:true,message:'Tournament restored.'});return;}
  if(action==='archiveMatch'){await act('archiveMatch',{id},{close:true,message:'Match archived.'});return;}
  if(action==='restoreMatch'){await act('restoreMatch',{id},{close:true,message:'Match restored.'});return;}
  if(action==='archiveListing'){await act('archiveListing',{id},{close:true,message:'Listing archived.'});return;}
  if(action==='restoreListing'){await act('restoreListing',{id},{close:true,message:'Listing restored.'});return;}
  if(action==='pickNextBowler'){
    if(!isAdmin()){toast('Only an admin can score matches.');return;}
    const bowlerId=a.dataset.bowlerId;
    if(!bowlerId) return;
    const res=await act('bowler',{...matchAction(id),bowlerId},{close:true,message:'Next over started.'});
    if(!res) render();
    return;
  }
  if(action==='scoreRun'){
    if(!isAdmin()){if(!ui.user)replaceModal('auth',{tab:'login',error:'Please sign in as an admin to score matches.'});else toast('Only an admin can score matches.');return;}
    if(maybePromptNextBowler(id)) return;
    const runs=Number(a.dataset.value);
    if((runs===4||runs===6)&&ui.trackDirection){openModal('shot',{id,runs});return;}
    await score(id,{runs});return;
  }
  if(action==='swap'){
    if(!isAdmin()){if(!ui.user)replaceModal('auth',{tab:'login',error:'Please sign in as an admin to score matches.'});else toast('Only an admin can score matches.');return;}
    if(isSingleBatter(match(state,id))){toast('Strike does not rotate in single-batter mode.');return;}
    await score(id,{kind:'swap'});return;
  }
  if(action==='undo'){
    if(!isAdmin()){if(!ui.user)replaceModal('auth',{tab:'login',error:'Please sign in as an admin to score matches.'});else toast('Only an admin can score matches.');return;}
    await act('undo',matchAction(id),{close:ui.modal==='nextBowler',message:'Last delivery undone.'});return;
  }
  if(action==='shotDirection'){
    const f=modalRoot.querySelector('form');f.elements.direction.value=a.dataset.value;
    f.querySelectorAll('.shot-option').forEach(x=>x.classList.toggle('selected',x===a));return;
  }
  if(action==='follow'){await act('follow',{actor:ui.actor,target:id},{message:'Following list updated.'});return;}
  if(action==='like'){await act('like',{id,actor:ui.actor});return;}
  if(action==='chooseProfile'){ui.profileId=id;save('cricket-profile',id);closeModal();render();toast('Local profile selected.');return;}
  if(action==='signOut'){ui.profileId=null;save('cricket-profile',null);closeModal();render();toast('Signed out of the local profile.');return;}
  if(action==='copy'){
    try{await navigator.clipboard.writeText(a.dataset.value);toast('Link copied.');}catch{toast('Select and copy the link shown above.');}return;
  }
  if(action==='cartAdd'||action==='cartPlus'||action==='cartMinus'){
    const change=action==='cartMinus'?-1:1;ui.cart[id]=Math.max(0,Math.min(20,(ui.cart[id]||0)+change));save('cricket-cart',ui.cart);
    if(ui.modal==='cart') replaceModal('cart');else render();
    if(action==='cartAdd')toast('Added to cart.');return;
  }
  if(action==='placeOrder'){
    const items=products.filter(p=>ui.cart[p.id]>0).map(p=>({id:p.id,quantity:ui.cart[p.id]}));
    const res=await act('order',{items},{close:true,message:'Demo order recorded.'});
    if(res){ui.cart={};save('cricket-cart',{});render();}return;
  }
  const adminModals=['createTeam','editTeam','createPlayer','editPlayer','confirmDeleteTeam','confirmDeletePlayer','confirmDeleteTournament','confirmDeleteMatch','confirmDeleteListing','createMatch','createTournament','editTournament','startMatch','openers','nextBowler','extra','wicket','editBall','editMatch','stream','endInnings','listing','editListing'];
  if(adminModals.includes(action)&&!isAdmin()){
    if(!ui.user){replaceModal('auth',{tab:'login',error:'Please sign in as an admin to manage this item.'});}
    else{toast('Only an admin can perform this action.');}
    return;
  }
  const signInModals=['post'];
  if(signInModals.includes(action)&&!ui.user){
    replaceModal('auth',{tab:'login',error:'Please sign in to continue.'});return;
  }
  if((action==='extra'||action==='wicket')&&maybePromptNextBowler(id)) return;
  const modalActions=['auth','account','pwaModal','confirmDeleteTeam','confirmDeletePlayer','confirmDeleteTournament','confirmDeleteMatch','confirmDeleteListing','createMatch','createTeam','editTeam','createPlayer','editPlayer','createTournament','editTournament','startMatch','openers','nextBowler','extra','wicket','editBall','editMatch','stream','shareMatch','overlay','endInnings','listing','editListing','profile','newProfile','editProfile','post','search','cart'];
  if(modalActions.includes(action)){
    const data={id,tournament:a.dataset.tournament,type:a.dataset.type,tab:a.dataset.tab,innings:Number(a.dataset.innings||0),index:Number(a.dataset.index||0)};
    if(ui.modal)replaceModal(action,data);else openModal(action,data);return;
  }
  if(action==='export'){exportScorecard(id);return;}
});
document.addEventListener('input',e=>{
  if(e.target.matches('[data-global-search]')){
    modalRoot.querySelector('[data-search-results]').innerHTML=searchResults(state,e.target.value);
  }
  if(e.target.matches('[data-roster-input]')) updateCaptainOptions();
  if(e.target.matches('[data-directory-filter]')){
    const q=e.target.value.trim().toLowerCase();let count=0;
    document.querySelectorAll('[data-filter]').forEach(el=>{const show=el.dataset.filter.toLowerCase().includes(q);el.hidden=!show;if(show)count++;});
    const empty=document.querySelector('#filter-empty');if(empty)empty.hidden=count!==0;
  }
});
document.addEventListener('change',async e=>{
  const el=e.target;
  if(el.matches('[data-log-innings]')) {ui.scoreLog={id:route().split('/')[1],index:Number(el.value)};render();return;}
  if(el.matches('[data-track-direction]')){ui.trackDirection=el.checked;save('cricket-direction',el.checked);}
  if(el.matches('[data-bowler]')){
    if(!isAdmin()){render();toast('Only an admin can score matches.');return;}
    const res=await act('bowler',{...matchAction(el.dataset.id),bowlerId:el.value},{message:'Bowler updated.'});
    if(!res)render();
  }
  if(el.matches('[data-match-tournament]'))updateTournament();
  if(el.matches('[data-match-team]'))updateLineups();
  if(el.matches('[data-existing-player]'))updateCaptainOptions();
  if(el.matches('[data-start-toss]'))updateStartFormPlayers();
  if(el.matches('[data-extra-type]')){
    const noBall=el.value==='noBall';
    modalRoot.querySelector('[data-extra-runs]').hidden=noBall;
    modalRoot.querySelector('[data-bat-runs]').hidden=!noBall;
  }
  if(el.matches('[data-wicket-extra]')){
    const extras=['wide','bye','legBye'].includes(el.value);
    modalRoot.querySelector('[data-wicket-extras]').hidden=!extras;
    modalRoot.querySelector('[data-wicket-bat]').hidden=extras;
    const wrap=modalRoot.querySelector('[data-next-batter-wrap]');
    if(wrap&&wrap.dataset.allOut!=='1'&&wrap.dataset.finalBall==='1'){
      const illegal=['wide','noBall'].includes(el.value);
      wrap.hidden=!illegal;
      const sel=wrap.querySelector('select[name="nextBatterId"]');
      if(sel) sel.required=illegal;
      const note=modalRoot.querySelector('[data-final-ball-note]');
      if(note) note.hidden=illegal;
    }
  }
});
document.addEventListener('submit',async e=>{
  const form=e.target.closest('[data-form]');if(!form)return;e.preventDefault();
  const type=form.dataset.form, f=new FormData(form), p=Object.fromEntries(f.entries());
  if(form.dataset.id)p.id=form.dataset.id;
  if(type==='login'){await submitAuth('/api/auth/login',p,'Signed in.');return;}
  if(type==='signup'){await submitAuth('/api/auth/signup',p,'Account created.');return;}
  if(type==='setupAdmin'){await submitAuth('/api/auth/setup-admin',p,'Admin account created.');return;}
  if(type==='deleteTeam'){
    const r=await act('deleteTeam',{id:p.id,force:Boolean(f.has('force'))},{close:true,message:'Team deleted.'});
    if(r&&route().startsWith('team/')) go('network/teams');
    return;
  }
  if(type==='deletePlayer'){
    const r=await act('deletePlayer',{id:p.id},{close:true,message:'Player deleted.'});
    if(r&&route().startsWith('player/')) go('network/players');
    return;
  }
  if(type==='deleteTournament'){
    const deleteMatches=Boolean(f.has('deleteMatches'));
    const r=await act('deleteTournament',{id:p.id,force:Boolean(f.has('force')),deleteMatches},{close:true,message:deleteMatches?'Tournament and linked matches deleted.':'Tournament deleted.'});
    if(r&&route().startsWith('tournament/')) go('tournaments');
    return;
  }
  if(type==='deleteMatch'){
    const r=await act('deleteMatch',{id:p.id},{close:true,message:'Match deleted.'});
    if(r&&(route().startsWith('match/')||route().startsWith('score/'))) go('matches');
    return;
  }
  if(type==='deleteListing'){
    const listing=state.listings.find(x=>x.id===p.id);
    const r=await act('deleteListing',{id:p.id},{close:true,message:'Listing deleted.'});
    if(r&&route().startsWith('listing/')) go('network/'+(listing?.type?.toLowerCase()||'grounds'));
    return;
  }
  if(p.date){const d=new Date(p.date);if(Number.isNaN(d.getTime())){toast('Choose a valid date.');return;}p.date=d.toISOString();}
  const intent=e.submitter?.value;
  if(type==='createTeam'||type==='editTeam'){
    p.roster=String(p.roster).split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(x=>{const [name,role]=x.split('|').map(v=>v.trim());return {name,role};});
    for(const id of f.getAll('existingPlayers')) {const player=state.players.find(x=>x.id===id);if(player)p.roster.push({id,name:player.name,role:player.role});}
  }
  if(type==='createMatch'){
    p.lineupA=f.getAll('lineupA');p.lineupB=f.getAll('lineupB');p.start=intent==='start';
  }
  if(type==='createTournament'||type==='editTournament'){p.teamIds=f.getAll('teamIds');p.generate=f.has('generate');}
  if(['extra','wicket','shot','editBall'].includes(type)){
    const id=form.dataset.id;
    const ball={runs:Number(p.runs||0),extra:p.extra||null,extraRuns:Number(p.extraRuns||1),wicket:p.wicket||null,out:p.out||'striker',fielderId:p.fielderId||null};
    if(ball.wicket&&p.nextBatterId)ball.nextBatterId=p.nextBatterId;
    if(p.direction!==undefined&&p.direction!=='')ball.direction=Number(p.direction);
    if(ball.extra&&ball.extra!=='noBall')ball.runs=0;
    if(type==='editBall'){
      await act('editBall',{...matchAction(id),inningsIndex:Number(form.dataset.innings),eventIndex:Number(form.dataset.index),ball},{close:true,message:'Delivery updated.'});
    }else await score(id,ball,true);
    return;
  }
  if(type==='endInnings'){await act(type,matchAction(p.id),{close:true,message:'Innings ended.'});return;}
  if(type==='openers'){
    const single=isSingleBatter(match(state,p.id));
    const openers=single?[p.striker]:[p.striker,p.nonStriker];
    await act(type,{...matchAction(p.id),openers,bowlerId:p.bowlerId||undefined},{close:true,message:single?'Opening batter and bowler set.':'Opening batters and bowler set.'});return;
  }
  if(type==='startMatch'){
    const single=isSingleBatter(match(state,p.id));
    const openers=single?[p.striker]:[p.striker,p.nonStriker];
    const r=await act(type,{id:p.id,tossWinnerId:p.tossWinnerId,tossDecision:p.tossDecision,openers,bowlerId:p.bowlerId},{close:true,message:'Match started.'});if(r)go('score/'+p.id);return;
  }
  if(type==='profileForm'){
    const r=await act('profile',p,{close:true,message:'Local profile saved.'});
    if(r){ui.profileId=r.id;save('cricket-profile',r.id);render();}return;
  }
  if(type==='post')p.actor=ui.actor;
  const r=await act(type,p,{close:true,message:{createMatch:'Match created.',createTeam:'Team created.',editTeam:'Team updated.',createTournament:'Tournament created.',editMatch:'Match updated.',stream:'Stream link saved.',listing:'Listing added.',post:'Post published.'}[type]||'Saved.'});
  if(!r)return;
  if(type==='createMatch'){ui.matchFilter='all';go((p.start?'score/':'match/')+r.id);}
  if(type==='createTeam')go('team/'+r.id);
  if(type==='createPlayer')go('player/'+r.id);
  if(type==='createTournament')go('tournament/'+r.id);
});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(state)replaceModal('search');return;}
  if(e.key==='Escape'){if(ui.modal)closeModal();else document.querySelectorAll('.nav-drop[open]').forEach(d=>d.open=false);return;}
  if(e.key==='Tab'&&ui.modal){
    const items=[...modalRoot.querySelectorAll('button:not([disabled]),a[href],input:not([type=hidden]),select,textarea')].filter(el=>el.getClientRects().length);
    if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1)?.focus();}
    else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus();}
    return;
  }
  if(ui.modal||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='/'){e.preventDefault();if(state)openModal('search');return;}
  const [section,id]=route().split('/');
  if(section==='score'&&isAdmin()&&match(state,id)?.status==='live'){
    if(/^[01246]$/.test(e.key)){e.preventDefault();const runs=Number(e.key);if((runs===4||runs===6)&&ui.trackDirection)openModal('shot',{id,runs});else score(id,{runs});}
    if(e.key.toLowerCase()==='u'){e.preventDefault();act('undo',matchAction(id),{message:'Last delivery undone.'});}
  }
});
function exportScorecard(id){
  const m=match(state,id);if(!m)return;
  import('./engine.js').then(({inningsState,oversText})=>{
    const rows=[['Innings','Player','Runs','Balls','Fours','Sixes','Dismissal']];
    m.innings.forEach((_,i)=>{
      const st=inningsState(m,i,state.teams);
      st.battingOrder.forEach(pid=>{const b=st.batting[pid];if(b.balls||b.runs||b.out)rows.push([i+1,state.players.find(p=>p.id===pid)?.name||'',b.runs,b.balls,b.fours,b.sixes,b.out||'Not out']);});
      rows.push([i+1,'Extras',st.extras], [i+1,'Total',st.runs,oversText(st.balls),st.wickets]);
      rows.push(['Bowler','Overs','Runs','Wickets']);
      st.bowlingOrder.forEach(pid=>{const b=st.bowling[pid];if(b.balls||b.runs||b.wickets)rows.push([state.players.find(p=>p.id===pid)?.name||'',oversText(b.balls),b.runs,b.wickets]);});
    });
    const csv=rows.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})), a=document.createElement('a');a.href=url;a.download='scorecard-'+id+'.csv';a.click();URL.revokeObjectURL(url);toast('Scorecard exported.');
  });
}
try{
  initPWA();
  await loadAuth();
  await refresh();
  if(isAdmin()&&route().split('/')[0]==='profile'){loadAdminUsers();syncAdminPoll();}
  const events=new EventSource('/api/events');
  events.onmessage=async e=>{
    const target=Number(e.data);
    try {while(revision<target) await refresh();}
    catch {toast('Live updates are temporarily unavailable.');}
  };
}catch(e){app.innerHTML=`<main class="main-wrap"><div class="panel"><h1>Unable to load match centre</h1><p>${esc(e.message)}</p><button class="btn btn-primary" onclick="location.reload()">Retry</button></div></main>`;}
