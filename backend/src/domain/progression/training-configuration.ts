/** Pure club-owned configuration rules, no database writes or authority claims.
 * Roster evidence comes from the future canonical affiliation lifecycle adapter.
 * An episode identifier remains unchanged for contiguous same-club renewal but
 * changes on departure/re-entry; contract ID alone is NOT an episode ID. */
import {PROGRESSION_ATTRIBUTES} from './attribute-xp.ts';
import {validateProgressionAttributes} from './position-allocation.ts';
import {DEFAULT_TRAINING_GROUPS,defaultTrainingGroup,isTrainingProgram,type TrainingProgram} from './training-catalog.ts';
export type IndividualTraining=Readonly<{mode:'Position';position:string}|{mode:'Focus';attribute:string}>;
export type TrainingGroup=Readonly<{id:string;name:string;program:TrainingProgram}>;
export type TrainingAssignment=Readonly<{playerId:number;affiliationEpisode:string;groupId:string;individual:IndividualTraining}>;
export type TrainingRosterPlayer=Readonly<{playerId:number;affiliationEpisode:string;primaryPosition:string;secondaryPositions:readonly string[];attributes:Readonly<Record<string,number>>}>;
export type TrainingConfiguration=Readonly<{clubKey:string;revision:number;groups:readonly TrainingGroup[];assignments:readonly TrainingAssignment[]}>;
const check=(condition:unknown,message:string)=>{if(!condition)throw Error(message);};
const whole=(n:number,min=0)=>Number.isSafeInteger(n)&&n>=min;
const clean=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s===s.trim()&&s===s.normalize('NFC');
const validClub=(s:string)=>/^[A-Z]{2,3}-[1-9][0-9]?$/.test(s);
const defaultIds=new Set<string>(DEFAULT_TRAINING_GROUPS.map(g=>g.id));
const primary=(p:TrainingRosterPlayer):IndividualTraining=>({mode:'Position',position:p.primaryPosition});
function rosterMap(roster:readonly TrainingRosterPlayer[]){
 const map=new Map<number,TrainingRosterPlayer>();
 for(const p of roster){
  check(whole(p.playerId,1)&&clean(p.affiliationEpisode)&&!map.has(p.playerId),'invalid or duplicate training roster');
  defaultTrainingGroup(p.primaryPosition);
  check(Array.isArray(p.secondaryPositions)&&p.secondaryPositions.length<=5&&!p.secondaryPositions.includes(p.primaryPosition)&&new Set(p.secondaryPositions).size===p.secondaryPositions.length,'invalid natural roles');
  for(const role of p.secondaryPositions)defaultTrainingGroup(role);
  validateProgressionAttributes(p.attributes);map.set(p.playerId,p);
 }
 return map;
}
/** Normalize user-provided custom names; canonical names and IDs remain stable. */
export function normalizeTrainingGroupName(value:unknown):string{
 if(typeof value!=='string'||/[\p{Cc}\p{Cs}]/u.test(value))throw Error('invalid training group name');
 const name=value.trim().normalize('NFC');
 check([...name].length>=1&&[...name].length<=32,'invalid training group name');
 return name;
}
function groupsMap(groups:readonly TrainingGroup[]){
 check(groups.length>=4&&groups.length<=8,'invalid training group count');
 const map=new Map<string,TrainingGroup>(),names=new Set<string>();
 for(const g of groups){
  check(clean(g.id)&&!/[\p{Cc}\p{Cs}]/u.test(g.id)&&clean(g.name)&&normalizeTrainingGroupName(g.name)===g.name&&isTrainingProgram(g.program)&&!map.has(g.id),'invalid training group');
  const name=g.name.toLowerCase().normalize('NFC');
  check(!names.has(name),'duplicate training group name');names.add(name);
  map.set(g.id,g);
 }
 for(const fixed of DEFAULT_TRAINING_GROUPS)check(map.get(fixed.id)?.name===fixed.name,'permanent group missing or renamed');
 return map;
}
function validateIndividual(i:IndividualTraining,p:TrainingRosterPlayer){
 if(i.mode==='Position')check([p.primaryPosition,...p.secondaryPositions].includes(i.position),'position is not natural');
 else if(i.mode==='Focus')check(PROGRESSION_ATTRIBUTES.includes(i.attribute)&&p.attributes[i.attribute]<99,'invalid or completed focus');
 else throw Error('invalid individual mode');
}
function seal(c:TrainingConfiguration):TrainingConfiguration{
 return Object.freeze({clubKey:c.clubKey,revision:c.revision,groups:Object.freeze(c.groups.map(g=>Object.freeze({id:g.id,name:g.name,program:g.program}))),
 assignments:Object.freeze([...c.assignments].sort((a,b)=>a.playerId-b.playerId).map(a=>Object.freeze({playerId:a.playerId,affiliationEpisode:a.affiliationEpisode,groupId:a.groupId,individual:Object.freeze(a.individual.mode==='Position'?{mode:'Position' as const,position:a.individual.position}:{mode:'Focus' as const,attribute:a.individual.attribute})})))});
}
export function validateTrainingConfiguration(c:TrainingConfiguration,roster:readonly TrainingRosterPlayer[]){
 check(validClub(c.clubKey)&&whole(c.revision),'invalid configuration identity');
 const p=rosterMap(roster),g=groupsMap(c.groups),seen=new Set<number>();
 check(c.assignments.length===p.size,'training roster coverage mismatch');
 for(const a of c.assignments){
  const player=p.get(a.playerId);
  if(!player||seen.has(a.playerId)||a.affiliationEpisode!==player.affiliationEpisode||!g.has(a.groupId))throw Error('invalid training assignment or stale roster');
  validateIndividual(a.individual,player);seen.add(a.playerId);
 }
 return seal(c);
}
function defaultAssignment(p:TrainingRosterPlayer):TrainingAssignment{
 return {playerId:p.playerId,affiliationEpisode:p.affiliationEpisode,groupId:defaultTrainingGroup(p.primaryPosition),individual:primary(p)};
}
export function initializeTrainingConfiguration(clubKey:string,roster:readonly TrainingRosterPlayer[]){
 return validateTrainingConfiguration({clubKey,revision:0,groups:DEFAULT_TRAINING_GROUPS,assignments:roster.map(defaultAssignment)},roster);
}
function nextRevision(revision:number){check(whole(revision)&&revision<Number.MAX_SAFE_INTEGER,'training revision exhausted');return revision+1;}
/** Passive AI/system reconciliation, not optimization. Preserve groups and all
 * valid same-episode choices. Departures remove settings only, never XP.
 * Completed focus falls back to primary; invalid persisted positions fail closed. */
export function reconcileTrainingConfiguration(c:TrainingConfiguration,roster:readonly TrainingRosterPlayer[]){
 const p=rosterMap(roster),g=groupsMap(c.groups),old=new Map<number,TrainingAssignment>();
 check(validClub(c.clubKey)&&whole(c.revision),'invalid configuration identity');
 for(const a of c.assignments){check(whole(a.playerId,1)&&clean(a.affiliationEpisode)&&!old.has(a.playerId)&&g.has(a.groupId),'invalid persisted assignment');old.set(a.playerId,a);}
 const assignments=[...p.values()].map(player=>{
  const prior=old.get(player.playerId);
  if(!prior||prior.affiliationEpisode!==player.affiliationEpisode)return defaultAssignment(player);
  let individual=prior.individual;
  if(individual.mode==='Focus'&&PROGRESSION_ATTRIBUTES.includes(individual.attribute)&&player.attributes[individual.attribute]===99)individual=primary(player);
  validateIndividual(individual,player);
  return {...prior,individual};
 });
 const next=validateTrainingConfiguration({...c,assignments},roster);
 if(JSON.stringify(next.assignments)===JSON.stringify(seal(c).assignments))return next;
 return seal({...next,revision:nextRevision(c.revision)});
}
/** Whole-config prospective save validator; caller must use #855 effective
 * Coach proof, exact roster/authority/cutoff guards and an atomic revision CAS.
 * D13-03: a custom group may be emptied and renamed/deleted in one
 * draft. New groups may select any canonical program before first Save.
 * A rename must leave the group empty in the final configuration; no
 * intermediate draft gesture is a persisted event. Unchanged Save is a no-op. */
export function prepareTrainingConfigurationSave(committed:TrainingConfiguration,draft:TrainingConfiguration,roster:readonly TrainingRosterPlayer[]){
 const current=validateTrainingConfiguration(committed,roster);
 check(draft.clubKey===current.clubKey&&draft.revision===current.revision,'stale training configuration');
 const next=validateTrainingConfiguration(draft,roster);
 const proposed=groupsMap(next.groups);
 for(const g of current.groups){
  const candidate=proposed.get(g.id);
  if(defaultIds.has(g.id)){
   check(candidate?.program===g.program,'permanent group program is fixed');
   continue;
  }
  if(!candidate||candidate.name!==g.name)
   check(!next.assignments.some(a=>a.groupId===g.id),'custom group must be empty');
 }
 if(JSON.stringify(current)===JSON.stringify(next))return current;
 return seal({...next,revision:nextRevision(current.revision)});
}
