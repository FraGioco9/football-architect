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
