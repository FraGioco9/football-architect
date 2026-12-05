/** REVIEW ONLY Q2-A: deterministic bounded work plan for a complete cohort.
 * No page authorizes an operation or represents an accepted checkpoint.
 * Digests bind plan content, not database authenticity or writer fencing.
 * Shared SQL guards remain mandatory; no partial transaction certification.
 */
import type {Database} from './database.ts';
import {canonicalHash} from './catalogue-snapshot.ts';
import type {BaselineManifest} from './ordered-epoch-baseline.ts';
import {prepareOrderedHistoryContext} from './ordered-history-review.ts';
type Scope=Parameters<typeof prepareOrderedHistoryContext>[2];
type Identity=BaselineManifest['players'][number];
export type PopulationPlanInput=Readonly<{scope:Scope;baselineDigest:string;prefixDigest:string;cutoffDigest:string;populationDigest:string;rows:readonly Identity[];batches:readonly unknown[][]}>;
export type PopulationPage=Readonly<{ordinal:number;offset:number;count:number;firstId:number;lastId:number;identities:readonly Identity[];digest:string}>;
const invalid=():never=>{throw Error('ordered_checkpoint_population_plan_invalid')};
const whole=(v:unknown,min=0):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min;
const hex=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const PAGE=64,MAX=20000;
export async function buildOrderedCheckpointPopulationPlan(input:PopulationPlanInput){
 if(!input||!input.scope||!Array.isArray(input.rows)||input.rows.length<1||input.rows.length>MAX||!Array.isArray(input.batches)||input.batches.length>MAX)return invalid();
 const {scope,baselineDigest,prefixDigest,cutoffDigest,populationDigest,rows,batches}=structuredClone(input);
 if(Object.keys(scope).sort().join(',')!=='day,generation,phase,revision,seasonNumber,watermark'||typeof scope.generation!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(scope.generation)||!whole(scope.revision)||!whole(scope.seasonNumber,1)||scope.seasonNumber>1000000000||!whole(scope.day,1)||scope.day>56||!(scope.phase==='active'||scope.phase==='closed'&&scope.day===56)||!whole(scope.watermark)||scope.watermark>128||![baselineDigest,prefixDigest,cutoffDigest,populationDigest].every(hex))return invalid();
 let prior=0;
 for(const r of rows){
  if(!Array.isArray(r)||r.length!==4||!whole(r[0],prior+1)||!whole(r[1])||r[1]>scope.seasonNumber||typeof r[2]!=='string'||!r[2]||!whole(r[3],1))return invalid();
  prior=r[0];
 }
 // Exact same cohort commitment as the full reader, including later drafts.
 if(await canonicalHash(['contract-current-identities-v1',scope.generation,rows,batches])!==populationDigest)return invalid();
 const context={scope,baselineDigest,prefixDigest,cutoffDigest,populationDigest,count:rows.length,pageSize:PAGE};
 const pages:PopulationPage[]=[];
 for(let offset=0;offset<rows.length;offset+=PAGE){
  const identities=rows.slice(offset,offset+PAGE),ordinal=pages.length;
  const page={ordinal,offset,count:identities.length,firstId:identities[0][0],lastId:identities[identities.length-1][0],identities};
  pages.push({...page,digest:await canonicalHash(['contract-checkpoint-population-page-review-v1',context,page])});
 }
 const plan={schema:'contract-checkpoint-population-plan-review-v1' as const,context,pages};
 return {plan,digest:await canonicalHash(['contract-checkpoint-population-plan-review-v1',context,pages.map(p=>p.digest)])};
}
/** Read all original shared evidence once, preserving its statement objects.
 * A returned plan is UNACCEPTED; these guards do not pin any player projection.
 * A later independent finalizer must recheck every shared and per-player guard.
 */
export async function prepareOrderedCheckpointPopulationPlan(db:Database,manifest:BaselineManifest,scope:Scope){
 const {baseline,prefix,chain,cohort}=await prepareOrderedHistoryContext(db,manifest,scope);
 const result=await buildOrderedCheckpointPopulationPlan({scope:prefix.scope,baselineDigest:baseline.digest,prefixDigest:prefix.digest,cutoffDigest:chain.digest,populationDigest:cohort.digest,rows:cohort.rows,batches:cohort.batches});
 return {...result,guards:[...new Set([...baseline.guards,...chain.guards,...cohort.guards])]};
}
