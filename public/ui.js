import { inningsState, teamFor, playerName, oversText, rate } from './engine.js';
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 search:'<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>', chevron:'<path d="m6 9 6 6 6-6"/>', right:'<path d="m9 18 6-6-6-6"/>',
 arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>', back:'<path d="M20 12H5m6-6-6 6 6 6"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
 pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 trophy:'<path d="M8 3h8v7a4 4 0 0 1-8 0V3Zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 2v5m-5 2h10m-8-2h6"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2H3Zm13-15a3 3 0 0 1 0 6m1 3a5 5 0 0 1 4 5v1"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 chart:'<path d="M3 20h18M5 16l5-6 4 3 6-9"/><path d="M16 4h4v4"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 play:'<path d="m8 5 12 7-12 7V5Z"/>', pause:'<path d="M8 5v14m8-14v14"/>',
 check:'<path d="m4 12 5 5L20 6"/>', close:'<path d="M6 6l12 12M18 6 6 18"/>',
 menu:'<path d="M3 6h18M3 12h18M3 18h18"/>', edit:'<path d="m4 20 4-1 12-12-3-3L5 16l-1 4Zm11-14 3 3"/>',
 undo:'<path d="m8 5-5 5 5 5M3 10h11a6 6 0 0 1 0 12"/>',
 swap:'<path d="M3 8h15l-3-3m3 3-3 3M21 16H6l3-3m-3 3 3 3"/>',
 heart:'<path d="M20 9c0 5-8 11-8 11S4 14 4 9a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3Z"/>',
 shield:'<path d="M12 2 4 5v7c0 5 4 8 8 10 4-2 8-5 8-10V5l-8-3Z"/>',
 video:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
 link:'<path d="m9 15 6-6m-8 4-2 2a4 4 0 0 0 6 6l3-3m3-7 2-2a4 4 0 0 0-6-6l-3 3"/>',
 bag:'<path d="M4 8h16l-1 13H5L4 8Zm4 1V6a4 4 0 0 1 8 0v3"/>',
 ball:'<circle cx="12" cy="12" r="9"/><path d="M8 4c1 6 4 12 8 16M11 3c1 6 4 11 8 15" stroke-dasharray="2 2"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
 filter:'<path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z"/>',
 book:'<path d="M3 5c4-1 7 0 9 3 2-3 5-4 9-3v14c-4-1-7 0-9 2-2-2-5-3-9-2V5Zm9 3v13"/>',
 flag:'<path d="M5 22V3c5-3 9 4 15 0v11c-6 4-10-3-15 0"/>',
 spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
 bell:'<path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
 phone:'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>'
};
export const icon=(name,size=20)=>`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||''}</svg>`;
export const brand=()=>`<span class="brand-mark" aria-hidden="true"><img src="/assets/mark.svg" alt=""></span><span class="brand-word">Cric-<span>Score</span></span>`;
export function crest(t,size=42) {
  const color=/^#[0-9a-f]{6}$/i.test(t?.color)?t.color:'#69778c';
  return `<span class="crest" style="--crest-size:${size}px;--crest-color:${color}" aria-label="${esc(t?.name)} crest"><svg viewBox="0 0 48 52" aria-hidden="true"><path d="M24 2 4 8v19c0 11 10 19 20 23 10-4 20-12 20-23V8Z" fill="var(--crest-color)"/><path d="M24 5 7 10v16c0 9 8 16 17 20 9-4 17-11 17-20V10Z" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.2"/><path d="m8 18 29-11 3 4-32 14Z" fill="#fff" opacity=".15"/><path d="m17 11 14 12m0-12L17 23" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><text x="24" y="35" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" font-weight="800" fill="white">${esc(t?.short||'CH')}</text></svg></span>`;
}
export const initials=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(s=>s[0]?.toUpperCase()).join('');
export function avatar(n,size=42) {
  const colors=['#6b788f','#a35950','#5e7598','#598674','#8b6b9d','#ac7845'];
  const k=[...String(n||'')].reduce((a,c)=>a+c.charCodeAt(0),0)%colors.length;
  return `<span class="avatar" style="--avatar-size:${size}px;--avatar-color:${colors[k]}">${esc(initials(n))}</span>`;
}
export const team=(s,id)=>teamFor(s.teams,id);
export const player=(s,id)=>playerName(s.players,id);
export const tour=(s,id)=>s.tournaments.find(t=>t.id===id);
export const match=(s,id)=>s.matches.find(m=>m.id===id);
export const statusPill=status=>`<span class="status status-${status}">${status==='live'?'<i></i>':icon(status==='upcoming'?'calendar':'check',13)}${status==='live'?'Live':status==='upcoming'?'Upcoming':'Completed'}</span>`;
export const dateText=(d,opts={month:'short',day:'numeric'})=>{const x=new Date(d);return Number.isNaN(x.getTime())?'':x.toLocaleDateString('en-US',opts);};
export const timeText=d=>new Date(d).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
export function relativeDate(d) {
  const x=new Date(d), now=new Date(), a=new Date(x.getFullYear(),x.getMonth(),x.getDate()), b=new Date(now.getFullYear(),now.getMonth(),now.getDate()), diff=Math.round((a-b)/86400000);
  return diff===0?'Today':diff===1?'Tomorrow':diff===-1?'Yesterday':dateText(d);
}
export function since(d) {
  const h=Math.max(0,Math.floor((Date.now()-new Date(d))/3600000));
  return h===0?'Just now':h<24?h+'h ago':Math.floor(h/24)+'d ago';
}
export const compName=(s,m)=>tour(s,m.tournamentId)?.name||'Friendly match';
export const matchCaption=(s,m)=>compName(s,m)+' · Match '+String(m.number||1).padStart(2,'0');
export const button=(label,action,ic='',cls='btn btn-primary',attrs='')=>`<button type="button" class="${cls}" data-action="${action}" ${attrs}>${ic?icon(ic,18):''}${esc(label)}</button>`;
export const linkBtn=(label,href,ic='',cls='btn btn-primary')=>`<a class="${cls}" href="#${href}">${ic?icon(ic,18):''}${esc(label)}</a>`;
export const empty=(title,desc,action='')=>`<div class="empty"><span class="empty-icon">${icon('ball',26)}</span><h3>${esc(title)}</h3><p>${esc(desc)}</p>${action}</div>`;
export function matchInfo(s,m) {
  const states=(m.innings||[]).map((_,i)=>inningsState(m,i,s.teams));
  const current=states.at(-1);
  const ordered=current?[current.battingTeamId,current.bowlingTeamId]:[m.teamAId,m.teamBId];
  const rows=ordered.map(id=>({team:team(s,id),state:states.find(x=>x.battingTeamId===id)}));
  let note=m.status==='completed'?m.result:m.status==='upcoming'?relativeDate(m.date)+' · '+timeText(m.date):current?.target?Math.max(0,current.target-current.runs)+' runs needed in '+Math.max(0,m.overs*6-current.balls)+' balls':current?rate(current.runs,current.balls)+' run rate · '+m.overs+' overs':'Awaiting play';
  return {states,current,rows,note};
}
export function scoreLine(s,m,compact=false) {
  const {rows}=matchInfo(s,m);
  return rows.map(({team:t,state:st})=>`<div class="team-line ${compact?'compact':''}">${crest(t,compact?34:45)}<span class="team-name">${esc(t.name)}</span><span class="team-score">${st?`<strong>${st.runs}/${st.wickets}</strong><small>(${oversText(st.balls)})</small>`:'<small class="yet">Yet to bat</small>'}</span></div>`).join('');
}
export function playerStats(s,id) {
  const out={matches:0,runs:0,balls:0,fours:0,sixes:0,wickets:0,bowled:0,conceded:0,highest:0,innings:0};
  for(const m of s.matches.filter(m=>m.status!=='upcoming')) {
    let played=false;
    (m.innings||[]).forEach((_,i)=>{
      const st=inningsState(m,i,s.teams), b=st.batting[id], w=st.bowling[id];
      if(b&&(b.balls||b.runs||b.out)) {played=true;out.runs+=b.runs;out.balls+=b.balls;out.fours+=b.fours;out.sixes+=b.sixes;out.highest=Math.max(out.highest,b.runs);out.innings++;}
      if(w&&(w.balls||w.runs||w.wickets)) {played=true;out.wickets+=w.wickets;out.bowled+=w.balls;out.conceded+=w.runs;}
    });
    if(played) out.matches++;
  }
  return out;
}
export function chartSvg(s,m,index=0,type='runs') {
  const st=inningsState(m,index,s.teams); if(!st) return '';
  if(type==='wagon') {
    const lines=st.shots.map(sh=>{const a=(sh.direction-90)*Math.PI/180,r=sh.runs>=6?82:sh.runs>=4?68:45;return `<line x1="120" y1="110" x2="${120+Math.cos(a)*r}" y2="${110+Math.sin(a)*r}" stroke="${sh.runs>=6?'#c7363e':'#e18e43'}" stroke-width="2.5" opacity=".8"/>`}).join('');
    return `<svg class="chart-svg wagon" viewBox="0 0 240 220" role="img" aria-label="Wagon wheel of recorded shots"><circle cx="120" cy="110" r="92" fill="#e8f2e8" stroke="#b6ceb8"/><circle cx="120" cy="110" r="62" fill="none" stroke="#c4d9c4" stroke-dasharray="3 4"/><rect x="115" y="95" width="10" height="30" rx="2" fill="#c4a56c"/>${lines}<circle cx="120" cy="110" r="3" fill="#253d2c"/></svg>`;
  }
  const vals=st.overRuns.filter(v=>v!=null); if(!vals.length) return empty('No deliveries yet','Charts appear after scoring begins.');
  const w=440,h=180,base=145,max=Math.max(4,...vals),step=380/Math.max(m.overs,vals.length);
  const grid=[0,0.5,1].map(f=>`<line x1="35" y1="${base-f*115}" x2="425" y2="${base-f*115}" stroke="#e4e7eb"/><text x="26" y="${base-f*115+4}" text-anchor="end" fill="#748091" font-size="10">${Math.round(f*max)}</text>`).join('');
  const bars=vals.map((v,i)=>`<rect x="${38+i*step}" y="${base-v/max*115}" width="${Math.max(3,step-3)}" height="${v/max*115}" rx="2" fill="#c7363e"/><text x="${38+i*step+step/2-1}" y="162" text-anchor="middle" fill="#748091" font-size="9">${(i+1)%5===0||i===0?i+1:''}</text>`).join('');
  if(type==='worm') {
    let total=0; const points=['35,145',...vals.map((v,i)=>{total+=v;return (38+(i+1)*step)+','+(145-total/Math.max(st.runs,1)*115);})].join(' ');
    return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Cumulative runs chart"><path d="M35 30v115h390" fill="none" stroke="#d6dbe2"/><polyline points="${points}" fill="none" stroke="#c7363e" stroke-width="3" stroke-linejoin="round"/></svg>`;
  }
  return `<svg class="chart-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Runs per over"><g>${grid}${bars}</g></svg>`;
}
export const sr=(r,b)=>b?(r*100/b).toFixed(1):'–';
export const economy=(r,b)=>b?rate(r,b):'–';
