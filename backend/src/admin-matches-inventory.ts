/** #591 A09: bounded internal match inventory. Candidate status is NOT
 * authoritative until publication, tie and result/day evidence are verified.
 * Do not expose these rows directly via HTTP. No sporting or schema writes.
 */
import type {Database} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';

export const ADMIN_MATCH_PAGE_SIZE=50;
export const adminMatchStatuses=['all','scheduled','awaiting_participants','completed','evidence_unavailable'] as const;
type Status=typeof adminMatchStatuses[number];
const competitionPattern=/^(?:(?:IT|ENG|ES|DE|FR|PT|NL|BR)-[12]|int-[12])$/;
const positive=/^[1-9][0-9]*$/;
const nonnegative=/^(?:0|[1-9][0-9]*)$/;
const invalid=():never=>{throw new ApiError(422,'invalid_admin_matches_query')};
const unavailable=():never=>{throw new ApiError(503,'admin_matches_unavailable')};
export type AdminMatchBoundary={day:number;id:number};
export type AdminMatchFilter={season:number;competition:string;status:Status;after:AdminMatchBoundary|null};
function integer(value:string,zero=false){
 if(!(zero?nonnegative:positive).test(value)||!Number.isSafeInteger(Number(value)))return invalid();
 return Number(value);
}
export function parseAdminMatchFilter(query:URLSearchParams,world:WorldV1):AdminMatchFilter{
 query.forEach((_value,key)=>{
  if(!['season','competition','status','cursor'].includes(key)||query.getAll(key).length!==1)invalid();
 });
 const season=integer(query.get('season')??String(world.seasonNumber),true);
 if(season>world.seasonNumber||season===0&&world.seasonNumber!==0)return invalid();
 const competition=query.get('competition')??'all';
 const status=query.get('status')??'all';
 if(competition!=='all'&&!competitionPattern.test(competition)||
  !adminMatchStatuses.includes(status as Status))return invalid();
 const cursor=query.get('cursor');
 let after:AdminMatchBoundary|null=null;
 if(cursor!==null){
  if(cursor.length>180)return invalid();
  const parts=cursor.split('.');
  if(parts.length!==7||parts[2]!==String(season)||parts[3]!==competition||parts[4]!==status)return invalid();
  if(parts[0]!==world.generation||parts[1]!==String(world.revision))throw new ApiError(409,'stale_world');
  const day=integer(parts[5]!),id=integer(parts[6]!);
  if(day>56||season===0)return invalid();
  after={day,id};
 }
 return {season,competition,status:status as Status,after};
}
export function encodeAdminMatchCursor(world:WorldV1,filter:AdminMatchFilter,boundary:AdminMatchBoundary){
 return [world.generation,world.revision,filter.season,filter.competition,filter.status,boundary.day,boundary.id].join('.');
}
export type AdminMatchCandidate={
 id:number;slot_id:string;generation:string;season_number:number;competition_id:string;
 phase_id:string;day:number;round_number:number|null;tie_id:string|null;leg:number|null;
 candidate_status:Exclude<Status,'all'>;
};
export function adminMatchCandidateQuery(world:WorldV1,filter:AdminMatchFilter){
 // Filter slots by actual generation/season before joining lightweight receipt
 // and tie metadata. Never fetch full receipt or day JSON for unselected slots.
 const due=filter.season<world.seasonNumber?56:world.day;
 const competition=filter.competition==='all'?'':' AND competition_id=?';
 const scoped=[world.generation,filter.season,...(competition?[filter.competition]:[])];
 const filters=['1=1'],args:unknown[]=[...scoped,...scoped,due];
 if(filter.status!=='all'){filters.push('candidate_status=?');args.push(filter.status)}
 if(filter.after){filters.push('(day<? OR (day=? AND id<?))');args.push(filter.after.day,filter.after.day,filter.after.id)}
 args.push(ADMIN_MATCH_PAGE_SIZE+1);
 const sql=`WITH slots AS (
  SELECT match_id,generation,season_number,competition_id,phase_id,scheduled_day AS day,round_number,
   NULL AS tie_id,NULL AS leg,source_kind
  FROM season_match_slots WHERE generation=? AND season_number=?${competition}
  UNION ALL
  SELECT match_id,generation,season_number,competition_id,phase_id,scheduled_day AS day,round_number,
   tie_id,leg,source_kind
  FROM season_knockout_match_slots WHERE generation=? AND season_number=?${competition}
 ), classified AS (
  SELECT p.id,s.match_id AS slot_id,s.generation,s.season_number,s.competition_id,s.phase_id,
   s.day,s.round_number,s.tie_id,s.leg,
   CASE WHEN r.public_match_id IS NOT NULL THEN 'completed'
    WHEN s.day<=? THEN 'evidence_unavailable'
    WHEN s.tie_id IS NOT NULL AND t.tie_id IS NULL THEN 'awaiting_participants'
    ELSE 'scheduled' END AS candidate_status
  FROM slots s
  JOIN public_match_numbers p ON p.slot_match_id=s.match_id AND p.generation=s.generation AND p.season_number=s.season_number
  LEFT JOIN match_lineup_result_receipts r ON r.public_match_id=p.id
  LEFT JOIN season_knockout_ties t ON t.generation=s.generation AND t.season_number=s.season_number
   AND t.competition_id=s.competition_id AND t.phase_id=s.phase_id AND t.tie_id=s.tie_id
  WHERE (s.source_kind='calendar' AND EXISTS(SELECT 1 FROM season_calendars c WHERE c.season_number=s.season_number))
   OR (s.source_kind IN ('domestic','international') AND EXISTS(
    SELECT 1 FROM season_admin_events e WHERE e.season_number=s.season_number AND e.status='completed'
    AND e.event_id=CASE s.source_kind WHEN 'domestic' THEN 'domestic:calendar' ELSE 'international:draw' END))
 )
 SELECT * FROM classified WHERE ${filters.join(' AND ')}
 ORDER BY day DESC,id DESC LIMIT ?`;
 return {sql,args};
}
export async function readAdminMatchCandidates(db:Database,world:WorldV1,filter:AdminMatchFilter){
 if(filter.season===0)return {candidates:[] as AdminMatchCandidate[],nextCursor:null};
 const season=await db.prepare('SELECT generation FROM seasons WHERE season_number=?').bind(filter.season).first<{generation:string}>();
 if(!season||season.generation!==world.generation)return unavailable();
 const {sql,args}=adminMatchCandidateQuery(world,filter);
 const rows=(await db.prepare(sql).bind(...args).all<AdminMatchCandidate>()).results;
 if(rows.length>ADMIN_MATCH_PAGE_SIZE+1)return unavailable();
 const seen=new Set<number>();let previous=filter.after;
 for(const row of rows){
  if(row.generation!==world.generation||row.season_number!==filter.season||
   !Number.isSafeInteger(row.id)||row.id<1||seen.has(row.id)||!Number.isSafeInteger(row.day)||row.day<1||row.day>56||
   !competitionPattern.test(row.competition_id)||filter.competition!=='all'&&row.competition_id!==filter.competition||
   !adminMatchStatuses.includes(row.candidate_status)||filter.status!=='all'&&row.candidate_status!==filter.status||
   previous&&(row.day>previous.day||row.day===previous.day&&row.id>=previous.id))return unavailable();
  seen.add(row.id);previous={day:row.day,id:row.id};
 }
 const candidates=rows.slice(0,ADMIN_MATCH_PAGE_SIZE),last=candidates.at(-1);
 return {candidates,nextCursor:rows.length>ADMIN_MATCH_PAGE_SIZE&&last?
  encodeAdminMatchCursor(world,filter,{day:last.day,id:last.id}):null};
}
