import {beforeAll,it,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {readWorld} from '../src/world-repository.ts';
import {loadApprovedSnapshot} from '../src/approved-season-one.ts';
import {PROGRESSION_ATTRIBUTES,createProgressionRuleset} from '../src/domain/progression/attribute-xp.ts';
import {createPrivateProgressionContext} from '../src/domain/progression/private-progression-context.ts';
import {initializePrivateProgression,readPrivateProgression} from '../src/domain/progression/private-progression-repository.ts';
import {createNaturalAllocationRules} from '../src/domain/progression/position-allocation.ts';
import {createNaturalNumericalRules} from '../src/domain/progression/natural-development.ts';
import {readClubTrainingConfiguration,reconcileClubTrainingConfiguration,saveClubTrainingConfiguration,freezeIsolatedClubTraining} from '../src/domain/progression/training-configuration-repository.ts';
import {commitIsolatedJointEvent,commitIsolatedNaturalEvent,readAttributeProgressionHistory} from '../src/domain/progression/natural-event-repository.ts';
const bindings=env as any,db=bindings.DB as Database;
const core=createProgressionRuleset('isolated-f3-core',Array.from({length:98},(_,i)=>100+(i+1)**2),0);
const weights=createNaturalAllocationRules({essential:150,support:100,additional:65,other:30,outfieldKeeper:3},[0,1500,2500,3200,3600,3800]);
const n=createNaturalNumericalRules({version:'isolated-f3-natural',mode:'isolated-test-only',baseDailyUnits:100000,allocation:weights,aptitudeScale:40,youthDecay:.025,collapseRate:.55});
const t={version:'isolated-f3-training',mode:'isolated-test-only' as const,baseDailyUnits:100000};
const now=Math.floor(Date.now()/1000);
beforeAll(async()=>{await applyD1Migrations(db,bindings.TEST_MIGRATIONS);});
async function fixture(){
 const world=await readWorld(db),snapshot=await loadApprovedSnapshot(),club=snapshot.bindings.find(b=>b.competitionId==='it-1')?.clubIds[0]??snapshot.bindings.find(b=>!b.competitionId.startsWith('int-'))!.clubIds[0];
 const batch=crypto.randomUUID(),actor='f3-president',digest='a'.repeat(64),csrfDigest='b'.repeat(64);
 const session={actor:{id:actor},digest,csrfDigest};
 await db.prepare('INSERT INTO player_accounts(id,email_normalized,password_verifier,credential_version,email_verified_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').bind(actor,'f3@example.invalid','fixture',1,now-100,'active',now-100,now-100).run();
 await db.prepare('INSERT INTO player_sessions(token_digest,account_id,credential_version,csrf_digest,created_at,last_seen_at,expires_at) VALUES(?,?,?,?,?,?,?)').bind(digest,actor,1,csrfDigest,now-100,now-10,now+3600).run();
 await db.prepare('INSERT INTO club_license_state(club_key,account_id,version,updated_at,updated_by) VALUES(?,?,1,?,?)').bind(club,actor,now,actor).run();
 const payload={first_name:'Test',last_name:'Player',nationality:'ITA',primary_position:'ST',secondary_positions:['RW'],height_cm:180,preferred_foot:'right',age:18,initial_age:18,development_aptitude:60,retirement_age:38,career_status:'active',attributes:Object.fromEntries(PROGRESSION_ATTRIBUTES.map(a=>[a,60]))};
 await db.prepare(`INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at)
 VALUES(?,?,0,'f3-fixture','{}','[]',2,'fixture','committed',1,3,2)`).bind(batch,world.generation).run();
 for(const id of [1,2])await db.prepare('INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,?,0,?,2)').bind(id,batch,world.generation,JSON.stringify(payload)).run();
 await db.prepare(`INSERT INTO player_signed_contracts(player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,scheduled_end_tick,annual_salary_cc,minimum_cc,reference_cc,maximum_cc,policy_version,ai_demand_cc,signing_key)
 VALUES(1,?,?,?,0,1,56,125,40,100,200,'contract-draft-v1',125,'f3-term')`).bind(world.generation,club,now*1000).run();
 const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(19),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const ctx=await createPrivateProgressionContext(core,'isolated-f3-key',key);
 await initializePrivateProgression(db,1,world,ctx,Date.now());
 await initializePrivateProgression(db,2,world,ctx,Date.now());
 await db.prepare('INSERT INTO seasons(season_number,generation,participants_hash,rules_hash,snapshot_json,created_at) VALUES(1,?,?,?,?,?)').bind(world.generation,snapshot.participantsHash,snapshot.rulesHash,JSON.stringify(snapshot),now).run();
 await db.prepare("UPDATE world_state SET season_number=1,day=8,phase='active',revision=1 WHERE id=1").run();
 const boundary={generation:world.generation,revision:1,season:1,day:8};
 return {club,session,ctx,boundary,payload};
}
async function raw(id=1){return (await db.prepare('SELECT payload_json FROM generated_players WHERE id=?').bind(id).first<{payload_json:string}>())!.payload_json;}
async function count(table:string){return (await db.prepare('SELECT COUNT(*) n FROM '+table).first<{n:number}>())!.n;}
it('persists defaults and whole-config saves with effective President-as-Coach authority, stale and unauthorized rejection',async()=>{
 const f=await fixture(),initial=await reconcileClubTrainingConfiguration(db,f.club);
 expect(initial.configuration.assignments.map(a=>a.playerId)).toEqual([1]);
 const read=await readClubTrainingConfiguration(db,f.session,f.club,now);
 expect(read.needsReconciliation).toBe(false);expect(read.configuration).toEqual(initial.configuration);
 const draft={...read.configuration,groups:read.configuration.groups.map(g=>g.id==='forwards'?{...g,program:'Finishing' as const}:g)};
 const saved=await saveClubTrainingConfiguration(db,f.session,f.club,now,read,draft);
 expect(saved.configuration.revision).toBe(1);expect(await count('club_training_revisions')).toBe(2);
 await expect(saveClubTrainingConfiguration(db,f.session,f.club,now,read,draft)).rejects.toThrow();
 await expect(saveClubTrainingConfiguration(db,{...f.session,actor:{id:'unknown'}},f.club,now,saved,saved.configuration)).rejects.toThrow();
 expect(await count('club_training_revisions')).toBe(2);
 await expect(db.prepare('UPDATE club_training_revisions SET config_json=config_json').run()).rejects.toThrow();
});
it('frozen config stays unchanged after prospective Save, combined receipt has true source labels and replay',async()=>{
 const f=await fixture(),initial=await reconcileClubTrainingConfiguration(db,f.club);
 const focused={...initial.configuration,groups:initial.configuration.groups.map(g=>g.id==='forwards'?{...g,program:'Finishing' as const}:g),assignments:initial.configuration.assignments.map(a=>({...a,individual:{mode:'Focus' as const,attribute:'shooting'}}))};
 const saved=await saveClubTrainingConfiguration(db,f.session,f.club,now,initial,focused);
 const freeze=await freezeIsolatedClubTraining(db,f.club,f.boundary);
 expect(freeze.configRevision).toBe(saved.configuration.revision);
 const later={...saved.configuration,assignments:saved.configuration.assignments.map(a=>({...a,individual:{mode:'Focus' as const,attribute:'speed'}}))};
 await saveClubTrainingConfiguration(db,f.session,f.club,now,saved,later);
 expect(await freezeIsolatedClubTraining(db,f.club,f.boundary)).toEqual(freeze);
 await expect(commitIsolatedNaturalEvent(db,1,f.boundary,f.ctx,n)).rejects.toThrow();
 const result=await commitIsolatedJointEvent(db,1,f.boundary,f.ctx,n,t,f.club);
 const h=await readAttributeProgressionHistory(db,1);
 expect(h.changes.find(c=>c.attribute==='shooting')?.sources).toEqual(['Natural Development','Group Training','Individual Training']);
 expect(h.changes.every(c=>c.committedAtMs===result.committedAtMs)).toBe(true);
 expect(await count('player_progression_event_receipts')).toBe(1);
 expect(await count('player_training_applied_sessions')).toBe(1);
 const payload=await raw();
 expect(await commitIsolatedJointEvent(db,1,f.boundary,f.ctx,n,t,f.club)).toEqual(result);
 expect(await raw()).toBe(payload);
 await expect(commitIsolatedJointEvent(db,1,f.boundary,f.ctx,n,{...t,baseDailyUnits:t.baseDailyUnits+1},f.club)).rejects.toThrow(/conflicting/);
 expect(JSON.stringify(h)).not.toMatch(/freeze_hash|config_revision|payloadHash|development_aptitude|threshold/);
});
it('free agent cannot receive frozen Training; Natural-only remains available, no duplicate daily grant',async()=>{
 const f=await fixture();
 await expect(commitIsolatedNaturalEvent(db,1,f.boundary,f.ctx,n)).rejects.toThrow();
 await freezeIsolatedClubTraining(db,f.club,f.boundary);
 await expect(commitIsolatedJointEvent(db,2,f.boundary,f.ctx,n,t,f.club)).rejects.toThrow(/frozen training roster/);
 await commitIsolatedNaturalEvent(db,2,f.boundary,f.ctx,n);
 expect(await count('player_training_applied_sessions')).toBe(0);
 expect(await count('player_progression_event_receipts')).toBe(1);
});
it('stale roster or authority invalidates a draft; departures reconcile without changing private XP',async()=>{
 const f=await fixture(),initial=await reconcileClubTrainingConfiguration(db,f.club);
 const xp=await readPrivateProgression(db,1,f.boundary,f.ctx);
 await db.prepare("UPDATE player_signed_contracts SET closed_tick=7,close_reason='release' WHERE player_id=1").run();
 await expect(saveClubTrainingConfiguration(db,f.session,f.club,now,initial,initial.configuration)).rejects.toThrow(/stale/);
 const reconciled=await reconcileClubTrainingConfiguration(db,f.club);
 expect(reconciled.configuration.assignments).toEqual([]);
 expect(await readPrivateProgression(db,1,f.boundary,f.ctx)).toEqual(xp);
 await db.prepare('UPDATE club_license_state SET account_id=NULL,version=2').run();
 await expect(saveClubTrainingConfiguration(db,f.session,f.club,now,reconciled,reconciled.configuration)).rejects.toThrow();
});
it('late joint batch failure rolls back history, XP, attributes, index and applied-session link',async()=>{
 const f=await fixture();await freezeIsolatedClubTraining(db,f.club,f.boundary);
 const payload=await raw(),xp=await readPrivateProgression(db,1,f.boundary,f.ctx);
 const idx=await db.prepare('SELECT * FROM player_market_values WHERE player_id=1').first();
 const failing:Database={prepare:s=>db.prepare(s),batch:statements=>db.batch([...statements,db.prepare('INSERT INTO world_state(id,generation) VALUES(2,?)').bind(f.boundary.generation)])};
 await expect(commitIsolatedJointEvent(failing,1,f.boundary,f.ctx,n,t,f.club)).rejects.toThrow();
 expect(await raw()).toBe(payload);expect(await readPrivateProgression(db,1,f.boundary,f.ctx)).toEqual(xp);
 expect(await db.prepare('SELECT * FROM player_market_values WHERE player_id=1').first()).toEqual(idx);
 for(const table of ['player_progression_event_receipts','player_progression_baselines','player_attribute_progression_history','player_training_applied_sessions'])expect(await count(table)).toBe(0);
});
it('cutoff rejects wrong date and stale player snapshot; immutable freeze prevents retroactive change',async()=>{
 const f=await fixture();
 await expect(freezeIsolatedClubTraining(db,f.club,{...f.boundary,day:7})).rejects.toThrow();
 await expect(freezeIsolatedClubTraining(db,f.club,{...f.boundary,revision:2})).rejects.toThrow();
 await freezeIsolatedClubTraining(db,f.club,f.boundary);
 await expect(db.prepare('DELETE FROM club_training_frozen_sessions').run()).rejects.toThrow();
 await db.prepare("UPDATE generated_players SET payload_json=json_set(payload_json,'$.attributes.speed',61) WHERE id=1").run();
 await expect(commitIsolatedJointEvent(db,1,f.boundary,f.ctx,n,t,f.club)).rejects.toThrow();
 expect(await count('player_progression_event_receipts')).toBe(0);
});

it('distinct effective Coach alone can save; President reads and an Agent cannot read or save',async()=>{
 const f=await fixture(),initial=await reconcileClubTrainingConfiguration(db,f.club);
 async function account(id:string,digit:string){
  const digest=digit.repeat(64),csrfDigest='c'.repeat(64);
  await db.prepare("INSERT INTO player_accounts(id,email_normalized,password_verifier,credential_version,email_verified_at,status,created_at,updated_at) VALUES(?,?,'fixture',1,?,'active',?,?)").bind(id,id+'@example.invalid',now-100,now-100,now-100).run();
  await db.prepare('INSERT INTO player_sessions(token_digest,account_id,credential_version,csrf_digest,created_at,last_seen_at,expires_at) VALUES(?,?,1,?,?,?,?)').bind(digest,id,csrfDigest,now-100,now-10,now+3600).run();
  return {actor:{id},digest,csrfDigest};
 }
 const coach=await account('f3-coach','d'),agent=await account('f3-agent','e');
 const invitation=crypto.randomUUID(),id=crypto.randomUUID();
 await db.batch([
  db.prepare(`INSERT INTO club_coach_invitations(id,club_key,inviter_id,candidate_id,license_version,generation,kind,initial_seasons,annual_salary_base,auto_renew,created_at,expires_at)
  VALUES(?,?,?,?,1,?,'appointment',1,0,0,?,?)`).bind(invitation,f.club,f.session.actor.id,coach.actor.id,f.boundary.generation,now-1,now-1+604800),
  db.prepare("UPDATE club_coach_invitations SET status='accepted',resolved_at=? WHERE id=?").bind(now,invitation),
  db.prepare(`INSERT INTO club_coach_contracts(id,club_key,coach_id,invitation_id,generation,signed_at,start_season,start_day,first_payday_tick,initial_seasons,end_season,annual_salary_base,auto_renew)
  VALUES(?,?,?,?,?,?,1,8,28,1,1,0,0)`).bind(id,f.club,coach.actor.id,invitation,f.boundary.generation,now),
  db.prepare('INSERT INTO account_game_activity(account_id,last_access_at) VALUES(?,?)').bind(coach.actor.id,now),
  db.prepare("INSERT INTO player_agent_mandates(player_id,world_generation,account_id,start_tick,acquired_at_ms,acquisition_key) VALUES(2,?,?,0,?,'f3-agent-mandate')").bind(f.boundary.generation,agent.actor.id,now*1000)
 ]);
 expect((await readClubTrainingConfiguration(db,f.session,f.club,now)).configuration).toEqual(initial.configuration);
 await expect(saveClubTrainingConfiguration(db,f.session,f.club,now,initial,initial.configuration)).rejects.toThrow();
 await expect(readClubTrainingConfiguration(db,agent,f.club,now)).rejects.toThrow();
 await expect(saveClubTrainingConfiguration(db,agent,f.club,now,initial,initial.configuration)).rejects.toThrow();
 expect((await saveClubTrainingConfiguration(db,coach,f.club,now,initial,initial.configuration)).configuration.revision).toBe(1);
});
it('same-club re-entry after release resets membership rather than restoring old individual choices',async()=>{
 const f=await fixture(),initial=await reconcileClubTrainingConfiguration(db,f.club);
 const focused={...initial.configuration,assignments:initial.configuration.assignments.map(a=>({...a,groupId:'midfielders',individual:{mode:'Focus' as const,attribute:'shooting'}}))};
 const saved=await saveClubTrainingConfiguration(db,f.session,f.club,now,initial,focused);
 await db.prepare("UPDATE player_signed_contracts SET closed_tick=7,close_reason='release' WHERE player_id=1").run();
 await db.prepare(`INSERT INTO player_signed_contracts(player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,scheduled_end_tick,annual_salary_cc,minimum_cc,reference_cc,maximum_cc,policy_version,ai_demand_cc,signing_key)
 VALUES(1,?,?,?,7,1,56,125,40,100,200,'contract-draft-v1',125,'f3-reentry')`).bind(f.boundary.generation,f.club,now*1000+1).run();
 const next=await reconcileClubTrainingConfiguration(db,f.club);
 expect(next.configuration.assignments[0].affiliationEpisode).not.toBe(saved.configuration.assignments[0].affiliationEpisode);
 expect(next.configuration.assignments[0].groupId).toBe('forwards');
 expect(next.configuration.assignments[0].individual).toEqual({mode:'Position',position:'ST'});
});
