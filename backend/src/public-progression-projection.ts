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
function sportingSlice(segments:Segment[],interval:ProgressionInterval,career:VerifiedCareerBounds,s:ProgressionSnapshot,overview:boolean):Slice{
 if(!interval.firstDay||!interval.lastDay)return absent('empty','no_sporting_days');
 const lo=sportingTick(interval.firstDay),hi=sportingTick(interval.lastDay);
 const careerLo=sportingTick({season:career.firstSeason,day:0});
 const careerHi=sportingTick({season:career.lastSeason,day:career.lastSeason<s.world.seasonNumber?56:s.world.day});
 if(interval.kind==='season'&&interval.season!==null&&(interval.season<career.firstSeason||interval.season>career.lastSeason))return absent('empty','outside_career');
 if(hi<careerLo||lo>careerHi||(career.firstSeason>0&&interval.lastDay.season<career.firstSeason))return absent('empty','outside_career');
 const startTick=Math.max(lo,careerLo),endTick=Math.min(hi,careerHi);
 // Season Day 0 denotes the boundary AFTER the previous Day 56.
 // It shares a numerical sporting tick but never includes that prior event.
 const inSeason=(x:Step)=>interval.kind!=='season'||x.receipt.season===interval.season;
 const wanted=(x:Step)=>x.tick>=startTick&&x.tick<=endTick&&inSeason(x);
 const candidates=segments.flatMap(seg=>{
  const steps=seg.steps.filter(wanted);
  const a=Math.max(startTick,seg.startTick),z=Math.min(endTick,seg.endTick);
  if(a>z)return [];
  const explicitSeason=interval.kind==='season'?interval.season:null;
  // A baseline-only span belongs to its actual observed season, not to
  // a next season which happens to share a tick. A verified Day 56 can
  // anchor Day 0 of the following season, but its event is excluded.
  const transition=explicitSeason!==null&&explicitSeason>0&&a===lo&&
   seg.steps.some(x=>x.tick===lo&&x.receipt.season===explicitSeason-1&&x.receipt.day===56);
  const anchorInSeason=explicitSeason===null||seg.start.season===explicitSeason||seg.end.season===explicitSeason;
  if(!steps.length&&!anchorInSeason&&!transition)return [];
  const prior=seg.steps.filter(x=>x.tick<a||(x.tick===a&&!inSeason(x)));
  const first=steps[0]?.before??prior.at(-1)?.after??seg.first;
  const last=steps.at(-1)?.after??first;
  let start=a===seg.startTick?seg.start:beforeDay(a);
  let end=z===seg.endTick?seg.end:afterDay(z);
  if(explicitSeason!==null&&explicitSeason>0&&a===lo&&transition){
   start=point(explicitSeason,0,'after_events');
   if(z===lo)end=start;
  }else if(explicitSeason!==null&&start.season!==explicitSeason){
   if(!steps.length)return [];
   start=beforeDay(steps[0].tick);
  }
  return [{seg,a,z,start,end,first,last,steps}];
 });
 if(!candidates.length)return absent('unavailable','incomplete_history');
 // The approved wire shape can represent ONE contiguous segment. Never
 // silently discard positive events from another verified segment.
 const withEvents=candidates.filter(c=>c.steps.some(x=>x.event!==null));
 const selected=withEvents.length===1?withEvents[0]:candidates[candidates.length-1];
 const selectedIds=new Set(selected.steps.map(x=>x.receipt.internalId));
 const omitted=s.publishedReceipts.some(r=>{
  const t=sportingTick(r);
  return t>=startTick&&t<=endTick&&(interval.kind!=='season'||r.season===interval.season)&&r.changes.length>0&&
   !selectedIds.has(r.internalId);
 });
 if(omitted){
  if(overview)return absent('unavailable','incomplete_history');
  // No multi-span field was approved. An explicit error is safer than
  // returning a deceptively complete or silently truncated event stream.
  return fail();
 }
 const {seg,a,z,start,end,first,last,steps}=selected;
 // Opening Season 0 is an authentic point, not a fictional sporting day.
 // A baseline observed after actual entry does not prove earlier coverage.
 const entryAnchor=seg.start.edge==='instant'&&s.baseline?.season===career.firstSeason&&s.baseline.day===0;
 const complete=(a===startTick||entryAnchor&&seg.startTick===careerLo)&&z===endTick;
 return slice(start,end,first,last,steps,complete);
}

function utcSlice(segments:Segment[],s:ProgressionSnapshot,career:VerifiedCareerBounds,interval:ProgressionInterval):Slice{
 const from=Date.parse(interval.fromUtc!),to=Date.parse(interval.toUtc!),b=s.baseline!;
 if(b.observedAtMs>to)return absent('empty','outside_career');
 // A sporting retirement boundary is not a UTC timestamp. Only the
 // last actual receipt can anchor a retired player's partial UTC chart.
 const published=sportingTick({season:s.world.seasonNumber,day:s.world.day});
 const seg=segments.at(-1)!;
 const lastReceipt=seg.steps.at(-1)?.receipt;
 const retiredEnd=career.retired?lastReceipt?.committedAtMs:undefined;
 if(career.retired&&(!lastReceipt||retiredEnd===undefined||retiredEnd<=from))
  return absent('unavailable','career_boundary_unknown');
 if(!career.retired&&(seg.endTick!==published||!s.currentAttributes))return absent('unavailable','incomplete_history');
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
 // UTC windows may also span disjoint evidence. Never silently omit a
 // positive event (including a legacy isolated receipt) from the window.
 const eligibleIds=new Set(eligible.map(x=>x.receipt.internalId));
 if(s.publishedReceipts.some(r=>r.committedAtMs>from&&r.committedAtMs<=to&&r.changes.length>0&&
  !eligibleIds.has(r.internalId)))return fail();
 const preceding=seg.steps.filter(x=>x.receipt.committedAtMs<=from);
 const first=eligible[0]?.before??preceding.at(-1)?.after??seg.first;
 const last=eligible.at(-1)?.after??first;
 // At a gap, the before value of the first proven event is not evidence
 // for earlier time. Begin at that actual event, not the requested cutoff.
 const startSport=preceding.at(-1)?.receipt??eligible[0]?.receipt??b;
 const start=point(startSport.season,startSport.day,eligible[0]?.receipt.committedAtMs===clipped?'before_events':'instant',new Date(clipped).toISOString());
 const end=career.retired&&lastReceipt&&retiredEnd!==undefined
  ?point(lastReceipt.season,lastReceipt.day,'after_events',new Date(retiredEnd).toISOString())
  :point(s.world.seasonNumber,s.world.day,'instant',interval.toUtc);
 const realEntry=seg.start.edge==='instant'&&b.season===career.firstSeason&&b.day===0;
 const complete=!career.retired&&(segStart<=from||realEntry);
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
  result=interval.kind==='last_24h'?utcSlice(segments,s,career,interval):sportingSlice(segments,interval,career,s,query.view==='overview');
 }
 if(query.view==='overview'){
  const proven=result.coverage.status==='available'&&result.first&&result.last&&s.currentAttributes&&same(result.last,s.currentAttributes);
  return {...base,view:'overview',coverage:result.coverage,endAttributes:proven?result.last:null,deltas:proven?verifiedProgressionDeltas(result.first,result.last):nullDeltas()};
 }
 const availableSeasons=career?Array.from({length:career.lastSeason-career.firstSeason+1},(_,i)=>career.firstSeason+i):[];
 return {...base,view:'chart',coverage:result.coverage,availableSeasons,startAttributes:result.first,endAttributes:result.last,events:result.events};
}
