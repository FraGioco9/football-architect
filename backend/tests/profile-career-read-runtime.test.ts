import assert from 'node:assert/strict';
import {test} from 'vitest';
import type {Database} from '../src/database.ts';
import {readProfileCareer} from '../src/profile-career-read.ts';

const player=JSON.stringify({first_name:'Test',last_name:'Player',primary_position:'ST',nationality:'IT',age:23,career_status:'active',development_aptitude:99});
const current={id:4,player_id:42,start_tick:0,end_tick:null,payload_json:player,portrait_approved:1,contract_id:7,club_key:'IT-1',contract_start:0,contract_end:112,salary_arc:240};
const former={...current,id:3,player_id:43,portrait_approved:0,end_tick:10,contract_id:null,club_key:null,contract_start:null,contract_end:null,salary_arc:null};
function fixture(rows:Record<string,unknown>[],changed=false){
 let reads=0;
 return {prepare(sql:string){
  const stmt=(args:unknown[])=>({
   bind(...next:unknown[]){return stmt(next)},
   async first(){
    if(sql.startsWith('SELECT schema_version'))return {schema_version:1,generation:'550e8400-e29b-41d4-a716-446655440000',revision:changed?reads++:0,season_number:1,day:28,phase:'active'};
    if(sql.includes('sqlite_schema'))return null;
    throw Error('Unexpected read '+sql);
   },
   async all(){
    assert.match(sql,/WHERE m.account_id=\?/);
    assert.match(sql,/w.generation=m.world_generation/);
    assert.match(sql,/portrait.status='approved'/);
    assert.match(sql,/portrait.schema_version='player-portraits-v5'/);
    assert.match(sql,/portrait.prompt_version='player-portrait-v4.2'/);
    assert.match(sql,/portrait.asset_key=\('assets\/players\/portraits\/'/);
    assert.match(sql,/c ON m.start_tick<=\? AND \(m.end_tick IS NULL OR m.end_tick>\?\)/);
    assert.deepEqual(args,[27,27,27,'account-a',27]);
    assert.doesNotMatch(sql,/email_normalized|password_verifier|player_club_affiliations/);
    return {results:rows};
   }
  });return stmt([]);
 },async batch(){throw Error('read only')}} as unknown as Database;
}
test('private career exposes current portfolio and own historical intervals only',async()=>{
 const data=await readProfileCareer(fixture([current,former]),'account-a');
 assert.equal(data.arcDenomination,'arc-denomination-v2');
 assert.deepEqual(data.jobs,{status:'unavailable'});
 assert.equal(data.players.count,1);
 assert.deepEqual(data.players.items[0],{playerId:42,displayName:'Test Player',portraitApproved:true,position:'ST',age:23,status:'under_contract',contract:{clubKey:'IT-1',salaryPerSeasonArc:240000,expiresSeason:2,endTick:112}});
 assert.equal(data.history.mandates.length,2);
 assert.deepEqual(data.history.mandates.map(m=>m.portraitApproved),[true,false]);
 assert.doesNotMatch(JSON.stringify(data),/development_aptitude|account-a|payload_json|salary_arc/);
});
test('confirmed empty portfolio, free agent, pending and retired are distinct',async()=>{
 const empty=await readProfileCareer(fixture([]),'account-a');
 assert.equal(empty.players.count,0);assert.equal(empty.arcDenomination,'arc-denomination-v2');
 const data=await readProfileCareer(fixture([{...current,contract_id:null},{...current,id:5,player_id:44,contract_start:40},{...current,id:6,player_id:45,payload_json:JSON.stringify({...JSON.parse(player),career_status:'retired'})}]),'account-a');
 assert.equal(data.players.count,2);
 assert.equal(data.players.items[0].status,'free_agent');
 assert.equal(data.players.items[1].status,'signed_pending');
 assert.equal(data.history.mandates.length,3);
});
test('salary conversion uses the original exact integer once',async()=>{
 const result=await readProfileCareer(fixture([{...current,salary_arc:101}]),'account-a');
 assert.equal(result.players.items[0].contract?.salaryPerSeasonArc,101000);
});
test('stale world and duplicate active mandates fail closed',async()=>{
 await assert.rejects(readProfileCareer(fixture([current],true),'account-a'),{status:409,code:'stale_world'});
 await assert.rejects(readProfileCareer(fixture([current,{...current,id:8}]),'account-a'),{status:503,code:'profile_career_unavailable'});
});
