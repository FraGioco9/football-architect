/** Combined payday funding, using whole ledger units and exact integer sums.
 * No salary priority, earmark or new arrears rule for clubs without a due Coach. */
import {ApiError} from './errors.ts';
const LIMIT=1_000_000_000_000;
const amount=(n:number,max=Number.MAX_SAFE_INTEGER)=>{
 if(!Number.isSafeInteger(n)||n<0||n>max)throw new ApiError(503,'coach_payday_funding_invalid');
 return BigInt(n);
};
export function combinedPaydayFunding(cashBase:number,playerOutstanding:readonly number[],coachDueBase:number|null){
 const cash=amount(cashBase,LIMIT);
 const players=playerOutstanding.reduce((sum,n)=>sum+amount(n,LIMIT),0n);
 const coach=coachDueBase===null?0n:amount(coachDueBase,LIMIT);
 const required=players+coach;
 if(coachDueBase!==null&&required>cash)throw new ApiError(409,'coach_payday_insufficient_combined_funds');
 return {requiresFull:coachDueBase!==null,requiredBase:String(required),remainingBase:String(cash-required)};
}
