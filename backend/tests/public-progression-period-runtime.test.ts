import {describe,expect,it} from 'vitest';
import {parseWorldV1} from '../src/types.ts';
import {parsePublicProgressionQuery} from '../src/public-progression-contract.ts';
import {resolveProgressionInterval,sportingTick,sportingDayAt,lastPublishedSportingDay,inUtcProgressionInterval} from '../src/public-progression-period.ts';
const now=Date.parse('2026-12-03T14:32:18.000Z');
const world=(seasonNumber:number,day:number,phase:string)=>parseWorldV1({schemaVersion:1,generation:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',revision:7,seasonNumber,day,phase});
const query=(s:string)=>parsePublicProgressionQuery(new URLSearchParams(s));
const career={firstSeason:0,lastSeason:2,retired:false};
describe('D12 sporting and UTC requested boundaries',()=>{
 it('excludes transition from rolling sporting windows and crosses seasons',()=>{
  const preparing=world(2,0,'preparing');
  expect(lastPublishedSportingDay(preparing)).toEqual({season:1,day:56});
  const result=resolveProgressionInterval(query('period=last_7'),world(2,2,'active'),career,now);
  expect(result.firstDay).toEqual({season:1,day:52});
  expect(result.lastDay).toEqual({season:2,day:2});
  expect(sportingTick(result.lastDay!)-sportingTick(result.firstDay!)+1).toBe(7);
  expect(sportingDayAt(56)).toEqual({season:1,day:56});
  expect(sportingDayAt(57)).toEqual({season:2,day:1});
 });
 it('never counts days before opening',()=>{
  const w=world(0,0,'unstarted'),c={firstSeason:0,lastSeason:0,retired:false};
  expect(resolveProgressionInterval(query('view=overview'),w,c,now).firstDay).toBeNull();
  expect(resolveProgressionInterval(query(''),w,c,now).lastDay).toEqual({season:0,day:0});
  expect(resolveProgressionInterval(query('period=last_28'),world(1,2,'active'),{...c,lastSeason:1},now).firstDay).toEqual({season:1,day:1});
 });
 it('keeps retired default Season but anchors rolling periods to current world',()=>{
  const c={firstSeason:1,lastSeason:1,retired:true};
  const w=world(2,30,'active');
  expect(resolveProgressionInterval(query(''),w,c,now).lastDay).toEqual({season:1,day:56});
  expect(resolveProgressionInterval(query('view=overview'),w,c,now).firstDay).toEqual({season:2,day:3});
  expect(resolveProgressionInterval(query('period=all_time'),w,c,now).lastDay).toEqual({season:1,day:56});
 });
 it('uses a half-open real UTC 24-hour window',()=>{
  const i=resolveProgressionInterval(query('period=last_24h'),world(2,2,'active'),career,now);
  expect(i.fromUtc).toBe('2026-12-02T14:32:18.000Z');
  expect(i.toUtc).toBe('2026-12-03T14:32:18.000Z');
  expect(inUtcProgressionInterval(now-86400000,now)).toBe(false);
  expect(inUtcProgressionInterval(now-86400000+1,now)).toBe(true);
  expect(inUtcProgressionInterval(now,now)).toBe(true);
  expect(inUtcProgressionInterval(now+1,now)).toBe(false);
 });
 it('rejects future season and malformed career bounds',()=>{
  expect(()=>resolveProgressionInterval(query('season=3'),world(2,2,'active'),career,now)).toThrow('invalid_public_request');
  expect(()=>resolveProgressionInterval(query(''),world(2,2,'active'),{...career,lastSeason:3},now)).toThrow('player_progression_unavailable');
 });
});
