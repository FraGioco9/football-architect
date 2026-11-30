/** #841: read-only fast-path evidence for the current published day.
 * Only existing guarded canonical publication commands call the writer;
 * legacy incomplete lookup coverage keeps the full replay fallback.
 * No game logic, new HTTP mutation, automatic backfill or clock advance.
 */
import type {Database} from './database.ts';
import type {WorldV1} from './types.ts';
import {canonicalHash} from './catalogue-snapshot.ts';
import {ApiError} from './errors.ts';
const invalid=():never=>{throw new ApiError(503,'sporting_data_unavailable')};
const hex=/^[a-f0-9]{64}$/;
export async function activePlayerReadPrefixWrite(db:Database,world:WorldV1,operationId:string,
 calendarHash:string,dayHashes:readonly string[],resultCount:number){
 if(world.phase!=='active'||!Number.isSafeInteger(world.day)||world.day<1||world.day>56||
  !Number.isSafeInteger(world.revision)||world.revision<1||!hex.test(calendarHash)||!operationId||
  dayHashes.length!==world.day||dayHashes.some(h=>!hex.test(h))||
  !Number.isSafeInteger(resultCount)||resultCount<0||resultCount>4082)return invalid();
 const daysHash=await canonicalHash(dayHashes);
 return db.prepare(`INSERT INTO season_player_read_prefixes
  (generation,season_number,through_day,calendar_hash,days_hash,results_count,verified_revision,operation_id)
  SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM player_match_receipt_lookup_coverage WHERE generation=? AND season_number=?)=?
  ON CONFLICT(generation,season_number,through_day) DO NOTHING`)
  .bind(world.generation,world.seasonNumber,world.day,calendarHash,daysHash,resultCount,world.revision,operationId,
   world.generation,world.seasonNumber,resultCount);
}
interface PrefixRow {
 generation:string;season_number:number;through_day:number;calendar_hash:string;days_hash:string;
 results_count:number;verified_revision:number;operation_id:string;op_generation:string|null;op_revision:number|null;
 op_command:string|null;op_outcome:string|null;
}
export async function readActivePlayerReadPrefix(db:Database,world:WorldV1,calendarHash:string|null):Promise<boolean>{
 if(world.phase!=='active'||!calendarHash)return false;
 const prefix=await db.prepare(`SELECT p.*,o.generation AS op_generation,o.resulting_revision AS op_revision,
  o.command AS op_command,o.outcome_json AS op_outcome
  FROM season_player_read_prefixes p LEFT JOIN admin_operations o ON o.id=p.operation_id
  WHERE p.generation=? AND p.season_number=? AND p.through_day=?`)
  .bind(world.generation,world.seasonNumber,world.day).first<PrefixRow>();
 if(!prefix)return false;
 if(prefix.generation!==world.generation||prefix.season_number!==world.seasonNumber||prefix.through_day!==world.day||
  prefix.calendar_hash!==calendarHash||!hex.test(prefix.days_hash)||!Number.isSafeInteger(prefix.results_count)||
  prefix.results_count<0||prefix.results_count>4082||!Number.isSafeInteger(prefix.verified_revision)||
  prefix.verified_revision<1||prefix.verified_revision>world.revision||prefix.op_generation!==world.generation||
  prefix.op_revision!==prefix.verified_revision||
  !['publish-international-calendar-v1','advance-season-v1','start-season-v1'].includes(prefix.op_command??''))return invalid();
 let outcome:any;try{outcome=JSON.parse(prefix.op_outcome??'null')}catch{return invalid()}
 if(outcome?.operationId!==prefix.operation_id||outcome?.world?.generation!==world.generation||
  outcome.world.seasonNumber!==world.seasonNumber||outcome.world.day!==world.day||
  outcome.world.phase!=='active'||outcome.world.revision!==prefix.verified_revision)return invalid();
 // At most 56 small immutable hash rows. Never parse every match/lineup.
 const rows=(await db.prepare(`SELECT day,generation,calendar_hash,outcome_hash,simulation_version,
  json_array_length(outcome_json,'$.results') AS result_count FROM season_lineup_day_outcomes
  WHERE season_number=? ORDER BY day`).bind(world.seasonNumber).all<{
   day:number;generation:string;calendar_hash:string;outcome_hash:string;simulation_version:string;result_count:number
  }>()).results;
 if(rows.length!==world.day||rows.some((r,i)=>r.day!==i+1||r.generation!==world.generation||
  r.calendar_hash!==calendarHash||r.simulation_version!=='temporary-lineup-v1'||!hex.test(r.outcome_hash)||
  !Number.isSafeInteger(r.result_count)||r.result_count<0)||
  rows.reduce((sum,r)=>sum+r.result_count,0)!==prefix.results_count||
  await canonicalHash(rows.map(r=>r.outcome_hash))!==prefix.days_hash)return invalid();
 return true;
}
