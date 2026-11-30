/** #841 bounded derived-index maintenance. Not an HTTP handler or publication
 * authority. Call only from an explicitly authorized local/reconciliation flow.
 * A coverage marker proves navigation-index completeness, not a match's
 * sporting validity; public consumers must still verify canonical receipts.
 */
import type {Database} from './database.ts';
import {ApiError} from './errors.ts';
import {readWorld} from './world-repository.ts';
import {abortUnless} from './command-guards.ts';
import type {WorldV1} from './types.ts';
const sameWorld=(a:WorldV1,b:WorldV1)=>a.generation===b.generation&&a.revision===b.revision&&
 a.seasonNumber===b.seasonNumber&&a.day===b.day&&a.phase===b.phase;
const maxBatch=25;
/** One bounded page, including empty/fallback receipts. No remote invocation,
 * automatic loop, or world revision change. Idempotent for the same cursor.
 * The caller must persist/advance its own reconciliation checkpoint.
 */
export async function reconcilePlayerMatchLookupPage(db:Database,world:WorldV1,afterId:number,limit=maxBatch){
 if(!Number.isSafeInteger(afterId)||afterId<0||!Number.isSafeInteger(limit)||limit<1||limit>maxBatch)
  throw new ApiError(422,'invalid_public_request');
 const current=await readWorld(db);
 if(!sameWorld(current,world))throw new ApiError(409,'stale_world');
 const {results}=await db.prepare(`SELECT public_match_id,receipt_hash FROM match_lineup_result_receipts
  WHERE generation=? AND public_match_id>? ORDER BY public_match_id LIMIT ?`)
  .bind(world.generation,afterId,limit).all<{public_match_id:number;receipt_hash:string}>();
 if(!results.length){
  if(!sameWorld(await readWorld(db),world))throw new ApiError(409,'stale_world');
  return {processed:0,nextAfterId:null};
 }
 // Index insert and coverage insert are separate statements inside the same
 // transaction. The database refuses a coverage marker for an incomplete set.
 const statements=[abortUnless(db,`SELECT 1 FROM world_state WHERE id=1 AND generation=?
  AND revision=? AND season_number=? AND day=? AND phase=?`,
  [world.generation,world.revision,world.seasonNumber,world.day,world.phase])];
 for(const row of results){
  const args=[row.public_match_id,world.generation,row.receipt_hash];
  statements.push(abortUnless(db,`SELECT 1 FROM match_lineup_result_receipts
   WHERE public_match_id=? AND generation=? AND receipt_hash=?`,args));
  statements.push(db.prepare(`INSERT INTO player_match_receipt_lookup
   (generation,player_id,season_number,day,public_match_id,competition_id)
   SELECT r.generation,json_extract(p.value,'$.playerId'),r.season_number,r.day,r.public_match_id,
    json_extract(r.receipt_json,'$.fixture.competitionId')
   FROM match_lineup_result_receipts r, json_each(r.receipt_json,'$.result.home.appearances') p
   WHERE r.public_match_id=? AND r.generation=? AND r.receipt_hash=?
    AND json_extract(r.receipt_json,'$.result.home.kind')='real_xi'
   UNION ALL
   SELECT r.generation,json_extract(p.value,'$.playerId'),r.season_number,r.day,r.public_match_id,
    json_extract(r.receipt_json,'$.fixture.competitionId')
   FROM match_lineup_result_receipts r, json_each(r.receipt_json,'$.result.away.appearances') p
   WHERE r.public_match_id=? AND r.generation=? AND r.receipt_hash=?
    AND json_extract(r.receipt_json,'$.result.away.kind')='real_xi'
   ON CONFLICT(generation,player_id,season_number,day,public_match_id) DO NOTHING`).bind(...args,...args));
  statements.push(db.prepare(`INSERT INTO player_match_receipt_lookup_coverage
   (public_match_id,generation,season_number,receipt_hash)
   SELECT public_match_id,generation,season_number,receipt_hash FROM match_lineup_result_receipts
   WHERE public_match_id=? AND generation=? AND receipt_hash=?
   ON CONFLICT(public_match_id) DO NOTHING`).bind(...args));
 }
 try{await db.batch(statements)}catch{
  if(!sameWorld(await readWorld(db),world))throw new ApiError(409,'stale_world');
  throw new ApiError(503,'sporting_data_unavailable');
 }
 if(!sameWorld(await readWorld(db),world))throw new ApiError(409,'stale_world');
 return {processed:results.length,nextAfterId:results.at(-1)!.public_match_id};
}
