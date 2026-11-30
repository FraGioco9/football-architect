/** #841: bounded reads of players' immutable receipts from independently
 * replay-attested closed seasons. The lookup is not a statistics ledger.
 * Legacy/current seasons without a complete seal use the original replay.
 */
import type {Database} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {hashText} from './auth.ts';
import {readActivePlayerReadPrefix} from './active-player-read-prefix.ts';
import {canonicalHash} from './catalogue-snapshot.ts';
import {matchIdForSlot} from './domain/calendar/match-slot-identity.ts';
import {collectFrozenPlayerMatches,type VerifiedPlayerMatch,type VerifiedMatchMeta} from './player-match-history.mjs';
const invalid=():never=>{throw new ApiError(503,'sporting_data_unavailable')};
const hex=/^[a-f0-9]{64}$/;
const club=/^(?:IT|ENG|ES|DE|FR|PT|NL|BR)-(?:[1-9]|[1-3][0-9]|40)$/;
const competition=/^(?:(?:IT|ENG|ES|DE|FR|PT|NL|BR)-[12]|int-[12])$/;
export type CareerBounds={first:number;last:number};
export interface PlayerSeasonInventory{season:number;sealed:boolean;indexed:boolean;calendarHash:string|null}
interface InventoryRow {
 season_number:number;generation:string;calendar_hash:string|null;
 seal_archive_hash:string|null;seal_summary_hash:string|null;verified_revision:number|null;
 archive_hash:string|null;archive_generation:string|null;archive_calendar_hash:string|null;
 results_hash:string|null;knockout_hash:string|null;results_count:number|null;days_count:number|null;ties_count:number|null;
 summary_hash:string|null;summary_generation:string|null;summary_archive_hash:string|null;
 close_status:string|null;close_hash:string|null;
}
export async function readPlayerSeasonInventory(db:Database,world:WorldV1,bounds:CareerBounds):Promise<PlayerSeasonInventory[]>{
 const rows:PlayerSeasonInventory[]=[];
 if(bounds.last<bounds.first)return rows;
 let after=bounds.first-1;
 for(;;){
  const page=(await db.prepare(`SELECT t.season_number,t.generation,cal.calendar_hash,
   s.archive_hash AS seal_archive_hash,s.summary_hash AS seal_summary_hash,s.verified_revision,
   a.archive_hash,a.generation AS archive_generation,a.calendar_hash AS archive_calendar_hash,
   a.results_hash,a.knockout_hash,a.results_count,a.days_count,a.ties_count,
   u.summary_hash,u.generation AS summary_generation,u.archive_hash AS summary_archive_hash,
   e.status AS close_status,e.receipt_hash AS close_hash
   FROM seasons t LEFT JOIN season_calendars cal ON cal.season_number=t.season_number
   LEFT JOIN season_player_read_seals s ON s.generation=t.generation AND s.season_number=t.season_number
   LEFT JOIN season_archives a ON a.season_number=t.season_number
   LEFT JOIN season_archive_summaries u ON u.season_number=t.season_number
   LEFT JOIN season_admin_events e ON e.season_number=t.season_number AND e.event_id='season:close' AND e.kind='close-season'
   WHERE t.generation=? AND t.season_number>? AND t.season_number<=? ORDER BY t.season_number LIMIT 100`)
   .bind(world.generation,after,bounds.last).all<InventoryRow>()).results;
  for(const row of page){
   // A missing career season is incomplete evidence, not a zero season.
   if(row.generation!==world.generation||row.season_number!==after+1)return invalid();
   const sealed=row.verified_revision!==null;
   if(sealed){
    if(row.season_number===world.seasonNumber&&world.phase!=='closed'||
     !Number.isSafeInteger(row.verified_revision)||row.verified_revision!<0||row.verified_revision!>world.revision||
     row.archive_generation!==world.generation||row.summary_generation!==world.generation||
     row.archive_hash!==row.seal_archive_hash||row.summary_hash!==row.seal_summary_hash||
     row.summary_archive_hash!==row.archive_hash||row.close_status!=='completed'||row.close_hash!==row.archive_hash||
     row.calendar_hash!==row.archive_calendar_hash||row.results_count!==4082||row.days_count!==56||row.ties_count!==54||
     ![row.calendar_hash,row.results_hash,row.knockout_hash,row.archive_hash,row.summary_hash].every(x=>typeof x==='string'&&hex.test(x))||
     await canonicalHash({schemaVersion:1,season:row.season_number,generation:world.generation,calendarHash:row.calendar_hash,
      resultsHash:row.results_hash,knockoutHash:row.knockout_hash,resultsCount:4082,daysCount:56,tiesCount:54})!==row.archive_hash)
      return invalid();
   }
   const indexed=sealed||(row.season_number===world.seasonNumber&&await readActivePlayerReadPrefix(db,world,row.calendar_hash));
   rows.push({season:row.season_number,sealed,indexed,calendarHash:row.calendar_hash});
   after=row.season_number;
  }
  if(page.length<100)break;
 }
 if(after!==bounds.last)return invalid();
 return rows;
}
export type MatchBoundary={season:number;day:number;id:number};
export type PlayerReadFilter=CareerBounds&{season:'all'|number;competition:string};
interface IndexedReceiptRow{
 season_number:number;day:number;public_match_id:number;competition_id:string;
 generation:string;receipt_hash:string;receipt_json:string;fixture_id:string;slot_match_id:string;
 covered_hash:string|null;covered_generation:string|null;covered_season:number|null;
 day_calendar_hash:string|null;day_generation:string|null;day_entry:string|null;
 calendar_hash:string|null;
 published_id:number|null;published_generation:string|null;published_season:number|null;published_slot_id:string|null;
 league_id:string|null;league_generation:string|null;league_season:number|null;league_competition:string|null;
 league_fixture:string|null;league_slot:string|null;league_marker:string|null;league_day:number|null;league_round:number|null;
 league_home:string|null;league_away:string|null;league_source:string|null;
 knockout_id:string|null;knockout_generation:string|null;knockout_season:number|null;knockout_competition:string|null;
 knockout_phase:string|null;knockout_tie:string|null;knockout_leg:number|null;knockout_slot:string|null;
 knockout_marker:string|null;knockout_day:number|null;knockout_round:number|null;knockout_policy:string|null;knockout_source:string|null;
}
function predicates(world:WorldV1,playerId:number,f:PlayerReadFilter,after:MatchBoundary|null){
 const where=['l.generation=?','l.player_id=?','l.season_number>=?','l.season_number<=?'];
 const args:(string|number)[]=[world.generation,playerId,f.first,f.last];
 if(f.season!=='all'){where.push('l.season_number=?');args.push(f.season)}
 if(f.competition!=='all'){where.push('l.competition_id=?');args.push(f.competition)}
 if(after){where.push('(l.season_number,l.day,l.public_match_id)<(?,?,?)');args.push(after.season,after.day,after.id)}
 return {where:where.join(' AND '),args};
}
// A current prefix is eligible only for the exact published world day;
// closed seasons require a closed seal. Both are verified by the inventory
// before invoking these private readers, and by the final world CAS fence.
const sealJoin=` JOIN (
 SELECT generation,season_number,56 AS through_day FROM season_player_read_seals
 UNION ALL
 SELECT p.generation,p.season_number,p.through_day FROM season_player_read_prefixes p
 JOIN world_state w ON w.id=1 AND w.phase='active' AND w.generation=p.generation
  AND w.season_number=p.season_number AND w.day=p.through_day
 ) s ON s.generation=l.generation AND s.season_number=l.season_number AND l.day<=s.through_day `;
export async function readSealedPlayerCounts(db:Database,world:WorldV1,playerId:number,bounds:CareerBounds){
 const {where,args}=predicates(world,playerId,{...bounds,season:'all',competition:'all'},null);
 const counts:{season:number;competitionId:string;n:number}[]=[];
 let lastSeason=bounds.first-1,lastCompetition='';
 for(;;){
  const page=(await db.prepare(`SELECT l.season_number AS season,l.competition_id AS competitionId,COUNT(*) AS n
   FROM player_match_receipt_lookup l ${sealJoin}
   WHERE ${where} AND (l.season_number,l.competition_id)>(?,?)
   GROUP BY l.season_number,l.competition_id ORDER BY l.season_number,l.competition_id LIMIT 100`)
   .bind(...args,lastSeason,lastCompetition).all<{season:number;competitionId:string;n:number}>()).results;
  for(const row of page){
   if(!Number.isSafeInteger(row.season)||row.season<bounds.first||row.season>bounds.last||
    !competition.test(row.competitionId)||!Number.isSafeInteger(row.n)||row.n<1||
    row.season<lastSeason||row.season===lastSeason&&row.competitionId<=lastCompetition)return invalid();
   counts.push(row);lastSeason=row.season;lastCompetition=row.competitionId;
  }
  if(page.length<100)break;
 }
 return counts;
}
export async function resolveSealedMatchBoundary(db:Database,world:WorldV1,playerId:number,filter:PlayerReadFilter,matchId:number){
 const {where,args}=predicates(world,playerId,filter,null);
 const row=await db.prepare(`SELECT l.season_number AS season,l.day,l.public_match_id AS id
  FROM player_match_receipt_lookup l ${sealJoin} WHERE ${where} AND l.public_match_id=?`)
  .bind(...args,matchId).first<MatchBoundary>();
 return row;
}
/** Select at most 101 lookup entries before joining any large JSON payload.
 * The seal's replay checked every day, fixture, tie, receipt and slot; all
 * underlying rows are immutable, and late receipt inserts are forbidden.
 * Recheck each selected receipt's exact digest and day membership, then
 * reproduce the same historic club/venue/metric projection as legacy replay.
 */
export async function readSealedPlayerReceiptPage(db:Database,world:WorldV1,playerId:number,filter:PlayerReadFilter,after:MatchBoundary|null,limit:number){
 if(!Number.isSafeInteger(limit)||limit<1||limit>101)return invalid();
 const {where,args}=predicates(world,playerId,filter,after);
 const rows=(await db.prepare(`WITH selected AS (
   SELECT l.* FROM player_match_receipt_lookup l ${sealJoin}
   WHERE ${where} ORDER BY l.season_number DESC,l.day DESC,l.public_match_id DESC LIMIT ?
  ) SELECT l.season_number,l.day,l.public_match_id,l.competition_id,l.generation,
   r.receipt_hash,r.receipt_json,r.fixture_id,r.slot_match_id,
   c.receipt_hash AS covered_hash,c.generation AS covered_generation,c.season_number AS covered_season,
   d.calendar_hash AS day_calendar_hash,d.generation AS day_generation,j.value AS day_entry,
   cal.calendar_hash,
   p.id AS published_id,p.generation AS published_generation,p.season_number AS published_season,p.slot_match_id AS published_slot_id,
   m.match_id AS league_id,m.generation AS league_generation,m.season_number AS league_season,m.competition_id AS league_competition,
   m.source_fixture_id AS league_fixture,m.slot_id AS league_slot,m.marker AS league_marker,m.scheduled_day AS league_day,m.round_number AS league_round,
   m.home_club_id AS league_home,m.away_club_id AS league_away,m.source_hash AS league_source,
   k.match_id AS knockout_id,k.generation AS knockout_generation,k.season_number AS knockout_season,k.competition_id AS knockout_competition,
   k.phase_id AS knockout_phase,k.tie_id AS knockout_tie,k.leg AS knockout_leg,k.slot_id AS knockout_slot,
   k.marker AS knockout_marker,k.scheduled_day AS knockout_day,k.round_number AS knockout_round,k.home_policy AS knockout_policy,k.source_hash AS knockout_source
   FROM selected l
   LEFT JOIN match_lineup_result_receipts r ON r.public_match_id=l.public_match_id AND r.generation=l.generation AND r.season_number=l.season_number AND r.day=l.day
   LEFT JOIN player_match_receipt_lookup_coverage c ON c.public_match_id=l.public_match_id
   LEFT JOIN season_calendars cal ON cal.season_number=l.season_number
   LEFT JOIN season_lineup_day_outcomes d ON d.season_number=l.season_number AND d.day=l.day
   LEFT JOIN json_each(d.outcome_json,'$.results') j ON json_extract(j.value,'$.matchId')=l.public_match_id
   LEFT JOIN public_match_numbers p ON p.id=l.public_match_id
   LEFT JOIN season_match_slots m ON m.match_id=p.slot_match_id
   LEFT JOIN season_knockout_match_slots k ON k.match_id=p.slot_match_id
   ORDER BY l.season_number DESC,l.day DESC,l.public_match_id DESC`).bind(...args,limit).all<IndexedReceiptRow>()).results;
 if(rows.length>limit)return invalid();
 const result:{record:{matchId:number;fixtureId:string;receiptHash:string;receipt:any};item:VerifiedPlayerMatch}[]=[];
 const seen=new Set<number>();
 for(const row of rows){
  if(row.generation!==world.generation||!Number.isSafeInteger(row.public_match_id)||row.public_match_id<1||seen.has(row.public_match_id)||
   !Number.isSafeInteger(row.season_number)||row.season_number<filter.first||row.season_number>filter.last||
   filter.season!=='all'&&row.season_number!==filter.season||filter.competition!=='all'&&row.competition_id!==filter.competition||
   !Number.isSafeInteger(row.day)||row.day<1||row.day>56||
   !competition.test(row.competition_id)||row.covered_hash!==row.receipt_hash||row.covered_generation!==world.generation||
   row.covered_season!==row.season_number||row.day_generation!==world.generation||row.day_calendar_hash!==row.calendar_hash||
   !hex.test(row.receipt_hash)||!row.calendar_hash||!hex.test(row.calendar_hash)||typeof row.receipt_json!=='string'||
   await hashText(row.receipt_json)!==row.receipt_hash||row.published_id!==row.public_match_id||
   row.published_generation!==world.generation||row.published_season!==row.season_number||row.published_slot_id!==row.slot_match_id)
    return invalid();
  seen.add(row.public_match_id);
  let receipt:any,entry:any;
  try{receipt=JSON.parse(row.receipt_json);entry=JSON.parse(row.day_entry??'null')}catch{return invalid()}
  const f=receipt?.fixture,v=receipt?.result;
  if(!f||!v||!entry||![1,2].includes(receipt.schemaVersion)||receipt.authority!=='official'||
   receipt.algorithmVersion!=='temporary-lineup-v1'||!hex.test(receipt.rosterSourceDigest)||!hex.test(receipt.sourceCandidateDigest)||
   f.matchId!==row.public_match_id||f.generation!==world.generation||f.season!==row.season_number||f.day!==row.day||
   f.fixtureId!==row.fixture_id||f.competitionId!==row.competition_id||!club.test(f.homeClubId)||!club.test(f.awayClubId)||
   f.homeClubId===f.awayClubId||v.algorithmVersion!=='temporary-lineup-v1'||v.matchKey!==f.fixtureId||
   v.homeClubId!==f.homeClubId||v.awayClubId!==f.awayClubId||
   entry.matchId!==row.public_match_id||entry.fixtureId!==row.fixture_id||entry.receiptHash!==row.receipt_hash||
   entry.homeClubId!==f.homeClubId||entry.awayClubId!==f.awayClubId||entry.homeGoals!==v.homeGoals||entry.awayGoals!==v.awayGoals||
   entry.winnerClubId!==v.winnerClubId||entry.resolution!==v.resolution||
   await canonicalHash(entry.extraTime??null)!==await canonicalHash(v.extraTime??null)||
   await canonicalHash(entry.penalties??null)!==await canonicalHash(v.penalties??null))
    return invalid();
  let meta:VerifiedMatchMeta,slotId:string;
  if(row.league_id!==null&&row.knockout_id===null){
   if(row.league_id!==row.slot_match_id||row.league_generation!==world.generation||row.league_season!==row.season_number||
    row.league_competition!==row.competition_id||row.league_fixture!==f.fixtureId||row.league_day!==row.day||
    row.league_home!==f.homeClubId||row.league_away!==f.awayClubId||row.league_source!==f.sourceHash||
    !row.league_slot||!row.league_marker||!Number.isSafeInteger(row.league_round))return invalid();
   slotId=row.league_slot;meta={kind:'league',phaseId:'league',neutral:false,leg:null,round:row.league_round!,marker:row.league_marker};
  }else if(row.knockout_id!==null&&row.league_id===null){
   if(row.knockout_id!==row.slot_match_id||row.knockout_generation!==world.generation||row.knockout_season!==row.season_number||
    row.knockout_competition!==row.competition_id||row.knockout_day!==row.day||row.knockout_source!==f.sourceHash||
    !row.knockout_phase||!row.knockout_tie||![1,2].includes(row.knockout_leg??0)||
    row.knockout_slot!=='tie:'+row.knockout_tie+':leg:'+row.knockout_leg||!row.knockout_marker||
    !['neutral','higherOriginalTableRank'].includes(row.knockout_policy??''))return invalid();
   slotId=row.knockout_slot!;meta={kind:'knockout',phaseId:row.knockout_phase,neutral:row.knockout_policy==='neutral',
    leg:row.knockout_leg,round:row.knockout_round??13,marker:row.knockout_marker};
  }else return invalid();
  if(!hex.test(f.sourceHash)||f.fixtureId!==`season:${row.season_number}:${row.competition_id}:${meta.marker}:${f.homeClubId}:${f.awayClubId}`||
   await matchIdForSlot({generation:world.generation,season:row.season_number,competitionId:row.competition_id,phaseId:meta.phaseId,slotId})!==row.slot_match_id)
    return invalid();
  const record={matchId:row.public_match_id,fixtureId:row.fixture_id,receiptHash:row.receipt_hash,receipt};
  const items=collectFrozenPlayerMatches(playerId,row.season_number,[record],new Map([[record.fixtureId,meta]]));
  if(items.length!==1)return invalid();
  result.push({record,item:items[0]});
 }
 return result;
}
export const matchBoundary=(item:VerifiedPlayerMatch):MatchBoundary=>({season:item.season,day:item.day,id:Number(item.matchId)});
export const compareMatchBoundary=(a:MatchBoundary,b:MatchBoundary)=>b.season-a.season||b.day-a.day||b.id-a.id;
export function parsePlayerMatchCursor(cursor:string|null,world:WorldV1,options:{season:'all'|number;competition:string}){
 if(cursor===null)return null;
 let v:any;try{v=JSON.parse(cursor)}catch{throw new ApiError(422,'invalid_public_request')}
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='competition,generation,matchId,revision,season'||
    v.generation!==world.generation||v.revision!==world.revision)throw new ApiError(409,'stale_world');
 if(v.season!==options.season||v.competition!==options.competition||typeof v.matchId!=='string'||!/^[1-9][0-9]*$/.test(v.matchId)||!Number.isSafeInteger(Number(v.matchId)))
  throw new ApiError(422,'invalid_public_request');
 return Number(v.matchId);
}
export function encodePlayerMatchCursor(item:VerifiedPlayerMatch,world:WorldV1,options:{season:'all'|number;competition:string}){
 return JSON.stringify({generation:world.generation,revision:world.revision,season:options.season,competition:options.competition,matchId:item.matchId});
}
