/** Explicit successor term, distinct from automatic extension. */
import {ApiError} from './errors.ts';
import {parseCoachTerms} from './club-coach-invitation-policy.ts';
import {coachActivityDecision} from './club-coach-lifecycle-policy.ts';
export function negotiatedCoachSuccessor(input:{season:number;day:number;endSeason:number;autoRenew:boolean;renewalDisabledAt:number|null;lastAccessAt:number;now:number;terms:unknown}){
 const terms=parseCoachTerms(input.terms);
 if(!Number.isSafeInteger(input.season)||input.season<1||input.season>999999997||input.day!==56||input.endSeason!==input.season)
  throw new ApiError(409,'coach_season_boundary_pending');
 const activity=coachActivityDecision({lastAccessAt:input.lastAccessAt,now:input.now,verifiedAccess:false,autoRenew:input.autoRenew,renewalDisabledAt:input.renewalDisabledAt});
 if(input.autoRenew&&input.renewalDisabledAt===null&&!activity.inactive)
  throw new ApiError(409,'coach_renewal_clause_still_active');
 const startSeason=input.season+1;
 return {...terms,startSeason,startDay:1,endSeason:startSeason+terms.initialSeasons-1,firstPaydayTick:input.season*56+28};
}
