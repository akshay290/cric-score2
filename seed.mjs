import { startMatch, appendBall, bowlingOptions } from './public/engine.js';
export function seedState() {
  const players = [], teams = [];
  const specs = [
    ['mumbai','Mumbai Strikers','MS','#e24b40','Mumbai',['Arjun Mehta','Rohan Patil','Dev Shah','Kabir Desai','Aditya Rao','Neil Joshi','Vikram Kale','Ayaan Sethi','Rahul Naik','Ishaan Mehra','Samar Kulkarni']],
    ['pune','Pune Panthers','PP','#6955bc','Pune',['Ved Kulkarni','Siddharth Pawar','Aarav Bhosale','Yash Jadhav','Manav Shinde','Anish More','Pranav Khatri','Jay Gokhale','Ritesh Jagtap','Om Joshi','Nikhil Patil']],
    ['delhi','Delhi Dynamos','DD','#2374ba','Delhi',['Ibrahim Khan','Rahul Verma','Kabir Kapoor','Aman Singh','Rishabh Jain','Naveen Rao','Kunal Das','Armaan Gill','Deepak Yadav','Akash Saini','Mohit Bhatia']],
    ['bengaluru','Bengaluru Blazers','BB','#e28929','Bengaluru',['Vihaan Rao','Prakash Shetty','Advaith Iyer','Santhosh Naik','Harish Gowda','Karthik Rao','Ravi Menon','Nitin Hegde','Praveen Bhat','Arun Reddy','Manu Pai']],
    ['hyderabad','Hyderabad Hawks','HH','#168a77','Hyderabad',['Faiz Ahmed','Ravi Teja','Sai Krishna','Akhil Reddy','Kiran Rao','Vijay Kumar','Sameer Ali','Naveed Khan','Arjun Raju','Adil Hussain','Rahul Varma']],
    ['chennai','Chennai Chargers','CC','#b59622','Chennai',['Vijay Anand','Suresh Kumar','Ajay Iyer','Karthik Raj','Prithvi Kumar','Manoj Prasad','Naveen Raj','Sanjay V','Hari Raman','Arvind S','Ashwin K']]
  ];
  for (const [id,name,short,color,city,names] of specs) {
    const ids = names.map((n,i) => id + '-p' + (i+1));
    names.forEach((n,i) => players.push({ id: ids[i], name:n, city, role: i < 3 ? 'Batter' : i < 6 ? 'All-rounder' : i === 6 ? 'Wicketkeeper' : 'Bowler', number:i+1, teamId:id }));
    teams.push({ id, name, short, color, city, playerIds:ids });
  }
  const now = Date.now(), day = 86400000;
  const make = (id,a,b,overs,venue,date,tournamentId,number,status='upcoming') => {
    const lineups = {[a]:teams.find(t=>t.id===a).playerIds.slice(),[b]:teams.find(t=>t.id===b).playerIds.slice()};
    return { id, teamAId:a, teamBId:b, overs, venue, date:new Date(now + date * day).toISOString(),
      tournamentId, number, status, tossWinnerId:a, tossDecision:'bat', innings:[], revision:0,
      lineups, bowlingOptions:bowlingOptions(lineups,players) };
  };
  function fill(m, count, total, wicketAt, salt) {
    const values = Array.from({length:count},(_,i) => wicketAt.includes(i) ? 0 : [0,1,4,1,0,2,1,0,4,1,1,6,0,1,2,4,0,1,3][(i * 7 + salt) % 19]);
    let diff = total - values.reduce((a,b)=>a+b,0), cursor = 0;
    while (diff && cursor < 50000) {
      const i = (cursor * 37 + salt * 13) % count; cursor++;
      if (wicketAt.includes(i)) continue;
      const v = values[i], next = diff > 0 ? (v === 4 ? 6 : v === 6 ? 6 : v+1) : (v === 6 ? 4 : Math.max(0,v-1));
      if (Math.abs(next-v) > Math.abs(diff) || next === v) continue;
      values[i] = next; diff -= next-v;
    }
    if (diff) throw new Error('Unable to create sample innings');
    values.forEach((runs,i) => appendBall(m,{ runs, ...(wicketAt.includes(i) ? {wicket:'Caught'} : {}), ...(runs >= 4 ? {direction:(i * 47 + salt * 23) % 360} : {}) },teams));
  }
  const featured = make('featured','pune','mumbai',20,'Wankhede Community Ground',-0.2,'premier',8);
  featured.tossWinnerId='pune'; featured.featured=true;
  startMatch(featured);
  fill(featured,120,167,[12,30,48,64,83,101,112],3);
  fill(featured,94,128,[18,51,78],7);
  const live2 = make('live-delhi','delhi','bengaluru',12,'Central Sports Ground',-0.05,'city-cup',4);
  startMatch(live2); fill(live2,43,61,[16,36],4);
  const completed = make('result-hyderabad','hyderabad','chennai',10,'Deccan Cricket Oval',-1,'deccan-cup',2);
  startMatch(completed); fill(completed,60,92,[14,32,49],5); fill(completed,60,84,[10,21,36,51],6);
  const premierResult = make('result-premier','delhi','bengaluru',20,'Azad Cricket Ground',-2,'premier',7);
  startMatch(premierResult); fill(premierResult,120,151,[17,34,53,72,91,111],8); fill(premierResult,120,144,[15,37,58,79,100],9);
  const matches = [featured,live2,completed,premierResult,
    make('upcoming-delhi','mumbai','delhi',20,'Azad Cricket Ground',1,'premier',9),
    make('upcoming-pune','pune','bengaluru',20,'Pune Sports Park',2,'premier',10),
    make('upcoming-hyd','hyderabad','chennai',10,'Deccan Cricket Oval',3,'deccan-cup',3)];
  const tournaments = [
    {id:'premier',name:'Mumbai Premier League',short:'MPL',city:'Mumbai',venue:'Wankhede Community Ground',overs:20,teamIds:['pune','mumbai','delhi','bengaluru'],date:new Date(now-7*day).toISOString(),color:'#c23d36'},
    {id:'city-cup',name:'City Cricket Cup',short:'CCC',city:'Delhi',venue:'Central Sports Ground',overs:12,teamIds:['delhi','bengaluru'],date:new Date(now-3*day).toISOString(),color:'#305eac'},
    {id:'deccan-cup',name:'Deccan T10 Cup',short:'DTC',city:'Hyderabad',venue:'Deccan Cricket Oval',overs:10,teamIds:['hyderabad','chennai'],date:new Date(now-5*day).toISOString(),color:'#168a77'}
  ];
  return { version:1, players, teams, matches, tournaments,
    listings:[
      {id:'g1',type:'Grounds',name:'Wankhede Community Ground',city:'Mumbai',description:'Floodlit turf ground with changing rooms.'},
      {id:'g2',type:'Grounds',name:'Central Sports Ground',city:'Delhi',description:'Community cricket ground with practice nets.'},
      {id:'g3',type:'Grounds',name:'Deccan Cricket Oval',city:'Hyderabad',description:'Outdoor turf wickets and seating.'},
      {id:'o1',type:'Officials',name:'Rakesh Nair',city:'Mumbai',description:'Cricket umpire'},
      {id:'o2',type:'Officials',name:'Farhan Siddiqui',city:'Delhi',description:'Scorer and match official'},
      {id:'a1',type:'Academies',name:'West Coast Cricket Academy',city:'Mumbai',description:'Youth and adult cricket coaching.'}
    ],
    profiles:[], posts:[
      {id:'post1',author:'Mumbai Strikers',text:'A great evening for cricket at the community ground. Thanks to everyone who came out to support the team!',date:new Date(now-3*3600000).toISOString(),likes:[]},
      {id:'post2',author:'Pune Panthers',text:'Back at the nets this weekend. Looking forward to the next league fixture.',date:new Date(now-8*3600000).toISOString(),likes:[]}
    ], orders:[], cart:[], follows:[] };
}
