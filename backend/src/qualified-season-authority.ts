/** #841: season-neutral owner approval and verified snapshot reader.
 * No HTTP route or live season activation is introduced here. The approval
 * writer independently replays the predecessor once, then atomically records
 * immutable approval + attestation + authenticated operation. A future reader
 * checks that attestation and exact closed archive instead of recursively
 * replaying the entire history. Bare snapshot/approval rows are NOT authority.
 */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import type {AdminSession} from './auth.ts';
import {abortUnless,sessionGuard,replay,type Outcome} from './command-guards.ts';
import {parsePrepareRequest,parseIdempotencyKey} from './command-contract.ts';
import {readWorld} from './world-repository.ts';
import {canonicalHash,snapshotHashes,validateApprovedSnapshot,type ApprovedSnapshot} from './catalogue-snapshot.ts';
import {serverCanonicalCatalogue} from './approved-season-one.ts';
import {verifyLineupSeasonArchiveV1} from './lineup-season-archive-proof.ts';
import {membershipCandidateFromProgression} from './domain/qualification/next-season-membership.ts';
import {proposeHolderAllocation} from './domain/qualification/international-holder-allocation-proposal.ts';
import {buildQualificationReviewPacket} from './domain/qualification/qualification-review-packet.ts';
import {rewardCalendarEnrollment} from './reward-calendar-gate.ts';
import {reviewInternationalHolders} from './domain/qualification/international-holder-review.ts';
import {buildQualifiedSeasonSnapshot} from './season-two-snapshot.ts';
import {readClosedSeasonHistory} from './season-archive-read.ts';

const invalid=():never=>{throw new ApiError(422,'qualification_evidence_invalid')};
const stale=():never=>{throw new ApiError(409,'stale_world')};
const hex=/^[a-f0-9]{64}$/;
const command='approve-qualified-season-v1';
const sameWorld=(a:WorldV1,b:WorldV1)=>a.generation===b.generation&&a.revision===b.revision&&
 a.seasonNumber===b.seasonNumber&&a.day===b.day&&a.phase===b.phase;
const approvalHash=(actor:string,generation:string,revision:number,snapshotHash:string)=>
 canonicalHash({command,actor,expectedGeneration:generation,expectedRevision:revision,snapshotHash});
export function assertViewedSeason(current:WorldV1,view:WorldV1){
 if(current.generation!==view.generation||current.revision!==view.revision||
  !Number.isSafeInteger(view.seasonNumber)||view.seasonNumber<1||view.seasonNumber>current.seasonNumber||
  (current.seasonNumber===view.seasonNumber?!sameWorld(current,view):view.phase!=='closed'||view.day!==56))
  stale();
}
type QualificationManifest={schemaVersion:1;season:number;sourceSeason:number;sourceArchiveHash:string;policyId:'int24ChampionAwareV1';
 bindings:readonly {competitionId:string;clubIds:readonly string[]}[]};
interface AttestedApproval {
 generation:string;target_season:number;source_archive_hash:string;snapshot_hash:string;snapshot_json:string;
 approved_by:string;approved_at:number;source_summary_hash:string;operation_id:string;
 request_hash:string;account_id:string;expected_revision:number;resulting_revision:number;outcome_json:string;
 operation_created_at:number;operation_command:string;operation_generation:string;
 archive_hash:string;calendar_hash:string;results_hash:string;knockout_hash:string;results_count:number;days_count:number;ties_count:number;
 summary_hash:string;archive_generation:string;summary_generation:string;summary_archive_hash:string;
 close_hash:string;close_status:string;prepare_hash:string|null;prepare_status:string;
}
export async function qualifiedManifestSnapshot(value:unknown,target:number,sourceArchiveHash:string,snapshotHash:string):Promise<ApprovedSnapshot>{
 try{
  const m=value as QualificationManifest;
  if(!m||typeof m!=='object'||Object.keys(m).sort().join(',')!=='bindings,policyId,schemaVersion,season,sourceArchiveHash,sourceSeason'||
    m.schemaVersion!==1||!Number.isSafeInteger(target)||target<3||m.season!==target||m.sourceSeason!==target-1||
    m.policyId!=='int24ChampionAwareV1'||!hex.test(sourceArchiveHash)||m.sourceArchiveHash!==sourceArchiveHash||
    !hex.test(snapshotHash)||await canonicalHash(m)!==snapshotHash||!Array.isArray(m.bindings)||
    m.bindings.some(b=>!b||Object.keys(b).sort().join(',')!=='clubIds,competitionId'))return invalid();
  const catalogue=serverCanonicalCatalogue();
  const versions=new Map(catalogue.competitions.map(c=>[c.id,c.rulesVersion]));
  const bindings=m.bindings.map(b=>{
   const rulesVersion=versions.get(b.competitionId);if(!rulesVersion)return invalid();
   return {competitionId:b.competitionId,rulesVersion,clubIds:b.clubIds};
  });
  const hashes=await snapshotHashes(bindings,catalogue);
  return await validateApprovedSnapshot({manifestVersion:1,approvalReference:'qualified-season-owner-approval:'+snapshotHash,bindings,...hashes},catalogue);
 }catch{return invalid()}
}
/** Reader requires a closed predecessor, a verified server approval, and an
 * independently completed preparation receipt. It never writes or activates.
 */
export async function loadQualifiedSeasonAuthority(db:Database,view:WorldV1):Promise<{snapshot:ApprovedSnapshot;guards:Statement[]}>{
 return loadAttestedQualification(db,view,false);
}
/** Only the current closed predecessor may authorize preparation. Pending
 * approval is never valid authority for public/active sporting reads. */
export async function loadQualifiedSeasonPreparationAuthority(db:Database,world:WorldV1){
 return loadAttestedQualification(db,world,true);
}
async function loadAttestedQualification(db:Database,view:WorldV1,pending:boolean){
 const current=await readWorld(db);assertViewedSeason(current,view);
 const target=pending?view.seasonNumber+1:view.seasonNumber;
 if(target<3||!Number.isSafeInteger(target)||target>1000000000)return invalid();
 if(pending&&(!sameWorld(current,view)||view.phase!=='closed'||view.day!==56))return invalid();
 const row=await db.prepare(`SELECT a.*,p.source_summary_hash,p.operation_id,
  o.request_hash,o.account_id,o.expected_revision,o.resulting_revision,o.outcome_json,
  o.created_at AS operation_created_at,o.command AS operation_command,o.generation AS operation_generation,
  ar.archive_hash,ar.calendar_hash,ar.results_hash,ar.knockout_hash,ar.results_count,ar.days_count,ar.ties_count,
  ar.generation AS archive_generation,s.summary_hash,s.generation AS summary_generation,s.archive_hash AS summary_archive_hash,
  c.receipt_hash AS close_hash,c.status AS close_status,n.receipt_hash AS prepare_hash,n.status AS prepare_status
  FROM season_membership_approvals a JOIN season_membership_approval_proofs p USING(generation,target_season)
  JOIN admin_operations o ON o.id=p.operation_id
  JOIN season_archives ar ON ar.season_number=a.target_season-1
  JOIN season_archive_summaries s ON s.season_number=ar.season_number
  JOIN season_admin_events c ON c.season_number=ar.season_number AND c.event_id='season:close' AND c.kind='close-season'
  JOIN season_admin_events n ON n.season_number=ar.season_number AND n.event_id='season:next-prepare' AND n.kind='prepare-next-season'
  WHERE a.generation=? AND a.target_season=?`).bind(view.generation,target).first<AttestedApproval>();
 if(!row||row.generation!==view.generation||row.target_season!==target||
  row.archive_generation!==view.generation||row.summary_generation!==view.generation||row.operation_generation!==view.generation||
  row.operation_command!==command||row.account_id!==row.approved_by||row.operation_created_at!==row.approved_at||
  !Number.isSafeInteger(row.expected_revision)||row.expected_revision<0||row.resulting_revision!==row.expected_revision+1||
  (pending?row.resulting_revision>view.revision:row.resulting_revision>=view.revision)||row.results_count!==4082||row.days_count!==56||row.ties_count!==54||
  ![row.calendar_hash,row.results_hash,row.knockout_hash,row.source_summary_hash,row.snapshot_hash,row.source_archive_hash].every(x=>hex.test(x))||
  row.archive_hash!==row.source_archive_hash||row.summary_archive_hash!==row.archive_hash||
  row.summary_hash!==row.source_summary_hash||row.close_status!=='completed'||row.close_hash!==row.archive_hash||
  (pending?(row.prepare_status!=='scheduled'||row.prepare_hash!==null):(row.prepare_status!=='completed'||row.prepare_hash!==row.snapshot_hash))||
  await canonicalHash({schemaVersion:1,season:target-1,generation:view.generation,
   calendarHash:row.calendar_hash,resultsHash:row.results_hash,knockoutHash:row.knockout_hash,
   resultsCount:4082,daysCount:56,tiesCount:54})!==row.archive_hash||
  await approvalHash(row.approved_by,row.generation,row.expected_revision,row.snapshot_hash)!==row.request_hash)return invalid();
 let manifest:unknown,outcome:Outcome;
 try{manifest=JSON.parse(row.snapshot_json);outcome=JSON.parse(row.outcome_json)}catch{return invalid()}
 if(outcome?.operationId!==row.operation_id||outcome?.world?.generation!==view.generation||
  outcome.world.revision!==row.resulting_revision||outcome.world.seasonNumber!==target-1||
  outcome.world.phase!=='closed'||outcome.world.day!==56)return invalid();
 const snapshot=await qualifiedManifestSnapshot(manifest,target,row.archive_hash,row.snapshot_hash);
 // Published season bytes are compared independently by loadSeasonSportingEvidence.
 const guards=[
  abortUnless(db,`SELECT 1 FROM season_membership_approvals a JOIN season_membership_approval_proofs p USING(generation,target_season)
   WHERE a.generation=? AND a.target_season=? AND a.source_archive_hash=? AND a.snapshot_hash=? AND a.snapshot_json=?
   AND a.approved_by=? AND a.approved_at=? AND p.source_summary_hash=? AND p.operation_id=?`,
   [row.generation,row.target_season,row.source_archive_hash,row.snapshot_hash,row.snapshot_json,row.approved_by,row.approved_at,row.source_summary_hash,row.operation_id]),
  abortUnless(db,`SELECT 1 FROM admin_operations WHERE id=? AND generation=? AND command=? AND request_hash=? AND outcome_json=?`,
   [row.operation_id,row.generation,command,row.request_hash,row.outcome_json]),
  abortUnless(db,`SELECT 1 FROM season_archives ar JOIN season_archive_summaries s USING(season_number)
   JOIN season_admin_events c ON c.season_number=ar.season_number AND c.event_id='season:close'
   JOIN season_admin_events n ON n.season_number=ar.season_number AND n.event_id='season:next-prepare'
   WHERE ar.season_number=? AND ar.generation=? AND ar.archive_hash=? AND s.generation=ar.generation
   AND s.archive_hash=ar.archive_hash AND s.summary_hash=? AND c.status='completed' AND c.receipt_hash=ar.archive_hash
   AND n.kind='prepare-next-season' AND n.status=? AND n.receipt_hash IS ?`,
   [target-1,row.generation,row.archive_hash,row.source_summary_hash,row.prepare_status,row.prepare_hash])
 ];
 if(!sameWorld(await readWorld(db),current))return stale();
 return {snapshot,guards,snapshotHash:row.snapshot_hash,sourceArchiveHash:row.archive_hash};
}
/** Rebuild candidate from independently verified sporting evidence. An existing
 * archived S2 without a new attestation can safely be approved by this path;
 * no inferred legacy results or automatic database writes.
 */
export async function readQualifiedSeasonCandidate(db:Database){
 const world=await readWorld(db);
 if(world.seasonNumber<2||world.phase!=='closed'||world.day!==56||(!Number.isSafeInteger(world.seasonNumber+1)||world.seasonNumber>=1000000000))
  throw new ApiError(409,'qualification_prerequisites');
 const proof=await verifyLineupSeasonArchiveV1(db,world);
 const closed=await readClosedSeasonHistory(db,world.seasonNumber);
 if(closed.archiveHash!==proof.archiveHash||await canonicalHash(closed.summary)!==proof.summaryHash)return invalid();
 const candidate=membershipCandidateFromProgression(proof.history.progression);
 const holderReview=reviewInternationalHolders(proof.history.progression,candidate);
 const snapshot=await buildQualifiedSeasonSnapshot(proof.archiveHash,candidate,holderReview);
 if(snapshot.season!==world.seasonNumber+1)return invalid();
 if(!sameWorld(await readWorld(db),world))return stale();
 return {world,proof,snapshot,candidate,holderReview};
}
/** Protected server primitive, not wired to live activation or a new route.
 * The caller must enforce existing Origin/CSRF and owner authorization.
 */
export async function approveQualifiedSeasonSnapshot(db:Database,session:AdminSession,input:unknown,keyInput:string,now:number):Promise<Outcome>{
 if(!input||typeof input!=='object'||Array.isArray(input)||!Number.isSafeInteger(now)||now<=0)return invalid();
 const v=input as Record<string,unknown>;
 if(Object.keys(v).sort().join(',')!=='expectedGeneration,expectedRevision,snapshotHash'||typeof v.snapshotHash!=='string'||!hex.test(v.snapshotHash))return invalid();
 const cmd=parsePrepareRequest({expectedGeneration:v.expectedGeneration,expectedRevision:v.expectedRevision});
 const key=parseIdempotencyKey(keyInput),hash=await approvalHash(session.actor.id,cmd.expectedGeneration,cmd.expectedRevision,v.snapshotHash);
 const saved=await replay(db,session,cmd,key,hash,now);if(saved)return saved;
 const before=await readWorld(db);
 if(before.generation!==cmd.expectedGeneration||before.revision!==cmd.expectedRevision)return stale();
 if(before.revision===Number.MAX_SAFE_INTEGER)return invalid();
 const {world,proof,snapshot}=await readQualifiedSeasonCandidate(db);
 if(!sameWorld(before,world)||snapshot.snapshotHash!==v.snapshotHash)return stale();
 const {snapshotHash,status,readyForActivation,...manifest}=snapshot;
 await qualifiedManifestSnapshot(manifest,snapshot.season,proof.archiveHash,snapshotHash);
 const existing=await db.prepare('SELECT target_season FROM season_membership_approvals WHERE generation=? AND target_season=?')
  .bind(world.generation,snapshot.season).first();
 if(existing)throw new ApiError(409,'qualification_already_approved');
 const outcome:Outcome={world:{...world,revision:world.revision+1},operationId:crypto.randomUUID()};
 try{
  await db.batch([
   sessionGuard(db,session,now),
   abortUnless(db,"SELECT 1 FROM world_state WHERE id=1 AND generation=? AND revision=? AND season_number=? AND phase='closed' AND day=56",[world.generation,world.revision,world.seasonNumber]),
   ...proof.guards,
   abortUnless(db,"SELECT 1 FROM season_archives a JOIN season_archive_summaries s USING(season_number) JOIN season_admin_events c ON c.season_number=a.season_number AND c.event_id='season:close' WHERE a.season_number=? AND a.generation=? AND a.archive_hash=? AND s.generation=a.generation AND s.archive_hash=a.archive_hash AND s.summary_hash=? AND s.summary_json=? AND c.status='completed' AND c.receipt_hash=a.archive_hash",[world.seasonNumber,world.generation,proof.archiveHash,proof.summaryHash,proof.summaryJson]),
   db.prepare('INSERT INTO season_membership_approvals(generation,target_season,source_archive_hash,snapshot_hash,snapshot_json,approved_by,approved_at) VALUES(?,?,?,?,?,?,?)').bind(world.generation,snapshot.season,proof.archiveHash,snapshotHash,JSON.stringify(manifest),session.actor.id,now),
   db.prepare('UPDATE world_state SET revision=revision+1 WHERE id=1 AND generation=? AND revision=?').bind(world.generation,world.revision),
   db.prepare('INSERT INTO admin_operations(id,generation,idempotency_key,request_hash,account_id,command,expected_revision,resulting_revision,outcome_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(outcome.operationId,world.generation,key,hash,session.actor.id,command,world.revision,outcome.world.revision,JSON.stringify(outcome),now),
   db.prepare('INSERT INTO season_membership_approval_proofs(generation,target_season,source_summary_hash,operation_id) VALUES(?,?,?,?)').bind(world.generation,snapshot.season,proof.summaryHash,outcome.operationId)
  ]);return outcome;
 }catch{
  const winner=await replay(db,session,cmd,key,hash,now);if(winner)return winner;
  if(!sameWorld(await readWorld(db),world))return stale();
  throw new ApiError(503,'qualification_unavailable');
 }
}

/** Same allowlisted review packet as S2; never expose proof internals. */
export async function readQualifiedSeasonReview(db:Database){
 const {world,proof,snapshot,candidate,holderReview}=await readQualifiedSeasonCandidate(db);
 const holderProposal=proposeHolderAllocation(candidate,holderReview);
 const review=await buildQualificationReviewPacket(proof.archiveHash,candidate,holderReview);
 const row=await db.prepare('SELECT snapshot_hash,approved_at FROM season_membership_approvals WHERE generation=? AND target_season=?').bind(world.generation,snapshot.season).first<{snapshot_hash:string;approved_at:number}>();
 if(row){
  const authority=await loadQualifiedSeasonPreparationAuthority(db,world);
  if(authority.snapshotHash!==snapshot.snapshotHash||row.snapshot_hash!==snapshot.snapshotHash)return invalid();
 }
 const prior=await db.prepare("SELECT COUNT(*) AS n FROM season_admin_events WHERE season_number=? AND kind='settle-rewards'").bind(world.seasonNumber).first<{n:number}>();
 if(!prior||![0,2].includes(prior.n))return invalid();
 const reasons:string[]=row?[]:['next-season-owner-approval-required'];
 try{
  const enrollment=await rewardCalendarEnrollment(db,{...world,seasonNumber:snapshot.season,day:0,phase:'preparing'});
  if(prior.n===2&&!enrollment.enrolled)reasons.push('reward_budget_invalid');
 }catch(error){if(error instanceof ApiError&&error.code==='reward_budget_invalid')reasons.push(error.code);else throw error;}
 if(!sameWorld(await readWorld(db),world))return stale();
 return {world,activation:{targetSeason:snapshot.season,ready:reasons.length===0,blockingReasons:reasons},
  sourceArchiveHash:proof.archiveHash,candidate,holderReview,holderProposal,snapshot,review,
  approval:row?{snapshotHash:row.snapshot_hash,approvedAt:row.approved_at}:null,requiresOwnerQualificationReview:!row};
}
