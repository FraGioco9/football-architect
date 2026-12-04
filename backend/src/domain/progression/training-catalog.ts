/** PLAN-01 PRG-04B: approved program identities and attribute supports.
 * Numeric weights are illustrative, explicitly isolated pending C01/C02. */
export const GENERAL_TRAINING='General Training' as const;
const provisional={
 'Goalkeeping':{gk_reflexes:22,gk_handling:22,gk_positioning:22,gk_aerial:22,agility:6,decisions:6},
 'Defending':{tackling:25,marking:25,positioning:20,heading:10,strength:10,decisions:10},
 'Midfield Play':{passing:25,vision:20,technique:20,decisions:15,positioning:10,stamina:10},
 'Attacking':{shooting:25,dribbling:20,technique:15,composure:15,positioning:15,speed:10},
 'Ball Control':{technique:45,dribbling:35,agility:20},
 'Passing':{passing:50,vision:30,technique:20},
 'Crossing':{crossing:60,technique:25,vision:15},
 'Finishing':{shooting:50,technique:25,composure:25},
 'Aerial Play':{heading:50,strength:30,positioning:20},
 'Defensive Duels':{tackling:45,marking:35,strength:20},
 'Tactical Awareness':{positioning:40,decisions:35,vision:25},
 'Decision Making':{decisions:60,vision:20,composure:20},
 'Playing Under Pressure':{composure:50,technique:25,decisions:25},
 'Defensive Organisation':{marking:40,positioning:40,decisions:20},
 'Speed Training':{speed:70,agility:30},
 'Strength Training':{strength:75,stamina:25},
 'Endurance Training':{stamina:75,strength:25},
 'Agility Training':{agility:70,speed:30},
 'Shot Stopping':{gk_reflexes:55,gk_handling:30,agility:15},
 'Handling':{gk_handling:75,gk_aerial:25},
 'Goalkeeping Positioning':{gk_positioning:75,decisions:25},
 'Aerial Command':{gk_aerial:60,gk_handling:20,gk_positioning:20}
};
export type DrillProgram=keyof typeof provisional;
export type TrainingProgram=typeof GENERAL_TRAINING|DrillProgram;
export const TRAINING_PROGRAMS=Object.freeze([GENERAL_TRAINING,...Object.keys(provisional) as DrillProgram[]]);
export const PROVISIONAL_DRILL_VERSION='prg04b-illustrative-v1';
export function isTrainingProgram(value:unknown):value is TrainingProgram{
 return typeof value==='string'&&(value===GENERAL_TRAINING||Object.hasOwn(provisional,value));
}
export function provisionalDrillWeights(program:DrillProgram,mode:'isolated-test-only'):Readonly<Record<string,number>>{
 if(mode!=='isolated-test-only'||!Object.hasOwn(provisional,program))throw Error('invalid isolated drill');
 return Object.freeze({...provisional[program]});
}
export const DEFAULT_TRAINING_GROUPS=Object.freeze([
 Object.freeze({id:'goalkeepers',name:'Goalkeepers',program:'Goalkeeping' as const}),
 Object.freeze({id:'defenders',name:'Defenders',program:'Defending' as const}),
 Object.freeze({id:'midfielders',name:'Midfielders',program:'Midfield Play' as const}),
 Object.freeze({id:'forwards',name:'Forwards',program:'Attacking' as const})
]);
export function defaultTrainingGroup(position:string){
 if(position==='GK')return 'goalkeepers';
 if(['CB','LB','RB','LWB','RWB'].includes(position))return 'defenders';
 if(['DM','CM','AM','LM','RM'].includes(position))return 'midfielders';
 if(['LW','RW','ST'].includes(position))return 'forwards';
 throw Error('invalid natural position');
}

/** D13 public support labels inside an authorized private Training response.
 * Category metadata is exhaustive; never expose provisional numeric weights. */
const categories:Record<DrillProgram,'department'|'technical'|'mental_tactical'|'physical'|'goalkeeping'>={
 'Goalkeeping':'department','Defending':'department','Midfield Play':'department','Attacking':'department',
 'Ball Control':'technical','Passing':'technical','Crossing':'technical','Finishing':'technical','Aerial Play':'technical','Defensive Duels':'technical',
 'Tactical Awareness':'mental_tactical','Decision Making':'mental_tactical','Playing Under Pressure':'mental_tactical','Defensive Organisation':'mental_tactical',
 'Speed Training':'physical','Strength Training':'physical','Endurance Training':'physical','Agility Training':'physical',
 'Shot Stopping':'goalkeeping','Handling':'goalkeeping','Goalkeeping Positioning':'goalkeeping','Aerial Command':'goalkeeping'
};
export function trainingProgramCatalog(){
 return TRAINING_PROGRAMS.map(id=>id===GENERAL_TRAINING
  ?{id,category:'general' as const,targetType:'natural_position' as const}
  :{id,category:categories[id],targetType:'attributes' as const,attributes:Object.keys(provisional[id])});
}
