/** Canonical cutoff classification: no client clock or inferred posting. */
import {ApiError} from './errors.ts';
export type CoachCutoff='before'|'after';
type Evidence={runCount:number;sealedCount:number;completedCount:number;unpaidAllocations:number;coachSeals:number;coachReceipts:number;coachVerified:number;dueCoachVerified:boolean};
const pending=()=>new ApiError(409,'coach_payday_pending');
export function coachPaydayCutoff(e:Evidence):CoachCutoff{
 for(const [key,value] of Object.entries(e)){
  if(key==='dueCoachVerified'){if(typeof value!=='boolean')throw pending()}
  else if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw pending();
 }
 if(e.runCount===0&&e.sealedCount===0&&e.completedCount===0&&e.unpaidAllocations===0&&e.coachSeals===0&&e.coachReceipts===0&&e.coachVerified===0)return 'before';
 if(e.runCount===1&&e.sealedCount===1&&e.completedCount===1&&e.unpaidAllocations===0&&e.coachSeals===e.coachReceipts&&e.coachReceipts===e.coachVerified&&e.dueCoachVerified)return 'after';
 throw pending();
}
export function firstCoachPaydayTick(season:number,day:number,cutoff:CoachCutoff|null){
 if(!Number.isSafeInteger(season)||season<1||!Number.isSafeInteger(season*56+28)||!Number.isInteger(day)||day<1||day>56||
 ((day===28||day===56)?cutoff!=='before'&&cutoff!=='after':cutoff!==null))throw pending();
 return (season-1)*56+Math.ceil(day/28)*28+(cutoff==='after'?28:0);
}
