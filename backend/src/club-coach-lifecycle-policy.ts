/** #855 exact time/season policy, independent of HTTP and ledger. */
import {ApiError} from './errors.ts';
import {COACH_IDLE_SECONDS} from './club-role-policy.ts';
const invalid=()=>new ApiError(503,'coach_lifecycle_unavailable');
const integer=(n:number)=>Number.isSafeInteger(n)&&n>0;
export function coachActivityDecision(input:{lastAccessAt:number;now:number;verifiedAccess:boolean;autoRenew:boolean;renewalDisabledAt:number|null}){
 const {lastAccessAt,now,verifiedAccess,autoRenew,renewalDisabledAt}=input;
 if(!integer(lastAccessAt)||!integer(now)||lastAccessAt>now||!Number.isSafeInteger(lastAccessAt+COACH_IDLE_SECONDS)||
 typeof verifiedAccess!=='boolean'||typeof autoRenew!=='boolean'||(renewalDisabledAt!==null&&(!integer(renewalDisabledAt)||renewalDisabledAt>now||!autoRenew)))throw invalid();
 const threshold=lastAccessAt+COACH_IDLE_SECONDS;
 const crossed=now>=threshold;
 // Detect a completed inactivity interval *before* refreshing the timestamp.
 return {inactiveAt:crossed?threshold:null,reactivatedAt:crossed&&verifiedAccess?now:null,
  lastAccessAt:verifiedAccess?now:lastAccessAt,inactive:crossed&&!verifiedAccess,
  disableRenewalAt:crossed&&autoRenew&&renewalDisabledAt===null?threshold:null};
}
export function coachSeasonEndDecision(input:{season:number;day:number;endSeason:number;finalPaydaySettled:boolean;autoRenew:boolean;renewalDisabledAt:number|null;inactivityGap:boolean;affordabilityProven:boolean}){
 const {season,day,endSeason,finalPaydaySettled,autoRenew,renewalDisabledAt,inactivityGap,affordabilityProven}=input;
 if(!integer(season)||!integer(endSeason)||season>endSeason||!Number.isSafeInteger(day)||day<1||day>56||
 [finalPaydaySettled,autoRenew,inactivityGap,affordabilityProven].some(v=>typeof v!=='boolean')||
 (renewalDisabledAt!==null&&(!integer(renewalDisabledAt)||!autoRenew)))throw invalid();
 if(season<endSeason||day<56)return {kind:'continue'} as const;
 if(!finalPaydaySettled)return {kind:'hold',reason:'payday_pending'} as const;
 if(!autoRenew||renewalDisabledAt!==null||inactivityGap)return {kind:'expire'} as const;
 if(!affordabilityProven)return {kind:'hold',reason:'renewal_funding_unproven'} as const;
 if(!Number.isSafeInteger(endSeason+1))throw invalid();
 return {kind:'renew',endSeason:endSeason+1} as const;
}
