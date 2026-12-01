/** Explicit bilateral salary amendment, never a new contract or clause. */
import {ApiError} from './errors.ts';
import {parseCoachTerms,type CoachTerms} from './club-coach-invitation-policy.ts';
export function coachAmendmentTerms(input:unknown,incumbent:{initialSeasons:number;annualSalaryBase:number;autoRenew:boolean}):CoachTerms{
 const terms=parseCoachTerms(input);
 if(terms.initialSeasons!==incumbent.initialSeasons||terms.autoRenew!==incumbent.autoRenew||
 terms.annualSalaryBase===incumbent.annualSalaryBase)throw new ApiError(422,'invalid_coach_amendment');
 return terms;
}
