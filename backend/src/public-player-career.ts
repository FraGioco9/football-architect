/** #952: only verified career display facts, no private threshold or source IDs. */
import type {WorldV1} from './types.ts';
export interface CareerMilestoneFacts {
 pro_season:number|null;pro_age:number|null;pro_time:number|null;pro_generation:string|null;
 retired_season:number|null;retired_age:number|null;retired_time:number|null;retired_generation:string|null;
 legacy_retirement:number|null;legacy_tick_min:number|null;legacy_tick_max:number|null;
 legacy_opening:number;legacy_initial_age:number|null;
 legacy_entry_season:number;legacy_generation:string;legacy_created_at:number;
}
type Milestone={season:number|null;age:number|null;occurredAt:number|null;dateSource?:'creation'};
const integer=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;
export function projectCareerMilestones(f:Partial<CareerMilestoneFacts>,p:{age?:number;career_status?:string},w:WorldV1){
 const last=w.seasonNumber;
 const age=(n:unknown)=>integer(n,16,40)?n:null;
 const season=(n:unknown)=>integer(n,1,last)?n:null;
 const time=(n:unknown)=>integer(n,1,8640000000000)?n:null;
 const record=(s:unknown,a:unknown,t:unknown,g:unknown):Milestone|null=>{
  if(g!==w.generation||season(s)===null||age(a)===null||time(t)===null)return null;
  return {season:season(s),age:age(a),occurredAt:time(t)};
 };
 let turnedPro=record(f.pro_season,f.pro_age,f.pro_time,f.pro_generation);
 if(!turnedPro&&f.pro_generation==null&&f.legacy_opening===1&&last>=1&&
  (last>1||w.phase==='active'||w.phase==='closed')&&age(f.legacy_initial_age)!==null&&
  age(p.age)!==null&&f.legacy_initial_age!<=p.age!)
  turnedPro={season:1,age:age(f.legacy_initial_age),occurredAt:null};
 // Owner-approved opening-world display fallback: creation is not a sporting receipt.
 // Exact observed activation takes precedence and remains immutable in storage.
 if(f.pro_generation==null&&f.legacy_entry_season===0&&f.legacy_generation===w.generation&&
  age(f.legacy_initial_age)!==null&&age(p.age)!==null&&f.legacy_initial_age!<=p.age!&&time(f.legacy_created_at)!==null){
  if(turnedPro?.occurredAt===null&&f.legacy_opening===1)
   turnedPro={...turnedPro,occurredAt:time(f.legacy_created_at),dateSource:'creation'};
  else if(!turnedPro&&p.career_status==='active'&&((last===0&&w.phase==='unstarted')||(last===1&&w.phase==='preparing')))
   turnedPro={season:0,age:age(f.legacy_initial_age),occurredAt:time(f.legacy_created_at),dateSource:'creation'};
 }
 let retired:Milestone|null=null;
 if(p.career_status==='retired'){
  let boundary=season(f.legacy_retirement);
  const min=f.legacy_tick_min,max=f.legacy_tick_max;
  let consistent=f.legacy_retirement==null||boundary!==null;
  if(min!=null||max!=null){
   const tick=integer(min,56,56*1000000000)&&min===max&&min%56===0?season(min/56):null;
   if(tick===null||(boundary!==null&&boundary!==tick))consistent=false;
   else boundary=tick;
  }
  const exact=record(f.retired_season,f.retired_age,f.retired_time,f.retired_generation);
  if(consistent&&exact&&boundary===exact.season&&exact.age===age(p.age))retired=exact;
  else if(consistent&&f.retired_generation==null&&boundary!==null&&age(p.age)!==null)
   retired={season:boundary,age:age(p.age),occurredAt:null};
  // Retirement status is itself authoritative even when historic boundary is unknown.
  if(!retired)retired={season:null,age:null,occurredAt:null};
 }
 if(turnedPro&&p.age!==undefined&&turnedPro.age!==null&&turnedPro.age>p.age)turnedPro=null;
 if(turnedPro&&retired&&retired.season!==null&&turnedPro.season!==null&&
  (retired.season<turnedPro.season||(turnedPro.age!==null&&retired.age!==null&&retired.age<turnedPro.age)||
   (turnedPro.occurredAt!==null&&retired.occurredAt!==null&&retired.occurredAt<turnedPro.occurredAt))){
  turnedPro=null;retired={season:null,age:null,occurredAt:null};
 }
 return {turnedPro,retired};
}
