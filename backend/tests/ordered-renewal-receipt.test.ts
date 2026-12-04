import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import type {Database,Statement,SqlResult} from '../src/database.ts';
import {prepareOrderedRenewalReceipt as prepare,readOrderedRenewalReceipt as read,type RenewalReceiptV3} from '../src/ordered-renewal-receipt.ts';
import {prepareOrderedOrdinaryLineageEvidence as normalize} from '../src/ordered-renewal-normalization.ts';
const generation='00000000-0000-4000-8000-000000000001';
const terms={durationSeasons:2,annualSalaryCc:100,minimumCc:40,referenceCc:100,maximumCc:200,policyVersion:'contract-draft-v1',signedMandateId:1};
const base={generation,playerId:1,clubKey:'IT-1',consentDigest:'a'.repeat(64),oldContractId:1};
const renewal=(order=1,successor=2):RenewalReceiptV3=>({schema:'contract-renewal-facts-v3',request:{...base,kind:'renewal',operationKey:'renew-'+order,terms:{...terms}},operationOrder:order,observedTick:7,worldRevision:8,recordedAtMs:1000+order,successorContractId:successor});
const cancel=(order=2,original=1,successor=2):RenewalReceiptV3=>({schema:'contract-renewal-facts-v3',request:{...base,kind:'renewal_cancel',operationKey:'cancel-'+order,renewalOrder:original,successorContractId:successor},operationOrder:order,observedTick:7,worldRevision:8,recordedAtMs:1000+order,successorContractId:successor});
function fixture(){
 // Deliberately reduced disposable parent schema: includes the future enum
 // and allows tampering to test the independent guards. Not activation DDL.
 const s=new DatabaseSync(':memory:');
 s.exec(`CREATE TABLE world_state(id INTEGER PRIMARY KEY CHECK(id=1),generation TEXT);
 CREATE TABLE player_contract_clock_operations(generation TEXT,operation_order INTEGER,operation_key TEXT,request_hash TEXT,observed_tick INTEGER,world_revision INTEGER,recorded_at_ms INTEGER,kind TEXT,result_json TEXT,result_digest TEXT,PRIMARY KEY(generation,operation_order));
 CREATE TABLE pc_clock_fact_completions(generation TEXT,operation_order INTEGER,PRIMARY KEY(generation,operation_order));
 CREATE TABLE pc_clock_fact_obligations(generation TEXT,operation_order INTEGER,PRIMARY KEY(generation,operation_order));
 CREATE TABLE pc_contract_term_events(generation TEXT,operation_order INTEGER,contract_id INTEGER,kind TEXT,effective_tick INTEGER,effective_order INTEGER,successor_contract_id INTEGER,retracts_renewal_order INTEGER,PRIMARY KEY(generation,operation_order,contract_id));
 CREATE TABLE player_signed_contracts(id INTEGER PRIMARY KEY,world_generation TEXT,player_id INTEGER,club_key TEXT,clock_signed_order INTEGER,clock_start_order INTEGER,clock_end_event_order INTEGER,signed_at_ms INTEGER,signing_key TEXT,start_tick INTEGER,duration_seasons INTEGER,scheduled_end_tick INTEGER,annual_salary_cc INTEGER,minimum_cc INTEGER,reference_cc INTEGER,maximum_cc INTEGER,policy_version TEXT,signed_mandate_id INTEGER,ai_demand_cc INTEGER,closed_tick INTEGER,close_reason TEXT);
 CREATE TABLE player_contract_clock_renewal_overrides(generation TEXT,event_order INTEGER,contract_id INTEGER);
 CREATE TABLE player_agent_mandates(world_generation TEXT,clock_start_order INTEGER,clock_end_event_order INTEGER);`);
 const ins=(sql:string,...args:(string|number|null)[])=>s.prepare(sql).run(...args);
 ins("INSERT INTO player_signed_contracts VALUES(1,?,1,'IT-1',0,0,NULL,1,'legacy',0,1,56,100,40,100,200,'contract-draft-v1',NULL,125,NULL,NULL)",generation);
 function statement(sql:string,args:unknown[]=[]):Statement{return {bind:(...next)=>statement(sql,next),first:async<T>()=>(s.prepare(sql).get(...args as never[])??null) as T|null,run:async<T>()=>({results:[] as T[],meta:{changes:Number(s.prepare(sql).run(...args as never[]).changes)}}),all:async<T>()=>({results:s.prepare(sql).all(...args as never[]) as T[],meta:{changes:0}})}}
 const db:Database={prepare:sql=>statement(sql),batch:async(sts)=>{s.exec('BEGIN');try{const out:SqlResult[]=[];for(const st of sts)out.push(await st.all());s.exec('COMMIT');return out}catch(e){s.exec('ROLLBACK');throw e}}};
 const install=async(p:RenewalReceiptV3,prepared?:Awaited<ReturnType<typeof prepare>>)=>{
  const proof=prepared??await prepare(db,p);
  const q=p.request,o=p.operationOrder,n=p.successorContractId,renew=q.kind==='renewal';
  ins('INSERT INTO player_contract_clock_operations VALUES(?,?,?,?,?,?,?,?,?,?)',generation,o,q.operationKey,proof.requestHash,p.observedTick,p.worldRevision,p.recordedAtMs,q.kind,proof.resultJson,proof.resultDigest);
  ins('INSERT INTO pc_clock_fact_completions VALUES(?,?)',generation,o);ins('INSERT INTO pc_clock_fact_obligations VALUES(?,?)',generation,o);
  ins('INSERT INTO pc_contract_term_events VALUES(?,?,?,?,?,?,?,?)',generation,o,q.oldContractId,q.kind,renew?p.observedTick+1:p.observedTick,renew?0:o,n,q.kind==='renewal_cancel'?q.renewalOrder:null);
  if(q.kind==='renewal')ins("INSERT INTO player_signed_contracts VALUES(?,?,1,'IT-1',?,0,NULL,?,?,?,2,112,100,40,100,200,'contract-draft-v1',1,NULL,NULL,NULL)",n,generation,o,p.recordedAtMs,'pc-clock:'+generation+':'+o+':term',p.observedTick+1);
  return proof;
 };
 return {db,s,ins,install,close:()=>s.close()};
}
const run=(name:string,fn:(f:ReturnType<typeof fixture>)=>Promise<void>)=>test(name,async()=>{const f=fixture();try{await fn(f)}finally{f.close()}});
run('renewal receipt binds full signed terms, exact rows and separate request/result digests',async f=>{const p=renewal(),a=await prepare(f.db,p);await assert.rejects(f.db.batch(a.guards));await f.install(p,a);await f.db.batch(a.guards);const b=await read(f.db,generation,1);assert.deepEqual(b.receipt,p);assert.equal(b.requestHash,a.requestHash);assert.equal(b.resultDigest,a.resultDigest);const c=await prepare(f.db,{...p,operationOrder:3,successorContractId:9});assert.equal(c.requestHash,a.requestHash);assert.notEqual(c.resultDigest,a.resultDigest);assert.notEqual((await prepare(f.db,{...p,request:{...p.request,consentDigest:'b'.repeat(64)}})).requestHash,a.requestHash)});
run('repeated renew/cancel receipts preserve exact original edge and historical replay',async f=>{await f.install(renewal());await f.install(cancel());await f.install(renewal(3,3));await f.install(cancel(4,3,3));for(let o=1;o<=4;o++)assert.equal((await read(f.db,generation,o)).receipt.operationOrder,o);assert.equal(f.s.prepare('SELECT COUNT(*) n FROM player_signed_contracts').get()!.n,3)});
run('invalid cancellation scope, late cancellation, wrong origin or forged digest rejected',async f=>{await assert.rejects(prepare(f.db,cancel()));await f.install(renewal());for(const p of [{...cancel(),observedTick:8},{...cancel(),request:{...cancel().request,clubKey:'IT-2'}},{...cancel(),request:{...cancel().request,playerId:2}},cancel(2,1,99),cancel(2,2,2)])await assert.rejects(prepare(f.db,p));f.ins('UPDATE player_contract_clock_operations SET result_digest=? WHERE operation_order=1','f'.repeat(64));await assert.rejects(prepare(f.db,cancel()))});
run('receipt guards reject missing completion, extra or altered event and mutated immutable signature',async f=>{const p=renewal(),a=await f.install(p);const fail=()=>assert.rejects(f.db.batch(a.guards));f.ins('DELETE FROM pc_clock_fact_completions');await fail();f.ins('INSERT INTO pc_clock_fact_completions VALUES(?,1)',generation);f.ins('DELETE FROM pc_clock_fact_obligations');await fail();f.ins('INSERT INTO pc_clock_fact_obligations VALUES(?,1)',generation);f.ins('UPDATE pc_contract_term_events SET effective_tick=9');await fail();f.ins('UPDATE pc_contract_term_events SET effective_tick=8');f.ins("INSERT INTO pc_contract_term_events VALUES(?,1,2,'release',7,1,NULL,NULL)",generation);await fail();f.ins('DELETE FROM pc_contract_term_events WHERE contract_id=2');f.ins('UPDATE player_signed_contracts SET annual_salary_cc=101 WHERE id=2');await fail();f.ins('UPDATE player_signed_contracts SET annual_salary_cc=100 WHERE id=2');await f.db.batch(a.guards)});
run('cancellation proof rejects stale origin and intervening event in same batch',async f=>{await f.install(renewal());const a=await f.install(cancel(3));await f.db.batch(a.guards);f.ins("INSERT INTO pc_contract_term_events VALUES(?,2,1,'release',7,2,NULL,NULL)",generation);await assert.rejects(f.db.batch(a.guards));f.ins('DELETE FROM pc_contract_term_events WHERE operation_order=2');f.ins('UPDATE player_signed_contracts SET clock_end_event_order=2 WHERE id=2');await assert.rejects(f.db.batch(a.guards));f.ins('UPDATE player_signed_contracts SET clock_end_event_order=NULL WHERE id=2');f.ins('INSERT INTO player_contract_clock_renewal_overrides VALUES(?,2,1)',generation);await assert.rejects(f.db.batch(a.guards));f.ins('DELETE FROM player_contract_clock_renewal_overrides');f.ins('UPDATE player_signed_contracts SET signed_mandate_id=2 WHERE id=2');await assert.rejects(f.db.batch(a.guards))});
run('unknown or legacy receipt schema and malformed request are never accepted as v3',async f=>{const p=renewal();for(const bad of [{...p,schema:'contract-facts-v2'},{...p,extra:true},{...p,request:{...p.request,consentDigest:null}},{...p,request:{...p.request,terms:{...terms,signedMandateId:null}}},{...p,request:{...p.request,terms:{...terms,durationSeasons:4}}}])await assert.rejects(prepare(f.db,bad));await f.install(p);f.ins('UPDATE player_contract_clock_operations SET result_json=? WHERE operation_order=1',JSON.stringify({...p,schema:'contract-facts-v2'}));await assert.rejects(read(f.db,generation,1))});
run('no duplicate legacy closure, override or mandate facts at v3 operation order',async f=>{const a=await f.install(renewal());for(const [sql,clear] of [["UPDATE player_signed_contracts SET clock_end_event_order=1 WHERE id=1","UPDATE player_signed_contracts SET clock_end_event_order=NULL WHERE id=1"],["INSERT INTO player_contract_clock_renewal_overrides VALUES('"+generation+"',1,1)","DELETE FROM player_contract_clock_renewal_overrides"],["INSERT INTO player_agent_mandates VALUES('"+generation+"',1,NULL)","DELETE FROM player_agent_mandates"]]){f.ins(sql);await assert.rejects(f.db.batch(a.guards));f.ins(clear)}await f.db.batch(a.guards)});

run('v3 normalization preserves exact original renewal and cancellation identities',async f=>{
 await f.install(renewal());await f.install(cancel());await f.install(renewal(3,3));await f.install(cancel(4,3,3));
 const proofs=await Promise.all([1,2,3,4].map(o=>normalize(f.db,generation,o)));
 for(const p of proofs){assert.equal(p.version,'v3');assert.equal(p.playerId,1);await f.db.batch(p.guards)}
 assert.deepEqual(proofs.map(p=>p.successorContractId),[2,null,3,null]);
 assert.deepEqual(proofs.map(p=>p.event),[
  {kind:'renewal',oldId:1,newId:2,order:1,tick:7},
  {kind:'cancel_renewal',oldId:1,newId:2,renewalOrder:1,order:2,tick:7},
  {kind:'renewal',oldId:1,newId:3,order:3,tick:7},
  {kind:'cancel_renewal',oldId:1,newId:3,renewalOrder:3,order:4,tick:7}
 ]);
 f.ins('UPDATE pc_contract_term_events SET effective_tick=9 WHERE operation_order=3');
 await assert.rejects(f.db.batch(proofs[2].guards));await assert.rejects(normalize(f.db,generation,3));
 await assert.rejects(normalize(f.db,generation,5));
});
