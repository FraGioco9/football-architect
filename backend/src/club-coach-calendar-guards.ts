/** #855: independent Coach obligations must reconcile before the existing
 * calendar advances. Same-batch guards prevent a racing change to the cohort.
 * The archive orchestrator consumes these predicates after bounded per-term transitions. */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';

const pending=()=>new ApiError(409,'coach_payday_pending');
export const coachPaydayCondition=`
WITH scope AS (SELECT ? AS generation,? AS season,? AS day),
 due AS (
  SELECT c.id FROM club_coach_contracts c,scope s WHERE c.generation=s.generation
  AND c.first_payday_tick<=(s.season-1)*56+s.day AND c.end_season>=s.season
  AND NOT EXISTS(SELECT 1 FROM club_coach_events e WHERE e.contract_id=c.id
   AND c.closed_at=e.occurred_at AND e.generation=c.generation
   AND e.kind=CASE c.close_reason WHEN 'expired' THEN 'contract_expired' WHEN 'new_contract' THEN 'amended' ELSE c.close_reason END
   AND ((e.season-1)*56+e.day<(s.season-1)*56+s.day OR
    (e.season=s.season AND e.day=s.day AND json_extract(e.payload_json,'$.paydayCutoff')='before'
     AND NOT EXISTS(SELECT 1 FROM club_coach_events f WHERE f.contract_id=c.id AND f.generation=s.generation
      AND f.season=s.season AND f.day=s.day AND f.kind='payday_sealed'))))
 ), verified AS (
  SELECT v.* FROM club_coach_verified_paydays v,scope s
  WHERE v.generation=s.generation AND v.season=s.season AND v.day=s.day
 )
 SELECT 1 FROM scope s WHERE
 NOT EXISTS(SELECT 1 FROM club_coach_contracts c WHERE c.closed_at IS NULL AND c.generation<>s.generation)
 AND NOT EXISTS(SELECT 1 FROM due d WHERE NOT EXISTS(SELECT 1 FROM verified v WHERE v.contract_id=d.id))
 AND NOT EXISTS(SELECT 1 FROM club_coach_events e WHERE e.kind='payday_sealed'
  AND e.generation=s.generation AND e.season=s.season AND e.day=s.day
  AND NOT EXISTS(SELECT 1 FROM verified v WHERE v.event_id=e.id))
 AND NOT EXISTS(SELECT 1 FROM club_coach_settlements r WHERE r.kind='payday'
  AND r.generation=s.generation AND r.season=s.season AND r.day=s.day
  AND NOT EXISTS(SELECT 1 FROM verified v WHERE v.id=r.id))
 AND NOT EXISTS(SELECT 1 FROM economic_transactions t WHERE t.purpose='COACH_PAYROLL'
  AND t.generation=s.generation AND t.season=s.season AND t.day=s.day
  AND NOT EXISTS(SELECT 1 FROM verified v WHERE v.transaction_id=t.id))
`;
export async function prepareCoachPaydayCalendarGuards(db:Database,world:WorldV1,day:28|56):Promise<Statement[]>{
 if(world.phase!=='active'||world.day!==day||![28,56].includes(day)||world.seasonNumber<1)throw pending();
 const args=[world.generation,world.seasonNumber,day];
 if(!await db.prepare(coachPaydayCondition).bind(...args).first())throw pending();
 return [abortUnless(db,coachPaydayCondition,args)];
}
/** After Day 56 settlement and before closing/preparing next season, every
 * expiring contract must already be renewed or closed by its guarded command. */
export async function prepareCoachSeasonBoundaryGuards(db:Database,world:WorldV1):Promise<Statement[]>{
 if(!['active','closed'].includes(world.phase)||world.day!==56||world.seasonNumber<1)throw pending();
 const sql="SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_contracts WHERE closed_at IS NULL AND (generation<>? OR end_season<=?))";
 const args=[world.generation,world.seasonNumber];
 if(!await db.prepare(sql).bind(...args).first())throw new ApiError(409,'coach_season_boundary_pending');
 return [abortUnless(db,sql,args)];
}
