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

/** Synthetic future worlds: exercise the actual HTTP worker and SQL joins,
 * not 50 simulated seasons and not a production authority/backfill. */
describe('#841 isolated future-season HTTP reads',()=>{
 it('queries bounded compact Club History through Season 50; no match replay or extra HTTP requests',async()=>{
  const {canonicalHash}=await import('../src/catalogue-snapshot.ts');
  const {serverCanonicalCatalogue}=await import('../src/approved-season-one.ts');
  const {readWorld}=await import('../src/world-repository.ts');
  const worker=(await import('../src/index.ts')).default;
  const gen=(await readWorld(db)).generation,h='a'.repeat(64),clubId='IT-1',revision=101;
  await db.prepare("UPDATE world_state SET season_number=50,day=56,phase='closed',revision=? WHERE id=1").bind(revision).run();
  const ids=serverCanonicalCatalogue().clubIds;
  // Only IT-1 is the verified synthetic response under test; other club
  // rows deliberately have placeholder hashes and must fail if requested.
  for(let season=1;season<=50;season++){
   const archiveHash=await canonicalHash({schemaVersion:1,season,generation:gen,calendarHash:h,
    resultsHash:h,knockoutHash:h,resultsCount:4082,daysCount:56,tiesCount:54});
   const data={season,memberships:[{season,competitionId:'IT-1',category:'domestic',position:1,points:3,cupStatus:null,nextMatch:null,
    leagueGoalsAgainst:0,stats:{played:1,won:1,drawn:0,lost:0,goalsFor:2,goalsAgainst:0,goalDifference:2,cleanSheets:1}}],
    matches:[{matchId:season,venue:'home',opponent:'IT-2',scored:2,conceded:0}],players:[]};
   const projectionHash=await canonicalHash({schemaVersion:1,generation:gen,season,clubId,archiveHash,data});
   await db.batch([
    db.prepare('INSERT INTO seasons VALUES(?,?,?,?,?,1)').bind(season,gen,h,h,'{}'),
    db.prepare('INSERT INTO season_calendars VALUES(?,?,?,?,?,1)').bind(season,'synthetic',h,'{}','generated'),
    db.prepare('INSERT INTO season_archives VALUES(?,?,?,?,?,?,4082,56,54,1)').bind(season,gen,h,h,h,archiveHash),
    db.prepare('INSERT INTO season_archive_summaries VALUES(?,?,?,?,?,1)').bind(season,gen,archiveHash,h,'{}'),
    db.prepare(`INSERT INTO season_admin_events(season_number,event_id,kind,scope,scheduled_day,event_order,status,completed_at,receipt_hash,created_at)
     VALUES(?,'season:close','close-season','world',56,1,'completed',1,?,1)`).bind(season,archiveHash),
    db.prepare(`INSERT INTO season_club_read_projections
     SELECT ?,?,value,?,?,CASE WHEN value=? THEN ? ELSE ? END,?,? FROM json_each(?)`)
     .bind(gen,season,archiveHash,h,clubId,projectionHash,h,JSON.stringify(data),revision,JSON.stringify(ids)),
    db.prepare('INSERT INTO season_club_read_seals VALUES(?,?,?,?,?)').bind(gen,season,archiveHash,h,revision)
   ]);
  }
  const queries:string[]=[];
  const observed={prepare(sql:string){queries.push(sql);return db.prepare(sql)},batch(){throw Error('GET attempted a write')}} as any;
  const direct=await readPublicClubHistoryLineupV1(observed,clubId);
  expect(direct.data.overviews[49].data).toMatchObject({season:50,memberships:[{stats:{played:1,goalsFor:2}}],matches:[{matchId:50}]});
  expect(direct.data.overviews.map(x=>x.selectedSeason)).toEqual(Array.from({length:50},(_,i)=>i+1));
  expect(queries.filter(x=>x.includes('LEFT JOIN season_club_read_projections'))).toHaveLength(7);
  expect(queries.some(x=>x.includes('match_lineup_result_receipts'))).toBe(false);
  expect(queries.length).toBe(9); // initial/final world + seven pages of eight seasons
  const http=await worker.fetch(new Request('https://example.invalid/api/clubs/IT-1/history'),{DB:db});
  expect(http.status).toBe(200);expect(await http.json()).toEqual(direct);
  expect((await worker.fetch(new Request('https://example.invalid/api/clubs/IT-2/history'),{DB:db})).status).toBe(503);
  expect(await readWorld(db)).toEqual(direct.world);
 },60000);
 it('uses the actual indexed SQL and anonymous player endpoints for S3/4/5/10/50, including pagination and invalid future filters',async()=>{
  const {canonicalHash}=await import('../src/catalogue-snapshot.ts');
  const {hashText}=await import('../src/auth.ts');
  const {matchIdForSlot}=await import('../src/domain/calendar/match-slot-identity.ts');
  const {readWorld}=await import('../src/world-repository.ts');
  const {activePlayerReadPrefixWrite}=await import('../src/active-player-read-prefix.ts');
  const worker=(await import('../src/index.ts')).default;
  const gen=(await readWorld(db)).generation,h='a'.repeat(64),draft=crypto.randomUUID();
  await db.prepare("INSERT INTO admin_accounts(id,email_normalized,password_verifier,created_at) VALUES('fixture-owner','future@example.invalid','fixture',1)").run();
  await db.prepare(`INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at)
   VALUES(?,?,0,'fixture-owner','{}','[]',12,'future-fixture','committed',1,3,2)`).bind(draft,gen).run();
  for(const season of [3,4,5,10,49,50]){
   const revision=season*100,playerId=season===50?49:season,home=season<5||season===49?'IT-1':'IT-3',away='IT-2';
   await db.batch([
    db.prepare('INSERT INTO seasons VALUES(?,?,?,?,?,1)').bind(season,gen,h,h,'{}'),
    db.prepare('INSERT INTO season_calendars VALUES(?,?,?,?,?,1)').bind(season,'synthetic',h,'{}','generated'),
    db.prepare("UPDATE world_state SET season_number=?,day=14,phase='active',revision=? WHERE id=1").bind(season,revision),
    ...(season===50?[]:[db.prepare('INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,?,?,?,1)')
     .bind(playerId,draft,gen,season,JSON.stringify({id:playerId,age:22,career_status:'active'}))]),
    db.prepare('INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at) VALUES(?,?,?,?,?,1)')
     .bind(season+100,draft,gen,season,JSON.stringify({id:season+100,age:22,career_status:'active'}))
   ]);
   const entries=new Map<number,unknown[]>();
   for(const day of [13,14]){
    const round=day-12,marker='N0'+round,slot='round:'+round+':match:1',mid=season*100+day;
    const fixtureId='season:'+season+':IT-1:'+marker+':'+home+':'+away;
    const slotId=await matchIdForSlot({generation:gen,season,competitionId:'IT-1',phaseId:'league',slotId:slot});
    const receipt={schemaVersion:1,authority:'official',algorithmVersion:'temporary-lineup-v1',rosterSourceDigest:h,sourceCandidateDigest:h,
     fixture:{matchId:mid,generation:gen,season,day,fixtureId,competitionId:'IT-1',homeClubId:home,awayClubId:away,sourceHash:h},
     result:{algorithmVersion:'temporary-lineup-v1',matchKey:fixtureId,homeClubId:home,awayClubId:away,
      homeGoals:1,awayGoals:0,winnerClubId:home,resolution:'regulation',extraTime:null,penalties:null,ratingVersion:'test-rating-v1',
      home:{kind:'real_xi',starters:[{playerId,role:'ST'}],appearances:[{playerId,started:true,role:'ST',minutes:90,goals:1,rating:7.2}]},
      away:{kind:'team_fallback',unattributedGoals:0,appearances:[]},events:[]}};
    const json=JSON.stringify(receipt),digest=await hashText(json);
    entries.set(day,[{matchId:mid,fixtureId,receiptHash:digest,homeClubId:home,awayClubId:away,homeGoals:1,awayGoals:0,winnerClubId:home,resolution:'regulation',extraTime:null,penalties:null}]);
    await db.batch([
     db.prepare(`INSERT INTO season_match_slots(match_id,generation,season_number,competition_id,phase_id,slot_id,source_fixture_id,marker,scheduled_day,round_number,home_club_id,away_club_id,source_kind,source_hash,published_at)
      VALUES(?,?,?,'IT-1','league',?,?,?,?,?,?,?,'calendar',?,1)`).bind(slotId,gen,season,slot,fixtureId,marker,day,round,home,away,h),
     db.prepare('INSERT INTO public_match_numbers(id,slot_match_id,generation,season_number) VALUES(?,?,?,?)').bind(mid,slotId,gen,season),
     db.prepare('INSERT INTO match_lineup_result_receipts VALUES(?,?,?,?,?,?,?,?,?,1)').bind(mid,slotId,gen,season,day,fixtureId,'temporary-lineup-v1',digest,json)
    ]);
   }
   const hashes:string[]=[];
   for(let day=1;day<=14;day++){
    const payload={schemaVersion:2,simulationVersion:'temporary-lineup-v1',season,generation:gen,day,calendarHash:h,results:entries.get(day)??[]};
    const hash=await canonicalHash(payload);hashes.push(hash);
    await db.prepare('INSERT INTO season_lineup_day_outcomes VALUES(?,?,?,?,?,?,?,1)').bind(season,gen,day,h,'temporary-lineup-v1',hash,JSON.stringify(payload)).run();
   }
   const world=await readWorld(db),operationId=crypto.randomUUID();
   await db.batch([
    db.prepare(`INSERT INTO admin_operations(id,generation,idempotency_key,request_hash,account_id,command,expected_revision,resulting_revision,outcome_json,created_at)
     VALUES(?,?,?,?,'fixture-owner','advance-season-v1',?,?,?,1)`).bind(operationId,gen,'future-fixture-'+season,h,revision-1,revision,JSON.stringify({operationId,world})),
    await activePlayerReadPrefixWrite(db,world,operationId,h,hashes,2)
   ]);
   const get=async(path:string)=>{const response=await worker.fetch(new Request('https://example.invalid'+path),{DB:db});expect(response.status).toBe(200);return await response.json() as any};
   const stats=await get('/api/players/'+playerId+'/stats');
   expect(stats.seasons).toHaveLength(season===50?2:1);
   expect(stats.seasons[0]).toMatchObject({season,status:'partial',data:{total:{appearances:2,minutes:180,goals:2},ratingSum:14.4,competitions:[{clubId:home,competitionId:'IT-1'}]}});
   const path='/api/players/'+playerId+'/matches?season='+season+'&limit=1';
   const page=await get(path);
   expect(page).toMatchObject({status:'available',total:2,items:[{season,day:14,clubId:home}]});
   expect(typeof page.nextCursor).toBe('string');
   const next=await get(path+'&cursor='+encodeURIComponent(page.nextCursor));
   expect(next).toMatchObject({total:2,nextCursor:null,items:[{season,day:13}]});
   expect((await get('/api/players/'+(season+100)+'/matches')).total).toBe(0);
   expect((await get('/api/players/'+(season+100)+'/stats')).seasons[0].data.total.appearances).toBe(0);
   expect((await worker.fetch(new Request('https://example.invalid/api/players/'+playerId+'/matches?season='+(season+1)),{DB:db})).status).toBe(422);
   expect(await readWorld(db)).toEqual(world);
   if(season===49){
    // Isolated synthetic closed source: exercise the SQL completeness trigger
    // with 4080 zero-appearance filler receipts, not an actual simulated year.
    // The two selected appearances have real digest/slot/day bindings.
    const emptyReceipt=JSON.stringify({authority:'official',algorithmVersion:'temporary-lineup-v1',fixture:{competitionId:'IT-1'},
     result:{home:{kind:'team_fallback',appearances:[]},away:{kind:'team_fallback',appearances:[]}}});
    for(let start=1;start<=4080;start+=256){
     const n=Math.min(4080,start+255);
     await db.batch([
      db.prepare(`WITH RECURSIVE seq(i) AS (SELECT ? UNION ALL SELECT i+1 FROM seq WHERE i<?)
       INSERT INTO public_match_numbers(id,slot_match_id,generation,season_number)
       SELECT 100000+i,printf('m1_%032x',100000+i),?,49 FROM seq`).bind(start,n,gen),
      db.prepare(`INSERT INTO match_lineup_result_receipts
       SELECT id,slot_match_id,generation,season_number,15,'synthetic:season:49:fixture:'||id,'temporary-lineup-v1',?,?,1
       FROM public_match_numbers WHERE id BETWEEN ? AND ?`).bind(h,emptyReceipt,100000+start,100000+n)
     ]);
    }
    const archiveHash=await canonicalHash({schemaVersion:1,season:49,generation:gen,calendarHash:h,
     resultsHash:h,knockoutHash:h,resultsCount:4082,daysCount:56,tiesCount:54});
    await db.batch([
     db.prepare("UPDATE world_state SET day=56,phase='closed',revision=revision+1 WHERE id=1"),
     db.prepare('INSERT INTO season_archives VALUES(?,?,?,?,?,?,4082,56,54,1)').bind(49,gen,h,h,h,archiveHash),
     db.prepare('INSERT INTO season_archive_summaries VALUES(?,?,?,?,?,1)').bind(49,gen,archiveHash,h,'{}'),
     db.prepare(`INSERT INTO season_admin_events(season_number,event_id,kind,scope,scheduled_day,event_order,status,completed_at,receipt_hash,created_at)
      VALUES(49,'season:close','close-season','world',56,1,'completed',1,?,1)`).bind(archiveHash),
     db.prepare('INSERT INTO season_player_read_seals VALUES(?,?,?,?,?)').bind(gen,49,archiveHash,h,revision+1)
    ]);
   }
   if(season===50){
    expect(stats.seasons[1]).toMatchObject({season:49,status:'available',data:{total:{appearances:2,goals:2},
     competitions:[{competitionId:'IT-1',clubId:'IT-1'}]}});
    const all=await get('/api/players/49/matches?limit=3');
    expect(all.total).toBe(4);
    expect(all.items.map((m:any)=>[m.season,m.clubId])).toEqual([[50,'IT-3'],[50,'IT-3'],[49,'IT-1']]);
    const last=await get('/api/players/49/matches?limit=3&cursor='+encodeURIComponent(all.nextCursor));
    expect(last).toMatchObject({total:4,nextCursor:null,items:[{season:49,clubId:'IT-1',day:13}]});
    await db.prepare('UPDATE world_state SET revision=revision+1 WHERE id=1').run();
    const stale=await worker.fetch(new Request('https://example.invalid/api/players/49/matches?limit=3&cursor='+encodeURIComponent(all.nextCursor)),{DB:db});
    expect(stale.status).toBe(409);
   }
  }
 },120000);
});
