/** REVIEW ONLY R3.1: bounded mandate acquisition and transfer on mixed history.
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
// Match the certified disposable transfer writer: only an open, post-epoch
// receipt-owned mandate can be replaced. Legacy/retirement paths stay HOLD.
const transferSql=`SELECT 1 FROM player_agent_mandates m WHERE m.id=? AND m.world_generation=? AND m.player_id=? AND m.account_id=?
 AND m.clock_start_order>0 AND m.start_tick=? AND m.clock_start_order=? AND (m.start_tick,m.clock_start_order)<(?,?)
 AND m.end_tick IS NULL AND m.clock_end_tick IS NULL AND m.clock_end_order IS NULL AND m.clock_end_event_order IS NULL AND m.clock_end_kind IS NULL
 AND NOT EXISTS(SELECT 1 FROM player_agent_mandates x WHERE x.world_generation=m.world_generation AND x.player_id=m.player_id AND x.id<>m.id AND x.end_tick IS NULL AND x.clock_end_kind IS NULL)`;
export async function prepareOrderedMixedV2WriteCandidate(db:Database,manifest:Manifest,scopeInput:Scope,input:StructuralRequest,recordedAtMs:number){
 const scope={...scopeInput},request=normalizeOrderedStructuralRequest(input);
 if(!Number.isSafeInteger(recordedAtMs)||recordedAtMs<1)return invalid('time');
 // No re-acquisition of a closed history, legacy transfer or term actions.
 if(request.action.kind!=='mandate_acquire'&&request.action.kind!=='mandate_transfer')return invalid('kind_hold');
 const {generation,playerId,operationKey,consentDigest,action}=request;
 const requestHash=await canonicalHash(['contract-structural-request-v2',request]);
 const admission=await prepareOrderedMixedAdmission(db,manifest,scope,{generation,playerId,operationKey,requestHash,version:'v2',kind:action.kind});
 if(admission.kind==='replay'){
  if(admission.version!=='v2'||admission.receipt.consentDigest!==consentDigest)return invalid('replay_scope');
  return {kind:'replay' as const,result:admission.receipt,statements:admission.guards};
 }
 const player=admission.history.players[0];
 const mandate=player.mandate;
 if(player.playerId!==playerId||(action.kind==='mandate_acquire')!==!mandate||mandate?.accountId===action.accountId)return invalid('mandate_scope');
 const guard=async(sql:string,args:unknown[])=>{
  if(!await db.prepare(sql).bind(...args).first())return invalid('stale_or_locked');
  return abortUnless(db,sql,args);
 };
 const order=admission.operationOrder,tick=admission.observedTick;
 const guards=[...admission.guards,await guard(accountSql,[action.accountId])];
 if(mandate){
  guards.push(await guard(accountSql,[mandate.accountId]),await guard(transferSql,[mandate.id,generation,playerId,mandate.accountId,mandate.start.tick,mandate.start.order,tick,order]));
 }else guards.push(await guard(vacantSql,[generation,playerId]));
 const result:StructuralReceipt={schema:'contract-facts-v2',generation,playerId,kind:action.kind,operationOrder:order,observedTick:tick,worldRevision:scope.revision,consentDigest,oldContractId:null,oldMandateId:mandate?.id??null,termClosure:null,mandateClosure:mandate?{id:mandate.id,tick,order,kind:'transfer'}:null,newTerm:null,newMandate:[playerId,action.accountId,tick],signingKey:null,acquisitionKey:'pc-clock:'+generation+':'+order+':mandate'};
 const candidate=await prepareOrderedStructuralReceiptBatch(db,request,result,recordedAtMs,guards);
 // A V2 mandate must not own a V3 term event, even with a complete pair.
 return {...candidate,statements:[...candidate.statements,abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM pc_contract_term_events WHERE generation=? AND operation_order=?)',[generation,order])]};
}
