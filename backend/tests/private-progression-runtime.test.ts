import {beforeAll,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {readWorld} from '../src/world-repository.ts';
import {PROGRESSION_ATTRIBUTES,createProgressionRuleset} from '../src/domain/progression/attribute-xp.ts';
import {initializePrivateProgression,readPrivateProgression,listPendingProgressionInitialization} from '../src/domain/progression/private-progression-repository.ts';
import {createPrivateProgressionContext,progressionDigest} from '../src/domain/progression/private-progression-context.ts';
import {readPublicPlayer} from '../src/public-players-read.ts';
import {projectPublicFootballerDirectoryRecord} from '../src/footballer-public-projection.ts';

const bindings=env as any,db=bindings.DB as Database;
const rules=createProgressionRuleset('isolated-d1-test-v1',Array.from({length:98},(_,i)=>(100+(i+1)**2)*1000000),1000);
const keyVersion='test-key-v1',now=1800000000000;
async function fixtureContext(fill=23,version=keyVersion,selectedRules=rules,extractable=false){
 const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(fill),{name:'HMAC',hash:'SHA-256'},extractable,['sign']);
 return createPrivateProgressionContext(selectedRules,version,key);
}
beforeAll(async()=>{await applyD1Migrations(db,bindings.TEST_MIGRATIONS);});
async function fixture(value=60,status='active',entrySeason=0,origin?:string){
 const world=await readWorld(db),batch=crypto.randomUUID(),originGeneration=origin??world.generation;
 const payload={first_name:'Test',last_name:'Player',nationality:'ITA',primary_position:'ST',secondary_positions:[],height_cm:180,preferred_foot:'right',age:18,initial_age:18,development_aptitude:60,retirement_age:38,career_status:status,attributes:Object.fromEntries(PROGRESSION_ATTRIBUTES.map(a=>[a,value]))};
 await db.prepare(`INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at)
 VALUES(?,?,?,'isolated-fixture','{}','[]',1,'fixture','committed',1,3,2)`).bind(batch,originGeneration,entrySeason).run();
 await db.prepare('INSERT INTO generated_players(batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,?,?,2)').bind(batch,originGeneration,entrySeason,JSON.stringify(payload)).run();
 const row=await db.prepare('SELECT id FROM generated_players WHERE batch_id=?').bind(batch).first<{id:number}>();
 return {id:row!.id,world,payload,originGeneration};
}
async function counts(id:number){
 const h=await db.prepare('SELECT COUNT(*) n FROM player_progression_state WHERE player_id=?').bind(id).first<{n:number}>();
 const a=await db.prepare('SELECT COUNT(*) n FROM player_attribute_xp_state WHERE player_id=?').bind(id).first<{n:number}>();
 return [h!.n,a!.n];
}
it('initializes one private header and 20 safe-integer rows without changing canonical player',async()=>{
 const f=await fixture(),context=await fixtureContext();
 expect(await readPrivateProgression(db,f.id,f.world,await fixtureContext())).toBeNull();
 const first=await initializePrivateProgression(db,f.id,f.world,context,now);
 expect(await counts(f.id)).toEqual([1,20]);
 expect(first.state.identity).toEqual({originGeneration:f.world.generation,playerId:f.id});
 expect(first.initializedAtMs).toBe(now);
 for(const x of Object.values(first.state.byAttribute)){
  expect(Number.isSafeInteger(x.residualUnits)).toBe(true);
  expect(x.residualUnits).toBeLessThan(x.thresholdUnits);
  expect(x.sequence).toBe(0);
 }
 const restored=await readPrivateProgression(db,f.id,f.world,await fixtureContext());
 expect(restored).toEqual(first);
 expect(await initializePrivateProgression(db,f.id,f.world,await fixtureContext(),now+1)).toEqual(first);
 expect(JSON.parse((await db.prepare('SELECT payload_json FROM generated_players WHERE id=?').bind(f.id).first<{payload_json:string}>())!.payload_json)).toEqual(f.payload);
});
it('all-99 player initializes header only and never acquires an extra threshold',async()=>{
 const f=await fixture(99);
 const state=await initializePrivateProgression(db,f.id,f.world,await fixtureContext(),now);
 expect(state.state.byAttribute).toEqual({});
 expect(await counts(f.id)).toEqual([1,0]);
 expect(await initializePrivateProgression(db,f.id,f.world,await fixtureContext(),now+1)).toEqual(state);
});
it('concurrent initialization converges on one committed result and timestamp',async()=>{
 const f=await fixture(),context=await fixtureContext();
 const [a,b]=await Promise.all([
  initializePrivateProgression(db,f.id,f.world,context,now),
  initializePrivateProgression(db,f.id,f.world,context,now+10)
 ]);
 expect(a).toEqual(b);
 expect(await counts(f.id)).toEqual([1,20]);
});
it('stale canonical payload during sampling rolls back all progression inserts',async()=>{
 const f=await fixture(),context=await fixtureContext();
 let changed=false;
 const racing:Database={prepare:sql=>db.prepare(sql),batch:async statements=>{
  if(!changed){
   changed=true;
   await db.prepare("UPDATE generated_players SET payload_json=json_set(payload_json,'$.attributes.shooting',61) WHERE id=?").bind(f.id).run();
  }
  return db.batch(statements);
 }};
 await expect(initializePrivateProgression(racing,f.id,f.world,context,now)).rejects.toThrow();
 expect(await counts(f.id)).toEqual([0,0]);
});
it('rejects stale world, retired first initialization and conflicting key version',async()=>{
 const f=await fixture(),retired=await fixture(60,'retired');
 await expect(initializePrivateProgression(db,f.id,{...f.world,revision:f.world.revision+1},await fixtureContext(),now)).rejects.toThrow();
 await expect(initializePrivateProgression(db,retired.id,retired.world,await fixtureContext(),now)).rejects.toThrow();
 expect(await counts(retired.id)).toEqual([0,0]);
 await initializePrivateProgression(db,f.id,f.world,await fixtureContext(),now);
 await expect(readPrivateProgression(db,f.id,f.world,await fixtureContext(23,'another-key'))).rejects.toThrow();
});
it('D1 constraints reject illegal residuals, unknown attributes and identity rewrites',async()=>{
 const f=await fixture();
 await initializePrivateProgression(db,f.id,f.world,await fixtureContext(),now);
 await expect(db.prepare('UPDATE player_attribute_xp_state SET residual_units=threshold_units WHERE player_id=?').bind(f.id).run()).rejects.toThrow();
 await expect(db.prepare("INSERT INTO player_attribute_xp_state VALUES(?,'unknown',0,1,0)").bind(f.id).run()).rejects.toThrow();
 await expect(db.prepare('UPDATE player_progression_state SET timing_quantile_ppb=0 WHERE player_id=?').bind(f.id).run()).rejects.toThrow();
 expect(await counts(f.id)).toEqual([1,20]);
});
it('public allowlist excludes private progression and suitability fields',async()=>{
 const f=await fixture();
 const privateState=await initializePrivateProgression(db,f.id,f.world,await fixtureContext(),now);
 const raw={...f.payload,progression:privateState,development_timing:privateState.timingQuantilePpb,position_suitability:90,overall:90};
 const projection=projectPublicFootballerDirectoryRecord(raw,{publicId:f.id,currentAge:18});
 expect(projection.attributes.shooting).toBe(60);
 for(const name of ['progression','development_timing','development_aptitude','retirement_age','position_suitability','overall','byAttribute','thresholdUnits'])expect(JSON.stringify(projection)).not.toContain(name);
});

it('binds the persisted key and rules to actual material, not only a version label',async()=>{
 const f=await fixture(),ctx=await fixtureContext();
 const original=await initializePrivateProgression(db,f.id,f.world,ctx,now);
 await expect(readPrivateProgression(db,f.id,f.world,await fixtureContext(24))).rejects.toThrow(/metadata conflict/);
 const changed=createProgressionRuleset(rules.version,rules.referenceThresholds.map(n=>n*2),rules.variationBps);
 await expect(readPrivateProgression(db,f.id,f.world,await fixtureContext(23,keyVersion,changed))).rejects.toThrow(/metadata conflict/);
 await expect(readPrivateProgression(db,f.id,f.world,{...ctx})).rejects.toThrow(/unbound/);
 await expect(fixtureContext(23,keyVersion,rules,true)).rejects.toThrow(/invalid private progression key/);
 expect(await readPrivateProgression(db,f.id,f.world,ctx)).toEqual(original);
 expect(JSON.stringify(ctx)).toBe(JSON.stringify({keyVersion,rulesetVersion:rules.version}));
});
it('existing-player discovery is bounded and retains origin identity without backdating introduction',async()=>{
 const oldOrigin=crypto.randomUUID(),f=await fixture(61,'active',0,oldOrigin);
 const retired=await fixture(60,'retired'),future=await fixture(60,'active',1),other=await fixture();
 const first=await listPendingProgressionInitialization(db,f.world,f.id-1,1);
 expect(first).toEqual([f.id]);
 expect(await listPendingProgressionInitialization(db,f.world,f.id-1,100)).toEqual([f.id,other.id]);
 const ctx=await fixtureContext();
 const s=await initializePrivateProgression(db,f.id,f.world,ctx,now);
 expect(s.state.identity.originGeneration).toBe(oldOrigin);
 expect(s.baseline).toEqual({attributeHash:await progressionDigest(['fa-progression-baseline-v1',PROGRESSION_ATTRIBUTES.map(a=>[a,61])]),generation:f.world.generation,revision:f.world.revision,season:f.world.seasonNumber,day:f.world.day});
 expect(s.initializedAtMs).toBe(now);
 expect(await listPendingProgressionInitialization(db,f.world,f.id-1,100)).toEqual([other.id]);
 await expect(initializePrivateProgression(db,future.id,f.world,ctx,now)).rejects.toThrow(/eligible/);
 expect(await counts(future.id)).toEqual([0,0]);
 expect(await counts(retired.id)).toEqual([0,0]);
 await expect(listPendingProgressionInitialization(db,{...f.world,revision:f.world.revision+1})).rejects.toThrow(/stale/);
 await expect(listPendingProgressionInitialization(db,f.world,0,101)).rejects.toThrow(/invalid/);
});
it('actual public detail remains unchanged when private state is initialized',async()=>{
 const f=await fixture(),before=await readPublicPlayer(db,f.id);
 await initializePrivateProgression(db,f.id,f.world,await fixtureContext(),now);
 const after=await readPublicPlayer(db,f.id);
 expect(after).toEqual(before);
 for(const name of ['progression','timingQuantilePpb','keyCheck','key_check','ruleset_hash','baseline_attribute_hash','thresholdUnits','development_aptitude','retirement_age','position_suitability','overall'])expect(JSON.stringify(after)).not.toContain(name);
});
