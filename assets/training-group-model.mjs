/** Pure D13 Group draft operations: no HTTP, persistence or authority claims. */
const permanent=Object.freeze(["goalkeepers","defenders","midfielders","forwards"]);
export const PERMANENT_GROUPS=permanent;
const ranks=new Map([["GK",0],["RB",1],["RWB",2],["CB",3],["LWB",4],["LB",5],["DM",6],["RM",7],["CM",8],["LM",9],["RW",10],["AM",11],["LW",12],["ST",13]]);
const require=(ok,code)=>{if(!ok)throw new Error(code)};
export function trainingSubview(search){return new URLSearchParams(search).get('view')==='individual'?'individual':'group'}

export function normalizeGroupName(value){
 require(typeof value==='string'&&!/[\p{Cc}\p{Cs}]/u.test(value),'invalid_name');
 const name=value.trim().normalize('NFC');require([...name].length>=1&&[...name].length<=32,'invalid_name');return name;
}

export function createTrainingDraft(snapshot){
 require(snapshot?.authority?.canRead===true&&snapshot.configuration?.status==='ready','unavailable');
 const {groups,assignments}=snapshot.configuration,roster=snapshot.roster,programs=snapshot.catalog?.programs;
 require(Array.isArray(groups)&&groups.length>=4&&groups.length<=8&&Array.isArray(assignments)&&Array.isArray(roster)&&Array.isArray(programs)&&programs.length===23,'invalid_snapshot');
 const ids=new Set(groups.map(g=>g.id)),programIds=new Set(programs.map(p=>p.id)),members=new Set(roster.map(p=>p.id));
 require(ids.size===groups.length&&permanent.every(id=>ids.has(id))&&programIds.size===23&&members.size===roster.length,'invalid_snapshot');
 require(roster.every(p=>Number.isSafeInteger(p.id)&&p.id>0&&typeof p.displayName==='string'&&ranks.has(p.primaryPosition)),'invalid_snapshot');
 require(groups.every(g=>g.permanent===permanent.includes(g.id)&&programIds.has(g.program)&&typeof g.name==='string'),'invalid_snapshot');
 require(assignments.length===members.size&&new Set(assignments.map(a=>a.playerId)).size===members.size&&assignments.every(a=>members.has(a.playerId)&&ids.has(a.groupId)&&['Position','Focus'].includes(a.individual?.mode)),'invalid_snapshot');
 return {groups:groups.map(({id,name,program,permanent})=>({id,name,program,permanent})),assignments:assignments.map(a=>({playerId:a.playerId,groupId:a.groupId,individual:{...a.individual}}))};
}

export function groupDraftDirty(base,draft){return JSON.stringify(base)!==JSON.stringify(draft)}

export function editGroupDraft(draft,action,programs,canEdit){
 require(canEdit===true,'read_only');
 const next={groups:draft.groups.map(g=>({...g})),assignments:draft.assignments.map(a=>({...a,individual:{...a.individual}}))};
 const find=id=>next.groups.find(g=>g.id===id),count=id=>next.assignments.filter(a=>a.groupId===id).length;
 const validName=(raw,id)=>{
  const name=normalizeGroupName(raw);require(!next.groups.some(g=>g.id!==id&&g.name.toLowerCase().normalize('NFC')===name.toLowerCase().normalize('NFC')),'duplicate_name');return name;
 };
 switch(action.type){
  case 'move':{const member=next.assignments.find(a=>a.playerId===action.playerId);require(member&&find(action.groupId),'invalid_move');member.groupId=action.groupId;break}
  case 'program':{const group=find(action.groupId);require(group&&programs.some(p=>p.id===action.program),'invalid_program');group.program=action.program;break}
  case 'create':{
   require(next.groups.length<8&&typeof action.groupId==='string'&&/^custom-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(action.groupId)&&!find(action.groupId),'invalid_group');
   require(programs.some(p=>p.id==='General Training'),'invalid_program');
   next.groups.push({id:action.groupId,name:validName(action.name,action.groupId),program:'General Training',permanent:false});break
  }
  case 'rename':{const group=find(action.groupId);require(group&&!group.permanent&&count(group.id)===0,'group_not_empty');group.name=validName(action.name,group.id);break}
  case 'delete':{const group=find(action.groupId);require(group&&!group.permanent&&count(group.id)===0,'group_not_empty');next.groups=next.groups.filter(g=>g.id!==group.id);break}
  default:throw new Error('invalid_action');
 }return next;
}

export function trainingGroupRows(draft,roster,locale='en'){
 const players=new Map(roster.map(p=>[p.id,p])),collator=new Intl.Collator(locale,{sensitivity:'base',numeric:true});
 const sorted=[...draft.groups].sort((a,b)=>{const ai=permanent.indexOf(a.id),bi=permanent.indexOf(b.id);return (ai<0?4:ai)-(bi<0?4:bi)});
 return sorted.map(group=>({group,players:draft.assignments.filter(a=>a.groupId===group.id).map(a=>players.get(a.playerId)).sort((a,b)=>(ranks.get(a.primaryPosition)??99)-(ranks.get(b.primaryPosition)??99)||collator.compare(a.displayName,b.displayName)||a.id-b.id)}));
}

/** Individual target choices from the exact authorized roster projection. */
const attributes=Object.freeze({"technical":["passing","technique","dribbling","shooting","crossing","tackling","marking","heading"],"mental":["vision","positioning","decisions","composure"],"physical":["speed","strength","stamina","agility"],"goalkeeping":["gk_reflexes","gk_handling","gk_positioning","gk_aerial"]});
const individualRanks=new Map([["GK",14],["RB",13],["RWB",12],["CB",11],["LWB",10],["LB",9],["DM",8],["RM",7],["CM",6],["LM",5],["RW",4],["AM",3],["LW",2],["ST",1]]);
export function individualChoices(player){
 require(Array.isArray(player.secondaryPositions)&&individualRanks.has(player.primaryPosition)&&player.secondaryPositions.every(p=>individualRanks.has(p)),'invalid_position');
 const positions=[...new Set([player.primaryPosition,...player.secondaryPositions])];
 return [{category:'position',options:positions.map(position=>({key:'Position:'+position,target:{mode:'Position',position},disabled:false}))},
 ...Object.entries(attributes).map(([category,keys])=>({category,options:keys.map(attribute=>{
  const value=player.attributes[attribute];
  require(Number.isInteger(value)&&value>=0&&value<=99,'invalid_attribute');
  return {key:'Focus:'+attribute,target:{mode:'Focus',attribute},value,disabled:value===99};
 })}))];
}

export function editIndividualDraft(draft,player,key,canEdit){
 require(canEdit===true,'read_only');
 const match=draft.assignments.find(a=>a.playerId===player.id);
 require(match,'invalid_member');
 const choice=individualChoices(player).flatMap(g=>g.options).find(o=>o.key===key);
 require(choice&&!choice.disabled,'invalid_individual_target');
 return {groups:draft.groups,assignments:draft.assignments.map(a=>a===match?{...a,individual:{...choice.target}}:a)};
}

export function individualKey(target){return target.mode==='Position'?'Position:'+target.position:'Focus:'+target.attribute}

export function trainingIndividualRows(draft,roster,filter='all',sort='positions',order='desc'){
 require(['all','Position','Focus'].includes(filter)&&['nationality','name','positions','age'].includes(sort)&&['asc','desc'].includes(order),'invalid_view');
 const players=new Map(roster.map(p=>[p.id,p]));
 const value=p=>sort==='positions'?individualRanks.get(p.primaryPosition):sort==='name'?p.displayName:p[sort];
 return draft.assignments.filter(a=>filter==='all'||a.individual.mode===filter).map(a=>({player:players.get(a.playerId),individual:a.individual})).sort((a,b)=>{
  const x=value(a.player),y=value(b.player);
  const c=typeof x==='number'&&typeof y==='number'?Math.sign(x-y):String(x).localeCompare(String(y),'en',{sensitivity:'base'});
  return c?(order==='desc'?-1:1)*c:a.player.id-b.player.id;
 });
}

export function nextIndividualSort(current,order,key){
 if(current!==key)return {sort:key,order:'desc'};
 if(order==='desc')return {sort:key,order:'asc'};
 return {sort:null,order:'desc'};
}
