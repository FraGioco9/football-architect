import {ApiError} from './errors.ts';
import type {WorldV1} from './types.ts';

/** Internal policy only. The caller must establish canonical club membership and
 * live account/session identity; never accept this evidence from HTTP input. */
export const COACH_IDLE_SECONDS=604800;
export const PRESIDENT_CAPABILITIES=['license','finances','club-contracts','academy','coach-appointment','roster'] as const;
export const COACH_CAPABILITIES=['lineup','tactics','training','roster'] as const;
export type ClubCapability=typeof PRESIDENT_CAPABILITIES[number]|typeof COACH_CAPABILITIES[number];
export type ClubRoleEvidence={
 license_account:string|null;license_version:number|null;president_eligible:number;
 coach_account:string|null;contract_id:string|null;contract_version:number|null;
 contract_generation:string|null;start_season:number|null;start_day:number|null;end_season:number|null;
 coach_eligible:number;coach_last_access:number|null;successor_ready?:number;
};
export type ClubAuthority={
 presidentAccount:string|null;coachAccount:string|null;
 formalPresident:string|null;formalCoach:string|null;
 coachStatus:'none'|'active'|'inactive'|'ineligible';
};
const unavailable=()=>new ApiError(503,'club_role_authority_unavailable');
export function resolveClubAuthority(row:ClubRoleEvidence,world:WorldV1,now:number):ClubAuthority{
 if(!Number.isSafeInteger(now)||now<=0)throw unavailable();
 const president=row.license_account,coach=row.coach_account;
 if(president!==null&&president===coach)throw unavailable();
 if(![0,1].includes(row.president_eligible)||![0,1].includes(row.coach_eligible))throw unavailable();
 if(president!==null&&(!Number.isSafeInteger(row.license_version)||Number(row.license_version)<=0))throw unavailable();
 const presidentAccount=president!==null&&row.president_eligible===1?president:null;
 if(coach===null){
  if(row.contract_id!==null||row.coach_eligible!==0)throw unavailable();
  return {presidentAccount,coachAccount:presidentAccount,formalPresident:president,formalCoach:null,coachStatus:'none'};
 }
 const season=Math.max(1,world.seasonNumber),day=Math.max(1,world.day);
 // The only future open term allowed is an explicitly accepted successor
 // after the old term's verified final expiry. It reserves the job, but
 // cannot authorize sport before its first season.
 const successor=row.successor_ready===1&&world.day===56&&['active','closed'].includes(world.phase)&&row.start_season===season+1&&row.start_day===1;
 if(row.contract_id===null||!Number.isSafeInteger(row.contract_version)||Number(row.contract_version)<=0||
    row.contract_generation!==world.generation||
    !Number.isSafeInteger(row.start_season)||Number(row.start_season)<1||
    !Number.isSafeInteger(row.start_day)||Number(row.start_day)<1||Number(row.start_day)>56||
    !Number.isSafeInteger(row.end_season)||(Number(row.start_season)>season&&!successor)||Number(row.end_season)<season||
    (row.start_season===season&&Number(row.start_day)>day))throw unavailable();
 // A reserved distinct contract is not an implicit authorization to the President.
 if(row.coach_eligible!==1)return {presidentAccount,coachAccount:null,formalPresident:president,formalCoach:coach,coachStatus:'ineligible'};
 const last=row.coach_last_access;
 if(last===null||!Number.isSafeInteger(last)||last<=0||last>now)throw unavailable();
 const inactive=now-last>=COACH_IDLE_SECONDS;
 return {presidentAccount,coachAccount:inactive||successor?null:coach,formalPresident:president,formalCoach:coach,coachStatus:inactive?'inactive':'active'};
}

export function capabilitiesFor(authority:ClubAuthority,accountId:string):ClubCapability[]{
 if(!accountId)return [];
 return [...new Set<ClubCapability>([
  ...(authority.presidentAccount===accountId?PRESIDENT_CAPABILITIES:[]),
  ...(authority.coachAccount===accountId?COACH_CAPABILITIES:[])
 ])];
}
