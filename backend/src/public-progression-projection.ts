// D12-06/07/08: pure projection of verified canonical snapshot evidence.
// No storage mutation, no inferred zero days and no public receipt identifiers.
import {ApiError} from './errors.ts';
import {PUBLIC_PROGRESSION_ATTRIBUTES,verifiedProgressionVector,verifiedProgressionDeltas,replayVerifiedProgression,
 type ProgressionQuery,type ProgressionBoundary,type ProgressionCoverage,type ProgressionInterval,type ChartResponse,type OverviewResponse,type ProgressionEvent,type ProgressionVector,type ProgressionDeltas} from './public-progression-contract.ts';
import {resolveProgressionInterval,sportingTick,sportingDayAt,type VerifiedCareerBounds} from './public-progression-period.ts';
import type {ProgressionSnapshot,SnapshotReceipt} from './public-progression-snapshot.ts';

const fail=():never=>{throw new ApiError(503,'player_progression_unavailable');};
const stale=():never=>{throw new ApiError(409,'stale_world');};
const whole=(v:number)=>Number.isSafeInteger(v)&&v>=0;
const nullDeltas=()=>Object.fromEntries(PUBLIC_PROGRESSION_ATTRIBUTES.map(a=>[a,null])) as ProgressionDeltas;
const same=(a:ProgressionVector,b:ProgressionVector)=>PUBLIC_PROGRESSION_ATTRIBUTES.every(k=>a[k]===b[k]);
const point=(season:number,day:number,edge:ProgressionBoundary['edge'],atUtc:string|null=null):ProgressionBoundary=>({season,day,edge,atUtc});
const beforeDay=(tick:number)=>{const d=sportingDayAt(tick);return point(d.season,d.day,'before_events');};
const afterDay=(tick:number)=>{const d=sportingDayAt(tick);return point(d.season,d.day,'after_events');};

function verifiedCareer(s:ProgressionSnapshot):VerifiedCareerBounds|null{
 const first=s.originGeneration===s.world.generation?s.entrySeason:0;
 if(!whole(first)||first>s.world.seasonNumber)return null;
 let last=s.retirementSeason;
 if(s.retirementTick!==null){
  if(s.retirementTick!==s.retirementLastTick||!whole(s.retirementTick)||s.retirementTick<56||s.retirementTick%56!==0)return fail();
  const season=s.retirementTick/56;
  if(last!==null&&last!==season)return fail();
  last=season;
 }else if(s.retirementLastTick!==null)return fail();
 if(s.careerStatus==='retired'&&last===null)return null;
 if(last!==null&&(!whole(last)||last<Math.max(1,first)||last>s.world.seasonNumber||s.careerStatus!=='retired'))return fail();
 if(last!==null&&last===s.world.seasonNumber&&s.world.day<56)return fail();
 return {firstSeason:first,lastSeason:last??s.world.seasonNumber,retired:s.careerStatus==='retired'};
}
type Step={receipt:SnapshotReceipt;tick:number;before:ProgressionVector;after:ProgressionVector;event:ProgressionEvent|null};
type Segment={startTick:number;endTick:number;start:ProgressionBoundary;end:ProgressionBoundary;first:ProgressionVector;last:ProgressionVector;steps:Step[]};
type Slice={coverage:ProgressionCoverage;first:ProgressionVector|null;last:ProgressionVector|null;events:ProgressionEvent[]};
const absent=(status:'empty'|'unavailable',reason:ProgressionCoverage['reason']):Slice=>({coverage:{status,reason,start:null,end:null},first:null,last:null,events:[]});
function slice(start:ProgressionBoundary,end:ProgressionBoundary,first:ProgressionVector,last:ProgressionVector,steps:Step[],complete:boolean):Slice{
 return {coverage:{status:complete?'available':'partial',reason:complete?null:'incomplete_history',start,end},first,last,events:steps.flatMap(x=>x.event?[x.event]:[])};
}
/** Visible refs are ordinal only among actual change events, never receipt
 * sequence numbers or XP-only gaps. Stable across all filters for this career.
 * The API treats these strings as opaque; they are scoped to this player. */
function collect(s:ProgressionSnapshot):{segments:Segment[];publishedEnd:ProgressionVector}{
 const b=s.baseline!;
 let v=verifiedProgressionVector(b.attributes),ordinal=0;
 const tick=sportingTick(b);
 const anchor=point(b.season,b.day,'instant',new Date(b.observedAtMs).toISOString());
 const segments:Segment[]=[{startTick:tick,endTick:tick,start:anchor,end:anchor,first:v,last:v,steps:[]}];
 let current:Segment|null=segments[0],previous=tick;
 for(const receipt of s.publishedReceipts){
  const t=sportingTick(receipt);
  if(t<previous)return fail();
  const event:ProgressionEvent|null=receipt.changes.length?{eventRef:'p'+(++ordinal).toString(36),season:receipt.season,day:receipt.day,
   committedAt:new Date(receipt.committedAtMs).toISOString(),changes:receipt.changes.map(c=>({attribute:c.attribute,before:c.before,after:c.after,delta:c.delta,sources:[...c.sources]}))}:null;
  const after=event?replayVerifiedProgression(v,[event]):v;
  const step={receipt,tick:t,before:v,after,event};
  if(receipt.verifiedDaily){
   if(current&&t===current.endTick+1){current.endTick=t;current.end=afterDay(t);current.last=after;current.steps.push(step);}
   else {
    current={startTick:t,endTick:t,start:beforeDay(t),end:afterDay(t),first:v,last:after,steps:[step]};
    segments.push(current);
   }
  }else current=null;
  v=after;previous=t;
 }
 if(s.currentAttributes&&!same(v,s.currentAttributes))return fail();
 return {segments,publishedEnd:v};
}
function sportingSlice(segments:Segment[],interval:ProgressionInterval,career:VerifiedCareerBounds,s:ProgressionSnapshot):Slice{
 if(!interval.firstDay||!interval.lastDay)return absent('empty','no_sporting_days');
 const lo=sportingTick(interval.firstDay),hi=sportingTick(interval.lastDay);
 const careerLo=sportingTick({season:career.firstSeason,day:0});
 const careerHi=sportingTick({season:career.lastSeason,day:career.lastSeason<s.world.seasonNumber?56:s.world.day});
 if(interval.kind==='season'&&interval.season!==null&&(interval.season<career.firstSeason||interval.season>career.lastSeason))return absent('empty','outside_career');
 if(hi<careerLo||lo>careerHi)return absent('empty','outside_career');
 const startTick=Math.max(lo,careerLo),endTick=Math.min(hi,careerHi);
 const candidates=segments.filter(x=>x.endTick>=startTick&&x.startTick<=endTick&&
  // A transition shares a numeric tick with prior Day 56. Do not select
  // a previous-season-only anchor for an explicit next-season filter.
  (interval.kind!=='season'||x.end.season>=interval.season!&&x.start.season<=interval.season!));
 if(!candidates.length)return absent('unavailable','incomplete_history');
 // The wire contract has one contiguous coverage span. Choose the most
 // recent verified span, never join gaps or invent a flat connection.
 const seg=candidates[candidates.length-1];
 const a=Math.max(startTick,seg.startTick),z=Math.min(endTick,seg.endTick);
 const steps=seg.steps.filter(x=>x.tick>=a&&x.tick<=z);
 const earlier=seg.steps.filter(x=>x.tick<a);
 const first=steps[0]?.before??earlier.at(-1)?.after??seg.first;
 const last=steps.at(-1)?.after??first;
 let start=a===seg.startTick?seg.start:beforeDay(a);
 const end=z===seg.endTick?seg.end:afterDay(z);
 if(interval.kind==='season'&&interval.season!==null&&start.season<interval.season&&a===lo){
  start=point(interval.season,0,'before_events');
 }
 // A late observed baseline in the actual introduction season can clip
 // the expected start only when no earlier sporting-day coverage is implied.
 const entryAnchor=seg.start.edge==='instant'&&s.baseline?.season===career.firstSeason&&s.baseline.day===0;
 const complete=(a===startTick||entryAnchor&&seg.startTick===careerLo)&&z===endTick;
 return slice(start,end,first,last,steps,complete);
}
function utcSlice(segments:Segment[],s:ProgressionSnapshot,career:VerifiedCareerBounds,interval:ProgressionInterval):Slice{
 const from=Date.parse(interval.fromUtc!),to=Date.parse(interval.toUtc!),b=s.baseline!;
 if(b.observedAtMs>to)return absent('empty','outside_career');
 // The current durable schema has no exact wall-clock retirement boundary
 // in this snapshot. Do not pretend a last sporting day is a UTC instant.
 if(career.retired)return absent('unavailable','career_boundary_unknown');
 const published=sportingTick({season:s.world.seasonNumber,day:s.world.day});
 const seg=segments.at(-1)!;
 if(seg.endTick!==published||!s.currentAttributes)return absent('unavailable','incomplete_history');
 // Need a proven contiguous chain reaching the current published boundary.
 // Sporting boundaries alone cannot locate a UTC cutoff; require a genuine
 // baseline or actual receipt timestamp at/before it, or real entry within it.
 let time=b.observedAtMs;
 for(const r of s.publishedReceipts){
  if(r.committedAtMs<time||r.committedAtMs>to)return absent('unavailable','incomplete_history');
  time=r.committedAtMs;
 }
 const segStart=seg.start.edge==='instant'?b.observedAtMs:seg.steps[0]?.receipt.committedAtMs;
 if(segStart===undefined)return absent('unavailable','incomplete_history');
 const clipped=Math.max(from,segStart);
 const eligible=seg.steps.filter(x=>x.receipt.committedAtMs>from&&x.receipt.committedAtMs>=segStart);
 const preceding=seg.steps.filter(x=>x.receipt.committedAtMs<=from);
 const first=eligible[0]?.before??preceding.at(-1)?.after??seg.first;
 const last=eligible.at(-1)?.after??first;
 // At a gap, the before value of the first proven event is not evidence
 // for earlier time. Begin at that actual event, not the requested cutoff.
 const startSport=preceding.at(-1)?.receipt??eligible[0]?.receipt??b;
 const start=point(startSport.season,startSport.day,'instant',new Date(clipped).toISOString());
 const end=point(s.world.seasonNumber,s.world.day,'instant',interval.toUtc);
 const realEntry=seg.start.edge==='instant'&&b.season===career.firstSeason&&b.day===0;
 const complete=segStart<=from||realEntry;
 return slice(start,end,first,last,eligible,complete);
}

export function projectPublicProgression(s:ProgressionSnapshot,query:ProgressionQuery,asOfMs:number):ChartResponse|OverviewResponse{
 const w=s.world;
 if(query.season!==null&&query.season>w.seasonNumber)throw new ApiError(422,'invalid_public_request');
 const career=verifiedCareer(s);
 // Resolving a requested interval does not establish a career boundary.
 const fallback={firstSeason:0,lastSeason:w.seasonNumber,retired:false};
 const interval=resolveProgressionInterval(query,w,career??fallback,asOfMs);
 if(s.pendingDestination){
  // A previously sealed season can be served only without using the
  // unpublished current vector. All rolling/live intervals fail closed.
  if(!(query.view==='chart'&&interval.kind==='season'&&interval.season!==null&&interval.season<w.seasonNumber))return stale();
 }
 const base={playerId:s.playerId,world:{generation:w.generation,revision:w.revision,seasonNumber:w.seasonNumber,day:w.day,phase:w.phase},
  asOfUtc:new Date(asOfMs).toISOString(),interval};
 let result:Slice;
 if(!career)result=absent('unavailable','career_boundary_unknown');
 else if(interval.kind!=='last_24h'&&(!interval.firstDay||!interval.lastDay))result=absent('empty','no_sporting_days');
 else if(interval.kind==='season'&&interval.season!==null&&(interval.season<career.firstSeason||interval.season>career.lastSeason))result=absent('empty','outside_career');
 else if(interval.firstDay&&sportingTick(interval.firstDay)>sportingTick({season:career.lastSeason,day:career.lastSeason<w.seasonNumber?56:w.day}))result=absent('empty','outside_career');
 else if(!s.baseline)result=absent('unavailable','baseline_unavailable');
 else {
  const b=s.baseline;
  if(b.season<career.firstSeason||b.season>career.lastSeason)return fail();
  if(s.publishedReceipts.some(r=>r.season>career.lastSeason||r.season<career.firstSeason))return fail();
  const {segments}=collect(s);
  result=interval.kind==='last_24h'?utcSlice(segments,s,career,interval):sportingSlice(segments,interval,career,s);
 }
 if(query.view==='overview'){
  const proven=result.coverage.status==='available'&&result.first&&result.last&&s.currentAttributes&&same(result.last,s.currentAttributes);
  return {...base,view:'overview',coverage:result.coverage,endAttributes:proven?result.last:null,deltas:proven?verifiedProgressionDeltas(result.first,result.last):nullDeltas()};
 }
 const availableSeasons=career?Array.from({length:career.lastSeason-career.firstSeason+1},(_,i)=>career.firstSeason+i):[];
 return {...base,view:'chart',coverage:result.coverage,availableSeasons,startAttributes:result.first,endAttributes:result.last,events:result.events};
}
