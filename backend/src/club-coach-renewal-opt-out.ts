/** #855 manual irreversible renewal opt-out. Guarded plan only: callers
 * must include source-bound Inbox effects and authenticate HTTP Origin/CSRF. */
import type {Database,Statement} from './database.ts';
import {ApiError} from './errors.ts';
import {hashText} from './auth.ts';
import {abortUnless} from './atomic-guard.ts';
import {readClubAuthority,clubSessionGuard,type ClubSessionIdentity} from './club-role-authority.ts';
import {prepareCoachActivityObservation} from './club-coach-activity-plans.ts';
type Term={id:string;club_key:string;coach_id:string;generation:string;version:number;auto_renew:number;renewal_disabled_at:number|null;end_season:number};
const stale=()=>new ApiError(409,'stale_coach_contract');
export async function prepareCoachRenewalOptOut(db:Database,session:ClubSessionIdentity,contractId:string,expectedVersion:number,now:number){
 if(!contractId||!Number.isSafeInteger(expectedVersion)||expectedVersion<1||!Number.isSafeInteger(now)||now<=0)throw new ApiError(422,'invalid_coach_contract');
 const term=await db.prepare('SELECT id,club_key,coach_id,generation,version,auto_renew,renewal_disabled_at,end_season FROM club_coach_contracts WHERE id=? AND closed_at IS NULL').bind(contractId).first<Term>();
 if(!term)throw stale();
 const {world,row,authority,membership}=await readClubAuthority(db,term.club_key,now);
 const actor=session.actor.id,reason=actor===term.coach_id?'coach':actor===authority.presidentAccount?'president':null;
 if(reason===null)throw new ApiError(403,'club_role_forbidden');
 if(row.contract_id!==term.id||row.contract_version!==term.version||term.generation!==world.generation)throw stale();
 const guards:Statement[]=[clubSessionGuard(db,session,now),...membership,
 abortUnless(db,'SELECT 1 FROM club_coach_contracts WHERE id=? AND version=? AND generation=? AND closed_at IS NULL AND auto_renew=? AND renewal_disabled_at IS ? AND end_season=?',
 [term.id,term.version,term.generation,term.auto_renew,term.renewal_disabled_at,term.end_season])];
 if(reason==='president')guards.push(abortUnless(db,"SELECT 1 FROM club_license_state l JOIN player_accounts a ON a.id=l.account_id WHERE l.club_key=? AND l.account_id=? AND l.version=? AND a.status='active' AND a.email_verified_at IS NOT NULL",[term.club_key,actor,row.license_version]));
 if(term.auto_renew!==1)throw new ApiError(409,'coach_renewal_not_agreed');
 // Already disabled is an authenticated no-op; cannot restore it.
 if(term.renewal_disabled_at!==null)return {guards,effects:[] as Statement[],events:[],clubKey:term.club_key,coachId:term.coach_id,disabledAt:term.renewal_disabled_at};
 if(term.version!==expectedVersion)throw stale();
 // An already elapsed inactivity threshold takes precedence over manual opt-out.
 const observation=await prepareCoachActivityObservation(db,term.coach_id,now);
 if(observation.contractId!==term.id||!observation.decision)throw stale();
 guards.push(...observation.guards);
 if(observation.decision.disableRenewalAt!==null)
  return {guards,effects:observation.effects,events:observation.events,clubKey:term.club_key,coachId:term.coach_id,disabledAt:observation.decision.disableRenewalAt};
 const id='coach-opt-out:'+await hashText(JSON.stringify([term.id,term.generation]));
 const payload=JSON.stringify({reason,previousVersion:term.version});
 guards.push(abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_events WHERE id=?)',[id]));
 const effects=[...observation.effects,
 db.prepare("UPDATE club_coach_contracts SET version=version+1,renewal_disabled_at=?,renewal_disabled_reason=? WHERE id=? AND version=? AND closed_at IS NULL AND renewal_disabled_at IS NULL").bind(now,reason,term.id,term.version),
 db.prepare(`INSERT INTO club_coach_events
 (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
 VALUES(?,?,?,?,?,NULL,?,'renewal_disabled',?,?,?,?,?)`).bind(id,id,await hashText(JSON.stringify([id,actor,payload])),term.club_key,term.id,actor,world.generation,world.seasonNumber,world.day,now,payload)];
 return {guards,effects,events:[...observation.events,{id,kind:'renewal_disabled',occurredAt:now}],clubKey:term.club_key,coachId:term.coach_id,disabledAt:now};
}
