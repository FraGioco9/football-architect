/** #855: per-contract final-season transition plans. No public/admin route yet.
 * Compose with authenticated Admin access, Inbox delivery and calendar guards.
 * Renewal funding must be proven in the same mutation batch. */
import type {Database,Statement} from './database.ts';
import {ApiError} from './errors.ts';
import {hashText,type AdminSession} from './auth.ts';
import {sessionGuard} from './command-guards.ts';
import {readWorld} from './world-repository.ts';
import {economicReconciliationGuard} from './economic-ledger.ts';
import {abortUnless} from './atomic-guard.ts';
import {readClubAuthority} from './club-role-authority.ts';
import {prepareCoachPaydayCalendarGuards} from './club-coach-calendar-guards.ts';
import {preparePayrollCalendarGuards} from './payroll-settlement-command.ts';
import {coachActivityDecision,coachSeasonEndDecision} from './club-coach-lifecycle-policy.ts';
import {prepareCoachActivityObservation} from './club-coach-activity-plans.ts';
import {prepareRenewalFunding} from './club-coach-renewal-funding.ts';
import {coachContractInboxStatements,coachInvitationCancelledInboxStatements} from './inbox.ts';
import type {InvitationEvidence} from './club-coach-invitation-policy.ts';
import type {WorldV1} from './types.ts';
import {prepareCoachSeasonBoundaryGuards} from './club-coach-calendar-guards.ts';

type Term={id:string;club_key:string;coach_id:string;generation:string;version:number;signed_at:number;end_season:number;annual_salary_base:number;auto_renew:number;renewal_disabled_at:number|null;last_access_at:number};
const sql=`SELECT c.id,c.club_key,c.coach_id,c.generation,c.version,c.signed_at,c.end_season,c.annual_salary_base,c.auto_renew,c.renewal_disabled_at,g.last_access_at
 FROM club_coach_contracts c JOIN account_game_activity g ON g.account_id=c.coach_id
 WHERE c.id=? AND c.closed_at IS NULL`;
const keys=['id','club_key','coach_id','generation','version','signed_at','end_season','annual_salary_base','auto_renew','renewal_disabled_at','last_access_at'] as const;
const unavailable=()=>new ApiError(409,'coach_season_boundary_pending');
export async function prepareCoachSeasonBoundary(db:Database,contractId:string,now:number){
 if(!contractId||!Number.isSafeInteger(now)||now<=0)throw unavailable();
 const term=await db.prepare(sql).bind(contractId).first<Term>();
 if(!term)throw unavailable();
 const {world,row,membership}=await readClubAuthority(db,term.club_key,now);
 if(world.phase!=='active'||world.day!==56||world.seasonNumber!==term.end_season||term.generation!==world.generation||
 row.contract_id!==term.id||row.contract_version!==term.version||row.coach_last_access!==term.last_access_at||
 term.last_access_at<term.signed_at||![0,1].includes(term.auto_renew))throw unavailable();
 const guards:Statement[]=[...membership,...await preparePayrollCalendarGuards(db,world,56),...await prepareCoachPaydayCalendarGuards(db,world,56),
 abortUnless(db,'SELECT 1 FROM ('+sql+') t WHERE '+keys.map(k=>'t.'+k+' IS ?').join(' AND '),[contractId,...keys.map(k=>term[k])])];
 const activity=coachActivityDecision({lastAccessAt:term.last_access_at,now,verifiedAccess:false,autoRenew:term.auto_renew===1,renewalDisabledAt:term.renewal_disabled_at});
 const needsRenewal=term.auto_renew===1&&term.renewal_disabled_at===null&&!activity.inactive;
 if(needsRenewal)guards.push(...await prepareRenewalFunding(db,world,term.club_key,term.id,term.version,term.annual_salary_base));
 const decision=coachSeasonEndDecision({season:world.seasonNumber,day:world.day,endSeason:term.end_season,
 finalPaydaySettled:true,autoRenew:term.auto_renew===1,renewalDisabledAt:term.renewal_disabled_at,inactivityGap:activity.inactive,affordabilityProven:needsRenewal});
 if(decision.kind!=='renew'&&decision.kind!=='expire')throw unavailable();
 const observation=await prepareCoachActivityObservation(db,term.coach_id,now);
 if(observation.contractId!==term.id)throw unavailable();
 guards.push(...observation.guards);
 // Observation may irreversibly disable renewal and increment the version.
 // Its guards refer to the original row, while the boundary event refers to
 // the exact state after those effects.
 const version=term.version+(activity.disableRenewalAt===null?0:1);
 const kind=decision.kind==='renew'?'renewed':'contract_expired';
 const endSeason=decision.kind==='renew'?decision.endSeason:term.end_season;
 const id='coach-boundary:'+await hashText(JSON.stringify([term.id,term.generation,term.end_season]));
 const payload=JSON.stringify({previousVersion:version,endSeason});
 const hash=await hashText(JSON.stringify([id,kind,payload]));
 guards.push(abortUnless(db,'SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_events WHERE id=?)',[id]));
 const event=db.prepare(`INSERT INTO club_coach_events
 (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
 VALUES(?,?,?,?,?,NULL,'system:coach-boundary',?,?,?,?,?,?)`).bind(id,id,hash,term.club_key,term.id,kind,world.generation,world.seasonNumber,56,now,payload);
 const mutation=decision.kind==='renew'
 ?db.prepare('UPDATE club_coach_contracts SET end_season=?,version=version+1 WHERE id=? AND version=? AND closed_at IS NULL').bind(endSeason,term.id,version)
 :db.prepare("UPDATE club_coach_contracts SET closed_at=?,close_reason='expired',version=version+1 WHERE id=? AND version=? AND closed_at IS NULL").bind(now,term.id,version);
 return {world,clubKey:term.club_key,coachId:term.coach_id,kind,eventId:id,annualSalaryBase:term.annual_salary_base,previousVersion:version,endSeason,guards,effects:[...observation.effects,event,mutation,...coachContractInboxStatements(db,term.id,term.club_key,[...observation.events,{id,kind,occurredAt:now}],now)],activityEvents:observation.events};
}

/** Bounded Admin-only season boundary command. One contract per transaction.
 * Called only by the authenticated season archive orchestration. A retry proves the original
 * immutable boundary plus resulting term, not merely an event's existence.
 * Do not interpret funding failure as expiry or alter the agreed wage. */
export async function executeCoachSeasonBoundary(db:Database,session:AdminSession,input:{contractId:string;generation:string;season:number;revision:number},now:number){
 const {contractId,generation,season,revision}=input;
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!uuid.test(contractId)||!uuid.test(generation)||!Number.isSafeInteger(season)||season<1||
 !Number.isSafeInteger(season+1)||!Number.isSafeInteger(revision)||revision<0||!Number.isSafeInteger(now)||now<=0)throw unavailable();
 const access=()=>sessionGuard(db,session,now);
 const scopeSql="SELECT 1 FROM world_state WHERE id=1 AND generation=? AND season_number=? AND revision=? AND day=56 AND phase='active'";
 const scopeArgs=[generation,season,revision];
 const id='coach-boundary:'+await hashText(JSON.stringify([contractId,generation,season]));
 const receiptSql=`SELECT e.kind AS kind,json_extract(e.payload_json,'$.endSeason') AS endSeason
 FROM club_coach_events e JOIN club_coach_contracts c ON c.id=e.contract_id
 JOIN club_coach_invitations i ON i.id=c.invitation_id
 WHERE e.id=? AND e.business_key=e.id AND e.actor_id='system:coach-boundary'
 AND e.contract_id=? AND e.generation=? AND c.generation=e.generation
 AND e.club_key=c.club_key AND e.season=? AND e.day=56
 AND i.status='accepted' AND i.annual_salary_base=c.annual_salary_base
 AND c.version>json_extract(e.payload_json,'$.previousVersion')
 AND ((e.kind='renewed' AND json_extract(e.payload_json,'$.endSeason')=e.season+1
  AND c.end_season>=e.season+1)
 OR (e.kind='contract_expired' AND json_extract(e.payload_json,'$.endSeason')=e.season
  AND c.end_season=e.season AND c.closed_at=e.occurred_at AND c.close_reason='expired'))
 AND (c.first_payday_tick>e.season*56 OR EXISTS(
  SELECT 1 FROM club_coach_verified_paydays v WHERE v.contract_id=c.id AND v.generation=e.generation AND v.season=e.season AND v.day=56))`;
 const args=[id,contractId,generation,season];
 const previous=async()=>{
  const read=await db.batch([access(),abortUnless(db,scopeSql,scopeArgs),db.prepare(receiptSql).bind(...args)]);
  const row=read[2].results[0];
  return row?{contractId,kind:String(row.kind),endSeason:Number(row.endSeason)}:null;
 };
 try{
  const prior=await previous();if(prior)return prior;
  const world=await readWorld(db);
  if(world.generation!==generation||world.seasonNumber!==season||world.revision!==revision||world.day!==56||world.phase!=='active')throw unavailable();
  const plan=await prepareCoachSeasonBoundary(db,contractId,now);
  if(plan.world.generation!==generation||plan.world.revision!==revision||plan.eventId!==id)throw unavailable();
  const cleanup=await prepareBoundaryInvitationCleanup(db,plan.clubKey,plan.world,plan.eventId,now);
  await db.batch([access(),abortUnless(db,scopeSql,scopeArgs),...plan.guards,...cleanup.guards,...plan.effects,...cleanup.effects,
   abortUnless(db,receiptSql+" AND c.annual_salary_base=? AND c.version=? AND c.end_season=? AND e.kind=? AND e.occurred_at=?",
    [...args,plan.annualSalaryBase,plan.previousVersion+1,plan.endSeason,plan.kind,now]),
   economicReconciliationGuard(db)]);
  return {contractId,kind:plan.kind,endSeason:plan.endSeason};
 }catch(error){
  const prior=await previous();if(prior)return prior;
  throw error;
 }
}

/** A standalone final boundary invalidates any pending proposal pinned to
 * the previous contract version. Negotiated acceptance uses the planner,
 * not this executor, so its accepted invitation is never cancelled here. */
async function prepareBoundaryInvitationCleanup(db:Database,clubKey:string,world:WorldV1,boundaryId:string,now:number){
 const fields='id,club_key,inviter_id,candidate_id,license_version,generation,kind,expected_contract_id,expected_contract_version,initial_seasons,annual_salary_base,auto_renew,created_at,expires_at,status,resolved_at';
 const keys=fields.split(',') as (keyof InvitationEvidence)[];
 const sql="SELECT "+fields+" FROM club_coach_invitations WHERE club_key=? AND status='pending'";
 const row=await db.prepare(sql).bind(clubKey).first<InvitationEvidence>();
 if(!row)return {guards:[abortUnless(db,'SELECT 1 WHERE NOT EXISTS('+sql+')',[clubKey])],effects:[] as Statement[]};
 if(now<row.created_at)throw unavailable();
 const status=now>=row.expires_at?'expired':'cancelled';
 const id='coach-invitation-terminal:'+row.id;
 const payload={reason:status==='expired'?'timeout':'stale_authority',boundaryEventId:boundaryId};
 return {guards:[abortUnless(db,'SELECT 1 FROM ('+sql+') WHERE '+keys.map(k=>k+' IS ?').join(' AND '),[clubKey,...keys.map(k=>row[k])])],
 effects:[
  db.prepare("UPDATE club_coach_invitations SET status=?,resolved_at=? WHERE id=? AND status='pending'").bind(status,now,row.id),
  db.prepare(`INSERT INTO club_coach_events
   (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
   VALUES(?,?,?,?,NULL,?,'system:coach-boundary',?,?,?,?,?,?)`).bind(id,id,await hashText(JSON.stringify([row.id,status,boundaryId])),clubKey,row.id,status,world.generation,world.seasonNumber,56,now,JSON.stringify(payload)),
  abortUnless(db,"SELECT 1 FROM club_coach_invitations i JOIN club_coach_events e ON e.invitation_id=i.id WHERE i.id=? AND i.status=? AND i.resolved_at=? AND e.id=? AND e.kind=? AND json_extract(e.payload_json,'$.boundaryEventId')=?",[row.id,status,now,id,status,boundaryId]),
  ...coachInvitationCancelledInboxStatements(db,{id,invitationId:row.id,clubKey,now,status,recipients:[row.inviter_id,row.candidate_id]})
 ]};
}

/** Bounded, resumable preparation of the existing archive action. Never
 * changes the world revision or reports archive success for partial work.
 * Each successful term transition is independently durable. The archive
 * transaction must recheck the complete-cohort predicate. */
export async function prepareCoachBoundariesForArchive(db:Database,session:AdminSession,world:WorldV1,now:number):Promise<Statement[]>{
 if(world.phase!=='active'||world.day!==56||world.seasonNumber<1)throw unavailable();
 const scope=abortUnless(db,"SELECT 1 FROM world_state WHERE id=1 AND generation=? AND season_number=? AND revision=? AND day=56 AND phase='active'",[world.generation,world.seasonNumber,world.revision]);
 const access=sessionGuard(db,session,now);
 // No mutation is attempted on inconsistent old generations or overdue terms.
 const consistent=abortUnless(db,"SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_contracts WHERE closed_at IS NULL AND (generation<>? OR end_season<?))",[world.generation,world.seasonNumber]);
 const rows=await db.batch([access,scope,consistent,db.prepare(
  "SELECT id FROM club_coach_contracts WHERE closed_at IS NULL AND generation=? AND end_season=? ORDER BY club_key,id LIMIT 4").bind(world.generation,world.seasonNumber)]);
 for(const row of rows[3].results){
  if(typeof row.id!=='string')throw unavailable();
  await executeCoachSeasonBoundary(db,session,{contractId:row.id,generation:world.generation,season:world.seasonNumber,revision:world.revision},now);
 }
 // If additional work remains the existing archive action stays pending;
 // a new invocation discovers remaining open terms from canonical storage.
 return prepareCoachSeasonBoundaryGuards(db,world);
}
