/** Bounded current-world operational projection; no infrastructure telemetry or domain mutations. */
import type {Database} from './database.ts';
import {ApiError} from './errors.ts';
import {readAdministrativeCalendar} from './admin-calendar-read.ts';
import {parseWorldV1} from './types.ts';

export function parseMonitoringQuery(query:URLSearchParams){
 if(query.size)throw new ApiError(422,'invalid_monitoring_query');
}

export async function readAdminMonitoring(db:Database,mode:string|undefined){
 if(mode!=='local'&&mode!=='preview'&&mode!=='production')throw new ApiError(503,'admin_unavailable');
 const calendar=await readAdministrativeCalendar(db), world=calendar.world;
 const published='calendarReady' in calendar&&calendar.calendarReady===true;
 // Scope sporting evidence to the exact current generation and season.
 const statements=[
  db.prepare('SELECT schema_version AS schemaVersion,generation,revision,season_number AS seasonNumber,day,phase FROM world_state WHERE id=1'),
  db.prepare('SELECT pool FROM account_environment_pool WHERE id=1'),
 ];
 if(published)statements.push(db.prepare('SELECT COUNT(*) AS days,MAX(created_at) AS lastRecordedAt FROM season_lineup_day_outcomes WHERE generation=? AND season_number=?').bind(world.generation,world.seasonNumber));
 const rows=await db.batch(statements);
 const current=parseWorldV1(rows[0]?.results[0]);
 if(current.generation!==world.generation||current.revision!==world.revision||current.seasonNumber!==world.seasonNumber||current.day!==world.day||current.phase!==world.phase)
  throw new ApiError(409,'stale_world');
 const marker=rows[1]?.results[0]?.pool;
 const pool=marker==='dev-preview'||marker==='production'?marker:marker==null?'unmarked':'unknown';
 if(mode==='preview'&&pool!=='dev-preview'||mode==='production'&&pool!=='production'&&pool!=='unmarked'||mode==='local'&&pool!=='dev-preview'&&pool!=='unmarked')
  throw new ApiError(503,'admin_unavailable');
 const sporting=published?rows[2]?.results[0]:null;
 const days=sporting?.days, lastRecordedAt=sporting?.lastRecordedAt;
 if(published&&(!Number.isSafeInteger(days)||Number(days)<0||Number(days)>56||
   (Number(days)===0?lastRecordedAt!==null:!Number.isSafeInteger(lastRecordedAt)||Number(lastRecordedAt)<=0)||
   ('closure' in calendar&&calendar.closure?.days!==days)))throw new ApiError(503,'admin_unavailable');
 const completed=calendar.events.filter(e=>e.status==='completed'&&e.hasReceipt&&e.completedAt!==null)
  .sort((a,b)=>Number(b.completedAt)-Number(a.completedAt)||b.day-a.day||b.order-a.order);
 const last=completed[0]??null;
 const next=calendar.nextEvent;
 return {
  checkedAt:Math.floor(Date.now()/1000),
  services:{environment:mode,databasePool:pool,apiResponse:'received',databaseAccess:'read_verified'},
  world:{seasonNumber:world.seasonNumber,day:world.day,phase:world.phase,revision:world.revision,
   calendarPublished:published,sportingDaysProcessed:published?Number(days):null,lastSportingRecordedAt:published?lastRecordedAt:null},
  processing:{mode:calendar.mode,completed:completed.length,remaining:calendar.remaining,
   nextEvent:next?{kind:next.kind,day:next.day,ready:next.ready}:null,
   blocked:calendar.blocked,lastCompleted:last?{kind:last.kind,completedAt:last.completedAt}:null},
 };
}
