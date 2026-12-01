import assert from 'node:assert/strict';
import {test} from 'vitest';
import type {Database} from '../src/database.ts';
import {readPublicPlayerContractHistory} from '../src/public-player-contract-read.ts';
const generation='550e8400-e29b-41d4-a716-446655440000';
const events=[{id:2,club_key:'IT-2',duration_seasons:3,signed_at_ms:1700000001000,start_tick:505,scheduled_end_tick:672},{id:1,club_key:'IT-1',duration_seasons:1,signed_at_ms:1700000000000,start_tick:0,scheduled_end_tick:56}];
function fixture(rows:Record<string,unknown>[]=events,exists=true,changed=false){
 let reads=0;
 const db={prepare(sql:string){
  const stmt=(args:unknown[])=>({
   bind(...next:unknown[]){return stmt(next)},
   async first(){
    if(sql.startsWith('SELECT schema_version'))return {schema_version:1,generation,revision:changed?reads++:0,season_number:1,day:28,phase:'active'};
    if(sql.includes('sqlite_schema'))return null;
    if(sql==='SELECT id FROM generated_players WHERE id=?'){assert.deepEqual(args,[42]);return exists?{id:42}:null;}
    throw Error('Unexpected SQL: '+sql);
   },
   async all(){
    assert.match(sql,/FROM player_signed_contracts c WHERE c.player_id=\?/);
    assert.match(sql,/ORDER BY c.signed_at_ms DESC,c.id DESC/);
    assert.match(sql,/c.start_tick,c.scheduled_end_tick/);
    assert.doesNotMatch(sql,/annual_salary|account_id|mandate_id|closed_tick IS NULL|player_club_affiliations/);
    assert.deepEqual(args,[42]);return {results:rows};
   }
  });return stmt([]);
 },async batch(){throw Error('read only')}} as unknown as Database;
 return db;
}
test('history returns genuine signed events including closed contracts, without private data',async()=>{
 assert.deepEqual(await readPublicPlayerContractHistory(fixture(),42),{schemaVersion:1,playerId:42,status:'available',
 contracts:events.map((x,i)=>({id:x.id,clubKey:x.club_key,startSeason:i===0?10:1,expirySeason:i===0?12:1,durationSeasons:x.duration_seasons,signedAt:new Date(x.signed_at_ms).toISOString()}))});
});
test('history distinguishes verified empty, missing identity and stale world',async()=>{
 assert.deepEqual(await readPublicPlayerContractHistory(fixture([]),42),{schemaVersion:1,playerId:42,status:'empty',contracts:[]});
 await assert.rejects(readPublicPlayerContractHistory(fixture([],false),42),{status:404,code:'player_not_found'});
 await assert.rejects(readPublicPlayerContractHistory(fixture(events,true,true),42),{status:409,code:'stale_world'});
});
test('history rejects invalid dates, duplicate IDs, invalid duration and invalid player ID',async()=>{
 for(const rows of [[{...events[0],signed_at_ms:0}],[events[0],events[0]],[{...events[0],duration_seasons:4}],[{...events[0],club_key:'XX-1'}],[{...events[0],start_tick:-1}],[{...events[0],scheduled_end_tick:504}],[{...events[0],scheduled_end_tick:728}]])
  await assert.rejects(readPublicPlayerContractHistory(fixture(rows),42),{status:503,code:'player_contract_unavailable'});
 await assert.rejects(readPublicPlayerContractHistory(fixture(),0),{status:422,code:'invalid_public_request'});
});
