import {test,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {loadApprovedSnapshot} from '../src/approved-season-one.ts';
import {readOrderedContractEvidence as read} from '../src/ordered-contract-evidence.ts';

// Actual local Worker/D1 schema. This is a hypothetical activated READ
// fixture, not a writer/authority test or a forward activation migration.
test('PC-F1 ordered evidence uses real schema, fails closed and pins same-revision drift',async()=>{
 const bindings=env as unknown as {DB:Database;TEST_MIGRATIONS:Parameters<typeof applyD1Migrations>[1]};
 const db=bindings.DB;
 await applyD1Migrations(db as Parameters<typeof applyD1Migrations>[0],bindings.TEST_MIGRATIONS);
 const gen=(await db.prepare('SELECT generation FROM world_state WHERE id=1').first<{generation:string}>())!.generation;
 const batch=crypto.randomUUID(),owner=crypto.randomUUID(),now=1800000000,h='a'.repeat(64),player=1;
 const run=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args).run();
 const current={kind:'current'} as const,next={kind:'next'} as const,sealed={kind:'sealed',tick:0} as const;
 await run("INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at) VALUES(?,?,0,'fixture','{}','[]',1,'fixture','committed',?,?,?)",batch,gen,now,now+3600,now);
 await run('INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,?,0,?,?)',player,batch,gen,JSON.stringify({id:player,age:22,retirement_age:40,career_status:'active'}),now);
 await run("INSERT INTO player_signed_contracts(player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,scheduled_end_tick,annual_salary_cc,minimum_cc,reference_cc,maximum_cc,policy_version,ai_demand_cc,signing_key) VALUES(?,?,'IT-1',?,0,1,56,125,40,100,200,'contract-draft-v1',125,'i52-baseline')",player,gen,now*1000);
 await run("INSERT INTO player_accounts(id,email_normalized,password_verifier,credential_version,email_verified_at,status,created_at,updated_at) VALUES(?,?,?,1,?,'active',?,?)",owner,owner+'@example.invalid','fixture',now,now,now);
 await run('INSERT INTO player_agent_mandates(player_id,world_generation,account_id,start_tick,acquired_at_ms,acquisition_key) VALUES(?,?,?,0,?,?)',player,gen,owner,now*1000,'i52-baseline-mandate');
 const snapshot=await loadApprovedSnapshot();
 await run('INSERT INTO seasons(season_number,generation,participants_hash,rules_hash,snapshot_json,created_at) VALUES(1,?,?,?,?,?)',gen,snapshot.participantsHash,snapshot.rulesHash,JSON.stringify(snapshot),now);
 await run("UPDATE world_state SET season_number=1,day=0,phase='preparing',revision=1 WHERE id=1");
 const epoch="INSERT INTO player_contract_clock_epochs VALUES(?,0,1,?,?,'contract-clock-v2')";
 await expect(read(db,player,next)).rejects.toThrow('ordered_contract_evidence_unavailable');
 await expect(run(epoch,gen,h,now*1000)).rejects.toThrow('contract clock HOLD');
 // Only in the disposable test DB. Keep all other guards, especially the
 // legacy contract/mandate and financial protections, untouched.
 for(const name of ['player_contract_clock_epochs_hold_insert','player_contract_clock_operations_hold_insert','player_contract_day_cutoffs_hold_insert','pc_clock_fact_completions_storage_hold_insert','pc_clock_fact_obligations_storage_hold_insert'])
  await db.prepare('DROP TRIGGER '+name).run();
 await run(epoch,gen,h,now*1000);
 const d0=await read(db,player,next);
 expect(d0.current?.clubKey).toBe('IT-1');
 expect(d0.point).toEqual({tick:0,order:0});
 expect(d0.mandate?.accountId).toBe(owner);
 expect(d0.accountEligibleNow).toBe(false);
 await db.batch(d0.guards);
 await expect(read(db,player,current)).rejects.toThrow('ordered_contract_evidence_unavailable');
 await expect(read(db,player,sealed)).rejects.toThrow('ordered_contract_evidence_unavailable');
 await run("UPDATE world_state SET day=1,phase='active',revision=2 WHERE id=1");
 await expect(db.batch(d0.guards)).rejects.toThrow();
 await expect(read(db,player,current)).rejects.toThrow('ordered_contract_evidence_unavailable');
 await run("INSERT INTO player_contract_day_cutoffs VALUES(?,0,0,2,?,'contract-clock-v2')",gen,now*1000);
 const before=await read(db,player,current);
 expect(before.latestOrder).toBe(0);
 expect(before.current?.clubKey).toBe('IT-1');
 expect(before.accountEligibleNow).toBe(true);
 await db.batch(before.guards);
 const op="INSERT INTO player_contract_clock_operations VALUES(?,?,?,?,0,2,?,'mutual_release','{}',?)";
 // Synthetic unrelated operation anchors; this reader does not authenticate
 // result_json or the writer's facts. No real release/finance is performed.
 await run(op,gen,1,'i52-op-1',h,now*1000,h);
 await expect(read(db,player,current)).rejects.toThrow('ordered_contract_evidence_unavailable');
 await expect(db.batch(before.guards)).rejects.toThrow();
 await db.batch([db.prepare('INSERT INTO pc_clock_fact_completions VALUES(?,1)').bind(gen),db.prepare('INSERT INTO pc_clock_fact_obligations VALUES(?,1)').bind(gen)]);
 const after=await read(db,player,current);
 expect(after.world.revision).toBe(before.world.revision);
 expect(after.latestOrder).toBe(1);
 expect((await read(db,player,sealed)).watermark).toBe(0);
 await expect(db.batch(before.guards)).rejects.toThrow();
 await db.batch(after.guards);
 await run("UPDATE player_accounts SET status='disabled' WHERE id=?",owner);
 await expect(db.batch(after.guards)).rejects.toThrow();
 const disabled=await read(db,player,current);
 expect(disabled.mandate?.accountId).toBe(owner);
 expect(disabled.accountEligibleNow).toBe(false);
 expect((await read(db,player,sealed)).mandate?.accountId).toBe(owner);
 expect((await db.prepare("SELECT COUNT(*) AS n FROM payroll_canonical_proofs").first<{n:number}>())?.n).toBe(0);
});
