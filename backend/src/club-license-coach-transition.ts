/** #855: Admin custody is not buyer consent. New license assignments must
 * respect canonical membership and the one-club reservation in both orders.
 * Ordinary transfers/revocations preserve the incumbent Coach contract. */
import type {Database,Statement} from './database.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';
import {readWorld} from './world-repository.ts';
import {prepareActiveClubProof} from './club-role-authority.ts';
import {hashText} from './auth.ts';
import {coachInvitationCancelledInboxStatements} from './inbox.ts';

type Pending={id:string;inviter_id:string;candidate_id:string;created_at:number;expires_at:number;generation:string};
type Change={clubKey:string;accountId:string|null;operatorId:string;now:number;licenseEventId:string};
const conflict=()=>new ApiError(409,'club_role_conflict');
export async function assertLicenseCandidate(db:Database,clubKey:string,id:string){
 const other=await db.prepare("SELECT club_key FROM club_license_state WHERE account_id=? AND club_key<>?").bind(id,clubKey).first();
 if(other)throw conflict();
 const coach=await db.prepare("SELECT club_key FROM club_coach_contracts WHERE coach_id=? AND closed_at IS NULL").bind(id).first<{club_key:string}>();
 if(coach)throw new ApiError(409,coach.club_key===clubKey?'coach_license_consent_required':'club_role_conflict');
}
/** Only assignments require active membership; removing a legacy inconsistent
 * license is permitted to resolve existing rights, never to grant new ones. */
export async function prepareLicenseCoachTransition(db:Database,change:Change){
 const {clubKey,accountId,operatorId,now,licenseEventId}=change;
 const world=await readWorld(db);
 const guards:Statement[]=accountId===null?[abortUnless(db,
  'SELECT 1 FROM world_state WHERE id=1 AND generation=? AND revision=? AND season_number=? AND day=? AND phase=?',
  [world.generation,world.revision,world.seasonNumber,world.day,world.phase])]:await prepareActiveClubProof(db,clubKey,world);
 if(accountId!==null){
  await assertLicenseCandidate(db,clubKey,accountId);
  guards.push(abortUnless(db,`SELECT 1 WHERE
   NOT EXISTS(SELECT 1 FROM club_license_state WHERE account_id=? AND club_key<>?)
   AND NOT EXISTS(SELECT 1 FROM club_coach_contracts WHERE coach_id=? AND closed_at IS NULL)`,[accountId,clubKey,accountId]));
 }
 const pending=await db.prepare("SELECT id,inviter_id,candidate_id,created_at,expires_at,generation FROM club_coach_invitations WHERE club_key=? AND status='pending'").bind(clubKey).first<Pending>();
 const effects:Statement[]=[];
 if(!pending){
  guards.push(abortUnless(db,"SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_invitations WHERE club_key=? AND status='pending')",[clubKey]));
 }else{
  if(now<pending.created_at)throw new ApiError(503,'coach_invitation_unavailable');
  const status=now>=pending.expires_at?'expired':'cancelled';
  const eventId='coach-invitation-terminal:'+pending.id;
  guards.push(abortUnless(db,`SELECT 1 FROM club_coach_invitations WHERE id=? AND club_key=?
   AND inviter_id=? AND candidate_id=? AND created_at=? AND expires_at=? AND generation=? AND status='pending'`,
   [pending.id,clubKey,pending.inviter_id,pending.candidate_id,pending.created_at,pending.expires_at,pending.generation]));
  effects.push(db.prepare("UPDATE club_coach_invitations SET status=?,resolved_at=? WHERE id=? AND status='pending'").bind(status,now,pending.id),
   db.prepare(`INSERT INTO club_coach_events
   (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
   VALUES(?,?,?,?,NULL,?,?,?,?,?,?,?,?)`).bind(eventId,eventId,await hashText(JSON.stringify([pending.id,status,licenseEventId])),clubKey,
   pending.id,operatorId,status,world.generation,world.seasonNumber,world.day,now,JSON.stringify({reason:status==='expired'?'timeout':'license_changed',licenseEventId})),
   ...coachInvitationCancelledInboxStatements(db,{id:eventId,invitationId:pending.id,clubKey,now,status,recipients:[pending.inviter_id,pending.candidate_id]}));
 }
 return {guards,effects};
}
