/** #855: invitation routing and non-financial commands. Acceptance is
 * delegated by the HTTP handler to the separate atomic economic command. */
import type {Database} from './database.ts';
import {ApiError} from './errors.ts';
import {prepareCoachInvitation,prepareCoachInvitationResolution} from './club-coach-invitation-plans.ts';
import {readClubAuthority,clubSessionGuard,type ClubSessionIdentity} from './club-role-authority.ts';
import {invitationContractMatches,type InvitationEvidence} from './club-coach-invitation-policy.ts';
import {coachInvitationNoticeStatements,coachInvitationCancelledInboxStatements} from './inbox.ts';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function coachInvitationRoute(path:string){
 if(path==='/api/account/club-roles/invitations')return {method:'POST',action:'invite' as const,id:null};
 const m=/^\/api\/account\/club-roles\/invitations\/([^/]+)(?:\/(accept|decline|cancel))?$/.exec(path);
 if(!m||!uuid.test(m[1]))return null;
 return m[2]?{method:'POST',action:m[2] as 'accept'|'decline'|'cancel',id:m[1]}:{method:'GET',action:'detail' as const,id:m[1]};
}
export async function readCoachInvitation(db:Database,session:ClubSessionIdentity,id:string,now:number){
 const result=await db.batch([clubSessionGuard(db,session,now),db.prepare("SELECT * FROM club_coach_invitations WHERE id=? AND (candidate_id=? OR inviter_id=?)").bind(id,session.actor.id,session.actor.id)]);
 const i=result[1].results[0] as unknown as InvitationEvidence|undefined;
 if(!i)throw new ApiError(404,'coach_invitation_not_found');
 let status:string=i.status;
 const actions:string[]=[];
 if(status==='pending'){
  if(now>=i.expires_at)status='expired';
  else if(i.kind==='amendment')status='stale';
  else{
   try{
    const {world,row,authority}=await readClubAuthority(db,i.club_key,now);
    if(world.generation!==i.generation||row.license_account!==i.inviter_id||row.license_version!==i.license_version||!invitationContractMatches(i,row.contract_id,row.contract_version)||authority.presidentAccount!==i.inviter_id)status='stale';
    else if(session.actor.id===i.candidate_id){
     actions.push('decline');
     // This is an action hint, not a financial or cutoff proof. The actual
     // POST independently checks all evidence; no reservation on GET.
     if(i.kind==='renewal'?world.phase==='active'&&world.day===56:['active','unstarted'].includes(world.phase))actions.push('accept');
    }else actions.push('cancel');
   }catch{status='unavailable'}
  }
 }
 return {id:i.id,clubKey:i.club_key,kind:i.kind,status,initialSeasons:i.initial_seasons,annualSalaryBase:i.annual_salary_base,autoRenew:i.auto_renew===1,expiresAt:i.expires_at,actions};
}
export async function sendCoachInvitation(db:Database,session:ClubSessionIdentity,clubKey:string,username:unknown,terms:unknown,key:string,now:number,intent:'appointment'|'renewal'='appointment'){
 const plan=await prepareCoachInvitation(db,session,clubKey,username,terms,key,now,intent);
 if(plan.replay)return plan.replay;
 await db.batch([...plan.guards,...plan.effects,...coachInvitationNoticeStatements(db,{id:plan.eventId,invitationId:plan.invitation.id,clubKey,now,kind:'invited'})]);
 return {invitationId:plan.invitation.id,contractId:null,kind:'invited'};
}
export async function resolveCoachInvitationWithoutPayment(db:Database,session:ClubSessionIdentity,id:string,action:'decline'|'cancel',key:string,now:number){
 const plan=await prepareCoachInvitationResolution(db,session,id,action,key,now);
 if(plan.replay)return plan.replay;
 if(plan.requiresEconomicProof)throw new ApiError(503,'coach_invitation_unavailable');
 const i=plan.invitation;
 const notices=action==='cancel'
 ?coachInvitationCancelledInboxStatements(db,{id:plan.eventId,invitationId:id,clubKey:i.club_key,now,status:'cancelled',recipients:[i.inviter_id,i.candidate_id]})
 :coachInvitationNoticeStatements(db,{id:plan.eventId,invitationId:id,clubKey:i.club_key,now,kind:'declined'});
 await db.batch([...plan.guards,...plan.effects,...notices]);
 return {invitationId:id,contractId:null,kind:action==='cancel'?'cancelled':'declined'};
}
