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
 it('never draws across a missing day and suppresses partial Overview deltas',()=>{
  const s=snapshot([receipt(1,60,61),receipt(3,61,62)]);
  const result=projectPublicProgression(s,query('period=season'),now);
  expect(result).toMatchObject({coverage:{status:'partial',start:{season:1,day:3},end:{season:1,day:3}},startAttributes:{passing:61},endAttributes:{passing:62}});
  expect(result.view==='chart'&&result.events.map(e=>e.eventRef)).toEqual(['p2']);
  expect(projectPublicProgression(s,query('view=overview'),now)).toMatchObject({coverage:{status:'partial'},endAttributes:null,deltas:{passing:null}});
 });
 it('does not count isolated legacy receipts as complete daily coverage',()=>{
  const s=snapshot([receipt(1,60,61,false),receipt(2,61,61),receipt(3,61,62)]);
  expect(projectPublicProgression(s,query('period=season'),now)).toMatchObject({coverage:{status:'partial',start:{day:2}}});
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
