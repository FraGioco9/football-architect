import {ApiError} from './errors.ts';
import {coachInstallment,type PaydayCoordinate} from './club-coach-settlement-policy.ts';
export type CoachPaydaySeal={contractVersion:number;lastAccessAt:number;inactive:0|1;amountBase:number};
const invalid=()=>new ApiError(503,'coach_payday_evidence_invalid');
const positive=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0;
export function coachPaydayTick(p:PaydayCoordinate){
 if(!positive(p.season)||![28,56].includes(p.day)||!Number.isSafeInteger(p.season*56))throw invalid();
 return (p.season-1)*56+p.day;
}
export function coachPaydayEligible(firstPaydayTick:number,endSeason:number,p:PaydayCoordinate){
 const tick=coachPaydayTick(p);
 if(!positive(firstPaydayTick)||firstPaydayTick%28!==0||!positive(endSeason)||!Number.isSafeInteger(endSeason*56))throw invalid();
 return tick>=firstPaydayTick&&p.season<=endSeason;
}
export function createCoachPaydaySeal(input:{version:number;lastAccessAt:number;cutoffAt:number;annualSalaryBase:number;day:28|56}):CoachPaydaySeal{
 if(!positive(input.version)||!positive(input.lastAccessAt)||!positive(input.cutoffAt)||input.lastAccessAt>input.cutoffAt)throw invalid();
 const inactive=input.cutoffAt-input.lastAccessAt>=604800?1:0;
 return {contractVersion:input.version,lastAccessAt:input.lastAccessAt,inactive,
  amountBase:coachInstallment(input.annualSalaryBase,input.day,inactive===1)};
}
export function readCoachPaydaySeal(bytes:string,cutoffAt:number,annualSalaryBase:number,day:28|56):CoachPaydaySeal{
 let data:unknown;try{data=JSON.parse(bytes)}catch{throw invalid()}
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).sort().join(',')!=='amountBase,contractVersion,inactive,lastAccessAt')throw invalid();
 const p=data as CoachPaydaySeal;
 const expected=createCoachPaydaySeal({version:p.contractVersion,lastAccessAt:p.lastAccessAt,cutoffAt,annualSalaryBase,day});
 if(p.amountBase!==expected.amountBase||p.inactive!==expected.inactive)throw invalid();
 return expected;
}
export function coachPaydayIdentity(contractId:string,generation:string,p:PaydayCoordinate){
 coachPaydayTick(p);
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!uuid.test(contractId)||!uuid.test(generation))throw invalid();
 const id=['coach-payday',generation,p.season,p.day,contractId].join(':');
 return {receiptId:id,sealId:id+':seal',businessKey:id+':post'};
}
