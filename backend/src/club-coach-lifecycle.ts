/** #855 internal lifecycle commands. No HTTP route or gameplay activation yet.
 * The caller must pass the authenticated actor and original CSRF token.
 */
import clubs from '../../data/clubs.json' with {type:'json'};
import {ApiError} from './errors.ts';
import type {Database} from './database.ts';
import {abortUnless} from './atomic-guard.ts';
import {clubCapabilityGuard,requireClubCapability} from './club-role-authority.ts';
import {playerRequireCsrf} from './player-auth.ts';
import {ensureObject} from './player-account-management.ts';
type Identity={actor:{id:string};digest:string;csrfDigest:string};
type Resolution='accepted'|'declined'|'cancelled';
type Invitation={id:string;club_key:string;president_id:string;candidate_id:string;license_version:number;created_at:number;state:'pending'|Resolution|'invalidated';resolved_at:number|null};
const canonical=new Set(clubs.map(c=>c.countryId+'-'+c.clubId));
const validId=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=128&&!/[\s\x00-\x1f]/.test(v);
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const invalid=()=>new ApiError(422,'invalid_coach_command');
const denied=()=>new ApiError(403,'club_permission_denied');
const conflict=()=>new ApiError(409,'coach_command_conflict');
const unavailable=()=>new ApiError(503,'club_roles_unavailable');
const sessionSQL=`SELECT 1 FROM player_sessions s JOIN player_accounts a ON a.id=s.account_id
 WHERE s.token_digest=? AND s.account_id=? AND s.csrf_digest=? AND a.status='active'
 AND a.email_verified_at IS NOT NULL AND a.credential_version=s.credential_version
 AND s.created_at>0 AND s.created_at<=? AND s.last_seen_at>=s.created_at AND s.last_seen_at<=?
 AND s.last_seen_at>? AND s.expires_at>? AND s.expires_at<=s.created_at+2592000`;
const sessionArgs=(s:Identity,now:number)=>[s.digest,s.actor.id,s.csrfDigest,now,now,now-604800,now];
const liveGuard=(db:Database,s:Identity,now:number)=>abortUnless(db,sessionSQL,sessionArgs(s,now));
async function auth(db:Database,s:Identity,csrf:string|null,now:number){
 if(!Number.isSafeInteger(now)||now<=0||!validId(s.actor.id))throw invalid();
 await playerRequireCsrf(s.csrfDigest,csrf);
 if(!await db.prepare(sessionSQL).bind(...sessionArgs(s,now)).first())throw new ApiError(401,'unauthorized');
}
async function invitation(db:Database,id:string){return db.prepare('SELECT * FROM club_coach_invitations WHERE id=?').bind(id).first<Invitation>()}
const result=(i:Invitation)=>({invitationId:i.id,clubKey:i.club_key,state:i.state,createdAt:i.created_at,resolvedAt:i.resolved_at});
async function execute(db:Database,s:Identity,now:number,work:()=>Promise<unknown>){
 try{await work()}catch(error){
  if(error instanceof ApiError)throw error;
  if(!await db.prepare(sessionSQL).bind(...sessionArgs(s,now)).first())throw new ApiError(401,'unauthorized');
  if(/constraint|invalid_coach|coach_invitation|club_role_conflict|immutable_coach/i.test(String(error)))throw conflict();
  throw unavailable();
 }
}
export async function inviteCoach(db:Database,s:Identity,csrf:string|null,input:unknown,now:number){
 await auth(db,s,csrf,now);
 const o=ensureObject(input,['invitationId','clubKey','candidateAccountId','expectedLicenseVersion']);
 const {invitationId:id,clubKey:club,candidateAccountId:candidate,expectedLicenseVersion:version}=o;
 if(!uuid(id)||typeof club!=='string'||!canonical.has(club)||!validId(candidate)||candidate===s.actor.id||!Number.isSafeInteger(version)||Number(version)<1)throw invalid();
 // Same command ID is a receipt, never a second invitation. Authorize replay
 // against the current President and exact original inputs.
 await requireClubCapability(db,s.actor.id,club,'club.coach.appoint');
 const original=await invitation(db,id);
 if(original){
  if(original.president_id!==s.actor.id||original.club_key!==club||original.candidate_id!==candidate||original.license_version!==version)throw conflict();
  await execute(db,s,now,()=>db.batch([liveGuard(db,s,now),clubCapabilityGuard(db,s.actor.id,club,'club.coach.appoint')]));
  return result(original);
 }
 await execute(db,s,now,()=>db.batch([
  liveGuard(db,s,now),clubCapabilityGuard(db,s.actor.id,club,'club.coach.appoint'),
  db.prepare("INSERT INTO club_coach_invitations(id,club_key,president_id,candidate_id,license_version,created_at,state) VALUES(?,?,?,?,?,?,'pending')")
   .bind(id,club,s.actor.id,candidate,version,now)
 ]));
 const saved=await invitation(db,id);if(!saved)throw unavailable();return result(saved);
}
export async function resolveCoachInvitation(db:Database,s:Identity,csrf:string|null,input:unknown,now:number){
 await auth(db,s,csrf,now);
 const {invitationId:id,decision}=ensureObject(input,['invitationId','decision']);
 if(!uuid(id)||!(decision==='accepted'||decision==='declined'||decision==='cancelled'))throw invalid();
 const i=await invitation(db,id);
 if(!i||(decision==='cancelled'?i.president_id!==s.actor.id:i.candidate_id!==s.actor.id))throw denied();
 if(i.state===decision){
  await execute(db,s,now,()=>db.batch([liveGuard(db,s,now),...(decision==='cancelled'?[clubCapabilityGuard(db,s.actor.id,i.club_key,'club.coach.appoint')]:[])]));
  return result(i);
 }
 if(i.state!=='pending'||now<i.created_at)throw conflict();
 await execute(db,s,now,()=>db.batch([
  liveGuard(db,s,now),
  ...(decision==='cancelled'?[clubCapabilityGuard(db,s.actor.id,i.club_key,'club.coach.appoint')]:[]),
  abortUnless(db,"SELECT 1 FROM club_coach_invitations WHERE id=? AND state='pending' AND "+(decision==='cancelled'?'president_id':'candidate_id')+"=?",[id,s.actor.id]),
  db.prepare("UPDATE club_coach_invitations SET state=?,resolved_at=? WHERE id=? AND state='pending'").bind(decision,now,id)
 ]));
 const saved=await invitation(db,id);if(!saved||saved.state!==decision)throw conflict();return result(saved);
}
export async function revokeCoach(db:Database,s:Identity,csrf:string|null,input:unknown,now:number){
 await auth(db,s,csrf,now);
 const {termId:id,clubKey:club,expectedLicenseVersion:version}=ensureObject(input,['termId','clubKey','expectedLicenseVersion']);
 if(!uuid(id)||typeof club!=='string'||!canonical.has(club)||!Number.isSafeInteger(version)||Number(version)<1)throw invalid();
 const term=await db.prepare("SELECT appointed_by,license_version,accepted_at,ended_at FROM club_coach_terms WHERE id=? AND club_key=?").bind(id,club)
 .first<{appointed_by:string;license_version:number;accepted_at:number;ended_at:number|null}>();
 if(!term||term.appointed_by!==s.actor.id)throw denied();
 if(term.license_version!==version||now<term.accepted_at)throw conflict();
 await execute(db,s,now,()=>db.batch([
  liveGuard(db,s,now),clubCapabilityGuard(db,s.actor.id,club,'club.coach.appoint'),
  abortUnless(db,'SELECT 1 FROM club_license_state WHERE club_key=? AND account_id=? AND version=?',[club,s.actor.id,version]),
  ...(term.ended_at!==null?[]:[
   abortUnless(db,'SELECT 1 FROM club_coach_terms WHERE id=? AND club_key=? AND ended_at IS NULL AND license_version=?',[id,club,version]),
   db.prepare('UPDATE club_coach_terms SET ended_at=? WHERE id=? AND ended_at IS NULL').bind(now,id)
  ])
 ]));
 return {termId:id,clubKey:club,endedAt:term.ended_at??now};
}
