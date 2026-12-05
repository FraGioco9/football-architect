/** REVIEW ONLY R3.1: bounded mandate operations, first free-agent signing, original/effective V3 release, club transfer, precontract signing, dissolution and bounded effective-renewal re-sign and original-term closure and re-sign after bounded V3 retractions (including effective successor lineage) on mixed history.
 * No session, negotiation, treasury, or live writer authority. The caller
 * must consume every guard in one atomic batch with approved SQL.
 * No change to the existing V2 fresh admission or deployed HOLDs. */
import type {Database} from './database.ts';
import {abortUnless} from './atomic-guard.ts';
import {canonicalHash} from './catalogue-snapshot.ts';
import {prepareOrderedMixedAdmission} from './ordered-mixed-admission.ts';
import {readOrderedRenewalReceipt} from './ordered-renewal-receipt.ts';
import {normalizeOrderedStructuralRequest,prepareOrderedStructuralReceiptBatch,prepareOrderedV2ReceiptEvidence,type StructuralRequest,type StructuralReceipt} from './ordered-contract-fact-plan.ts';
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
 // No re-acquisition of a closed mandate history, legacy transfer or
 // arbitrary re-signing. V3 renewals retain their own canonical candidate.
 if(!['mandate_acquire','mandate_transfer','free_agent_sign','mutual_release','transfer','precontract_sign','precontract_dissolve'].includes(request.action.kind))return invalid('kind_hold');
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
 // Verify complete bounded original-term retraction lineage, including
 // exact global cardinality for this player's terms/edges. Two pairs is a
 // review resource bound, not a commercial rule or an unrestricted writer.
 const canceledProof=async(original:{id:number;clubKey:string;start:number;end:number},closed?:{tick:number;order:number},effective?:{order:number;tick:number})=>{
  const canceledSql=`SELECT n.id AS successor_id,e.operation_order AS renewal_order,z.operation_order AS cancel_order,e.effective_tick AS start_tick,
    (SELECT COUNT(*) FROM player_signed_contracts x WHERE x.player_id=c.player_id) AS term_count,
    (SELECT COUNT(*) FROM pc_contract_term_events x WHERE x.generation=c.world_generation AND (x.contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=c.player_id) OR x.successor_contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=c.player_id))) AS edge_count
    FROM player_signed_contracts c JOIN player_signed_contracts n ON n.world_generation=c.world_generation AND n.player_id=c.player_id AND n.id<>c.id
    JOIN pc_contract_term_events e ON e.generation=c.world_generation AND e.contract_id=c.id AND e.successor_contract_id=n.id AND e.operation_order=n.clock_signed_order
    JOIN pc_contract_term_events z ON z.generation=e.generation AND z.retracts_renewal_order=e.operation_order AND z.contract_id=c.id AND z.successor_contract_id=n.id
    WHERE c.id=? AND c.world_generation=? AND c.player_id=? AND c.club_key=?
    AND c.clock_signed_order=0 AND c.clock_start_order=0 AND c.start_tick=? AND c.start_tick<=? AND c.scheduled_end_tick=? AND c.closed_tick IS NULL AND c.close_reason IS NULL
    AND ${closed?'c.clock_end_kind=\'release\' AND c.clock_end_tick=? AND c.clock_end_order=? AND c.clock_end_event_order=?':(effective?'1=1':'c.scheduled_end_tick>?')+' AND c.clock_end_tick IS NULL AND c.clock_end_order IS NULL AND c.clock_end_event_order IS NULL AND c.clock_end_kind IS NULL'}
    AND n.clock_signed_order>0 AND n.clock_start_order=0 AND n.club_key=c.club_key AND n.start_tick=e.effective_tick
    AND n.closed_tick IS NULL AND n.close_reason IS NULL AND n.clock_end_tick IS NULL AND n.clock_end_order IS NULL AND n.clock_end_event_order IS NULL AND n.clock_end_kind IS NULL
    AND e.kind='renewal' AND e.effective_order=0 AND e.retracts_renewal_order IS NULL
    AND z.kind='renewal_cancel' AND z.operation_order>e.operation_order AND z.operation_order<? AND z.effective_order=z.operation_order AND z.effective_tick<=?
    AND NOT EXISTS(SELECT 1 FROM player_contract_clock_renewal_overrides x WHERE x.generation=c.world_generation AND x.contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=c.player_id))`;
  const args=[original.id,generation,playerId,original.clubKey,original.start,tick,original.end,...(closed?[closed.tick,closed.order,closed.order]:effective?[]:[tick]),effective?.order??closed?.order??order,effective?.tick??tick];
  const pairs=(await db.prepare(canceledSql+' ORDER BY renewal_order').bind(...args).all<{successor_id:number;renewal_order:number;cancel_order:number;start_tick:number;term_count:number;edge_count:number}>()).results;
  if(!pairs.length)return 0;
  if(!mandate||pairs.length>2||new Set(pairs.map(p=>p.successor_id)).size!==pairs.length||pairs.some(p=>p.term_count!==pairs.length+1+(effective?1:0)||p.edge_count!==pairs.length*2+(effective?1:0)))return invalid('canceled_scope');
  for(const pair of pairs){
   if(!Number.isSafeInteger(pair.renewal_order)||!Number.isSafeInteger(pair.cancel_order))return invalid('canceled_scope');
   const origin=await readOrderedRenewalReceipt(db,generation,pair.renewal_order),p=origin.receipt,q=p.request;
   const retract=await readOrderedRenewalReceipt(db,generation,pair.cancel_order),v=retract.receipt,w=v.request;
   if(q.kind!=='renewal'||w.kind!=='renewal_cancel'||q.playerId!==playerId||w.playerId!==playerId||q.oldContractId!==original.id||w.oldContractId!==original.id||q.clubKey!==original.clubKey||w.clubKey!==original.clubKey||q.terms.signedMandateId!==mandate.id||p.successorContractId!==pair.successor_id||v.successorContractId!==pair.successor_id||w.renewalOrder!==pair.renewal_order||p.observedTick+1!==pair.start_tick||v.observedTick!==p.observedTick||v.observedTick>tick||(closed&&v.observedTick>closed.tick))return invalid('canceled_scope');
   guards.push(...origin.guards,...retract.guards,await guard('SELECT 1 FROM ('+canceledSql+') WHERE successor_id=? AND renewal_order=? AND cancel_order=? AND start_tick=? AND term_count=? AND edge_count=?',[...args,pair.successor_id,pair.renewal_order,pair.cancel_order,pair.start_tick,pair.term_count,pair.edge_count]));
  }
  return pairs.length;
 };
 const effectiveSiblings=async(originalId:number,clubKey:string,renewalOrder:number,renewalTick:number)=>{
  const original=await db.prepare('SELECT start_tick,scheduled_end_tick FROM player_signed_contracts WHERE id=? AND world_generation=? AND player_id=? AND club_key=? AND clock_signed_order=0').bind(originalId,generation,playerId,clubKey).first<{start_tick:number;scheduled_end_tick:number}>();
  if(!original)return invalid('renewed_scope');
  return canceledProof({id:originalId,clubKey,start:original.start_tick,end:original.scheduled_end_tick},undefined,{order:renewalOrder,tick:renewalTick});
 };
 if(action.kind==='precontract_dissolve'){
  const current=player.current,future=player.future;
  if(!current||!future||future.start.tick<=tick||future.start.order!==0||current.end.tick!==future.start.tick||current.end.order!==0||current.clubKey===future.clubKey)return invalid('dissolution_scope');
  if(mandate)guards.push(await guard(accountSql,[mandate.accountId]));
  else guards.push(await guard(vacantSql,[generation,playerId]));
  // The mixed prefix already certifies all receipt-owned facts. Explicitly
  // bind the future signature to its own completed V2 precontract, not
  // to a V3 renewal or a different kind of future signature.
  const source=await db.prepare('SELECT clock_signed_order FROM player_signed_contracts WHERE id=? AND world_generation=? AND player_id=?').bind(future.id,generation,playerId).first<{clock_signed_order:number}>();
  if(!source||!Number.isSafeInteger(source.clock_signed_order)||source.clock_signed_order<=0||source.clock_signed_order>=order)return invalid('dissolution_scope');
  const proof=await prepareOrderedV2ReceiptEvidence(db,generation,source.clock_signed_order);
  if(proof.receipt.kind!=='precontract_sign'||proof.receipt.playerId!==playerId||proof.successorContractId!==future.id||proof.receipt.observedTick>tick)return invalid('dissolution_scope');
  guards.push(...proof.guards);
  guards.push(await guard(`SELECT 1 FROM player_signed_contracts c JOIN player_signed_contracts a ON a.world_generation=c.world_generation AND a.player_id=c.player_id AND a.id<>c.id
   WHERE c.id=? AND c.world_generation=? AND c.player_id=? AND c.club_key=? AND c.clock_signed_order=? AND c.clock_start_order=0 AND c.start_tick=? AND c.start_tick>?
   AND c.scheduled_end_tick=? AND c.closed_tick IS NULL AND c.close_reason IS NULL AND c.clock_end_kind IS NULL AND c.clock_end_tick IS NULL AND c.clock_end_order IS NULL AND c.clock_end_event_order IS NULL
   AND a.id=? AND a.club_key=? AND a.clock_signed_order=0 AND a.clock_start_order=0 AND a.start_tick=? AND a.start_tick<=? AND a.scheduled_end_tick=c.start_tick
   AND a.closed_tick IS NULL AND a.close_reason IS NULL AND a.clock_end_kind IS NULL AND a.clock_end_tick IS NULL AND a.clock_end_order IS NULL AND a.clock_end_event_order IS NULL
   AND (SELECT COUNT(*) FROM player_signed_contracts x WHERE x.player_id=c.player_id)=2
   AND NOT EXISTS(SELECT 1 FROM pc_contract_term_events e WHERE e.generation=c.world_generation AND (e.contract_id IN (a.id,c.id) OR e.successor_contract_id IN (a.id,c.id)))
   AND NOT EXISTS(SELECT 1 FROM player_contract_clock_renewal_overrides x WHERE x.generation=c.world_generation AND x.contract_id IN (a.id,c.id))`,
   [future.id,generation,playerId,future.clubKey,source.clock_signed_order,future.start.tick,tick,future.end.tick,current.id,current.clubKey,current.start.tick,tick]));
  result.oldContractId=future.id;result.termClosure={id:future.id,tick,order,kind:'future_dissolution',storage:'primary'};
 }else if(action.kind==='mutual_release'||action.kind==='transfer'||action.kind==='precontract_sign'){
  // First release increment matches the certified original-term writer.
  // Never infer that a V3 successor or a canceled history can be closed
  // merely because the current projection has no binding future.
  const current=player.current;
  if(!current||player.future)return invalid(action.kind==='transfer'?'transfer_scope':action.kind==='precontract_sign'?'precontract_scope':'release_scope');
  if(action.kind==='precontract_sign'&&(!('terms' in action)||current.clubKey===action.terms.clubKey||scope.day<32||scope.day>55||current.end.tick!==scope.seasonNumber*56||current.end.order!==0))return invalid('precontract_scope');
  if(action.kind==='transfer'&&(!('terms' in action)||current.clubKey===action.terms.clubKey||!(scope.day<=12||scope.day>=32&&scope.day<=34)))return invalid('transfer_scope');
  if(mandate)guards.push(await guard(accountSql,[mandate.accountId]));
  else guards.push(await guard(vacantSql,[generation,playerId]));
  // Shared bounded source proof for release/transfer of a single effective
  // V3 successor with up to two independently certified canceled siblings.
  const source=await db.prepare('SELECT clock_signed_order FROM player_signed_contracts WHERE id=? AND world_generation=? AND player_id=?').bind(current.id,generation,playerId).first<{clock_signed_order:number}>();
  if(!source)return invalid('stale_or_locked');
  if((action.kind==='mutual_release'||action.kind==='transfer')&&source.clock_signed_order>0){
   if(!mandate||current.start.order!==0||current.end.order!==0||source.clock_signed_order>=order)return invalid(action.kind==='transfer'?'renewed_transfer_scope':'renewed_release_scope');
   const proof=await readOrderedRenewalReceipt(db,generation,source.clock_signed_order),p=proof.receipt,q=p.request;
   if(q.kind!=='renewal'||q.playerId!==playerId||q.clubKey!==current.clubKey||p.successorContractId!==current.id||q.terms.signedMandateId!==mandate.id||p.observedTick+1!==current.start.tick||current.start.tick>tick||current.end.tick<=tick)return invalid(action.kind==='transfer'?'renewed_transfer_scope':'renewed_release_scope');
   guards.push(...proof.guards);
   const siblings=await effectiveSiblings(q.oldContractId,current.clubKey,source.clock_signed_order,p.observedTick);
   guards.push(await guard(`SELECT 1 FROM player_signed_contracts c JOIN player_signed_contracts a ON a.world_generation=c.world_generation AND a.player_id=c.player_id AND a.id<>c.id
    WHERE c.id=? AND c.world_generation=? AND c.player_id=? AND c.club_key=? AND c.clock_signed_order=? AND c.clock_start_order=0 AND c.start_tick=? AND c.scheduled_end_tick=?
    AND c.closed_tick IS NULL AND c.close_reason IS NULL AND c.clock_end_kind IS NULL AND c.clock_end_tick IS NULL AND c.clock_end_order IS NULL AND c.clock_end_event_order IS NULL
    AND a.id=? AND a.club_key=c.club_key AND a.clock_signed_order=0 AND a.clock_start_order=0 AND a.closed_tick IS NULL AND a.close_reason IS NULL AND a.clock_end_kind IS NULL AND a.clock_end_tick IS NULL AND a.clock_end_order IS NULL AND a.clock_end_event_order IS NULL
    AND (SELECT COUNT(*) FROM player_signed_contracts x WHERE x.player_id=c.player_id)=?
    AND (SELECT COUNT(*) FROM pc_contract_term_events e WHERE e.generation=c.world_generation AND (e.contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=c.player_id) OR e.successor_contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=c.player_id)))=?
    AND NOT EXISTS(SELECT 1 FROM player_contract_clock_renewal_overrides x WHERE x.generation=c.world_generation AND x.contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=c.player_id))`,
    [current.id,generation,playerId,current.clubKey,source.clock_signed_order,current.start.tick,current.end.tick,q.oldContractId,2+siblings,1+2*siblings]));
  }else{
   const canceled=action.kind!=='precontract_sign'&&await canceledProof({id:current.id,clubKey:current.clubKey,start:current.start.tick,end:current.end.tick});
   if(!canceled)guards.push(await guard(`SELECT 1 FROM player_signed_contracts c WHERE c.id=? AND c.world_generation=? AND c.player_id=? AND c.club_key=?
   AND c.clock_signed_order=0 AND c.clock_start_order=0 AND c.start_tick=? AND c.start_tick<=? AND c.scheduled_end_tick=? AND c.scheduled_end_tick>?
   AND c.closed_tick IS NULL AND c.close_reason IS NULL AND c.clock_end_tick IS NULL AND c.clock_end_order IS NULL AND c.clock_end_event_order IS NULL AND c.clock_end_kind IS NULL
   AND (SELECT COUNT(*) FROM player_signed_contracts x WHERE x.player_id=c.player_id)=1
   AND NOT EXISTS(SELECT 1 FROM pc_contract_term_events e WHERE e.generation=c.world_generation AND (e.contract_id=c.id OR e.successor_contract_id=c.id))
   AND NOT EXISTS(SELECT 1 FROM player_contract_clock_renewal_overrides x WHERE x.generation=c.world_generation AND x.contract_id=c.id)`,
   [current.id,generation,playerId,current.clubKey,current.start.tick,tick,current.end.tick,tick]));
  }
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
  if(player.current||player.future)return invalid('binding_term');
  // A vacant projection alone is never sufficient. Admit first signature or
  // precisely one effective V3 successor with a completed V2 primary release.
  // Up to two certified canceled siblings; changed mandates and arbitrary histories HOLD.
  const sourceSql=`SELECT r.id AS released_id,a.id AS original_id,r.club_key,r.clock_signed_order AS renewal_order,r.clock_end_event_order AS release_order,r.start_tick,r.clock_end_tick AS release_tick
   FROM player_signed_contracts r JOIN player_signed_contracts a ON a.world_generation=r.world_generation AND a.player_id=r.player_id AND a.id<>r.id
   JOIN pc_contract_term_events e ON e.generation=r.world_generation AND e.contract_id=a.id AND e.successor_contract_id=r.id AND e.operation_order=r.clock_signed_order
   WHERE r.world_generation=? AND r.player_id=? AND r.clock_end_tick<=? AND r.clock_end_event_order<?
   AND r.clock_signed_order>0 AND r.clock_signed_order<r.clock_end_event_order AND r.clock_start_order=0
   AND r.closed_tick IS NULL AND r.close_reason IS NULL AND r.clock_end_kind='release' AND r.clock_end_order=r.clock_end_event_order
   AND r.start_tick<=r.clock_end_tick AND r.clock_end_tick<r.scheduled_end_tick
   AND a.clock_signed_order=0 AND a.clock_start_order=0 AND a.club_key=r.club_key
   AND a.closed_tick IS NULL AND a.close_reason IS NULL AND a.clock_end_kind IS NULL AND a.clock_end_tick IS NULL AND a.clock_end_order IS NULL AND a.clock_end_event_order IS NULL
   AND e.kind='renewal' AND e.effective_tick=r.start_tick AND e.effective_order=0 AND e.retracts_renewal_order IS NULL
   AND NOT EXISTS(SELECT 1 FROM pc_contract_term_events z WHERE z.generation=r.world_generation AND z.kind='renewal_cancel' AND z.retracts_renewal_order=r.clock_signed_order)
   AND NOT EXISTS(SELECT 1 FROM player_contract_clock_renewal_overrides x WHERE x.generation=r.world_generation AND x.contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=r.player_id))`;
  const sourceArgs=[generation,playerId,tick,order];
  const source=await db.prepare(sourceSql).bind(...sourceArgs).first<{released_id:number;original_id:number;club_key:string;renewal_order:number;release_order:number;start_tick:number;release_tick:number}>();
  if(!source){
   const originalSql=`SELECT id,club_key,start_tick,scheduled_end_tick,clock_end_tick,clock_end_event_order FROM player_signed_contracts
    WHERE world_generation=? AND player_id=? AND clock_signed_order=0 AND clock_start_order=0 AND clock_end_kind='release'
    AND closed_tick IS NULL AND close_reason IS NULL AND clock_end_tick<=? AND clock_end_order=clock_end_event_order AND clock_end_event_order<?
    AND start_tick<=clock_end_tick AND clock_end_tick<scheduled_end_tick`;
   const originalArgs=[generation,playerId,tick,order];
   const original=await db.prepare(originalSql).bind(...originalArgs).first<{id:number;club_key:string;start_tick:number;scheduled_end_tick:number;clock_end_tick:number;clock_end_event_order:number}>();
   if(!original)guards.push(await guard("SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM player_signed_contracts WHERE player_id=?)",[playerId]));
   else{
    const release=await prepareOrderedV2ReceiptEvidence(db,generation,original.clock_end_event_order),c=release.receipt;
    if(c.kind!=='mutual_release'||c.playerId!==playerId||c.oldContractId!==original.id||c.observedTick!==original.clock_end_tick||c.termClosure?.id!==original.id||c.termClosure.kind!=='release'||c.termClosure.storage!=='primary'||c.termClosure.order!==original.clock_end_event_order||c.termClosure.tick!==original.clock_end_tick)return invalid('resign_scope');
    if(!await canceledProof({id:original.id,clubKey:original.club_key,start:original.start_tick,end:original.scheduled_end_tick},{tick:original.clock_end_tick,order:original.clock_end_event_order}))return invalid('resign_scope');
    guards.push(...release.guards,await guard('SELECT 1 FROM ('+originalSql+') WHERE id=? AND club_key=? AND start_tick=? AND scheduled_end_tick=? AND clock_end_tick=? AND clock_end_event_order=?',[...originalArgs,original.id,original.club_key,original.start_tick,original.scheduled_end_tick,original.clock_end_tick,original.clock_end_event_order]));
   }
  }else{
   if(!mandate||!Number.isSafeInteger(source.renewal_order)||!Number.isSafeInteger(source.release_order))return invalid('resign_scope');
   const renewal=await readOrderedRenewalReceipt(db,generation,source.renewal_order),p=renewal.receipt,q=p.request;
   if(q.kind!=='renewal'||q.playerId!==playerId||q.oldContractId!==source.original_id||q.clubKey!==source.club_key||q.terms.signedMandateId!==mandate.id||p.successorContractId!==source.released_id||p.observedTick+1!==source.start_tick)return invalid('resign_scope');
   const release=await prepareOrderedV2ReceiptEvidence(db,generation,source.release_order),c=release.receipt;
   if(c.kind!=='mutual_release'||c.playerId!==playerId||c.oldContractId!==source.released_id||c.observedTick!==source.release_tick||c.termClosure?.id!==source.released_id||c.termClosure.kind!=='release'||c.termClosure.storage!=='primary'||c.termClosure.order!==source.release_order||c.termClosure.tick!==source.release_tick)return invalid('resign_scope');
   const siblings=await effectiveSiblings(source.original_id,source.club_key,source.renewal_order,p.observedTick);
   guards.push(...renewal.guards,...release.guards,await guard('SELECT 1 FROM ('+sourceSql+') WHERE released_id=? AND original_id=? AND club_key=? AND renewal_order=? AND release_order=? AND start_tick=? AND release_tick=?',[...sourceArgs,source.released_id,source.original_id,source.club_key,source.renewal_order,source.release_order,source.start_tick,source.release_tick]));
   guards.push(await guard(`SELECT 1 WHERE (SELECT COUNT(*) FROM player_signed_contracts WHERE player_id=?)=?
    AND (SELECT COUNT(*) FROM pc_contract_term_events e WHERE e.generation=? AND (e.contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=?) OR e.successor_contract_id IN (SELECT id FROM player_signed_contracts WHERE player_id=?)))=?`,[playerId,2+siblings,generation,playerId,playerId,1+2*siblings]));
  }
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
