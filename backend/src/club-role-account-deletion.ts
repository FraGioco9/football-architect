/** #855 voluntary account deletion. Preserve historical opaque identities;
 * pending invitation cleanup and account removal belong to one batch. */
import type {Database,Statement} from './database.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';
import {readWorld} from './world-repository.ts';
import {hashText} from './auth.ts';
import {coachInvitationCancelledInboxStatements} from './inbox.ts';
const rightsSql=`SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_license_state WHERE account_id=?)
 AND NOT EXISTS(SELECT 1 FROM club_coach_contracts WHERE coach_id=? AND closed_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM player_agent_mandates WHERE account_id=? AND end_tick IS NULL)`;
type Offer={id:string;club_key:string;inviter_id:string;candidate_id:string;created_at:number;expires_at:number;generation:string};
export async function prepareAccountRoleDeletion(db:Database,accountId:string,now:number){
 const args=[accountId,accountId,accountId];
 if(!await db.prepare(rightsSql).bind(...args).first())throw new ApiError(409,'account_active_roles');
 // Existing #777 historical FK must not be bypassed by removing immutable mandates.
 if(await db.prepare('SELECT 1 FROM player_agent_mandates WHERE account_id=? LIMIT 1').bind(accountId).first())
  throw new ApiError(409,'account_mandate_history_unavailable');
 const world=await readWorld(db);
 const query="SELECT id,club_key,inviter_id,candidate_id,created_at,expires_at,generation FROM club_coach_invitations WHERE status='pending' AND (inviter_id=? OR candidate_id=?) ORDER BY id";
 const offers=(await db.prepare(query).bind(accountId,accountId).all<Offer>()).results;
 // At most one offer per active club. Bounded statement count remains a
 // deployment prerequisite for the existing atomic account-delete path.
 const guards:Statement[]=[abortUnless(db,rightsSql,args),
 abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM player_agent_mandates WHERE account_id=?)',[accountId]),
 abortUnless(db,'SELECT 1 FROM world_state WHERE id=1 AND generation=? AND revision=?',[world.generation,world.revision]),
 abortUnless(db,'SELECT 1 WHERE (SELECT COUNT(*) FROM ('+query+'))=?',[accountId,accountId,offers.length])];
 const effects:Statement[]=[];
 for(const offer of offers){
  if(now<offer.created_at)throw new ApiError(409,'account_changed');
  const status=now>=offer.expires_at?'expired':'cancelled',id='coach-invitation-terminal:'+offer.id;
  guards.push(abortUnless(db,"SELECT 1 FROM ("+query+") WHERE id=? AND club_key=? AND inviter_id=? AND candidate_id=? AND created_at=? AND expires_at=? AND generation=?",
   [accountId,accountId,offer.id,offer.club_key,offer.inviter_id,offer.candidate_id,offer.created_at,offer.expires_at,offer.generation]));
  effects.push(db.prepare("UPDATE club_coach_invitations SET status=?,resolved_at=? WHERE id=? AND status='pending'").bind(status,now,offer.id),
   db.prepare(`INSERT INTO club_coach_events
   (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
   VALUES(?,?,?,?,NULL,?,?,?,?,?,?,?,?)`).bind(id,id,await hashText(JSON.stringify([offer.id,status,'account_deletion'])),offer.club_key,offer.id,accountId,status,
    world.generation,world.seasonNumber,world.day,now,JSON.stringify({reason:status==='expired'?'timeout':'account_deletion'})),
   ...coachInvitationCancelledInboxStatements(db,{id,invitationId:offer.id,clubKey:offer.club_key,now,status,recipients:[offer.inviter_id,offer.candidate_id].filter(x=>x!==accountId)}));
 }
 return {guards,effects};
}
