import {describe,expect,it} from 'vitest';
import {parseWorldV1} from '../src/types.ts';
import {parsePublicProgressionQuery,PUBLIC_PROGRESSION_ATTRIBUTES,type ProgressionVector} from '../src/public-progression-contract.ts';
import type {ProgressionSnapshot,SnapshotReceipt} from '../src/public-progression-snapshot.ts';
import {projectPublicProgression} from '../src/public-progression-projection.ts';
const now=Date.parse('2026-12-03T14:32:18.000Z');
const generation='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const vector=(v=60)=>Object.fromEntries(PUBLIC_PROGRESSION_ATTRIBUTES.map(a=>[a,v])) as ProgressionVector;
const world=(seasonNumber:number,day:number,phase:string)=>parseWorldV1({schemaVersion:1,generation,revision:7,seasonNumber,day,phase});
const query=(s:string)=>parsePublicProgressionQuery(new URLSearchParams(s));
function receipt(day:number,before:number,after:number,verifiedDaily=true,season=1):SnapshotReceipt{
 return {internalId:'private-id-'+season+'-'+day,season,day,committedAtMs:now-100000+day*1000,verifiedDaily,
 changes:after===before?[]:[{attribute:'passing',before,after,delta:after-before,sources:['natural_development']}]};
}
function snapshot(receipts:SnapshotReceipt[]=[],day=3):ProgressionSnapshot{
 return {world:world(1,day,'active'),playerId:42,entrySeason:0,originGeneration:generation,careerStatus:'active',retirementSeason:null,retirementTick:null,retirementLastTick:null,
 baseline:{season:0,day:0,observedAtMs:now-200000,attributes:vector()},publishedReceipts:receipts,pendingDestination:false,
 currentAttributes:{...vector(),passing:receipts.flatMap(r=>r.changes).at(-1)?.after??60}};
}
describe('D12 verified chart and Overview projection',()=>{
 it('returns all genuine events and zero-change day coverage without leaking receipt IDs',()=>{
  const s=snapshot([receipt(1,60,61),receipt(2,61,61),receipt(3,61,63)]);
  const result=projectPublicProgression(s,query('period=all_time'),now);
  expect(result).toMatchObject({view:'chart',coverage:{status:'available'},startAttributes:{passing:60},endAttributes:{passing:63},availableSeasons:[0,1]});
  expect(result.view==='chart'&&result.events.map(e=>e.eventRef)).toEqual(['p1','p2']);
  expect(JSON.stringify(result)).not.toContain('private-id');
  expect(projectPublicProgression(s,query('view=overview'),now)).toMatchObject({coverage:{status:'available'},deltas:{passing:3,vision:0}});
 });
 it('does not silently discard genuine changes in disjoint spans; Overview is unknown',()=>{
  const s=snapshot([receipt(1,60,61),receipt(3,61,62)]);
  expect(()=>projectPublicProgression(s,query('period=season'),now)).toThrow('player_progression_unavailable');
  expect(projectPublicProgression(s,query('view=overview'),now)).toMatchObject({coverage:{status:'unavailable'},endAttributes:null,deltas:{passing:null}});
 });
 it('returns a single verified partial span without drawing across a missing day',()=>{
  const s=snapshot([receipt(1,60,60),receipt(3,60,62)]);
  const result=projectPublicProgression(s,query('period=season'),now);
  expect(result).toMatchObject({coverage:{status:'partial',start:{season:1,day:3},end:{season:1,day:3}},startAttributes:{passing:60},endAttributes:{passing:62}});
  expect(result.view==='chart'&&result.events.map(e=>e.eventRef)).toEqual(['p1']);
 });
 it('does not certify isolated legacy receipts or silently omit their changes',()=>{
  const s=snapshot([receipt(1,60,61,false),receipt(2,61,61),receipt(3,61,62)]);
  expect(()=>projectPublicProgression(s,query('period=season'),now)).toThrow('player_progression_unavailable');
  const unchanged=snapshot([receipt(1,60,60,false),receipt(2,60,60),receipt(3,60,62)]);
  expect(projectPublicProgression(unchanged,query('period=season'),now)).toMatchObject({coverage:{status:'partial',start:{day:2}}});
 });
 it('Season 2 Day 0 is after Day 56, not the previous season change',()=>{
  const s={...snapshot([receipt(56,60,61)]),world:world(2,0,'preparing')};
  const result=projectPublicProgression(s,query('season=2'),now);
  expect(result).toMatchObject({coverage:{status:'available',start:{season:2,day:0},end:{season:2,day:0}},startAttributes:{passing:61},endAttributes:{passing:61},events:[]});
  const next=receipt(1,61,62,true,2);next.committedAtMs=now-1000;
  const active={...s,world:world(2,1,'active'),publishedReceipts:[...s.publishedReceipts,next],currentAttributes:{...vector(),passing:62}};
  const current=projectPublicProgression(active,query('season=2'),now);
  expect(current).toMatchObject({coverage:{status:'available'},startAttributes:{passing:61},endAttributes:{passing:62}});
  expect(current.view==='chart'&&current.events.map(e=>e.eventRef)).toEqual(['p2']);
 });
 it('retired Last 24h ends at a real receipt, never at invented retirement time',()=>{
  const last=receipt(56,60,61);
  const s={...snapshot([last]),world:world(2,3,'active'),careerStatus:'retired' as const,retirementSeason:1};
  expect(projectPublicProgression(s,query('period=last_24h'),now)).toMatchObject({coverage:{status:'partial',end:{season:1,day:56,atUtc:new Date(last.committedAtMs).toISOString()}},endAttributes:{passing:61}});
  last.committedAtMs=now-86400001;
  expect(projectPublicProgression(s,query('period=last_24h'),now)).toMatchObject({coverage:{status:'unavailable',reason:'career_boundary_unknown'}});
 });
 it('distinguishes missing baseline, unknown retirement and verified opening baseline',()=>{
  const s=snapshot();
  expect(projectPublicProgression({...s,baseline:null},query(''),now)).toMatchObject({coverage:{status:'unavailable',reason:'baseline_unavailable'},events:[]});
  expect(projectPublicProgression({...s,careerStatus:'retired'},query(''),now)).toMatchObject({coverage:{status:'unavailable',reason:'career_boundary_unknown'}});
  const opening={...s,world:world(0,0,'unstarted')};
  expect(projectPublicProgression(opening,query(''),now)).toMatchObject({coverage:{status:'available'},startAttributes:{passing:60},endAttributes:{passing:60},events:[]});
  expect(projectPublicProgression(opening,query('view=overview'),now)).toMatchObject({coverage:{status:'empty',reason:'no_sporting_days'},deltas:{passing:null}});
 });
 it('fails closed while live destination is unpublished',()=>{
  const s={...snapshot(),pendingDestination:true,currentAttributes:null};
  expect(()=>projectPublicProgression(s,query(''),now)).toThrow('stale_world');
  expect(()=>projectPublicProgression(s,query('view=overview'),now)).toThrow('stale_world');
 });
 it('uses actual UTC receipt times and rejects unordered time evidence',()=>{
  const s=snapshot([receipt(1,60,61),receipt(2,61,61),receipt(3,61,62)]);
  expect(projectPublicProgression(s,query('period=last_24h'),now)).toMatchObject({coverage:{status:'available'},startAttributes:{passing:60},endAttributes:{passing:62}});
  s.publishedReceipts[1].committedAtMs=now-300000;
  expect(projectPublicProgression(s,query('period=last_24h'),now)).toMatchObject({coverage:{status:'unavailable',reason:'incomplete_history'}});
 });
});

it('D12 maximum positive history plus long verified zero receipts fits DEV response bound without truncation',()=>{
 // Synthetic projection stress only; the native read benchmark measures
 // the actual D1 query plan and row cost separately.
 const positive=1960,zeros=560,start=vector(1),end=vector(99);
 const receipts:SnapshotReceipt[]=Array.from({length:positive+zeros},(_,i)=>{
  const season=Math.floor(i/56)+1,day=i%56+1;
  const before=1+Math.floor(i/PUBLIC_PROGRESSION_ATTRIBUTES.length);
  return {internalId:'fixture-'+i,season,day,committedAtMs:now-3000000+i,verifiedDaily:true,
   changes:i>=positive?[]:[{attribute:PUBLIC_PROGRESSION_ATTRIBUTES[i%PUBLIC_PROGRESSION_ATTRIBUTES.length],before,after:before+1,delta:1,
    sources:['natural_development','group_training','individual_training','sporting_experience']}]};
 });
 const s:ProgressionSnapshot={...snapshot(),world:world(Math.ceil(receipts.length/56),((receipts.length-1)%56)+1,'active'),
  baseline:{season:0,day:0,observedAtMs:now-4000000,attributes:start},publishedReceipts:receipts,currentAttributes:end};
 const a=performance.now(),chart=projectPublicProgression(s,query('period=all_time'),now),elapsedMs=performance.now()-a;
 expect(chart.view).toBe('chart');
 if(chart.view!=='chart')throw Error('expected chart');
 expect(chart.coverage.status).toBe('available');
 expect(chart.events).toHaveLength(positive);
 expect(chart.endAttributes).toEqual(end);
 const bytes=new TextEncoder().encode(JSON.stringify(chart)).length;
 expect(bytes).toBeLessThan(512*1024);
 const overview=projectPublicProgression(s,query('view=overview'),now);
 expect(overview).toMatchObject({view:'overview',coverage:{status:'available'},deltas:{passing:0,vision:0}});
 console.log('D12-PUBLIC-PROJECTION-STRESS '+JSON.stringify({scope:'synthetic verified projector input, no D1',positive,zeros,bytes,elapsedMs}));
});
