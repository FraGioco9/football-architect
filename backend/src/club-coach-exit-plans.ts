/** Unwired exit plans. NEVER commit these effects separately from the required
 * ledger, payday, invitation/Inbox and (for acquisition) custody fulfillment.
 * This module does not grant custody or authorize a commercial transaction. */
import {ApiError} from './errors.ts';
import {hashText} from './auth.ts';
import type {Database,Statement} from './database.ts';
import {abortUnless} from './atomic-guard.ts';
import {readClubAuthority,clubSessionGuard,type ClubSessionIdentity} from './club-role-authority.ts';
import {authorizeCoachExit,type CoachExit} from './club-coach-exit-policy.ts';
import {prepareTerminationEvidence,prepareTerminationPosting} from './club-coach-termination-plans.ts';
type Term={id:string;club_key:string;coach_id:string;generation:string;version:number;annual_salary_base:number;start_season:number;start_day:number;first_payday_tick:number;end_season:number;signed_at:number};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fields='id,club_key,coach_id,generation,version,annual_salary_base,start_season,start_day,first_payday_tick,end_season,signed_at';
const keys=fields.split(',') as (keyof Term)[];
const stale=()=>new ApiError(409,'stale_coach_contract');
export async function prepareCoachExit(db:Database,session:ClubSessionIdentity,input:{contractId:string;expectedVersion:number;action:CoachExit;requestKey:string;confirmed:boolean},now:number){
 if(!uuid.test(input.contractId)||!uuid.test(input.requestKey)||!Number.isSafeInteger(input.expectedVersion)||input.expectedVersion<1||
 !Number.isSafeInteger(now)||now<=0||typeof input.confirmed!=='boolean'||!['resigned','dismissed','license_acquired'].includes(input.action))throw new ApiError(422,'invalid_coach_exit');
 const actor=session.actor.id;
 const eventId='coach-exit:'+await hashText(JSON.stringify([actor,input.requestKey.toLowerCase()]));
 const hash=await hashText(JSON.stringify([input.contractId,input.expectedVersion,input.action,input.confirmed]));
 const prior=await db.batch([clubSessionGuard(db,session,now),db.prepare('SELECT actor_id,request_hash,contract_id,kind FROM club_coach_events WHERE id=?').bind(eventId)]);
 if(prior[1].results.length){
  const row=prior[1].results[0];
  if(row.actor_id!==actor||row.request_hash!==hash||row.contract_id!==input.contractId||row.kind!==input.action)throw new ApiError(409,'coach_request_conflict');
  return {replay:true,eventId} as const;
 }
 const term=await db.prepare('SELECT '+fields+' FROM club_coach_contracts WHERE id=? AND closed_at IS NULL').bind(input.contractId).first<Term>();
 if(!term||term.version!==input.expectedVersion)throw stale();
 const {world,row,authority,membership}=await readClubAuthority(db,term.club_key,now);
 if(row.contract_id!==term.id||row.contract_version!==term.version||row.coach_account!==term.coach_id||term.generation!==world.generation||now<term.signed_at)throw stale();
 const policy=authorizeCoachExit({action:input.action,actorId:actor,coachId:term.coach_id,presidentId:authority.presidentAccount,confirmed:input.confirmed});
 const guards:Statement[]=[clubSessionGuard(db,session,now),...membership,
 abortUnless(db,'SELECT 1 FROM club_coach_contracts WHERE closed_at IS NULL AND '+keys.map(k=>k+' IS ?').join(' AND '),keys.map(k=>term[k])),
 abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_events WHERE id=?)',[eventId])];
 if(input.action==='dismissed')guards.push(abortUnless(db,`SELECT 1 FROM club_license_state l JOIN player_accounts a ON a.id=l.account_id
 WHERE l.club_key=? AND l.account_id=? AND l.version=? AND a.status='active' AND a.email_verified_at IS NOT NULL`,[term.club_key,actor,row.license_version]));
 if(input.action==='license_acquired'){
  // Future fulfillment must use these exact expected custody values and the
  // same buyer/session/contract; a stale offer may not close a different term.
  guards.push(abortUnless(db,`SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_license_state WHERE account_id=?)
   AND COALESCE((SELECT version FROM club_license_state WHERE club_key=?),0)=?
   AND (SELECT account_id FROM club_license_state WHERE club_key=?) IS ?`,[actor,term.club_key,row.license_version??0,term.club_key,row.license_account]));
 }
 const evidence=await prepareTerminationEvidence(db,world,term);
 guards.push(...evidence.guards);
 const amountBase=input.action==='resigned'?evidence.amounts.resignationBase:input.action==='dismissed'?evidence.amounts.dismissalBase:0;
 const settlement=policy.requiresSettlement?await prepareTerminationPosting(db,world,term,eventId,input.action==='resigned'?'resignation':'dismissal',amountBase,now):null;
 if(settlement)guards.push(...settlement.guards);
 const beforePosting=[
  db.prepare(`INSERT INTO club_coach_events
   (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
   VALUES(?,?,?,?,?,NULL,?,?,?,?,?,?,?)`).bind(eventId,eventId,hash,term.club_key,term.id,actor,input.action,world.generation,world.seasonNumber,world.day,now,JSON.stringify({contractVersion:term.version,amountBase,nextUnsettledTick:evidence.amounts.nextUnsettledTick,paydayCutoff:evidence.cutoff}))
 ];
 const afterPosting=[
  ...(settlement?.receiptEffects??[]),
  db.prepare('UPDATE club_coach_contracts SET version=version+1,closed_at=?,close_reason=? WHERE id=? AND version=? AND closed_at IS NULL').bind(now,policy.reason,term.id,term.version)
 ];
 // Positive postings must be inserted between the event and receipt. Do not
 // expose a combined effects array to an unwired financial caller.
 return {replay:false,eventId,world,term,guards,beforePosting,afterPosting,requiresSettlement:policy.requiresSettlement,
  resignationPenaltyBase:input.action==='resigned'?amountBase:null,
  dismissalBase:input.action==='dismissed'?amountBase:null,posting:settlement?.posting??null,requiresCustodyFulfillment:input.action==='license_acquired',
  expectedLicenseVersion:row.license_version??0,expectedLicenseAccount:row.license_account} as const;
}
