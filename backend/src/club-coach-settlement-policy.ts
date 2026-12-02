/** #855 Coach fixed installments and termination settlement arithmetic.
 * No cash movement, financial admission proof or calendar state is inferred. */
import {ApiError} from './errors.ts';
import {COACH_MAX_BASE_AMOUNT} from './club-coach-invitation-policy.ts';
type Payday=28|56;
export type PaydayCoordinate={season:number;day:Payday};
const invalid=()=>new ApiError(503,'coach_settlement_unavailable');
function salary(value:number){
 if(!Number.isSafeInteger(value)||value<0||value>COACH_MAX_BASE_AMOUNT)throw invalid();
 return value;
}
function slot(p:PaydayCoordinate){
 if(!Number.isSafeInteger(p.season)||p.season<1||![28,56].includes(p.day)||!Number.isSafeInteger(p.season*2))throw invalid();
 return (p.season-1)*2+(p.day===56?1:0);
}
export function coachInstallment(annualSalaryBase:number,day:Payday,inactive:boolean){
 const annual=salary(annualSalaryBase);
 if(![28,56].includes(day)||typeof inactive!=='boolean')throw invalid();
 const first=Math.floor(annual/2),nominal=day===28?first:annual-first;
 return inactive?Math.floor(nominal/4):nominal;
}
export function coachResignationPenalty(annualSalaryBase:number){return Math.floor(salary(annualSalaryBase)/2)}

/** First still-eligible unpaid payday must come from canonical cutoff/receipts.
 * A reduced installment already settled is not an outstanding obligation.
 * Unactivated conditional renewal seasons are not part of endSeason. */
export function coachDismissalSettlement(input:{annualSalaryBase:number;firstEligible:PaydayCoordinate;nextUnsettled:PaydayCoordinate;endSeason:number}){
 const annual=salary(input.annualSalaryBase),first=slot(input.firstEligible),next=slot(input.nextUnsettled),
  end=slot({season:input.endSeason,day:56});
 const from=Math.max(first,next);
 if(first>end+1||next>end+1)throw invalid();
 if(from>end)return 0;
 // At most a partial first season followed by complete committed seasons.
 const firstAmount=from%2===1?coachInstallment(annual,56,false):annual;
 const laterYears=input.endSeason-(Math.floor(from/2)+1);
 const result=firstAmount+laterYears*annual;
 if(!Number.isSafeInteger(result)||result<0)throw invalid();
 // The ledger adapter must prove representability of the full atomic settlement;
 // never clip it to the current single-transaction limit.
 return result;
}
