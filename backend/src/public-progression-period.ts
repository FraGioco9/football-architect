// D12-02/06/07: resolve the requested interval, independent of persistence.
// Career bounds supplied here must already be verified by the canonical adapter.
import {ApiError} from './errors.ts';
import type {WorldV1} from './types.ts';
import type {ProgressionQuery,ProgressionInterval,SportingDay} from './public-progression-contract.ts';

const fail=():never=>{throw new ApiError(503,'player_progression_unavailable');};
const whole=(v:number,min=0)=>Number.isSafeInteger(v)&&v>=min;
const DAY_MS=86400000;
export function sportingTick(point:SportingDay):number {
 if(!whole(point.season)||!whole(point.day)||point.day>56||(point.season===0&&point.day!==0))return fail();
 const tick=point.season===0?0:(point.season-1)*56+point.day;
 if(!whole(tick))return fail();
 return tick;
}
/** Positive sporting days only. A season transition/day zero is not a day. */
export function sportingDayAt(tick:number):SportingDay {
 if(!whole(tick,1))return fail();
 return {season:Math.floor((tick-1)/56)+1,day:(tick-1)%56+1};
}
export function lastPublishedSportingDay(world:WorldV1):SportingDay|null {
 const tick=sportingTick({season:world.seasonNumber,day:world.day});
 return tick===0?null:sportingDayAt(tick);
}
export type VerifiedCareerBounds={firstSeason:number;lastSeason:number;retired:boolean};
/** An unknown career boundary must not be passed off as a verified bound. */
export function resolveProgressionInterval(query:ProgressionQuery,world:WorldV1,career:VerifiedCareerBounds,asOfMs:number):ProgressionInterval {
 if(!whole(asOfMs,1)||asOfMs>8640000000000000||!whole(career.firstSeason)||!whole(career.lastSeason)||
 career.firstSeason>career.lastSeason||career.lastSeason>world.seasonNumber)return fail();
 const kind=query.period;
 const last=lastPublishedSportingDay(world);
 const empty:ProgressionInterval={kind,season:null,firstDay:null,lastDay:null,fromUtc:null,toUtc:null};
 if(kind==='last_24h'){
  if(asOfMs<DAY_MS)return fail();
  return {...empty,fromUtc:new Date(asOfMs-DAY_MS).toISOString(),toUtc:new Date(asOfMs).toISOString()};
 }
 if(kind==='last_7'||kind==='last_28'){
  if(last===null)return empty;
  const tick=sportingTick(last),length=kind==='last_7'?7:28;
  return {...empty,firstDay:sportingDayAt(Math.max(1,tick-length+1)),lastDay:last};
 }
 if(kind==='season'){
  const season=query.season??(career.retired?career.lastSeason:world.seasonNumber);
  if(season>world.seasonNumber)throw new ApiError(422,'invalid_public_request');
  if(season===0)return {...empty,season,firstDay:{season:0,day:0},lastDay:{season:0,day:0}};
  const lastDay=season<world.seasonNumber?56:world.day;
  return {...empty,season,firstDay:{season,day:0},lastDay:{season,day:lastDay}};
 }
 const lastDay=career.lastSeason===0?0:career.lastSeason<world.seasonNumber?56:world.day;
 return {...empty,firstDay:{season:career.firstSeason,day:0},lastDay:{season:career.lastSeason,day:lastDay}};
}
/** Wall-clock membership uses the immutable receipt timestamp, not sporting day. */
export function inUtcProgressionInterval(committedAtMs:number,asOfMs:number):boolean {
 if(!whole(committedAtMs,1)||!whole(asOfMs,DAY_MS)||asOfMs>8640000000000000||committedAtMs>8640000000000000)return fail();
 return committedAtMs>asOfMs-DAY_MS&&committedAtMs<=asOfMs;
}
