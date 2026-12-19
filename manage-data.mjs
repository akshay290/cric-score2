import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
const root=fileURLToPath(new URL('.',import.meta.url));
const path=join(resolve(process.env.CRICKET_DATA_DIR||join(root,'data')),'cricket.sqlite');
const [command='list',kind,...ids]=process.argv.slice(2);
const kinds={team:'teams',teams:'teams',player:'players',players:'players',tournament:'tournaments',tournaments:'tournaments',match:'matches',matches:'matches',listing:'listings',listings:'listings',ground:'listings',grounds:'listings'};
const usage='Usage: node manage-data.mjs list [teams|players|tournaments|matches|listings]\n       node manage-data.mjs archive|restore|delete team|player|tournament|match|listing ID [ID ...]';
function main() {
  if(!['list','archive','restore','delete'].includes(command)||kind&&!kinds[kind]||command!=='list'&&(!kind||!ids.length)) throw new Error(usage);
  if(!existsSync(path)) throw new Error('Workspace data was not found. Start the scorer once first.');
  const db=new DatabaseSync(path,{readOnly:command==='list'});
  let transaction=false;
  try {
    if(command!=='list'){db.exec('BEGIN IMMEDIATE');transaction=true;}
    const row=db.prepare('SELECT body, revision FROM app_state WHERE id=1').get();
    if(!row)throw new Error('Workspace data was not found.');
    const state=JSON.parse(row.body);
    if(command==='list') {
      for(const collection of kind?[kinds[kind]]:['teams','players','tournaments','matches','listings']) {
        console.log('\n'+collection.toUpperCase());
        for(const item of state[collection]) console.log([item.id,item.name||item.venue||item.id,item.archivedAt?'Archived':'Active'].join('\t'));
      }
      return;
    }
    const collection=kinds[kind];
    const records=[...new Set(ids)].map(id=>{
      const item=state[collection].find(x=>x.id===id);
      if(!item)throw new Error('Record not found: '+id);
      return item;
    });
    if(command==='delete') {
      const targetIds=new Set(records.map(r=>r.id));
      state[collection]=state[collection].filter(x=>!targetIds.has(x.id));
      if(collection==='teams') {
        for(const p of state.players) if(targetIds.has(p.teamId)) p.teamId=state.teams.find(t=>t.playerIds.includes(p.id))?.id||null;
        for(const t of state.tournaments) t.teamIds=(t.teamIds||[]).filter(id=>!targetIds.has(id));
      } else if(collection==='players') {
        for(const t of state.teams) t.playerIds=(t.playerIds||[]).filter(id=>!targetIds.has(id));
        for(const pr of state.profiles) if(targetIds.has(pr.playerId)) pr.playerId=null;
      } else if(collection==='tournaments') {
        for(const m of state.matches) if(targetIds.has(m.tournamentId)) m.tournamentId=null;
      }
      state.follows=state.follows.filter(f=>!targetIds.has(f.target));
    } else {
      for(const item of records) {
        if(command==='archive')item.archivedAt=item.archivedAt||new Date().toISOString();
        else delete item.archivedAt;
      }
    }
    db.prepare('UPDATE app_state SET body=?, revision=? WHERE id=1').run(JSON.stringify(state),row.revision+1);
    db.exec('COMMIT');transaction=false;
    for(const item of records) console.log((command==='archive'?'Archived: ':command==='delete'?'Deleted: ':'Restored: ')+(item.name||item.id));
  } finally {
    if(transaction)db.exec('ROLLBACK');
    db.close();
  }
}
try{main();}catch(error){console.error(error.message);process.exitCode=1;}
