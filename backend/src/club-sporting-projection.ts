/** Shared live and closed club projections; only verified replay inputs. */
import {ApiError} from './errors.ts';
import type {Database} from './database.ts';
import type {Fixture} from './initial-schedule.ts';
import type {KnockoutTie} from './knockout-progression.ts';
import type {LineupSportingScoreV1} from './lineup-sporting-day-plan.ts';
import type {FrozenLineupMatchV1,LineupSeasonReplayV1} from './lineup-season-replay.ts';
import type {loadSeasonSportingEvidence} from './season-sporting-evidence.ts';
import type {SnapshotBinding} from './catalogue-snapshot.ts';
import type {LineupMatchResultV1} from './temporary-lineup-v1.mjs';
import {frozenMatchPlayerStatistics} from './match-player-statistics.mjs';
import {rankLeagueTable} from './league-standings.ts';
function invalid():never{throw new ApiError(503,'sporting_data_unavailable')}
export function lineupTeamStatisticsV1(
 clubs:readonly string[],fixtures:readonly Fixture[],
 results:ReadonlyMap<string,LineupSportingScoreV1>,
 frozenMatches:ReadonlyMap<string,FrozenLineupMatchV1>
){
 const teams=new Map(clubs.map(clubId=>[clubId,{clubId,played:0,won:0,drawn:0,lost:0,goalsFor:0,goalsAgainst:0,cleanSheets:0}]));
 let matchesPlayed=0,totalGoals=0;
 const players=new Map<string,{playerId:number;clubId:string;displayName:string|null;nationality:string|null;appearances:number;starts:number;subAppearances:number;minutes:number;goals:number;assists:number|null;yellowCards:number|null;redCards:number|null;cleanSheets:number|null;ratedAppearances:number;ratingSum:number;mvpAwards:number;mvpCoveredAppearances:number;
  assistCoverage:boolean;yellowCoverage:boolean;redCoverage:boolean;subCoverage:boolean}>();
 for(const fixture of fixtures){
  const score=results.get(fixture.id);if(!score)continue;
  const frozen=frozenMatches.get(fixture.id);
  if(!frozen||frozen.fixtureId!==fixture.id||!Number.isSafeInteger(frozen.matchId))
   invalid();
  const complete=frozen.receipt.result as unknown as LineupMatchResultV1;
  const recorded=frozenMatchPlayerStatistics(complete);
  for(const [kind,club] of [['home',fixture.homeClubId],['away',fixture.awayClubId]] as const){
   const side=complete[kind],details=new Map(recorded[kind].players.map(p=>[p.playerId,p]));
   if(!side||!Array.isArray(side.appearances))invalid();
   for(const appearance of side.appearances){
    if(!Number.isSafeInteger(appearance.playerId)||appearance.playerId<1||
      typeof appearance.started!=='boolean'||!Number.isSafeInteger(appearance.minutes)||
      appearance.minutes<1||appearance.minutes>120||
      !Number.isSafeInteger(appearance.goals)||appearance.goals<0)invalid();
    const key=club+':'+appearance.playerId;
    const previous=players.get(key)??{
     playerId:appearance.playerId,clubId:club,displayName:null,nationality:null,appearances:0,starts:0,subAppearances:0,minutes:0,goals:0,assists:0,yellowCards:0,redCards:0,cleanSheets:null,ratedAppearances:0,ratingSum:0,mvpAwards:0,mvpCoveredAppearances:0,
     assistCoverage:true,yellowCoverage:true,redCoverage:true,subCoverage:true
    };
    previous.appearances++;if(appearance.started)previous.starts++;
    previous.minutes+=appearance.minutes;
    const detail=details.get(appearance.playerId);if(!detail)invalid();
    previous.displayName=detail.name??previous.displayName;
    previous.nationality=detail.nationality??previous.nationality;
    if(detail.cleanSheets!==null)previous.cleanSheets=(previous.cleanSheets??0)+detail.cleanSheets;
    if(detail.rating!==null){previous.ratedAppearances++;previous.ratingSum+=detail.rating;}
     if(recorded.mvp.status!=='unavailable'){
      previous.mvpCoveredAppearances++;
      if(recorded.mvp.status==='awarded'&&recorded.mvp.playerId===appearance.playerId){
       if(recorded.mvp.clubId!==club)invalid();
       previous.mvpAwards++;
      }
     }
    previous.assistCoverage&&=detail.assists!==null;
    previous.yellowCoverage&&=detail.yellowCards!==null;
    previous.redCoverage&&=detail.redCards!==null;
    previous.subCoverage&&=detail.subAppearances!==null;
    previous.assists=(previous.assists??0)+(detail.assists??0);
    previous.yellowCards=(previous.yellowCards??0)+(detail.yellowCards??0);
    previous.redCards=(previous.redCards??0)+(detail.redCards??0);
    previous.subAppearances=(previous.subAppearances??0)+(detail.subAppearances??0);
    previous.goals+=appearance.goals;players.set(key,previous);
   }
  }
  const home=teams.get(fixture.homeClubId),away=teams.get(fixture.awayClubId);if(!home||!away)invalid();
  matchesPlayed++;totalGoals+=score.homeGoals+score.awayGoals;
  home.played++;away.played++;home.goalsFor+=score.homeGoals;home.goalsAgainst+=score.awayGoals;
  away.goalsFor+=score.awayGoals;away.goalsAgainst+=score.homeGoals;
  if(score.awayGoals===0)home.cleanSheets++;if(score.homeGoals===0)away.cleanSheets++;
  // Team W/D/L describes the match score including extra time; shootouts are
  // separate tie-resolution data and do not inflate goals or change a drawn score.
  if(score.homeGoals>score.awayGoals){home.won++;away.lost++}
  else if(score.homeGoals<score.awayGoals){away.won++;home.lost++}
  else{home.drawn++;away.drawn++}
 }
 return {matchesPlayed,totalGoals,goalsPerMatch:matchesPlayed?totalGoals/matchesPlayed:0,
  teams:[...teams.values()].map(t=>({...t,goalDifference:t.goalsFor-t.goalsAgainst})),
  players:[...players.values()].map(({ratingSum,assistCoverage,yellowCoverage,redCoverage,subCoverage,...p})=>({
   ...p,mvpAwards:p.mvpAwards>0||p.mvpCoveredAppearances===p.appearances?p.mvpAwards:null,
    assists:assistCoverage?p.assists:null,
   yellowCards:yellowCoverage?p.yellowCards:null,redCards:redCoverage?p.redCards:null,
   subAppearances:subCoverage?p.subAppearances:null,
   averageRating:p.ratedAppearances?Math.round(ratingSum/p.ratedAppearances*100)/100:null
  })).sort((a,b)=>a.clubId.localeCompare(b.clubId,'en')||a.playerId-b.playerId),
  playerStatus:'available' as const};
}
/** Names are read-only identity enrichment; all sporting totals and club IDs
 * remain frozen receipt evidence. A single bound ID list avoids per-player GETs
 * and current-affiliation joins, including when viewing an archived season. */
export async function competitionPlayerIdentities(db:Database,players:ReturnType<typeof lineupTeamStatisticsV1>['players']){
 const ids=[...new Set(players.filter(p=>p.displayName===null||p.nationality===null).map(p=>p.playerId))];
 if(!ids.length)return players;
 const rows=(await db.prepare(`SELECT id,
  COALESCE(NULLIF(TRIM(json_extract(payload_json,'$.display_name')),''),
   TRIM(json_extract(payload_json,'$.first_name')||' '||json_extract(payload_json,'$.last_name'))) AS display_name,
  json_extract(payload_json,'$.nationality') AS nationality
  FROM generated_players WHERE id IN (SELECT value FROM json_each(?))`)
  .bind(JSON.stringify(ids)).all<{id:number;display_name:string|null;nationality:string|null}>()).results;
 const names=new Map(rows.map(row=>[row.id,{
  name:typeof row.display_name==='string'&&row.display_name.trim()?row.display_name.trim():null,
  nationality:typeof row.nationality==='string'&&/^[A-Z]{3}$/.test(row.nationality)?row.nationality:null}]));
 return players.map(player=>({...player,displayName:player.displayName??names.get(player.playerId)?.name??null,
  nationality:player.nationality??names.get(player.playerId)?.nationality??null}));
}
export function deriveInternationalClubStatus(
 clubKey:string,rank:number,leagueComplete:boolean,
 plans:readonly KnockoutTie[],results:ReadonlyMap<string,LineupSportingScoreV1>
):'groupStage'|'playoffs'|'quarterfinals'|'semifinals'|'final'|'winner'|'runnerUp'|null{
 if(!leagueComplete)return null;
 if(!Number.isSafeInteger(rank)||rank<1||rank>24)invalid();
 if(rank>12)return 'groupStage';
 const phases=['playoffs','quarterfinals','semifinals','final'] as const;
 let stage:typeof phases[number]=rank<=4?'quarterfinals':'playoffs';
 for(;;){
  const tie=plans.find(p=>p.phaseId===stage&&p.fixtures.some(f=>
   [f.fixture.homeClubId,f.fixture.awayClubId].includes(clubKey)));
  if(!tie)return stage;
  const decisive=tie.fixtures[tie.fixtures.length-1]?.fixture;
  if(!decisive)invalid();
  const result=results.get(decisive.id);
  if(!result)return stage;
  if(!result.winnerClubId||![decisive.homeClubId,decisive.awayClubId].includes(result.winnerClubId))invalid();
  if(result.winnerClubId!==clubKey)return stage==='final'?'runnerUp':stage;
  if(stage==='final')return 'winner';
  stage=phases[phases.indexOf(stage)+1];
 }
}
export function clubRosterTotals(clubKey:string,fixtures:readonly Fixture[],
 results:ReadonlyMap<string,LineupSportingScoreV1>,frozenMatches:ReadonlyMap<string,FrozenLineupMatchV1>){
 const played=fixtures.filter(f=>results.has(f.id)&&(f.homeClubId===clubKey||f.awayClubId===clubKey));
 const complete=played.every(f=>{
  const result=frozenMatches.get(f.id)?.receipt.result as unknown as LineupMatchResultV1|undefined;
  return result?.[f.homeClubId===clubKey?'home':'away']?.kind==='real_xi';
 });
 const clubs=[...new Set(played.flatMap(f=>[f.homeClubId,f.awayClubId]))];
 const totals=complete?lineupTeamStatisticsV1(clubs,played,results,frozenMatches).players.filter(p=>p.clubId===clubKey):[];
 return {complete,totals};
}

type Evidence=Awaited<ReturnType<typeof loadSeasonSportingEvidence>>;
async function competitionProjection(binding:SnapshotBinding,evidence:Evidence,replay:LineupSeasonReplayV1,day:number){
 const results=replay.progression.results;
 const leagueFixtures=evidence.schedule.fixtures.filter(f=>f.competitionId===binding.competitionId);
 const plans=[...replay.progression.ties.values()].filter(p=>p.competitionId===binding.competitionId);
 const table=await rankLeagueTable(binding.competitionId,binding.clubIds,leagueFixtures,results,evidence.schedule.seed,{throughDay:day});
 const fixtures=[...leagueFixtures,...plans.flatMap(p=>p.fixtures.map(x=>x.fixture))];
 const teams=lineupTeamStatisticsV1(binding.clubIds,fixtures,results,replay.frozenMatches).teams;
 return {leagueFixtures,plans,table,fixtures,teams};
}
export function clubProjectionCache(){
 return new Map<string,ReturnType<typeof competitionProjection>>();
}
export async function projectClubOverviewData(clubKey:string,evidence:Evidence,replay:LineupSeasonReplayV1,day:number,
 includeClubRecords:boolean,cache=clubProjectionCache()){
 const season=evidence.schedule.season,results=replay.progression.results;
 const affiliations=evidence.snapshot.bindings.filter(b=>b.clubIds.includes(clubKey));
 const domestic=affiliations.filter(b=>!b.competitionId.startsWith('int-'));
 if((affiliations.length>0&&domestic.length!==1)||affiliations.length>2||
  new Set(affiliations.map(b=>b.competitionId)).size!==affiliations.length)return invalid();
 const memberships=await Promise.all(affiliations.map(async binding=>{
  const id=binding.competitionId,isInternational=id.startsWith('int-');
  let pending=cache.get(id);if(!pending){pending=competitionProjection(binding,evidence,replay,day);cache.set(id,pending)}
  const {leagueFixtures,plans,table,fixtures,teams}=await pending;
  const row=table.find(r=>r.clubId===clubKey),team=teams.find(t=>t.clubId===clubKey);
  if(!row||!team||team.played<row.played)return invalid();
  const future=fixtures.filter(f=>f.day>day&&!results.has(f.id)&&(f.homeClubId===clubKey||f.awayClubId===clubKey))
   .sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id,'en'))[0]??null;
  const phase=future?plans.flatMap(p=>p.fixtures.map(x=>({id:x.fixture.id,phaseId:p.phaseId}))).find(x=>x.id===future.id)?.phaseId??'league':null;
  const {clubId,...stats}=team;
  return {competitionId:id,category:isInternational?'international' as const:'domestic' as const,season,
   position:row.played?row.rank:null,points:row.points,
   cupStatus:isInternational?deriveInternationalClubStatus(clubKey,row.rank,leagueFixtures.every(f=>results.has(f.id)),plans,results):null,
   nextMatch:future?{day:future.day,round:future.round,phaseId:phase,homeId:future.homeClubId,awayId:future.awayClubId}:null,
   ...(includeClubRecords&&!isInternational?{leagueGoalsAgainst:row.goalsAgainst}:{}),stats};
 }));
 if(!includeClubRecords)return {season,memberships};
 const allPlans=[...replay.progression.ties.values()];
 const clubFixtures=[...evidence.schedule.fixtures,...allPlans.flatMap(p=>p.fixtures.map(x=>x.fixture))]
  .filter(f=>(f.homeClubId===clubKey||f.awayClubId===clubKey)&&results.has(f.id))
  .sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id,'en'));
 const neutral=new Set(allPlans.flatMap(plan=>plan.fixtures.filter(x=>x.neutral).map(x=>x.fixture.id)));
 const matches=clubFixtures.map(f=>{
  const score=results.get(f.id)!,home=f.homeClubId===clubKey,match=replay.frozenMatches.get(f.id);
  if(!match)return invalid();
  return {matchId:match.matchId,venue:neutral.has(f.id)?'neutral':home?'home':'away',opponent:home?f.awayClubId:f.homeClubId,
   scored:home?score.homeGoals:score.awayGoals,conceded:home?score.awayGoals:score.homeGoals};
 });
 const roster=clubRosterTotals(clubKey,clubFixtures,results,replay.frozenMatches);
 const players=roster.complete?roster.totals.map(p=>({id:p.playerId,name:p.displayName,appearances:p.appearances,goals:p.goals,
  assists:p.assists,clean:p.cleanSheets,mvpAwards:p.mvpAwards,mvpCoveredAppearances:p.mvpCoveredAppearances})):null;
 return {season,memberships,matches,players};
}
export type ClubOverviewData=Awaited<ReturnType<typeof projectClubOverviewData>>;
/** Only immutable identity labels may be enriched; never modify frozen totals. */
export async function enrichClubOverviewNames(db:Database,data:ClubOverviewData){
 if(!data.players?.some(p=>p.name===null))return data;
 const ids=[...new Set(data.players.filter(p=>p.name===null).map(p=>p.id))];
 const rows=(await db.prepare(`SELECT id,COALESCE(NULLIF(TRIM(json_extract(payload_json,'$.display_name')),''),
  TRIM(json_extract(payload_json,'$.first_name')||' '||json_extract(payload_json,'$.last_name'))) AS display_name
  FROM generated_players WHERE id IN (SELECT value FROM json_each(?))`)
  .bind(JSON.stringify(ids)).all<{id:number;display_name:string|null}>()).results;
 const names=new Map(rows.map(row=>[row.id,typeof row.display_name==='string'&&row.display_name.trim()?row.display_name.trim():null]));
 return {...data,players:data.players.map(p=>({...p,name:p.name??names.get(p.id)??null}))};
}
