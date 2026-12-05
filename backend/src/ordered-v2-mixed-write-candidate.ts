/** REVIEW ONLY R3.1: bounded first mandate acquisition on mixed history.
 * No session, negotiation, treasury, or live writer authority. The caller
 * must consume every guard in one atomic batch with approved SQL.
 * No change to the existing V2 fresh admission or deployed HOLDs. */
import type {Database} from './database.ts';
import {abortUnless} from './atomic-guard.ts';
import {canonicalHash} from './catalogue-snapshot.ts';
import {prepareOrderedMixedAdmission} from './ordered-mixed-admission.ts';
import {normalizeOrderedStructuralRequest,prepareOrderedStructuralReceiptBatch,type StructuralRequest,type StructuralReceipt} from './ordered-contract-fact-plan.ts';
type Manifest=Parameters<typeof prepareOrderedMixedAdmission>[1];
type Scope=Parameters<typeof prepareOrderedMixedAdmission>[2];
const invalid=(why:string):never=>{throw Error('ordered_v2_mixed_candidate_'+why)};
const accountSql="SELECT 1 FROM player_accounts WHERE id=? AND status='active' AND email_verified_at IS NOT NULL";
const vacantSql="SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM player_agent_mandates WHERE world_generation=? AND player_id=?)";
export async function prepareOrderedMixedV2WriteCandidate(db:Database,manifest:Manifest,scopeInput:Scope,input:StructuralRequest,recordedAtMs:number){
 const scope={...scopeInput},request=normalizeOrderedStructuralRequest(input);
 if(!Number.isSafeInteger(recordedAtMs)||recordedAtMs<1)return invalid('time');
 // First increment intentionally excludes transfer/re-acquisition and all
 // term operations. Never route unsupported V2 renewal through this adapter.
 if(request.action.kind!=='mandate_acquire')return invalid('kind_hold');
 const {generation,playerId,operationKey,consentDigest,action}=request;
 const requestHash=await canonicalHash(['contract-structural-request-v2',request]);
 const admission=await prepareOrderedMixedAdmission(db,manifest,scope,{generation,playerId,operationKey,requestHash,version:'v2',kind:action.kind});
 if(admission.kind==='replay'){
  if(admission.version!=='v2'||admission.receipt.consentDigest!==consentDigest)return invalid('replay_scope');
  return {kind:'replay' as const,result:admission.receipt,statements:admission.guards};
 }
 const player=admission.history.players[0];
 if(player.playerId!==playerId||player.mandate)return invalid('mandate_scope');
 const guard=async(sql:string,args:unknown[])=>{
  if(!await db.prepare(sql).bind(...args).first())return invalid('stale_or_locked');
  return abortUnless(db,sql,args);
 };
 const guards=[...admission.guards,await guard(accountSql,[action.accountId]),await guard(vacantSql,[generation,playerId])];
 const order=admission.operationOrder,tick=admission.observedTick;
 const result:StructuralReceipt={schema:'contract-facts-v2',generation,playerId,kind:action.kind,operationOrder:order,observedTick:tick,worldRevision:scope.revision,consentDigest,oldContractId:null,oldMandateId:null,termClosure:null,mandateClosure:null,newTerm:null,newMandate:[playerId,action.accountId,tick],signingKey:null,acquisitionKey:'pc-clock:'+generation+':'+order+':mandate'};
 const candidate=await prepareOrderedStructuralReceiptBatch(db,request,result,recordedAtMs,guards);
 // A V2 mandate must not own a V3 term event, even with a complete pair.
 return {...candidate,statements:[...candidate.statements,abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM pc_contract_term_events WHERE generation=? AND operation_order=?)',[generation,order])]};
}
