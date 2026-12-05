/** REVIEW ONLY R3.1: bounded mandate operations, first free-agent signing, original release, club transfer and precontract signing on mixed history.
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
 // No re-acquisition of a closed history, legacy transfer, re-signing or
 // other term actions. V3 renewals retain their own canonical candidate.
 if(!['mandate_acquire','mandate_transfer','free_agent_sign','mutual_release','transfer','precontract_sign'].includes(request.action.kind))return invalid('kind_hold');
 const {generation,playerId,operationKey,consentDigest,action}=request;
 const requestHash=await canonicalHash(['contract-structural-request-v2',request]);
 const admission=await prepareOrderedMixedAdmission(db,manifest,scope,{generation,playerId,operationKey,requestHash,version:'v2',kind:action.kind});
 if(admission.kind==='replay'){
  if(admission.version!=='v2'||admission.receipt.consentDigest!==consentDigest)return invalid('replay_scope');
  return {kind:'replay' as const,result:admission.receipt,statements:admission.guards};
 }
 const player=admission.history.players[0];
 const mandate=player.mandate;
 if(player.playerId!==playerId)return invalid('player_scope');
 const guard=async(sql:string,args:unknown[])=>{
  if(!await db.prepare(sql).bind(...args).first())return invalid('stale_or_locked');
  return abortUnless(db,sql,args);
 };
 const order=admission.operationOrder,tick=admission.observedTick;
 const guards=[...admission.guards];
 const result:StructuralReceipt={schema:'contract-facts-v2',generation,playerId,kind:action.kind,operationOrder:order,observedTick:tick,worldRevision:scope.revision,consentDigest,oldContractId:null,oldMandateId:null,termClosure:null,mandateClosure:null,newTerm:null,newMandate:null,signingKey:null,acquisitionKey:null};
 if(action.kind==='mutual_release'||action.kind==='transfer'||action.kind==='precontract_sign'){
  // First release increment matches the certified original-term writer.
  // Never infer that a V3 successor or a canceled history can be closed
  // merely because the current projection has no binding future.
  const current=player.current;
  if(!current||player.future)return invalid(action.kind==='transfer'?'transfer_scope':action.kind==='precontract_sign'?'precontract_scope':'release_scope');
  if(action.kind==='precontract_sign'&&(!('terms' in action)||current.clubKey===action.terms.clubKey||scope.day<32||scope.day>55||current.end.tick!==scope.seasonNumber*56||current.end.order!==0))return invalid('precontract_scope');
  if(action.kind==='transfer'&&(!('terms' in action)||current.clubKey===action.terms.clubKey||!(scope.day<=12||scope.day>=32&&scope.day<=34)))return invalid('transfer_scope');
  if(mandate)guards.push(await guard(accountSql,[mandate.accountId]));
  else guards.push(await guard(vacantSql,[generation,playerId]));
  guards.push(await guard(`SELECT 1 FROM player_signed_contracts c WHERE c.id=? AND c.world_generation=? AND c.player_id=? AND c.club_key=?
   AND c.clock_signed_order=0 AND c.clock_start_order=0 AND c.start_tick=? AND c.start_tick<=? AND c.scheduled_end_tick=? AND c.scheduled_end_tick>?
   AND c.closed_tick IS NULL AND c.close_reason IS NULL AND c.clock_end_tick IS NULL AND c.clock_end_order IS NULL AND c.clock_end_event_order IS NULL AND c.clock_end_kind IS NULL
   AND (SELECT COUNT(*) FROM player_signed_contracts x WHERE x.player_id=c.player_id)=1
   AND NOT EXISTS(SELECT 1 FROM pc_contract_term_events e WHERE e.generation=c.world_generation AND (e.contract_id=c.id OR e.successor_contract_id=c.id))
   AND NOT EXISTS(SELECT 1 FROM player_contract_clock_renewal_overrides x WHERE x.generation=c.world_generation AND x.contract_id=c.id)`,
   [current.id,generation,playerId,current.clubKey,current.start.tick,tick,current.end.tick,tick]));
  if(action.kind!=='precontract_sign'){result.oldContractId=current.id;result.termClosure={id:current.id,tick,order,kind:action.kind==='transfer'?'transfer':'release',storage:'primary'};}
  if((action.kind==='transfer'||action.kind==='precontract_sign')&&'terms' in action){
   const t=action.terms;
   if((mandate===null)!==(t.aiDemandCc!==null))return invalid('quote_representation');
   const start=action.kind==='precontract_sign'?current.end.tick:tick,startOrder=action.kind==='precontract_sign'?0:order;
   const end=(Math.floor(start/56)+t.durationSeasons)*56;
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=start)return invalid('coordinate');
   result.newTerm=[playerId,t.clubKey,start,startOrder,t.durationSeasons,end,t.annualSalaryCc,t.minimumCc,t.referenceCc,t.maximumCc,t.policyVersion,mandate?.id??null,t.aiDemandCc];
   result.signingKey='pc-clock:'+generation+':'+order+':term';
  }
 }else if(action.kind==='free_agent_sign'&&'terms' in action){
  // First-ever signature only. A retired or previously signed player may
  // not be treated as a first-time free agent based on the projection alone.
  if(player.current||player.future)return invalid('binding_term');
  guards.push(await guard("SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM player_signed_contracts WHERE player_id=?)",[playerId]));
  const t=action.terms;
  if((mandate===null)!==(t.aiDemandCc!==null))return invalid('quote_representation');
  if(mandate)guards.push(await guard(accountSql,[mandate.accountId]));
  else guards.push(await guard(vacantSql,[generation,playerId]));
  const start=tick+1,end=(Math.floor(start/56)+t.durationSeasons)*56;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||end<=start)return invalid('coordinate');
  result.newTerm=[playerId,t.clubKey,start,0,t.durationSeasons,end,t.annualSalaryCc,t.minimumCc,t.referenceCc,t.maximumCc,t.policyVersion,mandate?.id??null,t.aiDemandCc];
  result.signingKey='pc-clock:'+generation+':'+order+':term';
 }else if('accountId' in action){
  if((action.kind==='mandate_acquire')!==!mandate||mandate?.accountId===action.accountId)return invalid('mandate_scope');
  guards.push(await guard(accountSql,[action.accountId]));
  if(mandate){
   guards.push(await guard(accountSql,[mandate.accountId]),await guard(transferSql,[mandate.id,generation,playerId,mandate.accountId,mandate.start.tick,mandate.start.order,tick,order]));
   result.oldMandateId=mandate.id;result.mandateClosure={id:mandate.id,tick,order,kind:'transfer'};
  }else guards.push(await guard(vacantSql,[generation,playerId]));
  result.newMandate=[playerId,action.accountId,tick];result.acquisitionKey='pc-clock:'+generation+':'+order+':mandate';
 }else return invalid('kind_hold');
 const candidate=await prepareOrderedStructuralReceiptBatch(db,request,result,recordedAtMs,guards);
 // A V2 operation must not own a V3 term event, even with a complete pair.
 return {...candidate,statements:[...candidate.statements,abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM pc_contract_term_events WHERE generation=? AND operation_order=?)',[generation,order])]};
}
