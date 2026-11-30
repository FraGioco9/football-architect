/** #841: bounded club history pages, backed by an immutable read projection
 * created from the SAME independently verified archive proof as closure.
 * The old replay is retained for unsealed legacy seasons, never fake zeros.
 */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {canonicalHash} from './catalogue-snapshot.ts';
import {serverCanonicalCatalogue} from './approved-season-one.ts';
import {abortUnless} from './command-guards.ts';
import {readWorld} from './world-repository.ts';
import {readClosedSeasonHistory} from './season-archive-read.ts';
import {verifyLineupSeasonArchiveV1,requireVerifiedLineupArchiveProof,type LineupSeasonArchiveProofV1} from './lineup-season-archive-proof.ts';
import {clubProjectionCache,projectClubOverviewData,type ClubOverviewData} from './club-sporting-projection.ts';
const invalid=():never=>{throw new ApiError(503,'sporting_data_unavailable')};
const hex=/^[a-f0-9]{64}$/;
const same=(a:WorldV1,b:WorldV1)=>a.generation===b.generation&&a.revision===b.revision&&a.seasonNumber===b.seasonNumber&&a.day===b.day&&a.phase===b.phase;
const digest=(generation:string,season:number,clubId:string,archiveHash:string,data:unknown)=>
 canonicalHash({schemaVersion:1,generation,season,clubId,archiveHash,data});
export async function closedClubProjectionWrites(db:Database,current:WorldV1,season:number,proof:LineupSeasonArchiveProofV1):Promise<Statement[]>{
 requireVerifiedLineupArchiveProof(proof);
 if(proof.evidence.season.generation!==current.generation||proof.evidence.schedule.season!==season||
  proof.history.resultCount!==4082||proof.history.days.length!==56)return invalid();
 const ids=serverCanonicalCatalogue().clubIds;
 if(ids.length!==320||new Set(ids).size!==320)return invalid();
 const cache=clubProjectionCache(),writes:Statement[]=[];
 // One cached league/competition calculation per competition, not 320
 // independent season replays. Inactive clubs get explicit verified empty data.
 // Use small JSON-bound chunks to keep D1 statement/bind and row sizes bounded.
 for(let offset=0;offset<ids.length;offset+=8){
  const rows=[];
  for(const id of ids.slice(offset,offset+8)){
   const data=await projectClubOverviewData(id,proof.evidence,proof.history,56,true,cache);
   rows.push({id,json:JSON.stringify(data),hash:await digest(current.generation,season,id,proof.archiveHash,data)});
  }
  writes.push(db.prepare(`INSERT INTO season_club_read_projections
   (generation,season_number,club_id,archive_hash,summary_hash,projection_hash,projection_json,verified_revision)
   SELECT ?,?,json_extract(value,'$.id'),?,?,json_extract(value,'$.hash'),json_extract(value,'$.json'),?
   FROM json_each(?)`).bind(current.generation,season,proof.archiveHash,proof.summaryHash,current.revision,JSON.stringify(rows)));
 }
 writes.push(db.prepare('INSERT INTO season_club_read_seals VALUES(?,?,?,?,?)')
  .bind(current.generation,season,proof.archiveHash,proof.summaryHash,current.revision));
 return writes;
}
interface Row{
 season_number:number;generation:string;calendar_hash:string|null;
 seal_archive_hash:string|null;seal_summary_hash:string|null;seal_revision:number|null;
 archive_hash:string|null;archive_generation:string|null;archive_calendar_hash:string|null;results_hash:string|null;knockout_hash:string|null;
 results_count:number|null;days_count:number|null;ties_count:number|null;
 summary_hash:string|null;summary_generation:string|null;summary_archive_hash:string|null;close_status:string|null;close_hash:string|null;
 projection_archive_hash:string|null;projection_summary_hash:string|null;projection_revision:number|null;projection_hash:string|null;projection_json:string|null;
}
export async function readArchivedClubProjectionPage(db:Database,world:WorldV1,clubId:string,after:number,last:number){
 if(!Number.isSafeInteger(after)||after<0||!Number.isSafeInteger(last)||last>world.seasonNumber||last<after)return invalid();
 const rows=(await db.prepare(`SELECT t.season_number,t.generation,cal.calendar_hash,
  s.archive_hash AS seal_archive_hash,s.summary_hash AS seal_summary_hash,s.verified_revision AS seal_revision,
  a.archive_hash,a.generation AS archive_generation,a.calendar_hash AS archive_calendar_hash,
  a.results_hash,a.knockout_hash,a.results_count,a.days_count,a.ties_count,
  u.summary_hash,u.generation AS summary_generation,u.archive_hash AS summary_archive_hash,
  e.status AS close_status,e.receipt_hash AS close_hash,
  p.archive_hash AS projection_archive_hash,p.summary_hash AS projection_summary_hash,p.verified_revision AS projection_revision,
  p.projection_hash,p.projection_json
  FROM seasons t LEFT JOIN season_calendars cal ON cal.season_number=t.season_number
  LEFT JOIN season_club_read_seals s ON s.generation=t.generation AND s.season_number=t.season_number
  LEFT JOIN season_archives a ON a.season_number=t.season_number
  LEFT JOIN season_archive_summaries u ON u.season_number=t.season_number
  LEFT JOIN season_admin_events e ON e.season_number=t.season_number AND e.event_id='season:close' AND e.kind='close-season'
  LEFT JOIN season_club_read_projections p ON p.generation=t.generation AND p.season_number=t.season_number AND p.club_id=?
  WHERE t.generation=? AND t.season_number>? AND t.season_number<=? ORDER BY t.season_number LIMIT 8`)
  .bind(clubId,world.generation,after,last).all<Row>()).results;
 const output:{season:number;calendarHash:string|null;data:ClubOverviewData|null}[]=[];
 for(const row of rows){
  if(row.generation!==world.generation||row.season_number!==after+1||row.season_number>last)return invalid();
  after=row.season_number;
  if(row.seal_revision===null){
   // A stray unsealed projection is not a trusted alternative to replay.
   if(row.projection_hash!==null)return invalid();
   output.push({season:after,calendarHash:row.calendar_hash,data:null});continue;
  }
  if(after===world.seasonNumber&&world.phase!=='closed'||
   !Number.isSafeInteger(row.seal_revision)||row.seal_revision<0||row.seal_revision>world.revision||
   row.archive_generation!==world.generation||row.summary_generation!==world.generation||
   row.archive_hash!==row.seal_archive_hash||row.summary_hash!==row.seal_summary_hash||row.summary_archive_hash!==row.archive_hash||
   row.close_status!=='completed'||row.close_hash!==row.archive_hash||row.calendar_hash!==row.archive_calendar_hash||
   row.results_count!==4082||row.days_count!==56||row.ties_count!==54||
   row.projection_archive_hash!==row.archive_hash||row.projection_summary_hash!==row.summary_hash||row.projection_revision!==row.seal_revision||
   ![row.calendar_hash,row.results_hash,row.knockout_hash,row.archive_hash,row.summary_hash,row.projection_hash].every(x=>typeof x==='string'&&hex.test(x))||
   typeof row.projection_json!=='string'||
   await canonicalHash({schemaVersion:1,season:after,generation:world.generation,calendarHash:row.calendar_hash,
    resultsHash:row.results_hash,knockoutHash:row.knockout_hash,resultsCount:4082,daysCount:56,tiesCount:54})!==row.archive_hash)
   return invalid();
  let data:ClubOverviewData;try{data=JSON.parse(row.projection_json)}catch{return invalid()}
  if(!data||data.season!==after||!Array.isArray(data.memberships)||!Array.isArray(data.matches)||
   !(data.players===null||Array.isArray(data.players))||await digest(world.generation,after,clubId,row.archive_hash!,data)!==row.projection_hash)return invalid();
  output.push({season:after,calendarHash:row.calendar_hash,data});
 }
 return output;
}
/** Explicit internal maintenance primitive, one legacy closed season per call.
 * No public GET writes and no automatic remote backfill. */
export async function attestClosedClubReadSeason(db:Database,current:WorldV1,season:number){
 if(!Number.isSafeInteger(season)||season<1||season>current.seasonNumber||season===current.seasonNumber&&current.phase!=='closed')return invalid();
 if(!same(await readWorld(db),current))throw new ApiError(409,'stale_world');
 const existing=await db.prepare('SELECT archive_hash FROM season_club_read_seals WHERE generation=? AND season_number=?')
  .bind(current.generation,season).first<{archive_hash:string}>();
 if(existing){
  const archive=await readClosedSeasonHistory(db,season);
  if(archive.archiveHash!==existing.archive_hash)return invalid();
  if(!same(await readWorld(db),current))throw new ApiError(409,'stale_world');
  return {season,archiveHash:archive.archiveHash};
 }
 const proof=await verifyLineupSeasonArchiveV1(db,{...current,seasonNumber:season,day:56,phase:'closed'});
 const archive=await readClosedSeasonHistory(db,season);
 if(archive.archiveHash!==proof.archiveHash||await canonicalHash(archive.summary)!==proof.summaryHash)return invalid();
 if(current.revision===Number.MAX_SAFE_INTEGER)return invalid();
 const after={...current,revision:current.revision+1};
 const writes=await closedClubProjectionWrites(db,after,season,proof);
 await db.batch([
  abortUnless(db,'SELECT 1 FROM world_state WHERE id=1 AND generation=? AND revision=? AND season_number=? AND phase=? AND day=?',
   [current.generation,current.revision,current.seasonNumber,current.phase,current.day]),
  ...proof.guards,
  abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM season_club_read_seals WHERE generation=? AND season_number=?)',[current.generation,season]),
  db.prepare('UPDATE world_state SET revision=revision+1 WHERE id=1 AND generation=? AND revision=?').bind(current.generation,current.revision),
  ...writes
 ]);
 if(!same(await readWorld(db),after))throw new ApiError(409,'stale_world');
 return {season,archiveHash:proof.archiveHash};
}
