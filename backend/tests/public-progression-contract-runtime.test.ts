import { describe, expect, it } from 'vitest';
import { ATTRIBUTES } from '../src/players-generator-core.mjs';
import {
 MAX_PUBLIC_PROGRESSION_CHANGES,PUBLIC_PROGRESSION_ATTRIBUTES,
 parsePublicProgressionQuery,publicProgressionSources,replayVerifiedProgression,
 verifiedProgressionDeltas,verifiedProgressionVector,type ProgressionEvent
} from '../src/public-progression-contract.ts';

const vector=(v=60)=>Object.fromEntries(PUBLIC_PROGRESSION_ATTRIBUTES.map(a=>[a,v]));
const event=(ref='event-a',before=60,after=61):ProgressionEvent=>({
 eventRef:ref,season:2,day:24,committedAt:'2026-12-03T14:32:18.000Z',
 changes:[{attribute:'passing',before,after,delta:after-before,sources:['natural_development']}]
});
describe('D12 public progression contract (pure, no database authority)',()=>{
 it('has precisely the existing canonical attributes and approved lifetime bound',()=>{
  expect([...PUBLIC_PROGRESSION_ATTRIBUTES].sort()).toEqual([...ATTRIBUTES].sort());
  expect(MAX_PUBLIC_PROGRESSION_CHANGES).toBe(1960);
 });
 it('parses both representations and Season 0 without exposing attribute filters',()=>{
  expect(parsePublicProgressionQuery(new URLSearchParams())).toEqual({view:'chart',period:'season',season:null});
  expect(parsePublicProgressionQuery(new URLSearchParams('season=0'))).toEqual({view:'chart',period:'season',season:0});
  expect(parsePublicProgressionQuery(new URLSearchParams('view=overview'))).toEqual({view:'overview',period:'last_28',season:null});
  for(const period of ['all_time','last_7','last_28','last_24h']){
   expect(parsePublicProgressionQuery(new URLSearchParams('period='+period))).toEqual({view:'chart',period,season:null});
  }
 });
 it.each(['view=','view=summary','period=career','period=','view=overview&period=last_28','view=overview&season=1','period=all_time&season=1','season=01','season=-1','season=1.5','season=9007199254740992','season=','period=season&period=season','attribute=passing','cursor=abc','limit=20','source=natural_development'])('rejects invalid parameters %s',query=>{
  expect(()=>parsePublicProgressionQuery(new URLSearchParams(query))).toThrow('invalid_public_request');
 });
 it('rejects extra/private, missing and out-of-range vector fields',()=>{
  expect(verifiedProgressionVector(vector())).toEqual(vector());
  for(const bad of [{...vector(),xp:1},{...vector(),passing:0},{...vector(),passing:99.1},{...vector(),passing:100},{}]){
   expect(()=>verifiedProgressionVector(bad)).toThrow('player_progression_unavailable');
  }
 });
 it('decodes only actual supported sources',()=>{
  expect(publicProgressionSources(5)).toEqual(['natural_development','individual_training']);
  for(const mask of [0,16,-1,1.5])expect(()=>publicProgressionSources(mask)).toThrow('player_progression_unavailable');
 });
 it('replays distinct same-day/same-time events without fabricating intermediate values',()=>{
  const initial=vector();
  const end=replayVerifiedProgression(initial,[event('a',60,62),event('b',62,63)]);
  expect(end.passing).toBe(63);
  expect(initial.passing).toBe(60);
  expect(verifiedProgressionDeltas(initial,end)).toEqual({...vector(0),passing:3});
 });
 it('rejects duplicate events, invalid chain, duplicate attribute and invalid delta',()=>{
  const e=event();
  for(const chain of [[e,event('event-a',61,62)],[event('a',59,61)],
   [{...e,changes:[...e.changes,...e.changes]}],[{...e,changes:[{...e.changes[0],delta:2}]}],
   [{...e,committedAt:'not-a-date'}]]){
   expect(()=>replayVerifiedProgression(vector(),chain)).toThrow('player_progression_unavailable');
  }
  expect(()=>verifiedProgressionDeltas(vector(60),vector(59))).toThrow('player_progression_unavailable');
 });
});
