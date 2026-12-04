// D12-07/08: pure public wire contract and change-chain validation.
// Storage authority, coverage and publication fences belong to the read adapter.
// No route is enabled until that adapter is independently verified.
import { ApiError } from './errors.ts';
import type { WorldV1 } from './types.ts';

export const PROGRESSION_PERIODS = ['season','all_time','last_7','last_28','last_24h'] as const;
export type ProgressionPeriod = typeof PROGRESSION_PERIODS[number];
export const PUBLIC_PROGRESSION_ATTRIBUTES = [
 'passing','technique','dribbling','shooting','crossing','tackling','marking','heading',
 'vision','positioning','decisions','composure','speed','strength','stamina','agility',
 'gk_reflexes','gk_handling','gk_positioning','gk_aerial'
] as const;
export type ProgressionAttribute = typeof PUBLIC_PROGRESSION_ATTRIBUTES[number];
export type ProgressionVector = Record<ProgressionAttribute, number>;
export type ProgressionDeltas = Record<ProgressionAttribute, number|null>;
export const PUBLIC_PROGRESSION_SOURCES = [
 'natural_development','group_training','individual_training','sporting_experience'
] as const;
export type ProgressionSource = typeof PUBLIC_PROGRESSION_SOURCES[number];
export type ProgressionQuery =
 | {view:'overview';period:'last_28';season:null}
 | {view:'chart';period:ProgressionPeriod;season:number|null};
export type SportingDay = {season:number;day:number};
export type ProgressionInterval = {kind:ProgressionPeriod;season:number|null;firstDay:SportingDay|null;lastDay:SportingDay|null;fromUtc:string|null;toUtc:string|null};
export type ProgressionBoundary = SportingDay & {atUtc:string|null;edge:'before_events'|'after_events'|'instant'};
export type ProgressionCoverage = {
 status:'available'|'partial'|'empty'|'unavailable';
 reason:null|'incomplete_history'|'outside_career'|'baseline_unavailable'|'career_boundary_unknown'|'no_sporting_days';
 start:ProgressionBoundary|null;end:ProgressionBoundary|null;
};
export type ProgressionChange = {attribute:ProgressionAttribute;before:number;after:number;delta:number;sources:ProgressionSource[]};
export type ProgressionEvent = SportingDay & {eventRef:string;committedAt:string;changes:ProgressionChange[]};
type Base = {
 playerId:number;world:Pick<WorldV1,'generation'|'revision'|'seasonNumber'|'day'|'phase'>;
 asOfUtc:string;interval:ProgressionInterval;coverage:ProgressionCoverage;
};
export type ChartResponse = Base & {view:'chart';availableSeasons:number[];startAttributes:ProgressionVector|null;endAttributes:ProgressionVector|null;events:ProgressionEvent[]};
export type OverviewResponse = Base & {view:'overview';endAttributes:ProgressionVector|null;deltas:ProgressionDeltas};
export const MAX_PUBLIC_PROGRESSION_CHANGES = PUBLIC_PROGRESSION_ATTRIBUTES.length*98;

const invalid = ():never => {throw new ApiError(422,'invalid_public_request');};
const unavailable = ():never => {throw new ApiError(503,'player_progression_unavailable');};
const whole = (v:unknown,min:number,max=Number.MAX_SAFE_INTEGER):v is number =>
 typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export function parsePublicProgressionQuery(params:URLSearchParams):ProgressionQuery {
 const keys=[...params.keys()];
 if(keys.some(k=>!['view','period','season'].includes(k))||new Set(keys).size!==keys.length)return invalid();
 const view=params.get('view')??'chart';
 if(view==='overview'){
  if(params.has('period')||params.has('season'))return invalid();
  return {view,period:'last_28',season:null};
 }
 if(view!=='chart')return invalid();
 const period=params.get('period')??'season';
 if(!PROGRESSION_PERIODS.includes(period as ProgressionPeriod))return invalid();
 const rawSeason=params.get('season');
 if(rawSeason!==null&&(period!=='season'||!/^(?:0|[1-9][0-9]*)$/.test(rawSeason)||!whole(Number(rawSeason),0)))return invalid();
 return {view,period:period as ProgressionPeriod,season:rawSeason===null?null:Number(rawSeason)};
}

/** Copy only the 20 approved keys. Storage extras or invalid values fail closed. */
export function verifiedProgressionVector(input:unknown):ProgressionVector {
 if(!input||typeof input!=='object'||Array.isArray(input))return unavailable();
 const record=input as Record<string,unknown>;
 if(Object.keys(record).length!==PUBLIC_PROGRESSION_ATTRIBUTES.length)return unavailable();
 const out={} as ProgressionVector;
 for(const key of PUBLIC_PROGRESSION_ATTRIBUTES){
  const v=record[key];
  if(!Object.prototype.hasOwnProperty.call(record,key)||!whole(v,1,99))return unavailable();
  out[key]=v;
 }
 return out;
}

/** Source labels are derived only from an actual change's persisted mask. */
export function publicProgressionSources(mask:unknown):ProgressionSource[] {
 if(!whole(mask,1,15))return unavailable();
 return PUBLIC_PROGRESSION_SOURCES.filter((_,i)=>(mask&(1<<i))!==0);
}

/**
 * Validate the ordered, already-admitted positive change chain.
 * Caller must prove receipt completeness (including no-change receipts),
 * event publication, time/career boundaries and stable snapshot separately.
 * This is not a substitute for those checks.
 */
export function replayVerifiedProgression(start:unknown, events:readonly ProgressionEvent[]):ProgressionVector {
 const values=verifiedProgressionVector(start);
 let count=0,previousSeason=0,previousDay=0;
 const seen=new Set<string>();
 for(const event of events){
  if(typeof event.eventRef!=='string'||!event.eventRef||seen.has(event.eventRef)||
   !whole(event.season,1)||!whole(event.day,1,56)||
   event.season<previousSeason||(event.season===previousSeason&&event.day<previousDay)||
   typeof event.committedAt!=='string'||!Number.isFinite(Date.parse(event.committedAt))||
   new Date(event.committedAt).toISOString()!==event.committedAt||
   !Array.isArray(event.changes)||event.changes.length<1||event.changes.length>20)return unavailable();
  seen.add(event.eventRef);
  previousSeason=event.season;previousDay=event.day;
  const changed=new Set<ProgressionAttribute>();
  for(const change of event.changes){
   const {attribute,before,after,delta,sources}=change;
   if(++count>MAX_PUBLIC_PROGRESSION_CHANGES||
    !PUBLIC_PROGRESSION_ATTRIBUTES.includes(attribute)||changed.has(attribute)||
    !whole(before,1,98)||!whole(after,2,99)||before!==values[attribute]||
    after<=before||delta!==after-before||!Array.isArray(sources)||sources.length===0||
    new Set(sources).size!==sources.length||sources.some(s=>!PUBLIC_PROGRESSION_SOURCES.includes(s)))return unavailable();
   changed.add(attribute);values[attribute]=after;
  }
 }
 return values;
}

/** Only pass a start/end pair once the complete relevant coverage is proven. */
export function verifiedProgressionDeltas(start:unknown,end:unknown):ProgressionDeltas {
 const a=verifiedProgressionVector(start),b=verifiedProgressionVector(end);
 const result={} as ProgressionDeltas;
 for(const key of PUBLIC_PROGRESSION_ATTRIBUTES){
  if(b[key]<a[key])return unavailable();
  result[key]=b[key]-a[key];
 }
 return result;
}
