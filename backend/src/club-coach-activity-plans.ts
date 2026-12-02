/** Guarded domain effects: the HTTP caller must supply a verified interactive
 * access, and calendar callers must add their Admin/payday guards. Never treat
 * session heartbeat or a client-supplied timestamp as game access. */
import type {Database,Statement} from './database.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';
import {hashText} from './auth.ts';
import {readClubAuthority,clubSessionGuard,type ClubSessionIdentity} from './club-role-authority.ts';
import {coachActivityDecision} from './club-coach-lifecycle-policy.ts';

type Term={id:string;club_key:string;coach_id:string;generation:string;version:number;signed_at:number;auto_renew:number;renewal_disabled_at:number|null;renewal_disabled_reason:string|null;last_access_at:number|null};
const fail=()=>new ApiError(503,'coach_lifecycle_unavailable');
const termSql=`SELECT c.id,c.club_key,c.coach_id,c.generation,c.version,c.signed_at,c.auto_renew,
 c.renewal_disabled_at,c.renewal_disabled_reason,g.last_access_at
 FROM club_coach_contracts c LEFT JOIN account_game_activity g ON g.account_id=c.coach_id
 WHERE c.coach_id=? AND c.closed_at IS NULL`;
const keys=['id','club_key','coach_id','generation','version','signed_at','auto_renew','renewal_disabled_at','renewal_disabled_reason','last_access_at'] as const;

export async function prepareCoachActivityObservation(db:Database,coachId:string,now:number,session?:ClubSessionIdentity){
 if(!coachId||!Number.isSafeInteger(now)||now<=0||session&&session.actor.id!==coachId)throw fail();
 const term=await db.prepare(termSql).bind(coachId).first<Term>();
 if(!term){
  return {contractId:null,guards:[...(session?[clubSessionGuard(db,session,now)]:[]),
   abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_contracts WHERE coach_id=? AND closed_at IS NULL)',[coachId])],
   effects:[] as Statement[],events:[] as {id:string;kind:string;occurredAt:number}[]};
 }
 const {world,row,membership}=await readClubAuthority(db,term.club_key,now);
 if(row.contract_id!==term.id||row.contract_version!==term.version||row.coach_account!==coachId||
 term.generation!==world.generation||term.last_access_at===null||term.last_access_at<term.signed_at||
 row.coach_last_access!==term.last_access_at||![0,1].includes(term.auto_renew))throw fail();
 const decision=coachActivityDecision({lastAccessAt:term.last_access_at,now,verifiedAccess:session!==undefined,
  autoRenew:term.auto_renew===1,renewalDisabledAt:term.renewal_disabled_at});
 const guards:Statement[]=[...(session?[clubSessionGuard(db,session,now)]:[]),...membership,
  abortUnless(db,'SELECT 1 FROM ('+termSql+') t WHERE '+keys.map(k=>'t.'+k+' IS ?').join(' AND '),
   [coachId,...keys.map(k=>term[k])])];
 const effects:Statement[]=[],events:{id:string;kind:string;occurredAt:number}[]=[];
 async function append(kind:'inactive'|'reactivated'|'renewal_disabled',occurredAt:number){
  // One stable receipt per contract, inactivity interval and event kind.
  const id='coach-activity:'+await hashText(JSON.stringify([term!.id,term!.last_access_at,kind]));
  const payload=JSON.stringify({coachId,previousAccessAt:term!.last_access_at,reason:'inactivity'});
  const requestHash=await hashText(JSON.stringify([id,occurredAt,payload]));
  const existing=await db.prepare('SELECT request_hash,contract_id,kind,occurred_at FROM club_coach_events WHERE id=?').bind(id).first<{request_hash:string;contract_id:string;kind:string;occurred_at:number}>();
  if(existing){
   if(existing.request_hash!==requestHash||existing.contract_id!==term!.id||existing.kind!==kind||existing.occurred_at!==occurredAt)throw fail();
   guards.push(abortUnless(db,'SELECT 1 FROM club_coach_events WHERE id=? AND request_hash=?',[id,requestHash]));
   return;
  }
  guards.push(abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_events WHERE id=?)',[id]));
  effects.push(db.prepare(`INSERT INTO club_coach_events
   (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
   VALUES(?,?,?,?,?,NULL,'system:coach-activity',?,?,?,?,?,?)`).bind(id,id,requestHash,term!.club_key,term!.id,kind,world.generation,world.seasonNumber,world.day,occurredAt,payload));
  events.push({id,kind,occurredAt});
 }
 if(decision.inactiveAt!==null)await append('inactive',decision.inactiveAt);
 if(decision.disableRenewalAt!==null){
  effects.push(db.prepare(`UPDATE club_coach_contracts SET version=version+1,renewal_disabled_at=?,renewal_disabled_reason='inactivity'
   WHERE id=? AND version=? AND closed_at IS NULL AND renewal_disabled_at IS NULL`).bind(decision.disableRenewalAt,term.id,term.version));
  await append('renewal_disabled',decision.disableRenewalAt);
 }
 if(decision.reactivatedAt!==null)await append('reactivated',decision.reactivatedAt);
 if(session&&decision.lastAccessAt!==term.last_access_at){
  effects.push(db.prepare('UPDATE account_game_activity SET last_access_at=? WHERE account_id=? AND last_access_at=?')
   .bind(decision.lastAccessAt,coachId,term.last_access_at));
 }
 // The caller must append source-bound Inbox effects and, at payday, the
 // settlement/cutoff guards before executing this plan. No standalone writer.
 return {contractId:term.id,clubKey:term.club_key,decision,guards,effects,events};
}
