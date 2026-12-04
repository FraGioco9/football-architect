import {test,expect} from 'vitest';
import {setupDailyProgressionFixture} from './fixtures/daily-progression.ts';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database,Statement} from '../src/database.ts';
import {readWorld} from '../src/world-repository.ts';
import {readPublicPlayer,readPublicPlayers} from '../src/public-players-read.ts';
import {readPublicClubRoster,readPublicClubRosterContracts} from '../src/public-club-roster-read.ts';
import {marketValueIndexVersion} from '../src/player-market-value-index.ts';
import {createPrivateProgressionContext} from '../src/domain/progression/private-progression-context.ts';
import {initializePrivateProgression} from '../src/domain/progression/private-progression-repository.ts';
import {readDailyAdmissionPage} from '../src/domain/progression/daily-event-admission.ts';
import {prepareDestinationTrainingInput,reconcileClubTrainingConfiguration} from '../src/domain/progression/training-configuration-repository.ts';
import {inspectOrderedIsolatedDestinationMember,commitOrderedIsolatedDestinationMember,appendOrderedIsolatedDestinationPage,verifyOrderedIsolatedDestinationPage,prepareIsolatedDestinationUnit,appendIsolatedDestinationMember,appendIsolatedDestinationPage,commitIsolatedDestinationMember,inspectIsolatedDestinationMember,readAttributeProgressionHistory} from '../src/domain/progression/natural-event-repository.ts';
import {prepareOrderedIsolatedDailyReconciliation,reconcileOrderedIsolatedDailyPage,prepareOrderedIsolatedDailyCompletion,prepareOrderedIsolatedDailyCompletionBarrier,prepareOrderedIsolatedDailyProcessing,prepareOrderedIsolatedDailyManifestOpen,prepareOrderedIsolatedDailyManifestSeal,openIsolatedDailyManifest,sealIsolatedDailyManifest,beginIsolatedDailyProcessing,beginIsolatedDailyReconciliation,reconcileIsolatedDailyPage,completeIsolatedDailyEvent,isolatedDailyCompletionGuard} from '../src/domain/progression/daily-event-manifest-repository.ts';
test('native destination-day admission, durable freeze and isolated atomic processing',async()=>{
 const bindings=env as any,db=bindings.DB as Database;
 await applyD1Migrations(db,bindings.TEST_MIGRATIONS);
 const {world,club,inactive,payload,core,context,rules,training}=await setupDailyProgressionFixture(db);
 // F5: compare actual persisted economic terms, not just public display values.
 const economics=async()=>Promise.all(['player_signed_contracts','player_agent_mandates','economic_transactions','payroll_claims'].map(async table=>(await db.prepare('SELECT * FROM '+table+' ORDER BY 1').all()).results));
 const economicBefore=await economics();
 const a=await readDailyAdmissionPage(db,world,context,0,2);
 expect(a.boundary.target.day).toBe(8);expect(a.total).toBe(4);expect(a.hasMore).toBe(true);
 expect(a.members.map(m=>[m.playerId,m.trainingClub,m.initialization])).toEqual([[1,club,'present'],[2,null,'required']]);
 const b=await readDailyAdmissionPage(db,world,context,a.nextPlayerId,2);
 expect(b.scopeHash).toBe(a.scopeHash);expect(b.hasMore).toBe(false);expect(b.members.map(m=>[m.playerId,m.clubKey,m.trainingClub])).toEqual([[3,inactive,null],[6,null,null]]);
 expect(JSON.stringify([a,b])).not.toMatch(/development_aptitude|key_check|threshold|retirement_age|payload_json/);
 expect(await readWorld(db)).toEqual(world);
 expect(await db.prepare('SELECT attributes_json FROM player_progression_baselines WHERE player_id=1').first<{attributes_json:string}>()).toEqual({attributes_json:JSON.stringify(payload.attributes)});
 const cutoff=await prepareDestinationTrainingInput(db,club,1,world);
 expect(cutoff.member.contractId).toBe(a.members[0].contractId);
 expect(cutoff.configuration.assignments.map(x=>x.playerId)).toEqual([1]);
 await expect(prepareDestinationTrainingInput(db,club,6,world)).rejects.toThrow(/destination training roster/);
 await expect(prepareDestinationTrainingInput(db,inactive,3,world)).rejects.toThrow();
 const plan=await prepareIsolatedDestinationUnit(db,1,world,context,rules,training);
 expect(plan.trainingCandidateHash).toBe(cutoff.candidateHash);
 expect(plan).toEqual(await prepareIsolatedDestinationUnit(db,1,world,context,rules,training));
 expect(plan.changeCount).toBeGreaterThan(0);
 await expect(prepareIsolatedDestinationUnit(db,2,world,context,rules,training)).rejects.toThrow(/not initialized/);
 await expect(prepareIsolatedDestinationUnit(db,4,world,context,rules,training)).rejects.toThrow(/not initialized/);
 await expect(prepareIsolatedDestinationUnit(db,5,world,context,rules,training)).rejects.toThrow(/not initialized/);
 expect(await db.prepare('SELECT COUNT(*) n FROM club_training_revisions').first()).toEqual({n:0});
 expect(await db.prepare('SELECT COUNT(*) n FROM club_training_frozen_sessions').first()).toEqual({n:0});
 expect(await db.prepare('SELECT COUNT(*) n FROM player_progression_event_receipts').first()).toEqual({n:0});
 for(const playerId of [2,3,6])await initializePrivateProgression(db,playerId,world,context,1800000000000);
 const opened=await openIsolatedDailyManifest(db,world,context);
 const id=opened.eventId;
 expect(opened.expectedCount).toBe(4);
 expect(await openIsolatedDailyManifest(db,world,context)).toEqual(opened);
 await expect(db.prepare('UPDATE progression_generation_pins SET key_check=?').bind('a'.repeat(64)).run()).rejects.toThrow();
 await expect(appendIsolatedDestinationMember(db,2,world,context,rules,training)).rejects.toThrow();
 const first=await appendIsolatedDestinationMember(db,1,world,context,rules,training);
 expect(first).toEqual(plan);
 expect(await appendIsolatedDestinationMember(db,1,world,context,rules,training)).toEqual(first);
 await expect(sealIsolatedDailyManifest(db,world,context,rules,training)).rejects.toThrow(/incomplete/);
 await expect(appendIsolatedDestinationPage(db,world,context,rules,training,2,2)).rejects.toThrow();
 expect(await appendIsolatedDestinationPage(db,world,context,rules,training,0,2)).toEqual({count:2,nextPlayerId:2,hasMore:true});
 expect(await appendIsolatedDestinationPage(db,world,context,rules,training,0,2)).toEqual({count:2,nextPlayerId:2,hasMore:true});
 expect(await appendIsolatedDestinationPage(db,world,context,rules,training,2,2)).toEqual({count:2,nextPlayerId:6,hasMore:false});
 const before=await db.prepare('SELECT residual_units FROM player_attribute_xp_state WHERE player_id=1 AND attribute_id=?').bind('speed').first<{residual_units:number}>();
 await db.prepare("UPDATE player_attribute_xp_state SET residual_units=CASE WHEN residual_units=0 THEN 1 ELSE 0 END WHERE player_id=1 AND attribute_id='speed'").run();
 await expect(sealIsolatedDailyManifest(db,world,context,rules,training)).rejects.toThrow();
 await db.prepare("UPDATE player_attribute_xp_state SET residual_units=? WHERE player_id=1 AND attribute_id='speed'").bind(before!.residual_units).run();
 await expect(reconcileClubTrainingConfiguration(db,club)).rejects.toThrow();
 const sealed=await sealIsolatedDailyManifest(db,world,context,rules,training);
 expect(sealed.count).toBe(4);
 expect(await sealIsolatedDailyManifest(db,world,context,rules,training)).toEqual(sealed);
 await expect(db.prepare("UPDATE progression_daily_events SET phase='Completed' WHERE event_id=?").bind(id).run()).rejects.toThrow();
 await expect(db.prepare('UPDATE world_state SET generation=? WHERE id=1').bind(crypto.randomUUID()).run()).rejects.toThrow();
 expect(await readWorld(db)).toEqual(world);
 expect(await db.prepare('SELECT COUNT(*) n FROM player_progression_event_receipts').first()).toEqual({n:0});
 await expect(commitIsolatedDestinationMember(db,1,world,context,rules,training)).rejects.toThrow(/not processing/);
 // A later config revision belongs to the next unfrozen day, not Day 8.
 const saved=await reconcileClubTrainingConfiguration(db,club);
 expect(saved.configuration.revision).toBe(0);
 expect(await beginIsolatedDailyProcessing(db,world,context,rules,training)).toEqual(sealed);
 await expect(db.prepare('UPDATE world_state SET day=8,revision=revision+1 WHERE id=1').run()).rejects.toThrow();
 // Inject failure ONLY in the actual mutation batch, never in admission reads.
 const receiptWrites=new WeakSet<Statement>();
 let injected=0;
 const failing:Database={prepare(sql){
  const stmt=db.prepare(sql);
  if(!sql.includes('INSERT INTO player_progression_event_receipts'))return stmt;
  return {bind(...values){const bound=stmt.bind(...values);receiptWrites.add(bound);return bound;},first:stmt.first.bind(stmt),all:stmt.all.bind(stmt),run:stmt.run.bind(stmt)};
 },batch(statements){
  if(!statements.some(s=>receiptWrites.has(s)))return db.batch(statements);
  injected++;
  return db.batch([...statements,db.prepare('INSERT INTO world_state(id,generation) VALUES(2,?)').bind(world.generation)]);
 }};
 const beforePayload=await db.prepare('SELECT payload_json FROM generated_players WHERE id=1').first();
 const beforeXp=await db.prepare('SELECT * FROM player_attribute_xp_state WHERE player_id=1 ORDER BY attribute_id').all();
 const beforeIndex=await db.prepare('SELECT * FROM player_market_values WHERE player_id=1').first();
 await expect(commitIsolatedDestinationMember(failing,1,world,context,rules,training)).rejects.toThrow();
 expect(injected).toBe(1);
 expect(await db.prepare('SELECT payload_json FROM generated_players WHERE id=1').first()).toEqual(beforePayload);
 expect((await db.prepare('SELECT * FROM player_attribute_xp_state WHERE player_id=1 ORDER BY attribute_id').all()).results).toEqual(beforeXp.results);
 expect(await db.prepare('SELECT * FROM player_market_values WHERE player_id=1').first()).toEqual(beforeIndex);
 expect(await db.prepare('SELECT COUNT(*) n FROM player_attribute_progression_history').first()).toEqual({n:0});
 expect(await db.prepare('SELECT COUNT(*) n FROM player_progression_event_receipts').first()).toEqual({n:0});
 await expect(beginIsolatedDailyReconciliation(db,world,context)).rejects.toThrow();
 expect(await inspectIsolatedDestinationMember(db,1,world,context)).toEqual({playerId:1,status:'missing'});
 const committed=await commitIsolatedDestinationMember(db,1,world,context,rules,training);
 expect(committed.day).toBe(8);expect(committed.changeCount).toBe(plan.changeCount);
 expect(await commitIsolatedDestinationMember(db,1,world,context,rules,training)).toEqual(committed);
 await expect(commitIsolatedDestinationMember(db,1,world,context,rules,{...training,baseDailyUnits:1})).rejects.toThrow(/conflicting/);
 for(const playerId of [2,3,6])await commitIsolatedDestinationMember(db,playerId,world,context,rules,training);
 expect(await db.prepare('SELECT COUNT(*) n FROM player_progression_event_receipts').first()).toEqual({n:4});
 expect(await db.prepare('SELECT COUNT(*) n FROM progression_destination_training_receipts').first()).toEqual({n:1});
 expect(await readWorld(db)).toEqual(world);
 await expect(db.prepare("UPDATE progression_daily_events SET phase='Completed' WHERE event_id=?").bind(id).run()).rejects.toThrow();
 await beginIsolatedDailyReconciliation(db,world,context);
 await expect(completeIsolatedDailyEvent(db,world,context)).rejects.toThrow();
 const prior=await db.prepare("SELECT payload_json FROM generated_players WHERE id=1").first();
 await db.prepare("UPDATE player_market_values SET config_version=NULL,market_value_cc=NULL WHERE player_id=1").run();
 expect(await inspectIsolatedDestinationMember(db,1,world,context)).toEqual({playerId:1,status:'reconcile'});
 const page=await reconcileIsolatedDailyPage(db,world,context,0,2);
 expect(page).toEqual({count:2,nextPlayerId:2});
 expect(await reconcileIsolatedDailyPage(db,world,context,0,2)).toEqual(page);
 expect(await db.prepare("SELECT payload_json FROM generated_players WHERE id=1").first()).toEqual(prior);
 expect(await commitIsolatedDestinationMember(db,1,world,context,rules,training)).toEqual(committed);
 await expect(completeIsolatedDailyEvent(db,world,context)).rejects.toThrow();
 expect(await reconcileIsolatedDailyPage(db,world,context,2,2)).toEqual({count:2,nextPlayerId:6});
 const complete=await completeIsolatedDailyEvent(db,world,context);
 expect(complete.count).toBe(4);
 // After a certified derived observation, a stale index may be repaired
 // without rewriting XP, receipt, prior observation or completion roots.
 const oldProof=await db.prepare('SELECT * FROM progression_daily_reconciliation_evidence WHERE event_id=? AND player_id=1 AND proof_sequence=1').bind(id).first();
 await db.prepare("UPDATE player_market_values SET input_revision=input_revision+1,config_version=NULL,market_value_cc=NULL WHERE player_id=1").run();
 await expect(db.batch([isolatedDailyCompletionGuard(db,world,complete.manifestRoot,complete.receiptRoot)])).rejects.toThrow();
 await expect(completeIsolatedDailyEvent(db,world,context)).rejects.toThrow();
 expect(await reconcileIsolatedDailyPage(db,world,context,0,1)).toEqual({count:1,nextPlayerId:1});
 expect(await db.prepare('SELECT * FROM progression_daily_reconciliation_evidence WHERE event_id=? AND player_id=1 AND proof_sequence=1').bind(id).first()).toEqual(oldProof);
 expect(await db.prepare('SELECT COUNT(*) n FROM progression_daily_reconciliation_evidence WHERE event_id=? AND player_id=1').bind(id).first()).toEqual({n:2});
 expect(await commitIsolatedDestinationMember(db,1,world,context,rules,training)).toEqual(committed);
 expect(await completeIsolatedDailyEvent(db,world,context)).toEqual(complete);
 await db.batch([isolatedDailyCompletionGuard(db,world,complete.manifestRoot,complete.receiptRoot)]);
 await expect(db.batch([isolatedDailyCompletionGuard(db,world,complete.manifestRoot,'a'.repeat(64))])).rejects.toThrow();
 expect(await readWorld(db)).toEqual(world);
 await expect(readDailyAdmissionPage(db,{...world,revision:world.revision+1},context)).rejects.toThrow();
 const differentKey=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(20),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const wrongContext=await createPrivateProgressionContext(core,'isolated-f4-key',differentKey);
 await expect(readDailyAdmissionPage(db,world,wrongContext)).rejects.toThrow(/pin mismatch/);
 await expect(commitIsolatedDestinationMember(db,1,world,wrongContext,rules,training)).rejects.toThrow(/pin mismatch/);
 // Direct disposable-fixture clock CAS, guarded by exact completed proof.
 await expect(db.prepare('UPDATE world_state SET day=9,revision=revision+1 WHERE id=1').run()).rejects.toThrow();
 await db.batch([isolatedDailyCompletionGuard(db,world,complete.manifestRoot,complete.receiptRoot),
  db.prepare('UPDATE world_state SET day=8,revision=revision+1 WHERE id=1').bind()]);
 const day8=await readWorld(db);
 expect(day8.day).toBe(8);
 // Current effective term is now visible; capture canonical public reads at
 // this same source boundary before the Day 9 progression.
 const publicBefore=await readPublicPlayer(db,1);
 const rosterBefore=await readPublicClubRoster(db,club);
 expect(rosterBefore.players.map(p=>p.id)).toEqual([1]);
 const next=await openIsolatedDailyManifest(db,day8,context);
 expect(next.expectedCount).toBe(4);
 expect(next.eventId).not.toBe(id);
 const individual=await prepareIsolatedDestinationUnit(db,6,day8,context,rules,training);
 expect(await appendIsolatedDestinationPage(db,day8,context,rules,training)).toEqual({count:4,nextPlayerId:6,hasMore:false});
 expect(await appendIsolatedDestinationMember(db,6,day8,context,rules,training)).toEqual(individual);
 await beginIsolatedDailyProcessing(db,day8,context,rules,training);
 for(const playerId of [1,2,3,6])await commitIsolatedDestinationMember(db,playerId,day8,context,rules,training);
 await beginIsolatedDailyReconciliation(db,day8,context);
 await reconcileIsolatedDailyPage(db,day8,context);
 const nextComplete=await completeIsolatedDailyEvent(db,day8,context);
 expect(nextComplete.count).toBe(4);
 expect(await db.prepare('SELECT COUNT(*) n FROM player_progression_event_receipts').first()).toEqual({n:8});
 expect(await db.prepare('SELECT COUNT(*) n FROM progression_destination_training_receipts WHERE event_id=?').bind(next.eventId).first()).toEqual({n:2});
 expect(await db.prepare('SELECT COUNT(*) n FROM player_progression_event_receipts WHERE player_id=1 AND event_sequence IN (1,2)').first()).toEqual({n:2});
 expect(await readWorld(db)).toEqual(day8);
 // F5 T07/T08/T10: real cross-layer projections after two committed daily
 // events. No schema, new route or public exposure of internal history.
 expect(await economics()).toEqual(economicBefore);
 const detail=await readPublicPlayer(db,1);
 const directory=await readPublicPlayers(db,1);
 const roster=await readPublicClubRoster(db,club);
 const contracts=await readPublicClubRosterContracts(db,club);
 const canonical=JSON.parse((await db.prepare('SELECT payload_json FROM generated_players WHERE id=1').first<{payload_json:string}>())!.payload_json);
 expect(detail.player.attributes).toEqual(canonical.attributes);
 expect(directory.players.find(p=>p.id===1)?.attributes).toEqual(canonical.attributes);
 expect(roster.players.find(p=>p.id===1)?.attributes).toEqual(canonical.attributes);
 expect(contracts.players.find(p=>p.id===1)?.attributes).toEqual(canonical.attributes);
 expect(roster.players.map(p=>p.id)).toEqual([1]); // next cutoff is not current affiliation
 expect(detail.contract).toEqual(publicBefore.contract);
 expect(detail.representation).toEqual(publicBefore.representation);
 expect(detail.player.age).toBe(payload.age);
 expect(detail.player.primary_position).toBe(payload.primary_position);
 expect(detail.player.secondary_positions).toEqual(payload.secondary_positions);
 expect(await db.prepare('SELECT config_version,market_value_cc FROM player_market_values WHERE player_id=1').first()).toEqual({config_version:await marketValueIndexVersion(),market_value_cc:detail.player.marketValueBaseCc});
 for(const key of ['development_aptitude','retirement_age','initial_age','timingQuantilePpb','timing_quantile_ppb','thresholdUnits','threshold_units','residualUnits','residual_units','key_check','keyCheck','ruleset_hash','request_hash','before_hash','after_hash','position_suitability','naturalPositionSuitability','overall','frozen_xp_json','training_input_json']){
  expect(JSON.stringify([detail,directory,roster,contracts])).not.toContain('"'+key+'"');
 }
 await expect(readPublicPlayers(db,1,{attributes:[{key:'development_aptitude',min:1}]} as never)).rejects.toThrow();
 const history=await readAttributeProgressionHistory(db,1),firstPage=await readAttributeProgressionHistory(db,1,0,1);
 const secondPage=await readAttributeProgressionHistory(db,1,firstPage.nextSequence,1);
 expect(history.baseline?.attributes).toEqual(payload.attributes);
 expect([...firstPage.changes,...secondPage.changes]).toEqual(history.changes);
 const receiptRows=(await db.prepare('SELECT event_id,day,committed_at_ms,change_count FROM player_progression_event_receipts WHERE player_id=1 ORDER BY event_sequence').all<{event_id:string;day:number;committed_at_ms:number;change_count:number}>()).results;
 for(const receipt of receiptRows){
  const changes=history.changes.filter(c=>c.eventId===receipt.event_id);
  expect(changes).toHaveLength(receipt.change_count);
  for(const change of changes){
   expect(change.day).toBe(receipt.day);expect(change.committedAtMs).toBe(receipt.committed_at_ms);
   expect(change.after).toBeGreaterThan(change.before);
   expect(change.sources.length).toBeGreaterThan(0);
   expect(change.sources).not.toContain('Sporting Experience');
  }
 }
 for(const playerId of [4,5]){
  expect(await db.prepare('SELECT COUNT(*) n FROM player_progression_event_receipts WHERE player_id=?').bind(playerId).first()).toEqual({n:0});
 }
});


// PC-F1 R3 V2 review-only fixtures copied from the exact snapshot-admission and
// affiliation review SQL. No production migration is changed. Full native
// test must run only in the disposable worker test database.
const orderedReviewStatements=[
  "DROP TRIGGER pc_daily_training_snapshot_pins_hold_insert;",
  "CREATE VIEW pc_training_snapshot_admission_candidates AS\nSELECT d.event_id,d.generation,(d.season-1)*56+d.day-1 AS destination_tick,d.source_revision,\n (SELECT COALESCE(MAX(o.operation_order),0) FROM player_contract_clock_operations o WHERE o.generation=d.generation) AS operation_watermark,\n (SELECT json_group_object(club_key,revision) FROM (SELECT club_key,MAX(revision) AS revision FROM club_training_revisions r WHERE r.generation=d.generation GROUP BY club_key ORDER BY club_key)) AS training_revisions_json,\n 'daily-training-snapshot-v2' AS policy_version\nFROM progression_daily_events d JOIN world_state w ON w.id=1 AND w.generation=d.generation\n JOIN player_contract_clock_epochs e ON e.generation=d.generation\nWHERE d.phase='Pending' AND w.revision=d.source_revision AND w.season_number=d.season AND w.day+1=d.day\n AND ((w.day=0 AND w.phase='preparing') OR (w.day BETWEEN 1 AND 55 AND w.phase='active'))\n AND w.revision>=e.baseline_revision AND (d.season-1)*56+d.day-1>=e.first_tick\n AND (SELECT COUNT(*) FROM player_contract_clock_operations o WHERE o.generation=d.generation)=\n     (SELECT COALESCE(MAX(o.operation_order),0) FROM player_contract_clock_operations o WHERE o.generation=d.generation)\n AND NOT EXISTS(SELECT 1 FROM player_contract_clock_operations o WHERE o.generation=d.generation AND (\n o.observed_tick<e.first_tick OR o.observed_tick>(w.season_number-1)*56+MAX(w.day,1)-1 OR o.world_revision<e.baseline_revision OR o.world_revision>w.revision\n OR NOT EXISTS(SELECT 1 FROM pc_clock_fact_completions c WHERE c.generation=o.generation AND c.operation_order=o.operation_order)\n OR NOT EXISTS(SELECT 1 FROM pc_clock_fact_obligations b WHERE b.generation=o.generation AND b.operation_order=o.operation_order)))\n AND NOT EXISTS(SELECT 1 FROM player_contract_clock_operations o JOIN player_contract_clock_operations p\n ON p.generation=o.generation AND p.operation_order=o.operation_order-1\n WHERE o.generation=d.generation AND (o.observed_tick<p.observed_tick OR o.world_revision<p.world_revision))\n AND NOT EXISTS(SELECT 1 FROM pc_clock_fact_completions c WHERE c.generation=d.generation AND NOT EXISTS(SELECT 1 FROM player_contract_clock_operations o WHERE o.generation=c.generation AND o.operation_order=c.operation_order))\n AND NOT EXISTS(SELECT 1 FROM pc_clock_fact_obligations b WHERE b.generation=d.generation AND NOT EXISTS(SELECT 1 FROM player_contract_clock_operations o WHERE o.generation=b.generation AND o.operation_order=b.operation_order));",
  "CREATE TRIGGER pc_daily_training_snapshot_pins_guard BEFORE INSERT ON pc_daily_training_snapshot_pins\nBEGIN\n SELECT RAISE(ABORT,'snapshot pin already exists') WHERE EXISTS(SELECT 1 FROM pc_daily_training_snapshot_pins p WHERE p.event_id=NEW.event_id);\n SELECT RAISE(ABORT,'invalid snapshot pin') WHERE NOT EXISTS(SELECT 1 FROM pc_training_snapshot_admission_candidates c\n WHERE c.event_id=NEW.event_id AND c.generation=NEW.generation AND c.destination_tick=NEW.destination_tick\n AND c.source_revision=NEW.source_revision AND c.operation_watermark=NEW.operation_watermark\n AND c.training_revisions_json=NEW.training_revisions_json AND c.policy_version=NEW.policy_version);\nEND;",
  "CREATE TRIGGER pc_training_snapshot_header_no_replace BEFORE INSERT ON progression_daily_events\nWHEN EXISTS(SELECT 1 FROM player_contract_clock_epochs e WHERE e.generation=NEW.generation)\n AND EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.event_id=NEW.event_id OR (d.generation=NEW.generation AND d.season=NEW.season AND d.day=NEW.day))\nBEGIN SELECT RAISE(ABORT,'daily event already exists'); END;",
  "CREATE TRIGGER pc_training_snapshot_header_pin AFTER INSERT ON progression_daily_events\nWHEN EXISTS(SELECT 1 FROM player_contract_clock_epochs e WHERE e.generation=NEW.generation)\nBEGIN\n INSERT INTO pc_daily_training_snapshot_pins(event_id,generation,destination_tick,source_revision,operation_watermark,training_revisions_json,policy_version)\n SELECT event_id,generation,destination_tick,source_revision,operation_watermark,training_revisions_json,policy_version\n FROM pc_training_snapshot_admission_candidates WHERE event_id=NEW.event_id;\n SELECT RAISE(ABORT,'daily snapshot admission incomplete') WHERE NOT EXISTS(SELECT 1 FROM pc_daily_training_snapshot_pins p WHERE p.event_id=NEW.event_id);\nEND;",
  "CREATE TRIGGER pc_training_snapshot_epoch_no_legacy_inflight BEFORE INSERT ON player_contract_clock_epochs\nWHEN EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=NEW.generation\n AND (d.phase<>'Completed' OR (d.season-1)*56+d.day-1>=NEW.first_tick))\nBEGIN SELECT RAISE(ABORT,'legacy daily snapshot boundary conflict'); END;",
  "CREATE VIEW pc_f4_pinned_scope_review AS\n SELECT p.* FROM pc_daily_training_snapshot_pins p\n JOIN progression_daily_events d ON d.event_id=p.event_id\n JOIN world_state w ON w.id=1 AND w.generation=p.generation\n JOIN player_contract_clock_epochs e ON e.generation=p.generation\n WHERE d.generation=p.generation AND d.source_revision=p.source_revision\n AND p.destination_tick=(d.season-1)*56+d.day-1\n AND w.revision=p.source_revision AND w.season_number=d.season AND w.day+1=d.day\n AND p.destination_tick>=e.first_tick;",
  "CREATE VIEW pc_f4_pinned_terms_review AS\n WITH effective AS (\n SELECT p.event_id,p.destination_tick,c.id,c.player_id,c.club_key,c.start_tick,c.clock_start_order AS start_order,\n CASE WHEN o.event_order<=p.operation_watermark THEN o.end_tick\n WHEN c.clock_end_event_order<=p.operation_watermark THEN c.clock_end_tick\n ELSE COALESCE(c.closed_tick,c.scheduled_end_tick) END AS end_tick,\n CASE WHEN o.event_order<=p.operation_watermark THEN o.end_order\n WHEN c.clock_end_event_order<=p.operation_watermark THEN c.clock_end_order ELSE 0 END AS end_order,\n CASE WHEN o.event_order<=p.operation_watermark THEN o.kind\n WHEN c.clock_end_event_order<=p.operation_watermark THEN c.clock_end_kind ELSE c.close_reason END AS end_kind\n FROM pc_f4_pinned_scope_review p JOIN player_signed_contracts c ON c.world_generation=p.generation\n LEFT JOIN player_contract_clock_renewal_overrides o ON o.contract_id=c.id AND o.generation=p.generation\n WHERE c.clock_signed_order<=p.operation_watermark\n ) SELECT * FROM effective WHERE (start_tick,start_order)<(end_tick,end_order);",
  "CREATE VIEW pc_f4_pinned_chain_review AS\n SELECT t.*,LAG(end_tick) OVER chain AS prior_tick,LAG(end_order) OVER chain AS prior_order,\n LAG(end_kind) OVER chain AS prior_kind,LAG(club_key) OVER chain AS prior_club\n FROM pc_f4_pinned_terms_review t WINDOW chain AS (PARTITION BY event_id,player_id ORDER BY start_tick,start_order,id);",
  "CREATE VIEW pc_f4_pinned_invalid_review AS\n SELECT event_id,player_id FROM pc_f4_pinned_chain_review\n WHERE (prior_tick,prior_order)>(start_tick,start_order)\n UNION\n SELECT event_id,player_id FROM pc_f4_pinned_terms_review\n WHERE (start_tick,start_order)>(destination_tick,0)\n GROUP BY event_id,player_id HAVING COUNT(*)>1;",
  "CREATE VIEW pc_f4_pinned_affiliation_review AS\n WITH episodes AS (\n SELECT t.*,SUM(CASE WHEN prior_club=club_key AND (prior_tick,prior_order)=(start_tick,start_order)\n AND prior_kind IN ('expiry','renewal') THEN 0 ELSE 1 END)\n OVER(PARTITION BY event_id,player_id ORDER BY start_tick,start_order,id ROWS UNBOUNDED PRECEDING) AS episode_group\n FROM pc_f4_pinned_chain_review t WHERE (start_tick,start_order)<=(destination_tick,0)\n ), origins AS (\n SELECT t.*,FIRST_VALUE(id) OVER(PARTITION BY event_id,player_id,episode_group ORDER BY start_tick,start_order,id) AS episode_id\n FROM episodes t\n ) SELECT event_id,player_id,id AS contract_id,club_key,episode_id FROM origins\n WHERE (destination_tick,0)<(end_tick,end_order);",
  "CREATE VIEW pc_f4_ordered_stale_contract_review AS\n SELECT m.event_id,m.player_id FROM progression_daily_manifest m\n JOIN progression_daily_events d ON d.event_id=m.event_id\n JOIN player_contract_clock_epochs e ON e.generation=d.generation AND (d.season-1)*56+d.day-1>=e.first_tick\n WHERE NOT EXISTS(SELECT 1 FROM pc_f4_pinned_scope_review p WHERE p.event_id=m.event_id)\n OR EXISTS(SELECT 1 FROM pc_f4_pinned_invalid_review i WHERE i.event_id=m.event_id AND i.player_id=m.player_id)\n OR (SELECT COUNT(*) FROM pc_f4_pinned_affiliation_review a WHERE a.event_id=m.event_id AND a.player_id=m.player_id)<>(m.contract_id IS NOT NULL)\n OR (m.contract_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pc_f4_pinned_affiliation_review a\n WHERE a.event_id=m.event_id AND a.player_id=m.player_id AND a.contract_id=m.contract_id AND a.club_key=m.club_key));",
  "CREATE VIEW pc_f4_ordered_stale_episode_review AS\n SELECT m.event_id,m.player_id FROM progression_daily_manifest m\n JOIN progression_daily_events d ON d.event_id=m.event_id\n JOIN player_contract_clock_epochs e ON e.generation=d.generation AND (d.season-1)*56+d.day-1>=e.first_tick\n WHERE m.training_club IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pc_f4_pinned_affiliation_review a\n WHERE a.event_id=m.event_id AND a.player_id=m.player_id AND a.contract_id=m.contract_id AND a.club_key=m.training_club\n AND json_array(d.generation,m.training_club,a.episode_id)=m.affiliation_episode);",
  "CREATE VIEW pc_f4_ordered_stale_config_review AS\n SELECT m.event_id,m.player_id FROM progression_daily_manifest m\n JOIN progression_daily_events d ON d.event_id=m.event_id\n JOIN player_contract_clock_epochs e ON e.generation=d.generation AND (d.season-1)*56+d.day-1>=e.first_tick\n WHERE m.training_club IS NOT NULL AND (\n NOT EXISTS(SELECT 1 FROM pc_f4_pinned_scope_review p WHERE p.event_id=m.event_id)\n OR (SELECT j.value FROM pc_f4_pinned_scope_review p,json_each(p.training_revisions_json) j\n WHERE p.event_id=m.event_id AND j.key=m.training_club) IS NOT m.training_revision\n OR (m.training_revision IS NOT NULL AND NOT EXISTS(SELECT 1 FROM club_training_revisions r\n WHERE r.generation=d.generation AND r.club_key=m.training_club AND r.revision=m.training_revision AND r.config_json=m.training_config_json\n AND r.world_revision<=d.source_revision)));"
];

// Exact review-only routing statements from ordered-f4-stale-routing.REVIEW.sql.
const orderedStaleRoutingStatements=[
  "DROP VIEW progression_stale_daily_contract;",
  "CREATE VIEW pc_f4_legacy_stale_contract_review AS\n SELECT m.event_id,m.player_id FROM progression_daily_manifest m JOIN progression_daily_events e ON e.event_id=m.event_id\n WHERE (SELECT COUNT(*) FROM player_signed_contracts t WHERE t.player_id=m.player_id AND t.world_generation=e.generation\n AND t.start_tick<=(e.season-1)*56+e.day-1 AND t.scheduled_end_tick>(e.season-1)*56+e.day-1\n AND (t.closed_tick IS NULL OR t.closed_tick>(e.season-1)*56+e.day-1))<>(m.contract_id IS NOT NULL)\n OR (m.contract_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM player_signed_contracts t\n WHERE t.id=m.contract_id AND t.player_id=m.player_id AND t.world_generation=e.generation AND t.club_key=m.club_key\n AND t.start_tick<=(e.season-1)*56+e.day-1 AND t.scheduled_end_tick>(e.season-1)*56+e.day-1\n AND (t.closed_tick IS NULL OR t.closed_tick>(e.season-1)*56+e.day-1)));",
  "CREATE VIEW progression_stale_daily_contract AS\n SELECT x.event_id,x.player_id FROM pc_f4_legacy_stale_contract_review x\n WHERE NOT EXISTS(SELECT 1 FROM progression_daily_events d JOIN player_contract_clock_epochs e\n ON e.generation=d.generation AND (d.season-1)*56+d.day-1>=e.first_tick WHERE d.event_id=x.event_id)\n UNION ALL SELECT event_id,player_id FROM pc_f4_ordered_stale_contract_review;",
  "DROP VIEW progression_stale_daily_episode;",
  "CREATE VIEW pc_f4_legacy_stale_episode_review AS\n SELECT m.event_id,m.player_id FROM progression_daily_manifest m JOIN progression_daily_events e ON e.event_id=m.event_id\n WHERE m.training_club IS NOT NULL AND NOT EXISTS(SELECT 1 FROM progression_contract_episodes t\n WHERE t.id=m.contract_id AND t.player_id=m.player_id AND t.world_generation=e.generation AND t.club_key=m.training_club\n AND json_array(e.generation,m.training_club,t.episode_id)=m.affiliation_episode);",
  "CREATE VIEW progression_stale_daily_episode AS\n SELECT x.event_id,x.player_id FROM pc_f4_legacy_stale_episode_review x\n WHERE NOT EXISTS(SELECT 1 FROM progression_daily_events d JOIN player_contract_clock_epochs e\n ON e.generation=d.generation AND (d.season-1)*56+d.day-1>=e.first_tick WHERE d.event_id=x.event_id)\n UNION ALL SELECT event_id,player_id FROM pc_f4_ordered_stale_episode_review;",
  "DROP VIEW progression_stale_daily_config;",
  "CREATE VIEW pc_f4_legacy_stale_config_review AS\n SELECT m.event_id,m.player_id FROM progression_daily_manifest m JOIN progression_daily_events e ON e.event_id=m.event_id\n WHERE m.training_club IS NOT NULL AND ((e.phase='Pending' AND (SELECT MAX(revision) FROM club_training_revisions r\n WHERE r.generation=e.generation AND r.club_key=m.training_club) IS NOT m.training_revision)\n OR (m.training_revision IS NOT NULL AND NOT EXISTS(SELECT 1 FROM club_training_revisions r\n WHERE r.generation=e.generation AND r.club_key=m.training_club AND r.revision=m.training_revision AND r.config_json=m.training_config_json)));",
  "CREATE VIEW progression_stale_daily_config AS\n SELECT x.event_id,x.player_id FROM pc_f4_legacy_stale_config_review x\n WHERE NOT EXISTS(SELECT 1 FROM progression_daily_events d JOIN player_contract_clock_epochs e\n ON e.generation=d.generation AND (d.season-1)*56+d.day-1>=e.first_tick WHERE d.event_id=x.event_id)\n UNION ALL SELECT event_id,player_id FROM pc_f4_ordered_stale_config_review;"
];

test('ordered Pending append shares real canonical F4 calculation without granting XP',async()=>{
 const bindings=env as any,db=bindings.DB as Database;
 await applyD1Migrations(db,bindings.TEST_MIGRATIONS);
 const {world,club,context,rules,training}=await setupDailyProgressionFixture(db);
 for(const p of [2,3,6])await initializePrivateProgression(db,p,world,context,1800000000000);
 const count=async(table:string)=>(await db.prepare('SELECT COUNT(*) AS n FROM '+table).first<{n:number}>())!.n;
 const before=async()=>Promise.all(['generated_players','player_attribute_xp_state','player_progression_event_receipts','player_market_values','club_training_revisions'].map(async t=>(await db.prepare('SELECT * FROM '+t+' ORDER BY 1,2').all()).results));
 const immutable=await before(),legacy=new Map<number,Awaited<ReturnType<typeof prepareIsolatedDestinationUnit>>>();
 for(const p of [1,2,3,6])legacy.set(p,await prepareIsolatedDestinationUnit(db,p,world,context,rules,training));
 await expect(appendOrderedIsolatedDestinationPage(db,world,context,rules,training)).rejects.toThrow();
 expect(await count('progression_daily_manifest')).toBe(0);
 // Hypothetical epoch in this disposable fixture only. This is not evidence
 // of a real historical baseline; the installed activation HOLD remains in production.
 await db.prepare('DROP TRIGGER player_contract_clock_epochs_hold_insert').run();
 await db.prepare("INSERT INTO player_contract_clock_epochs VALUES(?,0,1,?,?,'contract-clock-v2')").bind(world.generation,'a'.repeat(64),1800000000000).run();
 await db.batch([...orderedReviewStatements,...orderedStaleRoutingStatements].map(q=>db.prepare(q)));
 const open=await prepareOrderedIsolatedDailyManifestOpen(db,world,context);
 await db.batch(open.statements);
 expect(open.expectedCount).toBe(4);
 expect(await count('pc_daily_training_snapshot_pins')).toBe(1);
 await expect(verifyOrderedIsolatedDestinationPage(db,world,context,rules,training)).rejects.toThrow();
 await expect(prepareOrderedIsolatedDailyManifestSeal(db,world,context,rules,training)).rejects.toThrow();
 await expect(appendOrderedIsolatedDestinationPage(db,world,context,rules,training,2,2)).rejects.toThrow();
 expect(await count('progression_daily_manifest')).toBe(0);
 const first=await appendOrderedIsolatedDestinationPage(db,world,context,rules,training,0,2);
 expect(first).toEqual({count:2,nextPlayerId:2,hasMore:true});
 expect(await appendOrderedIsolatedDestinationPage(db,world,context,rules,training,0,2)).toEqual(first);
 await expect(appendOrderedIsolatedDestinationPage(db,world,context,rules,{...training,baseDailyUnits:1},0,2)).rejects.toThrow();
 expect(await appendOrderedIsolatedDestinationPage(db,world,context,rules,training,2,2)).toEqual({count:2,nextPlayerId:6,hasMore:false});
 const rows=(await db.prepare('SELECT * FROM progression_daily_manifest ORDER BY player_id').all()).results;
 expect(rows.map(m=>m.player_id)).toEqual([1,2,3,6]);
 for(const m of rows){
  const v=legacy.get(Number(m.player_id))!;
  expect([m.before_hash,m.after_hash,m.history_hash,m.derived_hash,m.change_count]).toEqual([v.beforeHash,v.afterHash,v.historyHash,v.projectedDerivedHash,v.changeCount]);
  expect(m.request_hash).not.toBe(v.requestHash); // v2 ordered scope and candidate domain
 }
 expect(rows[0].training_club).toBe(club);expect(rows[0].training_freeze_hash).not.toBe(legacy.get(1)!.trainingCandidateHash);
 expect(rows.slice(1).every(m=>m.training_freeze_hash===null)).toBe(true);
 const verified=await verifyOrderedIsolatedDestinationPage(db,world,context,rules,training,0,2);
 expect(verified.units.map(u=>u.playerId)).toEqual([1,2]);
 expect(verified.count).toBe(2);expect(verified.hasMore).toBe(true);
 await expect(prepareOrderedIsolatedDailyManifestSeal(db,world,context,rules,{...training,baseDailyUnits:1})).rejects.toThrow();
 const frozen=await prepareOrderedIsolatedDailyManifestSeal(db,world,context,rules,training);
 expect(frozen.count).toBe(4);
 expect(await db.prepare('SELECT phase,manifest_root FROM progression_daily_events').first()).toEqual({phase:'Pending',manifest_root:null});
 await db.batch(frozen.statements);
 expect(await db.prepare('SELECT phase,manifest_root FROM progression_daily_events').first()).toEqual({phase:'Frozen',manifest_root:frozen.manifestRoot});
 await expect(db.batch(frozen.statements)).rejects.toThrow();
 expect(await before()).toEqual(immutable); // no XP, receipt, config or derived write
 await expect(commitOrderedIsolatedDestinationMember(db,1,world,context,rules,training)).rejects.toThrow();
 // A Coach save after freeze must not change the pinned absence or cutoff.
 await reconcileClubTrainingConfiguration(db,club);
 const p=await prepareOrderedIsolatedDailyProcessing(db,world,context);
 expect(p.manifestRoot).toBe(frozen.manifestRoot);
 expect(await db.prepare('SELECT phase FROM progression_daily_events').first()).toEqual({phase:'Frozen'});
 await db.batch(p.statements);
 expect(await db.prepare('SELECT phase FROM progression_daily_events').first()).toEqual({phase:'Processing'});
 // Inject a late failure in the real shared mutation batch, then retry.
 const writes=new WeakSet<Statement>();let failures=0;
 const failing:Database={prepare(sql){
  const stmt=db.prepare(sql);if(!sql.includes('INSERT INTO player_progression_event_receipts'))return stmt;
  return {bind(...values){const bound=stmt.bind(...values);writes.add(bound);return bound},first:stmt.first.bind(stmt),all:stmt.all.bind(stmt),run:stmt.run.bind(stmt)};
 },batch(statements){if(!statements.some(s=>writes.has(s)))return db.batch(statements);failures++;return db.batch([...statements,db.prepare('INSERT INTO world_state(id,generation) VALUES(2,?)').bind(world.generation)])}};
 const preGrant=await before();
 await expect(commitOrderedIsolatedDestinationMember(failing,1,world,context,rules,training)).rejects.toThrow();
 expect(failures).toBe(1);expect(await before()).toEqual(preGrant);
 const firstReceipt=await commitOrderedIsolatedDestinationMember(db,1,world,context,rules,training);
 expect(firstReceipt.changeCount).toBe(legacy.get(1)!.changeCount);
 const granted=await before();
 expect(await commitOrderedIsolatedDestinationMember(db,1,world,context,rules,training)).toEqual(firstReceipt);
 expect(await before()).toEqual(granted);
 await expect(commitOrderedIsolatedDestinationMember(db,1,world,context,rules,{...training,baseDailyUnits:1})).rejects.toThrow();
 const retry=await prepareOrderedIsolatedDailyProcessing(db,world,context);await db.batch(retry.statements);
 expect(retry.manifestRoot).toBe(frozen.manifestRoot);
 for(const playerId of [2,3,6])await commitOrderedIsolatedDestinationMember(db,playerId,world,context,rules,training);
 expect(await count('player_progression_event_receipts')).toBe(4);
 expect(await count('progression_destination_training_receipts')).toBe(1);
 expect(await count('player_attribute_progression_history')).toBe(rows.reduce((n,m)=>n+Number(m.change_count),0));
 const rec=await prepareOrderedIsolatedDailyReconciliation(db,world,context);await db.batch(rec.statements);
 await expect(prepareOrderedIsolatedDailyCompletion(db,world,context)).rejects.toThrow();
 const xpBefore=(await db.prepare('SELECT * FROM player_attribute_xp_state ORDER BY player_id,attribute_id').all()).results;
 await db.prepare("UPDATE player_market_values SET config_version=NULL,market_value_cc=NULL WHERE player_id=1").run();
 expect(await inspectOrderedIsolatedDestinationMember(db,1,world,context)).toEqual({playerId:1,status:'reconcile'});
 expect(await reconcileOrderedIsolatedDailyPage(db,world,context,0,2)).toEqual({count:2,nextPlayerId:2});
 await expect(prepareOrderedIsolatedDailyCompletion(db,world,context)).rejects.toThrow();
 expect(await reconcileOrderedIsolatedDailyPage(db,world,context,2,2)).toEqual({count:2,nextPlayerId:6});
 const complete=await prepareOrderedIsolatedDailyCompletion(db,world,context);await db.batch(complete.statements);
 expect(complete.manifestRoot).toBe(frozen.manifestRoot);expect(complete.count).toBe(4);
 const barrier=await prepareOrderedIsolatedDailyCompletionBarrier(db,world,context);await db.batch(barrier.statements);
 await db.prepare("UPDATE player_market_values SET input_revision=input_revision+1,config_version=NULL,market_value_cc=NULL WHERE player_id=1").run();
 await expect(db.batch(barrier.statements)).rejects.toThrow();
 expect(await reconcileOrderedIsolatedDailyPage(db,world,context,0,1)).toEqual({count:1,nextPlayerId:1});
 const recovered=await prepareOrderedIsolatedDailyCompletionBarrier(db,world,context);await db.batch(recovered.statements);
 expect(recovered.receiptRoot).toBe(complete.receiptRoot);
 expect((await db.prepare('SELECT * FROM player_attribute_xp_state ORDER BY player_id,attribute_id').all()).results).toEqual(xpBefore);
 expect(await count('player_progression_event_receipts')).toBe(4);
 expect(await readWorld(db)).toEqual(world);
});
