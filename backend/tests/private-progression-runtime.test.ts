import {beforeAll,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {readWorld} from '../src/world-repository.ts';
import {PROGRESSION_ATTRIBUTES,createProgressionRuleset,createPrivateDraw,type DrawWord} from '../src/domain/progression/attribute-xp.ts';
import {initializePrivateProgression,readPrivateProgression} from '../src/domain/progression/private-progression-repository.ts';
import {projectPublicFootballerDirectoryRecord} from '../src/footballer-public-projection.ts';

const bindings=env as any,db=bindings.DB as Database;
const rules=createProgressionRuleset('isolated-d1-test-v1',Array.from({length:98},(_,i)=>(100+(i+1)**2)*1000000),1000);
const keyVersion='test-key-v1',now=1800000000000;
const never:DrawWord=async()=>{throw Error('unexpected draw');};
async function fixtureDraw(){
 const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(23),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return createPrivateDraw(key);
}
beforeAll(async()=>{await applyD1Migrations(db,bindings.TEST_MIGRATIONS);});
async function fixture(value=60,status='active'){
 const world=await readWorld(db),batch=crypto.randomUUID();
 const payload={first_name:'Test',last_name:'Player',nationality:'ITA',primary_position:'ST',secondary_positions:[],height_cm:180,preferred_foot:'right',age:18,initial_age:18,development_aptitude:60,retirement_age:38,career_status:status,attributes:Object.fromEntries(PROGRESSION_ATTRIBUTES.map(a=>[a,value]))};
 await db.prepare(`INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at)
 VALUES(?,?,0,'isolated-fixture','{}','[]',1,'fixture','committed',1,3,2)`).bind(batch,world.generation).run();
 await db.prepare('INSERT INTO generated_players(batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,0,?,2)').bind(batch,world.generation,JSON.stringify(payload)).run();
 const row=await db.prepare('SELECT id FROM generated_players WHERE batch_id=?').bind(batch).first<{id:number}>();
 return {id:row!.id,world,payload};
}
async function counts(id:number){
 const h=await db.prepare('SELECT COUNT(*) n FROM player_progression_state WHERE player_id=?').bind(id).first<{n:number}>();
 const a=await db.prepare('SELECT COUNT(*) n FROM player_attribute_xp_state WHERE player_id=?').bind(id).first<{n:number}>();
 return [h!.n,a!.n];
}
it('initializes one private header and 20 safe-integer rows without changing canonical player',async()=>{
 const f=await fixture(),draw=await fixtureDraw();
 expect(await readPrivateProgression(db,f.id,f.world,rules,keyVersion)).toBeNull();
 const first=await initializePrivateProgression(db,f.id,f.world,rules,keyVersion,draw,now);
 expect(await counts(f.id)).toEqual([1,20]);
 expect(first.state.identity).toEqual({originGeneration:f.world.generation,playerId:f.id});
 expect(first.initializedAtMs).toBe(now);
 for(const x of Object.values(first.state.byAttribute)){
  expect(Number.isSafeInteger(x.residualUnits)).toBe(true);
  expect(x.residualUnits).toBeLessThan(x.thresholdUnits);
  expect(x.sequence).toBe(0);
 }
 const restored=await readPrivateProgression(db,f.id,f.world,rules,keyVersion);
 expect(restored).toEqual(first);
 expect(await initializePrivateProgression(db,f.id,f.world,rules,keyVersion,never,now+1)).toEqual(first);
 expect(JSON.parse((await db.prepare('SELECT payload_json FROM generated_players WHERE id=?').bind(f.id).first<{payload_json:string}>())!.payload_json)).toEqual(f.payload);
});
it('all-99 player initializes header only and never acquires an extra threshold',async()=>{
 const f=await fixture(99);
 const draws:string[]=[];
 const state=await initializePrivateProgression(db,f.id,f.world,rules,keyVersion,async request=>{draws.push(request.kind);return 123;},now);
 expect(draws).toEqual(['development-timing']);
 expect(state.state.byAttribute).toEqual({});
 expect(await counts(f.id)).toEqual([1,0]);
 expect(await initializePrivateProgression(db,f.id,f.world,rules,keyVersion,never,now+1)).toEqual(state);
});
it('concurrent initialization converges on one committed result and timestamp',async()=>{
 const f=await fixture(),draw=await fixtureDraw();
 const [a,b]=await Promise.all([
  initializePrivateProgression(db,f.id,f.world,rules,keyVersion,draw,now),
  initializePrivateProgression(db,f.id,f.world,rules,keyVersion,draw,now+10)
 ]);
 expect(a).toEqual(b);
 expect(await counts(f.id)).toEqual([1,20]);
});
it('stale canonical payload during sampling rolls back all progression inserts',async()=>{
 const f=await fixture(),draw=await fixtureDraw();
 let changed=false;
 await expect(initializePrivateProgression(db,f.id,f.world,rules,keyVersion,async req=>{
  if(!changed){
   changed=true;
   await db.prepare("UPDATE generated_players SET payload_json=json_set(payload_json,'$.attributes.shooting',61) WHERE id=?").bind(f.id).run();
  }
  return draw(req);
 },now)).rejects.toThrow();
 expect(await counts(f.id)).toEqual([0,0]);
});
it('rejects stale world, retired first initialization and conflicting key version',async()=>{
 const f=await fixture(),retired=await fixture(60,'retired');
 await expect(initializePrivateProgression(db,f.id,{...f.world,revision:f.world.revision+1},rules,keyVersion,never,now)).rejects.toThrow();
 await expect(initializePrivateProgression(db,retired.id,retired.world,rules,keyVersion,never,now)).rejects.toThrow();
 expect(await counts(retired.id)).toEqual([0,0]);
 await initializePrivateProgression(db,f.id,f.world,rules,keyVersion,await fixtureDraw(),now);
 await expect(readPrivateProgression(db,f.id,f.world,rules,'another-key')).rejects.toThrow();
});
it('D1 constraints reject illegal residuals, unknown attributes and identity rewrites',async()=>{
 const f=await fixture();
 await initializePrivateProgression(db,f.id,f.world,rules,keyVersion,await fixtureDraw(),now);
 await expect(db.prepare('UPDATE player_attribute_xp_state SET residual_units=threshold_units WHERE player_id=?').bind(f.id).run()).rejects.toThrow();
 await expect(db.prepare("INSERT INTO player_attribute_xp_state VALUES(?,'unknown',0,1,0)").bind(f.id).run()).rejects.toThrow();
 await expect(db.prepare('UPDATE player_progression_state SET timing_quantile_ppb=0 WHERE player_id=?').bind(f.id).run()).rejects.toThrow();
 expect(await counts(f.id)).toEqual([1,20]);
});
it('public allowlist excludes private progression and suitability fields',async()=>{
 const f=await fixture();
 const privateState=await initializePrivateProgression(db,f.id,f.world,rules,keyVersion,await fixtureDraw(),now);
 const raw={...f.payload,progression:privateState,development_timing:privateState.timingQuantilePpb,position_suitability:90,overall:90};
 const projection=projectPublicFootballerDirectoryRecord(raw,{publicId:f.id,currentAge:18});
 expect(projection.attributes.shooting).toBe(60);
 for(const name of ['progression','development_timing','development_aptitude','retirement_age','position_suitability','overall','byAttribute','thresholdUnits'])expect(JSON.stringify(projection)).not.toContain(name);
});
