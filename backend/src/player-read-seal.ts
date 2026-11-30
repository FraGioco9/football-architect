/** #841: read-side attestation of an independently replayed closed season.
 * No result/score duplication and no public mutation endpoint. Only use
 * closedPlayerReadSealWrite with an actual verifyLineupSeasonArchiveV1 proof
 * inside its guarded transaction. A legacy season without index coverage
 * closes normally and continues using canonical replay until reconciliation.
 */
import type {Database} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './command-guards.ts';
import {readWorld} from './world-repository.ts';
import {readClosedSeasonHistory} from './season-archive-read.ts';
import {canonicalHash} from './catalogue-snapshot.ts';
import {verifyLineupSeasonArchiveV1,requireVerifiedLineupArchiveProof,type LineupSeasonArchiveProofV1} from './lineup-season-archive-proof.ts';

const same=(a:WorldV1,b:WorldV1)=>a.generation===b.generation&&a.revision===b.revision&&a.seasonNumber===b.seasonNumber&&a.day===b.day&&a.phase===b.phase;
export function closedPlayerReadSealWrite(db:Database,current:WorldV1,season:number,proof:LineupSeasonArchiveProofV1){
 requireVerifiedLineupArchiveProof(proof);
 if(proof.evidence.season.generation!==current.generation||proof.evidence.schedule.season!==season||
  proof.history.resultCount!==4082||proof.history.days.length!==56)
  throw new ApiError(422,'sporting_evidence_invalid');
 return db.prepare(`INSERT INTO season_player_read_seals(generation,season_number,archive_hash,summary_hash,verified_revision)
  SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM player_match_receipt_lookup_coverage WHERE generation=? AND season_number=?)=4082
  ON CONFLICT(generation,season_number) DO NOTHING`).bind(current.generation,season,proof.archiveHash,proof.summaryHash,current.revision,current.generation,season);
}
/** Explicit isolated/authorized maintenance primitive: one closed season per
 * invocation, after bounded receipt-index reconciliation. No calendar advance.
 * Public GETs never call this function. */
export async function attestClosedPlayerReadSeason(db:Database,current:WorldV1,season:number){
 if(!Number.isSafeInteger(season)||season<1||season>current.seasonNumber||
  season===current.seasonNumber&&current.phase!=='closed')throw new ApiError(422,'invalid_public_request');
 if(!same(await readWorld(db),current))throw new ApiError(409,'stale_world');
 const existing=await db.prepare('SELECT archive_hash,summary_hash FROM season_player_read_seals WHERE generation=? AND season_number=?')
  .bind(current.generation,season).first<{archive_hash:string;summary_hash:string}>();
 const count=await db.prepare('SELECT COUNT(*) AS n FROM player_match_receipt_lookup_coverage WHERE generation=? AND season_number=?')
  .bind(current.generation,season).first<{n:number}>();
 if(count?.n!==4082)throw new ApiError(409,'sporting_lookup_incomplete');
 const view:WorldV1={...current,seasonNumber:season,phase:'closed',day:56};
 const proof=await verifyLineupSeasonArchiveV1(db,view);
 const archive=await readClosedSeasonHistory(db,season);
 if(archive.archiveHash!==proof.archiveHash||await canonicalHash(archive.summary)!==proof.summaryHash)
  throw new ApiError(422,'sporting_evidence_invalid');
 if(existing){
  if(existing.archive_hash!==proof.archiveHash||existing.summary_hash!==proof.summaryHash)throw new ApiError(422,'sporting_evidence_invalid');
  if(!same(await readWorld(db),current))throw new ApiError(409,'stale_world');
  return {season,archiveHash:proof.archiveHash};
 }
 if(current.revision===Number.MAX_SAFE_INTEGER)throw new ApiError(409,'stale_world');
 const after={...current,revision:current.revision+1};
 // Publishing a new read seal changes the available read source: invalidate
 // existing cursors and fence concurrent readers without advancing the day.
 await db.batch([
  abortUnless(db,'SELECT 1 FROM world_state WHERE id=1 AND generation=? AND revision=? AND season_number=? AND phase=? AND day=?',
   [current.generation,current.revision,current.seasonNumber,current.phase,current.day]),
  ...proof.guards,
  abortUnless(db,"SELECT 1 FROM season_archives a JOIN season_archive_summaries s USING(season_number) JOIN season_admin_events e ON e.season_number=a.season_number AND e.event_id='season:close' WHERE a.season_number=? AND a.generation=? AND a.archive_hash=? AND s.generation=a.generation AND s.archive_hash=a.archive_hash AND s.summary_hash=? AND s.summary_json=? AND e.status='completed' AND e.receipt_hash=a.archive_hash",[season,current.generation,proof.archiveHash,proof.summaryHash,proof.summaryJson]),
  abortUnless(db,'SELECT 1 WHERE (SELECT COUNT(*) FROM player_match_receipt_lookup_coverage WHERE generation=? AND season_number=?)=4082',[current.generation,season]),
  abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM season_player_read_seals WHERE generation=? AND season_number=?)',[current.generation,season]),
  db.prepare('UPDATE world_state SET revision=revision+1 WHERE id=1 AND generation=? AND revision=?').bind(current.generation,current.revision),
  closedPlayerReadSealWrite(db,after,season,proof)
 ]);
 const sealed=await db.prepare('SELECT archive_hash,summary_hash FROM season_player_read_seals WHERE generation=? AND season_number=?')
  .bind(current.generation,season).first<{archive_hash:string;summary_hash:string}>();
 if(!same(await readWorld(db),after))throw new ApiError(409,'stale_world');
 if(sealed?.archive_hash!==proof.archiveHash||sealed.summary_hash!==proof.summaryHash)throw new ApiError(422,'sporting_evidence_invalid');
 return {season,archiveHash:proof.archiveHash};
}
