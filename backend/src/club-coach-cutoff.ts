/** Same-batch proof of one club's actual payroll cutoff. Independent small
 * predicates avoid D1's SQL expression-depth limit. */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';
import {coachPaydayCutoff} from './club-coach-cutoff-policy.ts';
const pending=()=>new ApiError(409,'coach_payday_pending');
export async function prepareClubCoachCutoff(db:Database,world:WorldV1,clubKey:string,dueContractId:string|null){
 if(world.phase!=='active'||world.seasonNumber<1||![28,56].includes(world.day))throw pending();
 const scope=[world.generation,world.seasonNumber,world.day,clubKey];
 const where='r.generation=? AND r.season=? AND r.day=? AND r.club_key=?';
 const runSql=`SELECT r.id,r.world_revision,r.source_hash,
 (SELECT digest FROM payroll_run_milestones WHERE run_id=r.id AND kind='sealed') AS sealed,
 (SELECT digest FROM payroll_run_milestones WHERE run_id=r.id AND kind='completed') AS completed
 FROM payroll_runs r WHERE ${where}`;
 const queries=[{sql:`SELECT COUNT(*) AS n FROM payroll_allocation_paid p JOIN payroll_runs r ON r.id=p.run_id
 WHERE ${where} AND (p.paid_arc<>p.planned_arc OR p.reversed<>0)`,args:scope},
 {sql:"SELECT COUNT(*) AS n FROM club_coach_events WHERE generation=? AND season=? AND day=? AND club_key=? AND kind='payday_sealed'",args:scope},
 {sql:"SELECT COUNT(*) AS n FROM club_coach_settlements p JOIN club_coach_contracts c ON c.id=p.contract_id WHERE p.generation=? AND p.season=? AND p.day=? AND c.club_key=? AND p.kind='payday'",args:scope},
 {sql:"SELECT COUNT(*) AS n FROM club_coach_verified_paydays p JOIN club_coach_contracts c ON c.id=p.contract_id WHERE p.generation=? AND p.season=? AND p.day=? AND c.club_key=?",args:scope},
 ...(dueContractId?[{sql:"SELECT COUNT(*) AS n FROM club_coach_verified_paydays WHERE generation=? AND season=? AND day=? AND contract_id=?",args:[...scope.slice(0,3),dueContractId]}]:[])];
 const worldGuard=abortUnless(db,"SELECT 1 FROM world_state WHERE id=1 AND generation=? AND season_number=? AND day=? AND revision=? AND phase='active'",[world.generation,world.seasonNumber,world.day,world.revision]);
 const result=await db.batch([worldGuard,db.prepare(runSql).bind(...scope),...queries.map(q=>db.prepare(q.sql).bind(...q.args))]);
 const runs=result[1].results;
 if(runs.length>1)throw pending();
 const run=runs[0],n=result.slice(2).map(x=>x.results[0]?.n);
 if(n.some(x=>typeof x!=='number'||!Number.isSafeInteger(x)||x<0))throw pending();
 const digest=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const guards:Statement[]=[worldGuard];
 if(run&&run.world_revision!==world.revision){
  const archiveSql="SELECT 1 FROM admin_operations WHERE generation=? AND command='archive-season-v2' AND expected_revision=? AND resulting_revision=?";
  const args=[world.generation,run.world_revision,world.revision];
  if(world.day!==56||run.world_revision!==world.revision-1||!await db.prepare(archiveSql).bind(...args).first())throw pending();
  guards.push(abortUnless(db,archiveSql,args));
 }
 const cutoff=coachPaydayCutoff({runCount:runs.length,sealedCount:Number(digest(run?.sealed)),completedCount:Number(digest(run?.completed)),
 unpaidAllocations:Number(n[0]),coachSeals:Number(n[1]),coachReceipts:Number(n[2]),coachVerified:Number(n[3]),dueCoachVerified:dueContractId===null||n[4]===1});
 if(run)guards.push(abortUnless(db,'SELECT 1 FROM ('+runSql+') WHERE id=? AND world_revision=? AND source_hash=? AND sealed IS ? AND completed IS ?',[...scope,run.id,run.world_revision,run.source_hash,run.sealed,run.completed]));
 else guards.push(abortUnless(db,'SELECT 1 WHERE NOT EXISTS('+runSql+')',scope));
 for(let i=0;i<queries.length;i++)guards.push(abortUnless(db,'SELECT 1 FROM ('+queries[i].sql+') WHERE n=?',[...queries[i].args,n[i]]));
 return {cutoff,guards};
}
