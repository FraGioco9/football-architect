import {test,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {loadApprovedSnapshot} from '../src/approved-season-one.ts';
import {prepareOrderedRenewalReceipt as prepare,readOrderedRenewalReceipt as read,type RenewalReceiptV3} from '../src/ordered-renewal-receipt.ts';
import {prepareOrderedOperationPrefix as prefix} from '../src/ordered-operation-prefix.ts';
import {prepareOrderedPlayerHistory as history} from '../src/ordered-player-history.ts';
import {v3WriterReview} from './fixtures/v3-writer-review.ts';

test('disposable V3-only trigger review on actual 0069 D1 schema',async()=>{
 const bindings=env as unknown as {DB:Database;TEST_MIGRATIONS:Parameters<typeof applyD1Migrations>[1]};
 const db=bindings.DB;
 await applyD1Migrations(db as Parameters<typeof applyD1Migrations>[0],bindings.TEST_MIGRATIONS);
 const gen=(await db.prepare('SELECT generation FROM world_state WHERE id=1').first<{generation:string}>())!.generation;
 const batch=crypto.randomUUID(),agent=crypto.randomUUID(),now=1800000000,h='a'.repeat(64);
 const run=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args).run();
 const rows=async(sql:string,...args:unknown[])=>(await db.prepare(sql).bind(...args).all()).results;
 await run("INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at) VALUES(?,?,0,'fixture','{}','[]',1,'fixture','committed',?,?,?)",batch,gen,now,now+3600,now);
 await run('INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(1,?,?,0,?,?)',batch,gen,JSON.stringify({id:1,age:22,retirement_age:40,career_status:'active'}),now);
 await run("INSERT INTO player_signed_contracts(player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,scheduled_end_tick,annual_salary_cc,minimum_cc,reference_cc,maximum_cc,policy_version,ai_demand_cc,signing_key) VALUES(1,?,'IT-1',?,0,1,56,125,40,100,200,'contract-draft-v1',125,'review-v3-baseline')",gen,now*1000);
 await run("INSERT INTO player_accounts(id,email_normalized,password_verifier,credential_version,email_verified_at,status,created_at,updated_at) VALUES(?,?,?,1,?,'active',?,?)",agent,agent+'@example.invalid','fixture',now,now,now);
 await run("INSERT INTO player_agent_mandates(player_id,world_generation,account_id,start_tick,acquired_at_ms,acquisition_key) VALUES(1,?,?,0,?,'review-v3-mandate')",gen,agent,now*1000);
 const old=(await db.prepare('SELECT id FROM player_signed_contracts WHERE player_id=1').first<{id:number}>())!.id;
 const mandate=(await db.prepare('SELECT id FROM player_agent_mandates WHERE player_id=1').first<{id:number}>())!.id;
 const snapshot=await loadApprovedSnapshot();
 await run('INSERT INTO seasons(season_number,generation,participants_hash,rules_hash,snapshot_json,created_at) VALUES(1,?,?,?,?,?)',gen,snapshot.participantsHash,snapshot.rulesHash,JSON.stringify(snapshot),now);
 await run("UPDATE world_state SET season_number=1,day=0,phase='preparing',revision=1 WHERE id=1");
 await run("UPDATE world_state SET day=1,phase='active',revision=2 WHERE id=1");
 const receipt=(order:number,kind:'renewal'|'renewal_cancel',successor:number,renewalOrder=1):RenewalReceiptV3=>({
  schema:'contract-renewal-facts-v3',operationOrder:order,observedTick:0,worldRevision:2,recordedAtMs:now*1000+order,successorContractId:successor,
  request:{generation:gen,playerId:1,clubKey:'IT-1',operationKey:'v3-review-'+order,consentDigest:h,oldContractId:old,
   ...(kind==='renewal'?{kind,terms:{durationSeasons:2,annualSalaryCc:100,minimumCc:40,referenceCc:100,maximumCc:200,policyVersion:'contract-draft-v1',signedMandateId:mandate}}:{kind,renewalOrder,successorContractId:successor})}
 });
 const write=async(input:RenewalReceiptV3,mode='')=>{
  const e=await prepare(db,input),p=e.receipt,q=p.request;
  return {e,insert:db.prepare('INSERT '+mode+' INTO player_contract_clock_operations VALUES(?,?,?,?,?,?,?,?,?,?)').bind(gen,p.operationOrder,q.operationKey,e.requestHash,p.observedTick,p.worldRevision,p.recordedAtMs,q.kind,e.resultJson,e.resultDigest)};
 };
 const first=receipt(1,'renewal',old+1);
 const original=await rows('SELECT * FROM player_signed_contracts');
 const tables=['player_signed_contracts','player_agent_mandates','player_contract_clock_operations','pc_contract_term_events','pc_clock_fact_obligations','pc_clock_fact_completions','player_contract_clock_renewal_overrides','economic_transactions','world_state'];
 const facts=()=>Promise.all(tables.map(t=>rows('SELECT * FROM '+t+' ORDER BY 1')));
 const reject=async(action:()=>Promise<unknown>)=>{const before=await facts();await expect(action()).rejects.toThrow();expect(await facts()).toEqual(before)};
 const a=await write(first);
 await expect(db.batch([a.insert])).rejects.toThrow('contract clock HOLD');
 // Synthetic epoch/seal, not an actual opening-world certification.
 await db.batch(['player_contract_clock_epochs_hold_insert','player_contract_day_cutoffs_hold_insert'].map(n=>db.prepare('DROP TRIGGER '+n)));
 await run("INSERT INTO player_contract_clock_epochs VALUES(?,0,1,?,?,'contract-clock-v2')",gen,h,now*1000);
 await run("INSERT INTO player_contract_day_cutoffs VALUES(?,0,0,2,?,'contract-clock-v2')",gen,now*1000);
 const initial=await facts();
 await db.batch(v3WriterReview.map(s=>db.prepare(s)));
 expect(await facts()).toEqual(initial);
 // No receipt writer, no facts: reciprocal FK prevents commit.
 await reject(()=>db.batch([db.prepare('DROP TRIGGER review_v3_writer'),a.insert]));
 // Independent SQL admission binds current account and world.
 await run("UPDATE player_accounts SET status='disabled' WHERE id=?",agent);
 await reject(()=>db.batch([a.insert]));
 await run("UPDATE player_accounts SET status='active' WHERE id=?",agent);
 await db.batch([a.insert,...a.e.guards]);
 expect((await read(db,gen,1)).receipt).toEqual(first);
 for(const mode of ['','OR FAIL','OR IGNORE','OR REPLACE']){
  const duplicate=await write(first,mode);await reject(()=>db.batch([duplicate.insert]));
  const double=await write(receipt(2,'renewal',old+2),mode);await reject(()=>db.batch([double.insert]));
 }
 const scope={generation:gen,revision:2,seasonNumber:1,day:1,phase:'active' as const,watermark:1};
 const latest=await history(db,await prefix(db,scope),1);
 expect(latest.current?.end.tick).toBe(1);expect(latest.future?.id).toBe(old+1);await db.batch(latest.guards);
 const sealed=await history(db,await prefix(db,scope),1,{kind:'sealed',tick:0});
 expect(sealed.current?.end.tick).toBe(56);expect(sealed.future).toBeNull();
 const cancel=receipt(2,'renewal_cancel',old+1),c=await write(cancel);
 // Force failure after the actual term event has been written.
 await reject(()=>db.batch([db.prepare("CREATE TRIGGER review_v3_fail BEFORE INSERT ON pc_clock_fact_completions BEGIN SELECT RAISE(FAIL,'review failure'); END"),c.insert,...c.e.guards]));
 await db.batch([c.insert,...c.e.guards]);
 expect((await read(db,gen,2)).receipt).toEqual(cancel);
 await expect(db.batch(latest.guards)).rejects.toThrow();
 const after=await history(db,await prefix(db,{...scope,watermark:2}),1);
 expect(after.current?.end.tick).toBe(56);expect(after.future).toBeNull();
 const again=await history(db,await prefix(db,{...scope,watermark:2}),1,{kind:'sealed',tick:0});
 expect(again.current).toEqual(sealed.current);expect(again.future).toEqual(sealed.future);await db.batch(again.guards);
 const repeat=await write(receipt(3,'renewal_cancel',old+1));await reject(()=>db.batch([repeat.insert]));
 for(const sql of ['UPDATE player_signed_contracts SET annual_salary_cc=annual_salary_cc','DELETE FROM player_signed_contracts','UPDATE pc_contract_term_events SET effective_tick=effective_tick','DELETE FROM pc_contract_term_events','DELETE FROM pc_clock_fact_obligations','DELETE FROM pc_clock_fact_completions'])await reject(()=>run(sql));
 const next=await write(receipt(3,'renewal',old+2));await db.batch([next.insert,...next.e.guards]);
 const final=await history(db,await prefix(db,{...scope,watermark:3}),1);
 expect(final.future?.id).toBe(old+2);
 expect(await rows('SELECT * FROM player_signed_contracts WHERE id=?',old)).toEqual(original);
 expect(await rows('SELECT * FROM economic_transactions ORDER BY 1')).toEqual(initial[7]);
 expect(await rows('SELECT * FROM world_state ORDER BY 1')).toEqual(initial[8]);
 expect(await rows('PRAGMA foreign_key_check')).toEqual([]);
},90000);
