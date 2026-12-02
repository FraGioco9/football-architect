import {ApiError} from './errors.ts';

export const COACH_INVITATION_SECONDS=604800;
export const COACH_MAX_BASE_AMOUNT=1_000_000_000_000; // ledger representation bound, not a gameplay maximum
export type CoachTerms={initialSeasons:number;annualSalaryBase:number;autoRenew:boolean};
export type InvitationStatus='pending'|'accepted'|'declined'|'cancelled'|'expired';
export type InvitationResolution='accept'|'decline'|'cancel';
export type InvitationEvidence={
 id:string;club_key:string;inviter_id:string;candidate_id:string;license_version:number;
 generation:string;kind:'appointment'|'replacement'|'renewal'|'amendment';
 expected_contract_id:string|null;expected_contract_version:number|null;
 initial_seasons:number;annual_salary_base:number;auto_renew:number;
 created_at:number;expires_at:number;status:InvitationStatus;resolved_at:number|null;
};
export const invalidInvitation=()=>new ApiError(422,'invalid_coach_invitation');
export const staleInvitation=()=>new ApiError(409,'stale_coach_invitation');
export function parseCoachTerms(input:unknown):CoachTerms{
 if(!input||typeof input!=='object'||Array.isArray(input))throw invalidInvitation();
 const o=input as Record<string,unknown>;
 if(Object.keys(o).sort().join(',')!=='annualSalaryBase,autoRenew,initialSeasons'||
 !Number.isSafeInteger(o.initialSeasons)||Number(o.initialSeasons)<1||Number(o.initialSeasons)>3||
 !Number.isSafeInteger(o.annualSalaryBase)||Number(o.annualSalaryBase)<0||Number(o.annualSalaryBase)>COACH_MAX_BASE_AMOUNT||
 typeof o.autoRenew!=='boolean')throw invalidInvitation();
 return {initialSeasons:Number(o.initialSeasons),annualSalaryBase:Number(o.annualSalaryBase),autoRenew:o.autoRenew};
}
export function normalizeCoachCandidate(value:unknown){
 const username=typeof value==='string'?value.trim():'';
 if(!/^[A-Za-z0-9_]{3,24}$/.test(username))throw invalidInvitation();
 return username.toLowerCase();
}
export function invitationResolution(row:InvitationEvidence,actor:string,action:InvitationResolution,now:number){
 if(action!=='accept'&&action!=='decline'&&action!=='cancel')throw invalidInvitation();
 if(!actor||actor!==(action==='cancel'?row.inviter_id:row.candidate_id))throw new ApiError(404,'coach_invitation_not_found');
 if(!Number.isSafeInteger(now)||now<row.created_at||row.status!=='pending'||row.expires_at!==row.created_at+COACH_INVITATION_SECONDS||now>=row.expires_at)throw staleInvitation();
 return action==='accept'?'accepted':action==='decline'?'declined':'cancelled';
}
export function invitationContractMatches(row:InvitationEvidence,contractId:string|null,contractVersion:number|null){
 return row.expected_contract_id===contractId&&row.expected_contract_version===contractVersion;
}
