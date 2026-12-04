import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import type {Database,Statement,SqlResult} from '../src/database.ts';
import {prepareOrderedBaselineCapture as capture,verifyOrderedBaseline as verify} from '../src/ordered-epoch-baseline.ts';
const generation='00000000-0000-4000-8000-000000000001',hash='a'.repeat(64),runKey='b'.repeat(64);
const source={generation,revision:6500,seasonNumber:2};
function fixture(){
 const s=new DatabaseSync(':memory:');
 s.exec(`CREATE TABLE world_state(id INTEGER PRIMARY KEY CHECK(id=1),generation TEXT,revision INTEGER,season_number INTEGER,day INTEGER,phase TEXT);
 CREATE TABLE opening_world_runs(run_key TEXT,world_generation TEXT,batch_index INTEGER,request_hash TEXT,payload_json TEXT,PRIMARY KEY(run_key,batch_index));
 CREATE TABLE admin_operations(id TEXT PRIMARY KEY,generation TEXT,command TEXT,expected_revision INTEGER,resulting_revision INTEGER,request_hash TEXT,outcome_json TEXT);
 CREATE VIEW opening_world_staging AS SELECT * FROM opening_world_runs r WHERE batch_index=-1 AND NOT EXISTS(SELECT 1 FROM opening_world_runs p WHERE p.run_key=r.run_key AND p.batch_index=256);
 CREATE TABLE player_contract_clock_epochs(generation TEXT,first_tick INTEGER,baseline_revision INTEGER,baseline_digest TEXT,policy_version TEXT);
 CREATE TABLE player_contract_clock_operations(generation TEXT);
 CREATE TABLE player_contract_day_cutoffs(generation TEXT);
 CREATE TABLE player_contract_clock_renewal_overrides(generation TEXT);
 CREATE TABLE pc_contract_term_events(generation TEXT);
 CREATE TABLE generated_players(id INTEGER PRIMARY KEY,world_generation TEXT,entry_season INTEGER,batch_id TEXT,created_at INTEGER);
 CREATE TABLE player_signed_contracts(id INTEGER PRIMARY KEY,player_id INTEGER,world_generation TEXT,club_key TEXT,signed_at_ms INTEGER,start_tick INTEGER,duration_seasons INTEGER,scheduled_end_tick INTEGER,annual_salary_cc INTEGER,minimum_cc INTEGER,reference_cc INTEGER,maximum_cc INTEGER,policy_version TEXT,signed_mandate_id INTEGER,ai_demand_cc INTEGER,signing_key TEXT,closed_tick INTEGER,close_reason TEXT,clock_start_order INTEGER,clock_signed_order INTEGER,clock_end_event_order INTEGER);
 CREATE TABLE player_agent_mandates(id INTEGER PRIMARY KEY,player_id INTEGER,world_generation TEXT,account_id TEXT,start_tick INTEGER,end_tick INTEGER,acquired_at_ms INTEGER,acquisition_key TEXT,clock_start_order INTEGER,clock_end_event_order INTEGER);`);
 const run=(sql:string,...args:(string|number|null)[])=>s.prepare(sql).run(...args);
 run("INSERT INTO world_state VALUES(1,?,6500,2,0,'preparing')",generation);
 for(let i=-1;i<=256;i++)run('INSERT INTO opening_world_runs VALUES(?,?,?,?,?)',runKey,generation,i,hash,JSON.stringify({schema:'opening-publication-v1',runKey}));
 run("INSERT INTO admin_operations VALUES('publication',?,'publish-opening-world-v1',6400,6401,?,?)",generation,hash,JSON.stringify({openingRunKey:runKey}));
 const add=(id:number,entry=0)=>run("INSERT INTO generated_players VALUES(?,?,?,'batch',1000)",id,generation,entry);
 const term=(id:number,p:number,order=0)=>run("INSERT INTO player_signed_contracts VALUES(?,?,?,'IT-1',1000,0,2,112,125,40,100,200,'contract-draft-v1',NULL,125,?,NULL,NULL,0,?,NULL)",id,p,generation,'term-'+id,order);
 function statement(sql:string,args:unknown[]=[]):Statement{return {bind:(...next)=>statement(sql,next),first:async<T>()=>(s.prepare(sql).get(...args as never[])??null) as T|null,run:async<T>()=>({results:[] as T[],meta:{changes:Number(s.prepare(sql).run(...args as never[]).changes)}}),all:async<T>()=>({results:s.prepare(sql).all(...args as never[]) as T[],meta:{changes:0}})}}
 const db:Database={prepare:sql=>statement(sql),batch:async(sts)=>{s.exec('BEGIN');try{const out:SqlResult[]=[];for(const st of sts)out.push(await st.all());s.exec('COMMIT');return out}catch(e){s.exec('ROLLBACK');throw e}}};
 const install=(digest:string)=>{run("INSERT INTO player_contract_clock_epochs VALUES(?,56,6500,?,'contract-clock-v2')",generation,digest);run("UPDATE world_state SET phase='active',day=1,revision=6501");};
 return {s,db,run,add,term,install,close:()=>s.close()};
}
const scenario=(name:string,fn:(f:ReturnType<typeof fixture>)=>Promise<void>)=>test(name,async()=>{const f=fixture();try{await fn(f)}finally{f.close()}});
scenario('captures all opening identities and order-zero signed facts, including free agents',async f=>{
 for(let i=1;i<=205;i++)f.add(i);
 for(let i=1;i<=203;i++)f.term(i,i);
 f.run("INSERT INTO player_agent_mandates VALUES(1,1,?,'agent',0,NULL,1000,'mandate-1',0,NULL)",generation);
 f.run('UPDATE player_signed_contracts SET signed_mandate_id=1,ai_demand_cc=NULL WHERE id=1');
 const a=await capture(f.db,source,hash);await f.db.batch(a.guards);
 assert.equal(a.manifest.players.length,205);assert.equal(a.manifest.terms.count,203);assert.equal(a.manifest.mandates.count,1);
 assert.equal((await capture(f.db,source,hash)).digest,a.digest);
 f.add(206,3);await assert.rejects(f.db.batch(a.guards));f.run('DELETE FROM generated_players WHERE id=206');
 f.run('UPDATE player_signed_contracts SET annual_salary_cc=126,ai_demand_cc=126 WHERE id=2');await assert.rejects(f.db.batch(a.guards));
});
scenario('anchored legacy set remains stable under new ordered facts and entrant additions',async f=>{
 f.add(1);f.add(2);f.term(1,1);const a=await capture(f.db,source,hash);f.install(a.digest);
 f.add(3,2);f.term(2,3,1);f.run('UPDATE player_signed_contracts SET clock_end_event_order=1 WHERE id=1');
 const b=await verify(f.db,a.manifest);assert.equal(b.digest,a.digest);await f.db.batch(b.guards);
 await assert.rejects(capture(f.db,source,hash));
 await assert.rejects(verify(f.db,{...a.manifest,authorityDigest:'c'.repeat(64)}));
 f.term(3,3);await assert.rejects(verify(f.db,a.manifest));await assert.rejects(f.db.batch(b.guards));
 f.run('DELETE FROM player_signed_contracts WHERE id=3');await f.db.batch(b.guards);
 f.run('UPDATE generated_players SET entry_season=1 WHERE id=2');await assert.rejects(verify(f.db,a.manifest));await assert.rejects(f.db.batch(b.guards));
});
scenario('rejects unsafe cutover, missing publication, future legacy closure and bad mandate',async f=>{
 f.add(1);f.term(1,1);
 f.run("UPDATE world_state SET day=1,phase='active'");await assert.rejects(capture(f.db,source,hash));
 f.run("UPDATE world_state SET day=0,phase='preparing'");
 f.run('DELETE FROM opening_world_runs WHERE batch_index=7');await assert.rejects(capture(f.db,source,hash));
 f.run('INSERT INTO opening_world_runs VALUES(?,?,7,?,?)',runKey,generation,hash,'{}');
 f.run("UPDATE player_signed_contracts SET closed_tick=57,close_reason='release'");await assert.rejects(capture(f.db,source,hash));
 f.run('UPDATE player_signed_contracts SET closed_tick=NULL,close_reason=NULL,signed_mandate_id=99,ai_demand_cc=NULL');await assert.rejects(capture(f.db,source,hash));
 f.run('UPDATE player_signed_contracts SET signed_mandate_id=NULL,ai_demand_cc=125');
 f.run('INSERT INTO player_contract_clock_operations VALUES(?)',generation);await assert.rejects(capture(f.db,source,hash));
});
scenario('S0 cutover captures 6400 synthetic signatures without inventing post-epoch facts',async f=>{
 f.run("UPDATE world_state SET season_number=0,phase='unstarted',revision=6401");
 const s={generation,revision:6401,seasonNumber:0};
 f.s.exec('BEGIN');for(let i=1;i<=6400;i++){f.add(i);f.term(i,i)}f.s.exec('COMMIT');
 const a=await capture(f.db,s,hash);assert.equal(a.manifest.firstTick,0);assert.equal(a.manifest.players.length,6400);assert.equal(a.manifest.terms.count,6400);assert.equal(a.manifest.mandates.count,0);assert.equal(a.guards.length,133);await f.db.batch(a.guards);
 f.run("INSERT INTO player_contract_clock_epochs VALUES(?,0,6401,?,'contract-clock-v2')",generation,a.digest);
 f.run("UPDATE world_state SET season_number=1,day=1,phase='active',revision=6402");
 const b=await verify(f.db,a.manifest);assert.equal(b.digest,a.digest);assert.equal(b.guards.length,132);await f.db.batch(b.guards);
});
