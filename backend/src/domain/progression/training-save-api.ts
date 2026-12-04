/** D13-I03 prospective Save; official training admission remains HOLD.
 * The existing revision store is the sole configuration authority. */
import type {Database} from '../../database.ts';
import {ApiError} from '../../errors.ts';
import type {ClubSessionIdentity} from '../../club-role-authority.ts';
import {commitPreparedTrainingSave} from './training-configuration-repository.ts';
import {preparePrivateTrainingProjection,trainingReadError} from './training-read-api.ts';
import {materializeTrainingSaveDraft,type TrainingSaveRequest} from './training-save-request.ts';
import {progressionDigest} from './private-progression-context.ts';

type Snapshot=Awaited<ReturnType<typeof preparePrivateTrainingProjection>>;
type Receipt={request_hash:string;base_revision:number;result_revision:number};
const conflict=(code:string)=>new ApiError(409,code);
function requireCoach(snapshot:Snapshot){
 if(!snapshot.training.authority.canEdit)throw new ApiError(403,'training_write_denied');
}
function response(snapshot:Snapshot,replayed:boolean,changed:boolean){
 return {save:{status:changed?'saved' as const:'unchanged' as const,replayed},training:snapshot.training};
}
export function trainingWriteError(error:unknown):ApiError{
 if(error instanceof ApiError){
  if(error.status===401)return new ApiError(401,'authentication_required');
  if(error.status===403)return new ApiError(403,error.code==='csrf_forbidden'?'invalid_csrf_token':error.code==='origin_forbidden'?'origin_forbidden':'training_write_denied');
  if(error.status===400)return new ApiError(400,error.code==='invalid_club_key'?'invalid_club_key':'invalid_training_request');
  if(error.status===413)return new ApiError(413,'request_too_large');
  if(error.status===415)return new ApiError(415,'json_required');
  if(error.status===422)return new ApiError(422,'invalid_training_configuration');
  if(error.status===409&&['training_version_conflict','training_roster_changed','training_cutoff_changed','training_reconciliation_required','idempotency_conflict'].includes(error.code))return error;
 }
 if(trainingReadError(error).status===409||error instanceof Error&&/stale training revision/i.test(error.message))return conflict('training_version_conflict');
 return new ApiError(503,'training_unavailable');
}
export async function savePrivateTraining(db:Database,session:ClubSessionIdentity,clubKey:string,now:number,input:TrainingSaveRequest){
 let initial:Snapshot,preflightConflict=false;
 try{initial=await preparePrivateTrainingProjection(db,session,clubKey,now)}
 catch(error){
  if(trainingReadError(error).status!==409)throw error;
  preflightConflict=true;
  initial=await preparePrivateTrainingProjection(db,session,clubKey,now);
 }
 requireCoach(initial);
 const generation=initial.p.e.world.generation,actor=session.actor.id;
 const [keyHash,requestHash]=await Promise.all([
  progressionDigest(['fc-training-save-key-v1',generation,clubKey,actor,input.requestKey]),
  progressionDigest(['fc-training-save-request-v1',input.expectedVersion,input.configuration])
 ]);
 const lookup=()=>db.prepare('SELECT request_hash,base_revision,result_revision FROM club_training_save_receipts WHERE generation=? AND club_key=? AND actor_id=? AND request_key_hash=?')
  .bind(generation,clubKey,actor,keyHash).first<Receipt>();
 async function replay(snapshot:Snapshot,receipt:Receipt){
  requireCoach(snapshot);
  if(snapshot.p.e.world.generation!==generation)throw conflict('training_version_conflict');
  // Receipt is immutable. Recheck authority/roster/revision/cutoff after
  // lookup; return only the currently authorized projection.
  await db.batch([...snapshot.p.guards,snapshot.cutoffGuard]);
  if(receipt.request_hash!==requestHash)throw conflict('idempotency_conflict');
  return response(snapshot,true,receipt.result_revision!==receipt.base_revision);
 }
 const prior=await lookup();
 if(prior){
  try{return await replay(initial,prior)}catch(error){
   if(error instanceof ApiError||trainingReadError(error).status!==409)throw error;
   return replay(await preparePrivateTrainingProjection(db,session,clubKey,now),prior);
  }
 }
 if(preflightConflict)throw conflict('training_version_conflict');
 if(initial.training.version.token!==input.expectedVersion)throw conflict('training_version_conflict');
 if(initial.p.needsReconciliation)throw conflict('training_reconciliation_required');
 // Temporary I07 fence: no new write while F4 cutoff evidence is present
 // or cannot be certified. Replays remain allowed. No contract writer lock.
 if(initial.headers.length||initial.training.session.status==='unavailable')throw conflict('training_cutoff_changed');
 const next=materializeTrainingSaveDraft(input,initial.p.c,initial.p.e.roster);
 try{
  await commitPreparedTrainingSave(db,session,initial.p,next,initial.cutoffGuard,keyHash,requestHash);
 }catch(error){
  // A concurrent duplicate or ambiguous commit may have succeeded. A
  // receipt is the only success proof; never retry the write automatically.
  const current=await preparePrivateTrainingProjection(db,session,clubKey,now);
  requireCoach(current);
  if(current.p.e.world.generation!==generation)throw conflict('training_version_conflict');
  const winner=await lookup();
  if(winner)return replay(current,winner);
  if(current.headers.length||current.training.session.status==='unavailable')throw conflict('training_cutoff_changed');
  if(current.p.needsReconciliation)throw conflict('training_reconciliation_required');
  if(current.p.e.rosterHash!==initial.p.e.rosterHash)throw conflict('training_roster_changed');
  if(current.training.version.token!==initial.training.version.token)throw conflict('training_version_conflict');
  throw error;
 }
 const current=await preparePrivateTrainingProjection(db,session,clubKey,now);
 requireCoach(current);
 if(current.p.e.world.generation!==generation)throw conflict('training_version_conflict');
 return response(current,false,next.revision!==initial.p.c.revision);
}
