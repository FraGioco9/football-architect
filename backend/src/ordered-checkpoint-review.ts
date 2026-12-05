/** REVIEW ONLY: in-memory full-evidence checkpoint producer.
 * Neither a durable trust root, live admission, nor live authority.
 * All full verifier limits remain. Retained mode reuses private normalized
 * prefix evidence only; every historical predicate is rechecked atomically.
 */
import type {Database,Statement} from './database.ts';
import {packReviewGuards} from './atomic-guard.ts';
import {canonicalHash} from './catalogue-snapshot.ts';
import type {BaselineManifest} from './ordered-epoch-baseline.ts';
import {prepareOrderedHistoryContext} from './ordered-history-review.ts';
import type {OperationPrefix} from './ordered-operation-prefix.ts';
import {prepareOrderedPlayerHistoryEvidence} from './ordered-player-history.ts';
import {buildOrderedCheckpoint,type Header,type Seal} from './ordered-checkpoint-protocol.ts';
type Scope=Parameters<typeof prepareOrderedHistoryContext>[2];
type Built=Awaited<ReturnType<typeof buildOrderedCheckpoint>>;
type Player=Awaited<ReturnType<typeof prepareOrderedPlayerHistoryEvidence>>['history']&{playerId:number;entrySeason:number};
type Preview=Built&{players:Player[];historyDigest:string;prefixDigest:string;cutoffDigest:string;populationCount:number};
type Accepted={artifact:Built;headers:Header[];seals:Seal[];prefix:OperationPrefix};
type Pending={previous:Accepted|null;next:Accepted;previewDigest:string;guards:Statement[]};
const invalid=():never=>{throw Error('ordered_checkpoint_review_invalid')};
// Deliberately bounded by the existing complete review cohort limit.
// Scaling the full oracle and authenticated durable checkpoints is separate.
const MAX_POPULATION=64;
export function createOrderedCheckpointReviewSession(db:Database,input:BaselineManifest,mode:'full'|'retained'|'retained-packed'='full'){
 if(mode!=='full'&&mode!=='retained'&&mode!=='retained-packed')return invalid();
 const manifest=structuredClone(input),pending=new WeakMap<Preview,Pending>();
 let head:Accepted|null=null,accepting=false;
 const prepare=async(scopeInput:Scope):Promise<Preview>=>{
  const previous=head,scope={...scopeInput};
  const context=await prepareOrderedHistoryContext(db,manifest,scope,mode!=='full'?previous?.prefix:undefined);
  const {baseline,prefix,chain,cohort}=context,g=prefix.scope.generation;
  if(cohort.count<1||cohort.count>MAX_POPULATION)return invalid();
  const guards=new Set<Statement>([...baseline.guards,...chain.guards,...cohort.guards]);
  const players:Player[]=[],termEvidence:unknown[]=[],mandateEvidence:unknown[]=[];
  for(const [id,entry] of cohort.rows){
   const {history,evidence,guards:own}=await prepareOrderedPlayerHistoryEvidence(db,prefix,id);
   if(evidence.entrySeason!==entry||entry>scope.seasonNumber)return invalid();
   players.push({playerId:id,entrySeason:entry,...history});
   termEvidence.push([id,evidence.careerStatus,evidence.termRows,history.current,history.future,history.episodeId]);
   mandateEvidence.push([id,evidence.careerStatus,evidence.mandateRows,history.mandate]);
   for(const guard of own)guards.add(guard);
  }
  // Existing baseline and full receipt guards authenticate immutable
  // economic/signature fields; the independently pinned player snapshots
  // bind complete projection rows and historical signature representation.
  // These are review commitments, not authenticated Merkle inclusion proofs.
  const roots={
   population:cohort.digest,
   terms:await canonicalHash(['contract-checkpoint-term-review-v1',g,baseline.digest,prefix.digest,termEvidence]),
   mandates:await canonicalHash(['contract-checkpoint-mandate-review-v1',g,baseline.digest,prefix.digest,mandateEvidence]),
   // Inherit only the pinned baseline authority digest. This is NOT a
   // certification of current consent, finance, lifecycle or business rules.
   authority:manifest.authorityDigest
  };
  const headers:Header[]=prefix.headers.map(h=>[h[0],h[1],h[2],h[4],h[5],h[6],h[7],h[3]]);
  const seals:Seal[]=chain.cutoffs.map(c=>[...c]);
  const priorHeaders=previous?.headers??[],priorSeals=previous?.seals??[];
  // A prior artifact cannot authorize omitted history. Full mode compares
  // fresh rows; retained mode rechecks all original raw/header/fact guards
  // in accept(), while cutoff coverage is freshly read in both modes.
  if(JSON.stringify(headers.slice(0,priorHeaders.length))!==JSON.stringify(priorHeaders)||
    JSON.stringify(seals.slice(0,priorSeals.length))!==JSON.stringify(priorSeals))return invalid();
  const {generation,...nextScope}=prefix.scope,epoch={generation,...prefix.epoch};
  const artifact=await buildOrderedCheckpoint(epoch,previous?.artifact.digest??baseline.digest,previous?.artifact.checkpoint??null,nextScope,headers.slice(priorHeaders.length),seals.slice(priorSeals.length),roots);
  const historyDigest=await canonicalHash(['contract-history-review-v1',baseline.digest,prefix.digest,chain.digest,cohort.digest,{kind:'latest'},players]);
  const preview:Preview={...structuredClone(artifact),players:structuredClone(players),historyDigest,prefixDigest:prefix.digest,cutoffDigest:chain.digest,populationCount:cohort.count};
  pending.set(preview,{previous,next:{artifact:structuredClone(artifact),headers:structuredClone(headers),seals:structuredClone(seals),prefix},previewDigest:await canonicalHash(preview),guards:[...guards]});
  return preview;
 };
 const accept=async(preview:Preview):Promise<Built>=>{
  if(accepting)return invalid();
  const p=pending.get(preview);
  if(!p||p.previous!==head)return invalid();
  accepting=true;
  try{
   if(await canonicalHash(preview)!==p.previewDigest)return invalid();
   // This is a read-only certification batch (abort guards only). No
   // checkpoint INSERT, live clock advancement or production write.
   await db.batch(mode==='retained-packed'?packReviewGuards(db,p.guards):p.guards);
   head=p.next;pending.delete(preview);
   return structuredClone(head.artifact);
  }finally{accepting=false;}
 };
 return {prepare,accept,current:()=>head?structuredClone(head.artifact):null};
}
