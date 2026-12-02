/** #855: shared commitment horizon. Amounts are canonical whole ledger units.
 * No assumed receipts, no daily proration for Coach, no new holds. */
import {ApiError} from './errors.ts';
import {earnedBetween} from './player-contract-policy.ts';
import {coachInstallment,type PaydayCoordinate} from './club-coach-settlement-policy.ts';
export type PlayerCommitment={id:number;startTick:number;endTick:number;annualSalaryBase:number};
export type CoachCommitment={id:string;startSeason:number;startDay:number;endSeason:number;annualSalaryBase:number};
export type FundingPeriod=PaydayCoordinate&{guaranteedBase:number};
const limit=1_000_000_000_000;
const fail=()=>new ApiError(503,'coach_funding_unavailable');
const integer=(n:number,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function amount(n:number){if(!integer(n,0,limit))throw fail();return BigInt(n)}
function coordinate(p:PaydayCoordinate){if(!integer(p.season,1,1_000_000_000)||![28,56].includes(p.day))throw fail();return (p.season-1)*56+p.day}
export function evaluateCoachFunding(input:{cashBase:number;immediateDebitBase:number;arrearsBase:number;next:PaydayCoordinate;players:readonly PlayerCommitment[];coaches:readonly CoachCommitment[];guaranteed:readonly FundingPeriod[]}){
 const first=coordinate(input.next);
 const cash=amount(input.cashBase),debit=amount(input.immediateDebitBase),arrears=amount(input.arrearsBase);
 if(new Set(input.players.map(p=>p.id)).size!==input.players.length||new Set(input.coaches.map(c=>c.id)).size!==input.coaches.length||input.coaches.length>1)throw fail();
 let last=first;
 for(const p of input.players){
  if(!integer(p.id,1)||!integer(p.startTick)||!integer(p.endTick,p.startTick))throw fail();
  amount(p.annualSalaryBase);last=Math.max(last,Math.ceil(p.endTick/28)*28);
 }
 for(const c of input.coaches){
  if(!c.id||!integer(c.startSeason,1,1_000_000_000)||!integer(c.startDay,1,56)||!integer(c.endSeason,c.startSeason,1_000_000_000))throw fail();
  amount(c.annualSalaryBase);last=Math.max(last,c.endSeason*56);
 }
 // At any current instant there are at most three committed seasons ahead.
 // Repeated renewals extend a single season at expiry, never an infinite liability.
 if(last-first>5*28)throw fail();
 const guaranteed=new Map<number,bigint>();
 for(const period of input.guaranteed){
  const tick=coordinate(period);
  if(tick<first||tick>last||guaranteed.has(tick))throw fail();
  guaranteed.set(tick,amount(period.guaranteedBase));
 }
 let remaining=cash-debit;
 const rows:{season:number;day:28|56;playerBase:string;coachBase:string;guaranteedBase:string;remainingBase:string}[]=[];
 let affordable=remaining>=0n&&arrears===0n;
 for(let tick=first;tick<=last;tick+=28){
  const season=Math.floor((tick-1)/56)+1,day=(tick-(season-1)*56) as 28|56,base=(season-1)*56;
  let player=0n,coach=0n;
  for(const p of input.players){
   const origin=Math.max(base,p.startTick),from=Math.max(tick-28,origin),to=Math.min(tick,p.endTick);
   if(from<to)player+=BigInt(earnedBetween(p.annualSalaryBase,from-origin,to-origin));
  }
  for(const c of input.coaches){
   if(season>=c.startSeason&&season<=c.endSeason&&(season>c.startSeason||day>=c.startDay))
    coach+=BigInt(coachInstallment(c.annualSalaryBase,day,false));
  }
  const receipt=guaranteed.get(tick)??0n;
  remaining+=receipt-player-coach;
  if(remaining<0n)affordable=false;
  rows.push({season,day,playerBase:String(player),coachBase:String(coach),guaranteedBase:String(receipt),remainingBase:String(remaining)});
 }
 return {affordable,periods:rows};
}
