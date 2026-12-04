/** D13-I02 authorized read projection. No Training mutation, scheduler,
 * or official sporting-day admission. Revalidate exact evidence before response. */
import type {Database} from '../../database.ts';
import {ApiError} from '../../errors.ts';
import {abortUnless} from '../../atomic-guard.ts';
import type {WorldV1} from '../../types.ts';
import type {ClubSessionIdentity} from '../../club-role-authority.ts';
import {projectPublicFootballerCard,PUBLIC_FOOTBALLER_ATTRIBUTE_KEYS} from '../../footballer-public-projection.ts';
import {prepareClubTrainingRead} from './training-configuration-repository.ts';
import {DEFAULT_TRAINING_GROUPS,trainingProgramCatalog} from './training-catalog.ts';
import {isTrainingDay} from './training-daily.ts';
import {nextDailyBoundary} from './daily-event-policy.ts';
import {progressionDigest} from './private-progression-context.ts';

type SessionDate={season:number;day:number};
type SessionStatus='available'|'frozen'|'break'|'pending_next_season'|'not_scheduled'|'unavailable';
type SessionProjection={status:SessionStatus;nextSession:SessionDate|null;changesApplyFrom:SessionDate|null};
type EventHeader={day:number;source_revision:number;phase:string};
const permanentIds=new Set<string>(DEFAULT_TRAINING_GROUPS.map(g=>g.id));
const nextTrainingDay=(after:number)=>Array.from({length:56-after},(_,i)=>after+i+1).find(isTrainingDay);
/** Calendar dates are sporting coordinates, not wall-clock promises.
 * Only the durable F4 header establishes a frozen destination. Pending or
 * inconsistent evidence fails closed for applicability; I07 must certify
 * post-cutoff writes and temporal integration separately. */
export function projectTrainingSession(world:WorldV1,headers:readonly EventHeader[]):SessionProjection{
 const unavailable:SessionProjection={status:'unavailable',nextSession:null,changesApplyFrom:null};
 if(world.seasonNumber===0)return headers.length?unavailable:{status:'not_scheduled',nextSession:null,changesApplyFrom:null};
 if(world.phase==='closed'||world.day===56)return headers.length?unavailable:{status:'pending_next_season',nextSession:null,changesApplyFrom:null};
 const boundary=nextDailyBoundary(world);
 if(headers.some(h=>h.day!==boundary.target.day||h.source_revision!==world.revision)||headers.length>1)return unavailable;
 const day=nextTrainingDay(world.day);
 if(day===undefined)return {status:'pending_next_season',nextSession:null,changesApplyFrom:null};
 const nextSession={season:boundary.target.season,day};
 const header=headers[0];
 if(header&&header.day===day){
  if(header.phase==='Pending')return {...unavailable,nextSession};
  if(!['Frozen','Processing','Reconciliation','Completed'].includes(header.phase))return unavailable;
  const following=nextTrainingDay(day);
  return {status:'frozen',nextSession,changesApplyFrom:following===undefined?null:{season:world.seasonNumber,day:following}};
 }
 return {status:day===boundary.target.day?'available':'break',nextSession,changesApplyFrom:nextSession};
}
export function trainingReadError(error:unknown):ApiError{
 if(error instanceof ApiError){
  if(error.status===401)return new ApiError(401,'authentication_required');
  if(error.status===403)return new ApiError(403,'training_access_denied');
  if(error.status===400&&['invalid_club_key','invalid_training_request'].includes(error.code))return error;
  if(error.status===409)return new ApiError(409,'training_state_changed');
  if(error.status===404&&error.code==='club_not_found')return error;
 }
 // abortUnless deliberately inserts impossible world id=2 on stale evidence.
 // Do not classify arbitrary D1/storage failures as concurrency conflicts.
 if(error instanceof Error&&/CHECK constraint failed:\s*id\s*=\s*1\b/i.test(error.message))
  return new ApiError(409,'training_state_changed');
 return new ApiError(503,'training_unavailable');
}
/** Internal exact read snapshot shared by GET and POST; do not expose its guards or raw evidence. */
export async function preparePrivateTrainingProjection(db:Database,session:ClubSessionIdentity,clubKey:string,now:number){
 if(!/^[A-Z]{2,3}-[1-9][0-9]?$/.test(clubKey))throw new ApiError(400,'invalid_club_key');
 const p=await prepareClubTrainingRead(db,session,clubKey,now),{e,c}=p,w=e.world;
 // Same guarded transaction establishes exact roster/config/authority and
 // reads the bounded current-season F4 header set. No Training writes.
 const headerSql=`SELECT day,source_revision,phase FROM progression_daily_events
 WHERE generation=? AND season=? AND (day>? OR phase<>'Completed')`;
 const args=[w.generation,w.seasonNumber,w.day];
 const result=await db.batch([...p.guards,db.prepare(headerSql+' ORDER BY day').bind(...args)]);
 const headers=result.at(-1)!.results as unknown as EventHeader[];
 const cutoffGuard=abortUnless(db,`SELECT 1 WHERE (SELECT COUNT(*) FROM (${headerSql}))=?
 AND NOT EXISTS(SELECT 1 FROM (${headerSql}) h LEFT JOIN json_each(?) j ON json_extract(j.value,'$.day')=h.day
 WHERE j.value IS NULL OR h.source_revision IS NOT json_extract(j.value,'$.source_revision') OR h.phase IS NOT json_extract(j.value,'$.phase'))`,
 [...args,headers.length,...args,JSON.stringify(headers)]);
 const sessionProjection=projectTrainingSession(w,headers);
 const authority={canRead:true,canEdit:e.canEdit,role:e.canEdit?'effective_coach':'president_read_only'};
 // Comparison fingerprints only, not credentials or authorization claims.
 // Scope to the authenticated session; never expose raw world/roster/episode
 // identifiers. I03 must recompute from current authoritative evidence.
 const scope=['fc-training-read-v1',session.actor.id,session.digest,clubKey];
 const [token,worldEpoch,roster]=await Promise.all([
  progressionDigest([...scope,'version',w,p.committedRevision,c,e.rosterHash,e.rosterFacts,authority,headers,sessionProjection]),
  progressionDigest([...scope,'epoch',w.generation]),
  Promise.all(e.roster.map(async (player,i)=>{
   const fact=e.rosterFacts[i],stored=JSON.parse(fact.payload_json);
   const card=projectPublicFootballerCard(stored,{publicId:player.playerId,currentAge:stored.age});
   if(card.age===undefined)throw Error('missing canonical player age');
   return {id:player.playerId,displayName:card.display_name,nationality:card.nationality,age:card.age,
    affiliationToken:await progressionDigest([...scope,'affiliation',player.playerId,player.affiliationEpisode]),
    primaryPosition:player.primaryPosition,secondaryPositions:[...player.secondaryPositions],
    attributes:Object.fromEntries(PUBLIC_FOOTBALLER_ATTRIBUTE_KEYS.map(k=>[k,player.attributes[k]]))};
  }))
 ]);
 const configuration=p.needsReconciliation?{status:'reconciliation_required' as const}:{
  status:'ready' as const,groups:c.groups.map(g=>({id:g.id,name:g.name,permanent:permanentIds.has(g.id),program:g.program})),
  assignments:c.assignments.map(a=>({playerId:a.playerId,groupId:a.groupId,individual:a.individual.mode==='Position'
   ?{mode:'Position' as const,position:a.individual.position}:{mode:'Focus' as const,attribute:a.individual.attribute}}))
 };
 const training={clubKey,authority,version:{token,worldEpoch},session:sessionProjection,configuration,roster,catalog:{programs:trainingProgramCatalog()}};
 return {p,headers,cutoffGuard,training};
}
export async function readPrivateTraining(db:Database,session:ClubSessionIdentity,clubKey:string,now:number){
 return (await preparePrivateTrainingProjection(db,session,clubKey,now)).training;
}
