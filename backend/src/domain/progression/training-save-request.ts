/** D13-I03 strict wire decoder. Not an HTTP route and not a write authority.
 * Caller must authenticate, verify Origin/CSRF, and bind to exact evidence. */
import {ApiError} from '../../errors.ts';
import {isTrainingProgram} from './training-catalog.ts';
import {normalizeTrainingGroupName,prepareTrainingConfigurationSave,type IndividualTraining,type TrainingGroup,type TrainingConfiguration,type TrainingRosterPlayer} from './training-configuration.ts';

export const TRAINING_SAVE_MAX_BYTES=256*1024;
const invalid=()=>new ApiError(400,'invalid_training_request');
function object(value:unknown,keys:readonly string[]):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||keys.some(k=>!Object.hasOwn(value,k)))throw invalid();
 return value as Record<string,unknown>;
}
function identifier(value:unknown):string{
 if(typeof value!=='string'||!value||value!==value.trim()||value!==value.normalize('NFC')||/[\p{Cc}\p{Cs}]/u.test(value))throw invalid();
 return value;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type TrainingSaveRequest=Readonly<{expectedVersion:string;requestKey:string;configuration:Readonly<{groups:readonly TrainingGroup[];assignments:readonly Readonly<{playerId:number;groupId:string;individual:IndividualTraining}>[]}>}>;
export function parseTrainingSaveRequest(body:unknown,key:unknown):TrainingSaveRequest{
 const b=object(body,['expectedVersion','configuration']);
 if(typeof key!=='string'||!uuid.test(key)||typeof b.expectedVersion!=='string'||!/^[a-f0-9]{64}$/.test(b.expectedVersion))throw invalid();
 const config=object(b.configuration,['groups','assignments']);
 if(!Array.isArray(config.groups)||config.groups.length<4||config.groups.length>8||!Array.isArray(config.assignments))throw invalid();
 const groups=config.groups.map((raw:unknown):TrainingGroup=>{
  const g=object(raw,['id','name','program']);
  if(!isTrainingProgram(g.program))throw invalid();
  let name:string;try{name=normalizeTrainingGroupName(g.name)}catch{throw invalid()}
  return {id:identifier(g.id),name,program:g.program};
 });
 const assignments=config.assignments.map((raw:unknown)=>{
  const a=object(raw,['playerId','groupId','individual']);
  if(typeof a.playerId!=='number'||!Number.isSafeInteger(a.playerId)||a.playerId<1)throw invalid();
  const mode=(a.individual as {mode?:unknown}|null)?.mode;
  let individual:IndividualTraining;
  if(mode==='Position'){const i=object(a.individual,['mode','position']);individual={mode,position:identifier(i.position)};}
  else if(mode==='Focus'){const i=object(a.individual,['mode','attribute']);individual={mode,attribute:identifier(i.attribute)};}
  else throw invalid();
  return {playerId:a.playerId,groupId:identifier(a.groupId),individual};
 }).sort((a,b)=>a.playerId-b.playerId);
 return {expectedVersion:b.expectedVersion,requestKey:key.toLowerCase(),configuration:{groups,assignments}};
}
/** Bind the allowlisted request to server-owned affiliation episodes. No
 * request field can set revision, world, player attributes or membership. */
export function materializeTrainingSaveDraft(request:TrainingSaveRequest,current:TrainingConfiguration,roster:readonly TrainingRosterPlayer[]){
 const membership=new Map(roster.map(p=>[p.playerId,p.affiliationEpisode]));
 try{
  return prepareTrainingConfigurationSave(current,{clubKey:current.clubKey,revision:current.revision,groups:request.configuration.groups,
   assignments:request.configuration.assignments.map(a=>{
    const affiliationEpisode=membership.get(a.playerId);if(affiliationEpisode===undefined)throw Error('invalid training member');
    return {...a,affiliationEpisode};
   })},roster);
 }catch{throw new ApiError(422,'invalid_training_configuration')}
}
