// D12-F1 private persistence adapter. No HTTP, calendar, activation or XP writer.
// Initialization is deliberately not hooked to existing generation or gameplay.
import type {Database} from '../../database.ts';
import {abortUnless} from '../../atomic-guard.ts';
import {initializeProgression,type PrivateProgression,type AttributeXP,type DrawWord,type Ruleset} from './attribute-xp.ts';

type WorldBoundary=Readonly<{generation:string;revision:number}>;
type Row={
 player_id:number; origin:string; payload_json:string; generation:string; revision:number;
 origin_generation:string|null; ruleset_version:string|null; draw_key_version:string|null;
 timing_quantile_ppb:number|null; initialized_at_ms:number|null;
 attribute_id:string|null; residual_units:number|null; threshold_units:number|null; threshold_sequence:number|null;
};
export type StoredProgression=Readonly<{
 state:PrivateProgression; drawKeyVersion:string; timingQuantilePpb:number; initializedAtMs:number;
}>;
const validVersion=(v:string)=>typeof v==='string'&&v.length>=1&&v.length<=128;
const validInteger=(v:unknown,min:number,max=Number.MAX_SAFE_INTEGER):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const check=(condition:unknown,message:string)=>{if(!condition)throw Error(message);};
const noDraw:DrawWord=async()=>{throw Error('existing progression must not redraw');};
async function readSnapshot(db:Database,playerId:number,boundary:WorldBoundary,rules:Ruleset,keyVersion:string){
 check(validInteger(playerId,1)&&validVersion(keyVersion)&&typeof boundary.generation==='string'&&validInteger(boundary.revision,0),'invalid progression boundary');
 const {results}=await db.prepare(`SELECT p.id AS player_id,p.world_generation AS origin,p.payload_json,w.generation,w.revision,
  h.origin_generation,h.ruleset_version,h.draw_key_version,h.timing_quantile_ppb,h.initialized_at_ms,
  a.attribute_id,a.residual_units,a.threshold_units,a.threshold_sequence
 FROM generated_players p JOIN world_state w ON w.id=1
 LEFT JOIN player_progression_state h ON h.player_id=p.id
 LEFT JOIN player_attribute_xp_state a ON a.player_id=h.player_id
 WHERE p.id=? ORDER BY a.attribute_id`).bind(playerId).all<Row>();
 const first=results[0];
 check(first&&first.generation===boundary.generation&&first.revision===boundary.revision,'stale progression boundary or missing player');
 const payload=JSON.parse(first.payload_json) as {attributes:Record<string,number>;career_status:string};
 const identity={originGeneration:first.origin,playerId};
 if(first.ruleset_version===null)return {first,payload,identity,stored:null};
 check(first.origin_generation===first.origin&&first.ruleset_version===rules.version&&first.draw_key_version===keyVersion&&validInteger(first.timing_quantile_ppb,0,999999999)&&validInteger(first.initialized_at_ms,1),'private progression metadata conflict');
 const byAttribute:Record<string,AttributeXP>=Object.create(null);
 for(const row of results){
  if(row.attribute_id===null)continue;
  check(validInteger(row.residual_units,0)&&validInteger(row.threshold_units,1)&&validInteger(row.threshold_sequence,0,97),'invalid persisted XP units');
  byAttribute[row.attribute_id]={residualUnits:row.residual_units!,thresholdUnits:row.threshold_units!,sequence:row.threshold_sequence!};
 }
 const existing={identity,rulesetVersion:rules.version,byAttribute};
 const state=await initializeProgression(payload.attributes,identity,rules,noDraw,existing);
 const stored:StoredProgression={state,drawKeyVersion:keyVersion,timingQuantilePpb:first.timing_quantile_ppb!,initializedAtMs:first.initialized_at_ms!};
 return {first,payload,identity,stored};
}
/** Bounded, consistent read; no ordinary role or public API may call this. */
export async function readPrivateProgression(db:Database,playerId:number,boundary:WorldBoundary,rules:Ruleset,keyVersion:string){
 return (await readSnapshot(db,playerId,boundary,rules,keyVersion)).stored;
}
/** Trusted isolated caller only; canonical active-player snapshot + world CAS.
 * A matching concurrent winner can be recovered; other failures propagate.
 * Timing quantile is an immutable latent percentile, not a calibrated timing curve.
 * Key provisioning, activation admission and official reset remain separate gates.
 */
export async function initializePrivateProgression(db:Database,playerId:number,boundary:WorldBoundary,rules:Ruleset,keyVersion:string,draw:DrawWord,nowMs:number):Promise<StoredProgression>{
 check(validInteger(nowMs,1),'invalid initialization timestamp');
 const snapshot=await readSnapshot(db,playerId,boundary,rules,keyVersion);
 if(snapshot.stored)return snapshot.stored;
 check(snapshot.payload.career_status==='active','player is not active');
 const state=await initializeProgression(snapshot.payload.attributes,snapshot.identity,rules,draw);
 const timingWord=await draw({identity:snapshot.identity,rulesetVersion:rules.version,attribute:'player',kind:'development-timing',sequence:0,attempt:0,lane:0});
 check(validInteger(timingWord,0,2**32-1),'invalid timing draw');
 const timing=Number(BigInt(timingWord)*1000000000n/4294967296n);
 try{
  await db.batch([
   abortUnless(db,`SELECT 1 FROM generated_players p JOIN world_state w ON w.id=1
    WHERE p.id=? AND p.world_generation=? AND p.payload_json=? AND w.generation=? AND w.revision=?
    AND NOT EXISTS(SELECT 1 FROM player_progression_state h WHERE h.player_id=p.id)`,
    [playerId,snapshot.identity.originGeneration,snapshot.first.payload_json,boundary.generation,boundary.revision]),
   db.prepare(`INSERT INTO player_progression_state(player_id,origin_generation,ruleset_version,draw_key_version,timing_quantile_ppb,initialized_at_ms)
    VALUES(?,?,?,?,?,?)`).bind(playerId,snapshot.identity.originGeneration,rules.version,keyVersion,timing,nowMs),
   ...Object.entries(state.byAttribute).map(([attribute,x])=>db.prepare(`INSERT INTO player_attribute_xp_state(player_id,attribute_id,residual_units,threshold_units,threshold_sequence)
    VALUES(?,?,?,?,?)`).bind(playerId,attribute,x.residualUnits,x.thresholdUnits,x.sequence)),
   abortUnless(db,'SELECT 1 FROM player_progression_state h WHERE h.player_id=? AND (SELECT COUNT(*) FROM player_attribute_xp_state a WHERE a.player_id=h.player_id)=?',[playerId,Object.keys(state.byAttribute).length])
  ]);
 }catch(error){
  // Read only a complete compatible winner. Reject changed canonical snapshot.
  const after=await readSnapshot(db,playerId,boundary,rules,keyVersion);
  if(after.stored&&after.first.payload_json===snapshot.first.payload_json)return after.stored;
  throw error;
 }
 const stored=await readPrivateProgression(db,playerId,boundary,rules,keyVersion);
 if(!stored)throw Error('progression commit not visible');
 return stored;
}
