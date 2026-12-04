/** REVIEW ONLY: bounded V3 human renewal/retraction receipt candidate.
 * No session, negotiation consent, quote, treasury or live execution authority.
 * Caller must authenticate and pin BOTH parties and finance in the final batch.
 * The reviewed activation trigger must own all signed term/event/pair writes;
 * this module produces one receipt INSERT plus exact pre/postconditions.
 * Existing HOLDs intentionally prevent it from running on deployed schema.
 */
import type {Database} from './database.ts';
import {abortUnless} from './atomic-guard.ts';
import {prepareOrderedHistoryReview} from './ordered-history-review.ts';
import {prepareOrderedRenewalReceipt,readOrderedRenewalReceipt} from './ordered-renewal-receipt.ts';
type Manifest=Parameters<typeof prepareOrderedHistoryReview>[1];
type Scope=Parameters<typeof prepareOrderedHistoryReview>[2];
const invalid=(why:string):never=>{throw Error('ordered_v3_candidate_'+why)};
const int=(x:unknown,min=0):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min;
const activeSql="SELECT 1 FROM generated_players WHERE id=? AND world_generation=? AND json_extract(payload_json,'$.career_status')='active'";
const accountSql="SELECT 1 FROM player_accounts WHERE id=? AND status='active' AND email_verified_at IS NOT NULL";
const keySql="SELECT operation_order FROM player_contract_clock_operations WHERE generation=? AND operation_key=?";
const unlockedSql=`SELECT 1 FROM world_state w WHERE w.id=1 AND w.generation=? AND w.revision=? AND w.season_number=? AND w.day=? AND w.phase='active'
 AND w.day BETWEEN 1 AND 55 AND NOT EXISTS(SELECT 1 FROM progression_daily_events d WHERE d.generation=w.generation
 AND (d.phase<>'Completed' OR (d.season=w.season_number AND d.day=w.day+1)))
 AND NOT EXISTS(SELECT 1 FROM player_contract_clock_operations WHERE generation=w.generation AND operation_key=?)`;
const termSql=`SELECT scheduled_end_tick FROM player_signed_contracts c WHERE c.id=? AND c.player_id=? AND c.world_generation=? AND c.club_key=?
 AND c.closed_tick IS NULL AND c.close_reason IS NULL AND c.clock_end_tick IS NULL AND c.clock_end_order IS NULL AND c.clock_end_event_order IS NULL AND c.clock_end_kind IS NULL
 AND NOT EXISTS(SELECT 1 FROM player_contract_clock_renewal_overrides x WHERE x.contract_id=c.id)`;
const vacantSql="SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM player_signed_contracts WHERE id=?)";
export async function prepareOrderedV3WriteCandidate(db:Database,manifest:Manifest,scopeInput:Scope,input:unknown){
 const scope={...scopeInput};
 const proof=await prepareOrderedRenewalReceipt(db,input),p=proof.receipt,q=p.request;
 if(q.generation!==scope.generation)return invalid('generation');
 // Reconstruct and pin all admitted history, not the V2 direct-column reader.
 const history=await prepareOrderedHistoryReview(db,manifest,scope,[q.playerId]);
 const saved=await db.prepare(keySql).bind(q.generation,q.operationKey).first<{operation_order:number}>();
 if(saved){
  if(!int(saved.operation_order,1)||saved.operation_order>scope.watermark)return invalid('replay_scope');
  const original=await readOrderedRenewalReceipt(db,q.generation,saved.operation_order);
  if(original.requestHash!==proof.requestHash)return invalid('idempotency_conflict');
  return {kind:'replay' as const,result:original.receipt,statements:[...history.guards,...original.guards]};
 }
 if(scope.phase!=='active'||scope.day>=56||p.observedTick!==(scope.seasonNumber-1)*56+scope.day-1||p.worldRevision!==scope.revision
 ||p.operationOrder!==scope.watermark+1||p.operationOrder>128)return invalid('clock_scope');
 const player=history.players[0],current=player.current,mandate=player.mandate;
 if(!current||current.id!==q.oldContractId||current.clubKey!==q.clubKey||!mandate)return invalid('current_scope');
 const guard=async(sql:string,args:unknown[])=>{
  if(!await db.prepare(sql).bind(...args).first())return invalid('stale_or_locked');
  return abortUnless(db,sql,args);
 };
 const guards=[...history.guards,
  await guard(activeSql,[q.playerId,q.generation]),
  await guard(accountSql,[mandate.accountId]),
  await guard(unlockedSql,[q.generation,scope.revision,scope.seasonNumber,scope.day,q.operationKey])];
 const termArgs=[q.oldContractId,q.playerId,q.generation,q.clubKey];
 const old=await db.prepare(termSql).bind(...termArgs).first<{scheduled_end_tick:number}>();
 if(!old||!int(old.scheduled_end_tick,1))return invalid('term_source');
 guards.push(abortUnless(db,'SELECT 1 FROM ('+termSql+') WHERE scheduled_end_tick=?',[...termArgs,old.scheduled_end_tick]));
 if(q.kind==='renewal'){
  const t=q.terms,start=p.observedTick+1,end=(Math.floor(start/56)+t.durationSeasons)*56;
  if(player.future||current.end.tick!==old.scheduled_end_tick||current.end.order!==0||t.signedMandateId!==mandate.id
  ||end<=old.scheduled_end_tick||t.policyVersion!=='contract-draft-v1'||![20,40].includes(t.minimumCc)||t.maximumCc!==2*t.referenceCc||t.maximumCc>1_000_000_000_000)return invalid('renewal_scope');
  guards.push(await guard(vacantSql,[p.successorContractId]));
 }else{
  // prepareOrderedRenewalReceipt already binds exact same-day V3 origin,
  // both signatures, and no intervening term event. Never retract V2.
  if(player.future?.id!==q.successorContractId||player.future.clubKey!==q.clubKey
   ||player.future.start.tick!==p.observedTick+1||player.future.start.order!==0
   ||current.end.tick!==player.future.start.tick||current.end.order!==0)return invalid('cancel_scope');
 }
 const insert=db.prepare('INSERT INTO player_contract_clock_operations(generation,operation_order,operation_key,request_hash,observed_tick,world_revision,recorded_at_ms,kind,result_json,result_digest) VALUES(?,?,?,?,?,?,?,?,?,?)')
  .bind(q.generation,p.operationOrder,q.operationKey,proof.requestHash,p.observedTick,p.worldRevision,p.recordedAtMs,q.kind,proof.resultJson,proof.resultDigest);
 return {kind:'fresh' as const,result:p,requestHash:proof.requestHash,resultDigest:proof.resultDigest,statements:[...guards,insert,...proof.guards]};
}
