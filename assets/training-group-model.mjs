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

export function trainingChangeCount(base,draft){
 const groups=new Map(base.groups.map(g=>[g.id,g]));
 let count=0;
 for(const g of draft.groups){
  const before=groups.get(g.id);
  count+=before?Number(g.name!==before.name)+Number(g.program!==before.program):1;
  groups.delete(g.id);
 }
 count+=groups.size;
 const players=new Map(base.assignments.map(a=>[a.playerId,a]));
 for(const a of draft.assignments){
  const before=players.get(a.playerId);
  if(before)count+=Number(a.groupId!==before.groupId)+Number(individualKey(a.individual)!==individualKey(before.individual));
 }
 return count;
}

export function groupDraftDirty(base,draft){return JSON.stringify(base)!==JSON.stringify(draft)}

export function defaultTrainingGroup(position){
 if(position==='GK')return 'goalkeepers';
 if(['CB','LB','RB','LWB','RWB'].includes(position))return 'defenders';
 if(['DM','CM','AM','LM','RM'].includes(position))return 'midfielders';
 if(['LW','RW','ST'].includes(position))return 'forwards';
 throw Error('invalid natural position');
}
export function editGroupDraft(draft,action,programs,canEdit,roster=[]){
 require(canEdit===true,'read_only');
 const next={groups:draft.groups.map(g=>({...g})),assignments:draft.assignments.map(a=>({...a,individual:{...a.individual}}))};
 const find=id=>next.groups.find(g=>g.id===id);
 const validName=(raw,id)=>{
  const name=normalizeGroupName(raw);require(!next.groups.some(g=>g.id!==id&&g.name.toLowerCase().normalize('NFC')===name.toLowerCase().normalize('NFC')),'duplicate_name');return name;
 };
 switch(action.type){
  case 'move':{const member=next.assignments.find(a=>a.playerId===action.playerId);require(member&&find(action.groupId),'invalid_move');member.groupId=action.groupId;break}
  case 'program':{const group=find(action.groupId);require(group&&!group.permanent&&programs.some(p=>p.id===action.program),'invalid_program');group.program=action.program;break}
  case 'create':{
   require(next.groups.length<8&&typeof action.groupId==='string'&&/^custom-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(action.groupId)&&!find(action.groupId),'invalid_group');
   require(programs.some(p=>p.id==='General Training'),'invalid_program');
   next.groups.push({id:action.groupId,name:validName(action.name,action.groupId),program:'General Training',permanent:false});break
  }
  case 'rename':{const group=find(action.groupId);require(group&&!group.permanent,'invalid_group');group.name=validName(action.name,group.id);break}
  case 'delete':{const group=find(action.groupId);require(group&&!group.permanent,'invalid_group');
   const players=new Map(roster.map(p=>[p.id,p]));
   for(const a of next.assignments)if(a.groupId===group.id){const p=players.get(a.playerId);require(p,'invalid_member');a.groupId=defaultTrainingGroup(p.primaryPosition)}
   next.groups=next.groups.filter(g=>g.id!==group.id);break}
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

// D13-I06: compare three authoritative snapshots; never persist or retry here.
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function trainingSavePayload(snapshot,draft){
 require(snapshot.authority?.canEdit===true&&snapshot.configuration?.status==='ready'&&/^[a-f0-9]{64}$/.test(snapshot.version?.token),'invalid_save_baseline');
 return {expectedVersion:snapshot.version.token,configuration:{groups:draft.groups.map(({id,name,program})=>({id,name,program})),assignments:[...draft.assignments].sort((a,b)=>a.playerId-b.playerId).map(({playerId,groupId,individual})=>({playerId,groupId,individual:{...individual}}))}};
}
export function reconcileTrainingDraft(original,local,latest,choices={}){
 require(original.clubKey===latest.clubKey&&latest.authority?.canEdit===true,'authority_changed');
 const server=createTrainingDraft(latest),baseline=createTrainingDraft(original);
 if(original.version.worldEpoch!==latest.version.worldEpoch)return {reset:true,draft:server,conflicts:[],notices:[]};
 const conflicts=[],notices=[];
 function choose(id,kind,entity,options,fallback){
  const found=options.find(o=>o.key===choices[id]);
  if(found)return found.value;
  conflicts.push({id,kind,entity,options});return fallback;
 }
 function merge(id,kind,entity,b,l,s){
  if(equal(l,b))return s;
  if(equal(s,b)||equal(l,s))return l;
  return choose(id,kind,entity,[{key:'local',value:l},{key:'server',value:s}],s);
 }
 const maps=[baseline,local,server].map(d=>new Map(d.groups.map(g=>[g.id,g])));
 const groupIds=[...new Set([...server.groups,...local.groups,...baseline.groups].map(g=>g.id))];
 let groups=[];
 for(const id of groupIds){
  const [b,l,s]=maps.map(m=>m.get(id));
  let g;
  if(b&&l&&s)g={...s,name:merge('name:'+id,'name',id,b.name,l.name,s.name),program:merge('program:'+id,'program',id,b.program,l.program,s.program)};
  else g=merge('group:'+id,'group',id,b,l,s);
  if(g)groups.push({...g});
 }
 // Concurrent additions/renames can violate count or name uniqueness even
 // when field-level edits do not overlap. Explicitly choose a group layout,
 // keeping compatible edits on groups present in the selected layout.
 const validGroups=gs=>gs.length>=4&&gs.length<=8&&PERMANENT_GROUPS.every(id=>gs.some(g=>g.id===id))&&new Set(gs.map(g=>g.name.toLowerCase().normalize('NFC'))).size===gs.length;
 if(!validGroups(groups)){
  const merged=groups;
  const layout=side=>{const ids=new Set(side.groups.map(g=>g.id));const proposed=merged.filter(g=>ids.has(g.id));return validGroups(proposed)?proposed:side.groups.map(g=>({...g}));};
  groups=choose('layout','layout','',[{key:'local',value:layout(local)},{key:'server',value:layout(server)}],layout(server));
 }
 const oldPlayers=new Map(original.roster.map(p=>[p.id,p])),newPlayers=new Map(latest.roster.map(p=>[p.id,p]));
 const baseAssignments=new Map(baseline.assignments.map(a=>[a.playerId,a])),localAssignments=new Map(local.assignments.map(a=>[a.playerId,a]));
 for(const old of original.roster)if(!newPlayers.has(old.id)||newPlayers.get(old.id).affiliationToken!==old.affiliationToken)notices.push({kind:'departed',entity:old.displayName});
 const assignments=[];
 for(const s of server.assignments){
  const p=newPlayers.get(s.playerId),old=oldPlayers.get(s.playerId),b=baseAssignments.get(s.playerId),l=localAssignments.get(s.playerId);
  let groupId=s.groupId,individual=s.individual;
  if(old&&b&&l&&old.affiliationToken===p.affiliationToken){
   groupId=merge('member:'+p.id,'member',p.displayName,b.groupId,l.groupId,s.groupId);
   const options=individualChoices(p).flatMap(g=>g.options);
   const allowed=t=>options.some(o=>o.key===individualKey(t)&&!o.disabled);
   if(l.individual.mode==='Focus'&&p.attributes[l.individual.attribute]===99){
    individual={mode:'Position',position:p.primaryPosition};notices.push({kind:'completed',entity:p.displayName});
   }else if(!allowed(l.individual)){
    individual=choose('target-invalid:'+p.id,'target',p.displayName,[{key:'server',value:s.individual},{key:'primary',value:{mode:'Position',position:p.primaryPosition}}],s.individual);
   }else individual=merge('target:'+p.id,'target',p.displayName,b.individual,l.individual,s.individual);
  }else notices.push({kind:'entrant',entity:p.displayName});
  if(!groups.some(g=>g.id===groupId)){
   groupId=choose('missing:'+p.id,'missing',p.displayName,groups.map(g=>({key:g.id,value:g.id})),groups.some(g=>g.id===s.groupId)?s.groupId:defaultTrainingGroup(p.primaryPosition));
  }
  assignments.push({playerId:p.id,groupId,individual:{...individual}});
 }
 // A concurrent name collision still requires an explicitly valid layout.
 if(!validGroups(groups)){
  const fixed=choose('layout-final','layout','',[{key:'server',value:server.groups.map(g=>({...g}))}],server.groups.map(g=>({...g})));
  groups=fixed;
  for(const a of assignments)if(!groups.some(g=>g.id===a.groupId)){
   const s=server.assignments.find(x=>x.playerId===a.playerId);
   a.groupId=choose('missing-final:'+a.playerId,'missing',newPlayers.get(a.playerId).displayName,groups.map(g=>({key:g.id,value:g.id})),s.groupId);
  }
 }
 return {reset:false,draft:{groups,assignments},conflicts,notices};
}

/** Presentation-only translations: keys are canonical server program identities. */
const programIds=Object.freeze(["General Training","Goalkeeping","Defending","Midfield Play","Attacking","Ball Control","Passing","Crossing","Finishing","Aerial Play","Defensive Duels","Tactical Awareness","Decision Making","Playing Under Pressure","Defensive Organisation","Speed Training","Strength Training","Endurance Training","Agility Training","Shot Stopping","Handling","Goalkeeping Positioning","Aerial Command"]);
const programWords={"en":["General Training","Goalkeeping","Defending","Midfield Play","Attacking","Ball Control","Passing","Crossing","Finishing","Aerial Play","Defensive Duels","Tactical Awareness","Decision Making","Playing Under Pressure","Defensive Organisation","Speed Training","Strength Training","Endurance Training","Agility Training","Shot Stopping","Handling","Goalkeeping Positioning","Aerial Command"],"it":["Allenamento generale","Portieri","Difesa","Centrocampo","Attacco","Controllo palla","Passaggi","Cross","Finalizzazione","Gioco aereo","Duelli difensivi","Consapevolezza tattica","Decisioni","Gioco sotto pressione","Organizzazione difensiva","Allenamento velocità","Allenamento forza","Allenamento resistenza","Allenamento agilità","Parate","Presa","Posizionamento portiere","Uscite alte"],"de":["Allgemeines Training","Torwarttraining","Verteidigung","Mittelfeldspiel","Angriff","Ballkontrolle","Passspiel","Flanken","Torabschluss","Luftspiel","Defensivzweikämpfe","Taktisches Verständnis","Entscheidungsfindung","Spiel unter Druck","Defensivorganisation","Schnelligkeitstraining","Krafttraining","Ausdauertraining","Beweglichkeitstraining","Schussabwehr","Fangsicherheit","Torwart-Stellungsspiel","Luftraumbeherrschung"],"es":["Entrenamiento general","Portería","Defensa","Juego de mediocampo","Ataque","Control del balón","Pases","Centros","Finalización","Juego aéreo","Duelos defensivos","Conciencia táctica","Toma de decisiones","Juego bajo presión","Organización defensiva","Entrenamiento de velocidad","Entrenamiento de fuerza","Entrenamiento de resistencia","Entrenamiento de agilidad","Paradas","Blocaje","Colocación del portero","Dominio aéreo"],"fr":["Entraînement général","Gardiens","Défense","Jeu au milieu","Attaque","Contrôle du ballon","Passes","Centres","Finition","Jeu aérien","Duels défensifs","Intelligence tactique","Prise de décision","Jeu sous pression","Organisation défensive","Entraînement de vitesse","Entraînement de force","Entraînement d’endurance","Entraînement d’agilité","Arrêts","Prise de balle","Placement du gardien","Maîtrise aérienne"]};
export function trainingProgramLabel(id,locale='en'){return (programWords[locale]??programWords.en)[programIds.indexOf(id)]??id;}
