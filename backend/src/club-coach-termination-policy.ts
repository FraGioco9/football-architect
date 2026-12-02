/** #855: termination uses an exact contiguous prefix of verified installments.
 * A reduced or zero paid installment is final, not a balance still owed. */
import {ApiError} from './errors.ts';
import type {CoachCutoff} from './club-coach-cutoff-policy.ts';
import {coachDismissalSettlement,coachResignationPenalty,type PaydayCoordinate} from './club-coach-settlement-policy.ts';
const fail=()=>new ApiError(409,'coach_termination_evidence_invalid');
type Summary={rawCount:number;verifiedCount:number;firstTick:number|null;lastTick:number|null;unpaidSeals:number};
const integer=(n:number,min=0)=>Number.isSafeInteger(n)&&n>=min;
function coordinate(tick:number):PaydayCoordinate{
 if(!integer(tick,28)||tick%28!==0)throw fail();
 const season=Math.floor((tick-1)/56)+1;
 return {season,day:tick-(season-1)*56===28?28:56};
}
export function coachTerminationEvidence(input:{firstPaydayTick:number;endSeason:number;season:number;day:number;annualSalaryBase:number;summary:Summary;cutoff?:CoachCutoff}){
 const {firstPaydayTick:first,endSeason,season,day,summary:s}=input;
 if(!integer(first,28)||first%28!==0||!integer(endSeason,1)||!integer(endSeason*56,56)||first>endSeason*56+28||
 !integer(season)||!integer(day)||day>56||season===0&&day!==0||!integer(season*56)||
 !integer(s.rawCount)||!integer(s.verifiedCount)||!integer(s.unpaidSeals))throw fail();
 if(input.cutoff!==undefined&&(!['before','after'].includes(input.cutoff)||![28,56].includes(day)))throw fail();
 const current=season===0?0:(season-1)*56+day,lastDue=Math.min(Math.floor(current/28)*28-(input.cutoff==='before'?28:0),endSeason*56);
 const expected=Math.max(0,Math.floor((lastDue-first)/28)+1);
 // Before a proven cutoff today's nominal installment is still future;
 // after settlement it belongs to the immutable verified prefix.
 if(s.unpaidSeals!==0||s.rawCount!==expected||s.verifiedCount!==expected||
 (expected===0?(s.firstTick!==null||s.lastTick!==null):(s.firstTick!==first||s.lastTick!==first+28*(expected-1))))throw fail();
 const nextTick=first+28*expected;
 if(!integer(nextTick,28)||nextTick>endSeason*56+28)throw fail();
 return {nextUnsettledTick:nextTick,resignationBase:coachResignationPenalty(input.annualSalaryBase),
  dismissalBase:coachDismissalSettlement({annualSalaryBase:input.annualSalaryBase,firstEligible:coordinate(first),nextUnsettled:coordinate(nextTick),endSeason})};
}
