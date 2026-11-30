import {beforeAll,beforeEach,describe,it,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import {clearTestWorld} from './fixtures/test-world.ts';
import {readPublicSportingSeasonLineupV1,readPublicClubHistoryLineupV1,
 playerStatsCareerSeasons,clubRosterTotals,lineupTeamStatisticsV1} from '../src/public-sporting-read-lineup-v1.ts';

const bindings=env as any,db=bindings.DB;
beforeAll(async()=>applyD1Migrations(db,bindings.TEST_MIGRATIONS));
beforeEach(async()=>clearTestWorld(db));
describe('#613 V2 public read validation and frozen-player statistics',()=>{
 it('refuses unsupported public seasons before preparing the world',async()=>{
  const empty=await readPublicSportingSeasonLineupV1(db,'IT-1',1);
  expect(empty).toMatchObject({status:'empty',reason:'season-not-prepared',data:null});
  expect(()=>readPublicSportingSeasonLineupV1(db,'ZZ-1',1))
   .toThrowError(/not_found/);
  await expect(readPublicClubHistoryLineupV1(db,'IT-41'))
   .rejects.toMatchObject({status:404});
 },15000);
 it('derives real player stats only from verified frozen match appearances, never a player directory',()=>{
  const home='IT-1',away='IT-2',id='season:1:IT-1:N01:IT-1:IT-2';
  const f={id,homeClubId:home,awayClubId:away} as any;
  const result={homeGoals:2,awayGoals:1} as any;
  const frozen={fixtureId:id,matchId:99,receipt:{result:{
   home:{kind:'real_xi',starters:[{playerId:7,role:'ST'}],appearances:[{playerId:7,started:true,minutes:90,goals:2}]},
   away:{kind:'team_fallback',unattributedGoals:1,appearances:[]},events:[],extraTime:null
  }}} as any;
  const out=lineupTeamStatisticsV1([home,away],[f],
   new Map([[id,result]]),new Map([[id,frozen]]));
  const previous={...f,id:'previous-club',homeClubId:'IT-3',awayClubId:away};
  const future={...f,id:'future'};
  const fixtures=[f,previous,future];
  const scores=new Map([[id,result],[previous.id,result]]);
  const receipts=new Map([[id,frozen],[previous.id,{...frozen,fixtureId:previous.id}]]);
  expect(clubRosterTotals(home,fixtures,scores,receipts)).toMatchObject({complete:true,totals:[{playerId:7,appearances:1,starts:1,minutes:90,goals:2}]});
  expect(clubRosterTotals(away,fixtures,scores,receipts)).toEqual({complete:false,totals:[]});
  expect(out.matchesPlayed).toBe(1);
  expect(out.totalGoals).toBe(3);
  expect(out.players).toMatchObject([{playerId:7,clubId:home,appearances:1,starts:1,subAppearances:null,minutes:90,goals:2,cleanSheets:null,assists:null,yellowCards:null,redCards:null,averageRating:null,ratedAppearances:0}]);
  expect(out.teams.find(t=>t.clubId===home)).toMatchObject({won:1,goalsFor:2,goalsAgainst:1});
  expect(out.teams.find(t=>t.clubId===away)).toMatchObject({lost:1});
  expect(()=>lineupTeamStatisticsV1([home,away],[f],new Map([[id,result]]),new Map()))
   .toThrow();
 },15000);
 it('aggregates recorded domestic and international matches without including future fixtures',()=>{
  for(const [competition,home,away] of [
   ['IT-1','IT-1','IT-2'],['int-1','IT-1','ENG-1'],['int-2','IT-3','ENG-3']
  ]){
   const ids=[1,2,3].map(n=>`season:1:${competition}:N0${n}:${home}:${away}`);
   const fixtures=ids.map(id=>({id,homeClubId:home,awayClubId:away}) as any);
   const scores=new Map<string,any>([[ids[0],{homeGoals:2,awayGoals:1}],[ids[1],{homeGoals:0,awayGoals:1}]]);
   const frozen=new Map(ids.slice(0,2).map((id,i)=>{
    const score=scores.get(id) as any;
    return [id,{fixtureId:id,matchId:i+1,receipt:{result:{
     eventModelVersion:'lineup-events-v1',extraTime:null,
     homeGoals:score.homeGoals,awayGoals:score.awayGoals,
     home:{kind:'real_xi',starters:[{playerId:7,role:'ST'}],
      appearances:[{playerId:7,started:true,role:'ST',minutes:90,goals:i===0?1:0,
       assists:i===0?1:0,redCards:0,gkMinutes:0}]},
     away:{kind:'team_fallback',unattributedGoals:score.awayGoals,appearances:[]},
     events:i===0?[{type:'yellow',side:'home',playerId:7,minute:12}]:[]
    }}} as any] as const;
   }));
   const out=lineupTeamStatisticsV1([home,away],fixtures,scores,frozen);
   expect(out).toMatchObject({matchesPlayed:2,totalGoals:4,goalsPerMatch:2});
   expect(out.teams.find(t=>t.clubId===home)).toMatchObject({
    played:2,won:1,lost:1,goalsFor:2,goalsAgainst:2,cleanSheets:0
   });
   expect(out.players).toMatchObject([{
    clubId:home,playerId:7,appearances:2,starts:2,subAppearances:0,
    minutes:180,goals:1,assists:1,yellowCards:1,redCards:0,
    cleanSheets:null,averageRating:null
   }]);
   expect(out.players).toHaveLength(1);
  }
 },15000);

});

describe('#690 per-season yellow-card coverage',()=>{
 it('counts recorded v2 bookings but treats mixed v1 history as unavailable',()=>{
  const home='IT-1',away='IT-2';
  const one='season:1:IT-1:N01:IT-1:IT-2',
   two='season:1:IT-1:N02:IT-1:IT-2';
  const fixture=(id:string)=>({id,homeClubId:home,awayClubId:away}) as any;
  const score={homeGoals:0,awayGoals:0} as any;
  const person={playerId:7,started:true,role:'ST',minutes:67,goals:0,
   assists:0,redCards:1,gkMinutes:0,intervals:[]};
  const verified={fixtureId:one,matchId:91,receipt:{result:{
   eventModelVersion:'lineup-events-v1',extraTime:null,homeGoals:0,awayGoals:0,
   home:{kind:'real_xi',starters:[{playerId:7,role:'ST'}],appearances:[person]},
   away:{kind:'team_fallback',unattributedGoals:0,appearances:[]},
   events:[{type:'yellow',side:'home',playerId:7,minute:12},
    {type:'yellow',side:'home',playerId:7,minute:67,secondYellowSequence:true},
    {type:'red',side:'home',playerId:7,minute:67,reason:'second_yellow'}]
  }}} as any;
  const first=lineupTeamStatisticsV1([home,away],[fixture(one)],
   new Map([[one,score]]),new Map([[one,verified]]));
  expect(first.players).toMatchObject([{playerId:7,yellowCards:2,redCards:1,assists:0}]);
  const legacy={fixtureId:two,matchId:92,receipt:{result:{
   home:{kind:'real_xi',starters:[{playerId:7,role:'ST'}],
    appearances:[{playerId:7,started:true,minutes:90,goals:0}]},
   away:{kind:'team_fallback',unattributedGoals:0,appearances:[]},events:[],extraTime:null
  }}} as any;
  const mixed=lineupTeamStatisticsV1([home,away],[fixture(one),fixture(two)],
   new Map([[one,score],[two,score]]),new Map([[one,verified],[two,legacy]]));
  expect(mixed.players).toMatchObject([{playerId:7,appearances:2,
   yellowCards:null,redCards:null,assists:null}]);
 });
});

describe('Player Stats career season bounds',()=>{
 it('excludes pre-entry, post-retirement and future seasons while retaining zero-appearance career seasons',()=>{
  expect(playerStatsCareerSeasons(0,2)).toEqual([1,2]);
  expect(playerStatsCareerSeasons(2,2)).toEqual([2]);
  expect(playerStatsCareerSeasons(3,2)).toEqual([]);
  expect(playerStatsCareerSeasons(0,0)).toEqual([]);
  expect(playerStatsCareerSeasons(2,7,4)).toEqual([2,3,4]);
  expect(playerStatsCareerSeasons(2,3,5)).toEqual([2,3]);
 });
});

describe('#841 indexed long-career contracts (synthetic read rows, not a live season simulation)',()=>{
 const gen='11111111-1111-4111-8111-111111111111',hash='a'.repeat(64);
 const world={schemaVersion:1 as const,generation:gen,revision:250,seasonNumber:50,day:56,phase:'closed' as const};
 it('discovers actual contiguous season rows and refuses a missing archive rather than inventing zero stats',async()=>{
  const {readPlayerSeasonInventory}=await import('../src/closed-player-receipt-read.ts');
  const source=Array.from({length:50},(_,i)=>({season_number:i+1,generation:gen,calendar_hash:null,verified_revision:null}));
  const fake=(rows:any[])=>({prepare:()=>({bind:()=>({all:async()=>({results:rows})})})}) as any;
  const inventory=await readPlayerSeasonInventory(fake(source),world,{first:1,last:50});
  expect(inventory.map(s=>s.season)).toEqual(source.map(s=>s.season_number));
  expect(inventory.filter(s=>s.sealed)).toEqual([]);
  await expect(readPlayerSeasonInventory(fake(source.filter(s=>s.season_number!==10)),world,{first:1,last:50})).rejects.toMatchObject({code:'sporting_data_unavailable'});
  expect(await readPlayerSeasonInventory(fake([]),{...world,seasonNumber:0,day:0,phase:'unstarted'}, {first:1,last:0})).toEqual([]);
 });
 it('projects only digest-matching indexed appearances in S1/2/3/4/5/10/50 and preserves historic clubs',async()=>{
  const {readSealedPlayerReceiptPage,matchBoundary,encodePlayerMatchCursor,parsePlayerMatchCursor}=await import('../src/closed-player-receipt-read.ts');
  const {hashText}=await import('../src/auth.ts');
  const {matchIdForSlot}=await import('../src/domain/calendar/match-slot-identity.ts');
  const filter={first:1,last:50,season:'all' as const,competition:'all'};
  for(const season of [1,2,3,4,5,10,50]){
   const home=season<5?'IT-1':'IT-3',away='IT-2',mid=season*100,slot='round:1:match:1';
   const fixtureId='season:'+season+':IT-1:N01:'+home+':'+away;
   const slotId=await matchIdForSlot({generation:gen,season,competitionId:'IT-1',phaseId:'league',slotId:slot});
   const receipt={schemaVersion:1,authority:'official',algorithmVersion:'temporary-lineup-v1',rosterSourceDigest:hash,sourceCandidateDigest:hash,
    fixture:{matchId:mid,generation:gen,season,day:13,fixtureId,competitionId:'IT-1',homeClubId:home,awayClubId:away,sourceHash:hash},
    result:{algorithmVersion:'temporary-lineup-v1',matchKey:fixtureId,homeClubId:home,awayClubId:away,
     homeGoals:1,awayGoals:0,winnerClubId:home,resolution:'regulation',extraTime:null,penalties:null,ratingVersion:'test-rating-v1',
     home:{kind:'real_xi',starters:[{playerId:7,role:'ST'}],appearances:[{playerId:7,started:true,role:'ST',minutes:90,goals:1,rating:7.2}]},
     away:{kind:'team_fallback',unattributedGoals:0,appearances:[]},events:[]}};
   const json=JSON.stringify(receipt),digest=await hashText(json);
   const entry={matchId:mid,fixtureId,receiptHash:digest,homeClubId:home,awayClubId:away,homeGoals:1,awayGoals:0,winnerClubId:home,resolution:'regulation',extraTime:null,penalties:null};
   const row={season_number:season,day:13,public_match_id:mid,competition_id:'IT-1',generation:gen,
    receipt_hash:digest,receipt_json:json,fixture_id:fixtureId,slot_match_id:slotId,covered_hash:digest,covered_generation:gen,covered_season:season,
    day_calendar_hash:hash,day_generation:gen,day_entry:JSON.stringify(entry),calendar_hash:hash,
    published_id:mid,published_generation:gen,published_season:season,published_slot_id:slotId,
    league_id:slotId,league_generation:gen,league_season:season,league_competition:'IT-1',league_fixture:fixtureId,league_slot:slot,
    league_marker:'N01',league_day:13,league_round:1,league_home:home,league_away:away,league_source:hash,knockout_id:null};
   const fake=(value:any)=>({prepare:(sql:string)=>{
    expect(sql).toContain('WITH selected AS');expect(sql).toContain('LIMIT ?');
    return {bind:(...args:any[])=>{expect(args.at(-1)).toBe(20);return {all:async()=>({results:[value]})}}};
   }}) as any;
   const result=await readSealedPlayerReceiptPage(fake(row),world,7,filter,null,20);
   expect(result[0].item).toMatchObject({matchId:String(mid),season,clubId:home,opponentId:away,performance:{minutes:90,goals:1,rating:7.2}});
   expect(matchBoundary(result[0].item)).toEqual({season,day:13,id:mid});
   const cursor=encodePlayerMatchCursor(result[0].item,world,filter);
   expect(parsePlayerMatchCursor(cursor,world,filter)).toBe(mid);
   expect(()=>parsePlayerMatchCursor(cursor,{...world,revision:251},filter)).toThrow(/stale_world/);
   expect(()=>parsePlayerMatchCursor(cursor,world,{...filter,season})).toThrow(/invalid_public_request/);
   for(const forged of [{...row,receipt_json:json+' '},{...row,covered_hash:hash},{...row,day_entry:null},{...row,published_generation:'obsolete'}])
    await expect(readSealedPlayerReceiptPage(fake(forged),world,7,filter,null,20)).rejects.toMatchObject({code:'sporting_data_unavailable'});
  }
 });
 it('rejects forged archive proof objects and stale/future viewed seasons',async()=>{
  const {requireVerifiedLineupArchiveProof}=await import('../src/lineup-season-archive-proof.ts');
  const {assertViewedSeason}=await import('../src/qualified-season-authority.ts');
  expect(()=>requireVerifiedLineupArchiveProof({} as any)).toThrow();
  for(const season of [1,2,3,4,5,10,50])expect(()=>assertViewedSeason(world,{...world,seasonNumber:season})).not.toThrow();
  expect(()=>assertViewedSeason(world,{...world,seasonNumber:51})).toThrow(/stale_world/);
  expect(()=>assertViewedSeason(world,{...world,seasonNumber:2,phase:'active',day:13})).toThrow(/stale_world/);
 });
});

describe('#841 retirement uncertainty and future-season scope',()=>{
 it('retains actual appearances and explicitly marks uncertain later zero seasons, without guessing retirement',async()=>{
  const {flagUncertainRetirementSeasons}=await import('../src/public-sporting-read-lineup-v1.ts');
  const row=(season:number,appearances:number)=>({season,status:'available',reason:null,provenance:{kind:'authoritative'},data:{total:{appearances}}});
  const rows=[row(50,0),row(10,0),row(5,2),row(4,0),row(3,3)];
  const output=flagUncertainRetirementSeasons(rows,true);
  expect(output.slice(0,2).map(r=>[r.status,r.reason,r.data])).toEqual([
   ['unavailable','career-boundary-unknown',null],['unavailable','career-boundary-unknown',null]]);
  expect(output.slice(2)).toEqual(rows.slice(2));
  expect(flagUncertainRetirementSeasons(rows,false)).toEqual(rows);
 });
 it('unprepared future seasons do not expose entrants, fixtures, or results',async()=>{
  for(const season of [3,4,5,10,50]){
   expect(await readPublicSportingSeasonLineupV1(db,'IT-1',season)).toMatchObject({status:'empty',reason:'season-not-prepared',data:null});
  }
 });
});
