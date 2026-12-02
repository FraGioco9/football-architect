import {ApiError} from './errors.ts';
export type CoachExit='resigned'|'dismissed'|'license_acquired';
/** Formal Coach can resign even when inactive. Custody acquisition is not
 * dismissal and requires the incumbent's explicit, authenticated consent. */
export function authorizeCoachExit(input:{action:CoachExit;actorId:string;coachId:string;presidentId:string|null;confirmed:boolean}){
 const {action,actorId,coachId,presidentId,confirmed}=input;
 if(!actorId||!coachId||!['resigned','dismissed','license_acquired'].includes(action))throw new ApiError(422,'invalid_coach_exit');
 if(actorId!==(action==='dismissed'?presidentId:coachId))throw new ApiError(403,'club_role_forbidden');
 if(action==='license_acquired'&&confirmed!==true)throw new ApiError(409,'coach_license_consent_required');
 return {requiresSettlement:action!=='license_acquired',reason:action};
}
