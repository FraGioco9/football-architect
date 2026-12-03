import {test,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {readWorld} from '../src/world-repository.ts';
import {loadApprovedSnapshot} from '../src/approved-season-one.ts';
import {PROGRESSION_ATTRIBUTES,createProgressionRuleset} from '../src/domain/progression/attribute-xp.ts';
import {createPrivateProgressionContext} from '../src/domain/progression/private-progression-context.ts';
import {initializePrivateProgression} from '../src/domain/progression/private-progression-repository.ts';
import {readDailyAdmissionPage} from '../src/domain/progression/daily-event-admission.ts';
import {prepareDestinationTrainingInput} from '../src/domain/progression/training-configuration-repository.ts';
import {prepareIsolatedDestinationUnit} from '../src/domain/progression/natural-event-repository.ts';
import {createNaturalAllocationRules} from '../src/domain/progression/position-allocation.ts';
import {createNaturalNumericalRules} from '../src/domain/progression/natural-development.ts';
import clubs from '../../data/clubs.json' with {type:'json'};
test('native destination-day admission is bounded, canonical, private and read-only',async()=>{
 const bindings=env as any,db=bindings.DB as Database;
 await applyD1Migrations(db,bindings.TEST_MIGRATIONS);
 const initial=await readWorld(db),snapshot=await loadApprovedSnapshot(),batch=crypto.randomUUID();
 const active=new Set(snapshot.bindings.filter(b=>!b.competitionId.startsWith('int-')).flatMap(b=>b.clubIds));
 const club=[...active][0],inactive=clubs.map(c=>c.countryId+'-'+c.clubId).find(c=>!active.has(c))!;
 const payload={first_name:'Test',last_name:'Player',nationality:'ITA',primary_position:'ST',secondary_positions:['RW'],height_cm:180,preferred_foot:'right',age:18,initial_age:18,development_aptitude:60,retirement_age:38,career_status:'active',attributes:Object.fromEntries(PROGRESSION_ATTRIBUTES.map(a=>[a,60]))};
 await db.prepare(`INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at)
 VALUES(?,?,0,'f4-fixture','{}','[]',6,'fixture','committed',1,3,2)`).bind(batch,initial.generation).run();
 for(let id=1;id<=6;id++)await db.prepare('INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,?,?,?,2)').bind(id,batch,initial.generation,id===5?2:0,JSON.stringify({...payload,career_status:id===4?'retired':'active'})).run();
 async function sign(id:number,c:string,start:number){
  await db.prepare(`INSERT INTO player_signed_contracts(player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,scheduled_end_tick,annual_salary_cc,minimum_cc,reference_cc,maximum_cc,policy_version,ai_demand_cc,signing_key)
  VALUES(?,?,?,?,?,1,56,125,40,100,200,'contract-draft-v1',125,?)`).bind(id,initial.generation,c,1800000000000,start,'f4-term-'+id).run();
 }
 await sign(1,club,7); // becomes effective at destination Day 8, not current Day 7
 await sign(3,inactive,0);
 await sign(6,club,8); // pending until Day 9
 const core=createProgressionRuleset('isolated-f4-core',Array.from({length:98},(_,i)=>100+(i+1)**2),0);
 const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(19),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const context=await createPrivateProgressionContext(core,'isolated-f4-key',key);
 await initializePrivateProgression(db,1,initial,context,1800000000000);
 await db.prepare('INSERT INTO seasons(season_number,generation,participants_hash,rules_hash,snapshot_json,created_at) VALUES(1,?,?,?,?,?)').bind(initial.generation,snapshot.participantsHash,snapshot.rulesHash,JSON.stringify(snapshot),1800000000).run();
 await db.prepare("UPDATE world_state SET season_number=1,day=7,phase='active',revision=revision+1 WHERE id=1").run();
 const world=await readWorld(db);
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
 const rules=createNaturalNumericalRules({version:'isolated-f4-plan',mode:'isolated-test-only',baseDailyUnits:100000,allocation:createNaturalAllocationRules({essential:150,support:100,additional:65,other:30,outfieldKeeper:3},[0,1500,2500,3200,3600,3800]),aptitudeScale:40,youthDecay:.025,collapseRate:.55});
 const training={version:'isolated-f4-training',mode:'isolated-test-only' as const,baseDailyUnits:100000};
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
 const pin=await db.prepare('SELECT ruleset_version,draw_key_version,key_check,ruleset_hash FROM player_progression_state WHERE player_id=1').first<{ruleset_version:string;draw_key_version:string;key_check:string;ruleset_hash:string}>();
 await db.prepare('INSERT INTO progression_generation_pins VALUES(?,?,?,?,?)').bind(world.generation,pin!.ruleset_version,pin!.draw_key_version,pin!.key_check,pin!.ruleset_hash).run();
 await expect(db.prepare('UPDATE progression_generation_pins SET key_check=?').bind('a'.repeat(64)).run()).rejects.toThrow();
 const id=a.boundary.eventId;
 await db.prepare('INSERT INTO progression_daily_events(event_id,generation,season,day,source_revision,scope_hash,expected_count) VALUES(?,?,?,?,?,?,?)').bind(id,world.generation,world.seasonNumber,8,world.revision,a.scopeHash,4).run();
 await expect(db.prepare("UPDATE progression_daily_events SET phase='Frozen',manifest_root=? WHERE event_id=?").bind('a'.repeat(64),id).run()).rejects.toThrow();
 await expect(db.prepare("UPDATE progression_daily_events SET phase='Completed',manifest_root=? WHERE event_id=?").bind('a'.repeat(64),id).run()).rejects.toThrow();
 await expect(db.prepare('UPDATE world_state SET generation=? WHERE id=1').bind(crypto.randomUUID()).run()).rejects.toThrow();
 expect(await readWorld(db)).toEqual(world);
 expect(await db.prepare('SELECT COUNT(*) n FROM player_progression_event_receipts').first()).toEqual({n:0});
 await expect(readDailyAdmissionPage(db,{...world,revision:world.revision+1},context)).rejects.toThrow();
 const differentKey=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(20),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 await expect(readDailyAdmissionPage(db,world,await createPrivateProgressionContext(core,'isolated-f4-key',differentKey))).rejects.toThrow(/pin mismatch/);
});
