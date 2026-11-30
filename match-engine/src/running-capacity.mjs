// #886 — shared reference-50 physical running capacities, independent of ball intent.
// Values preserve the accepted current Carry baseline; no ME-07 calibration.
export const RUNNING_INTENSITIES=Object.freeze(['slow','moderate','sprint']);
const RUNNING_REFERENCE=Object.freeze({
 slow:Object.freeze({maxSpeedMps:3,accelerationMps2:6,brakingMps2:10}),
 moderate:Object.freeze({maxSpeedMps:4.7,accelerationMps2:9,brakingMps2:11}),
 sprint:Object.freeze({maxSpeedMps:7,accelerationMps2:14,brakingMps2:14})
});
export function referenceRunningCapacity(intensity){
 if(!Object.hasOwn(RUNNING_REFERENCE,intensity))throw new TypeError('Unknown running intensity');
 return RUNNING_REFERENCE[intensity];
}

// A 2cm provisional destination tolerance avoids discrete 60Hz limit cycles.
// This is an arrival criterion, not a displacement or a player attribute.
export const REFERENCE_RUNNING_ARRIVAL_TOLERANCE_M=0.02;
export function referenceRunningLimits(intensity,baseLimits){
 const c=referenceRunningCapacity(intensity);
 return Object.freeze({...baseLimits,maxSpeed:c.maxSpeedMps,
  acceleration:c.accelerationMps2,braking:c.brakingMps2,
  arrivalToleranceM:REFERENCE_RUNNING_ARRIVAL_TOLERANCE_M});
}

// Controlled ball-free inputs only; all physical integration remains in the canonical mover.
export const RUNNING_LABELS=Object.freeze({slow:'Jog',moderate:'Run',sprint:'Sprint'});
export const RUNNING_LAB_SCENARIOS=Object.freeze([
 ['running-jog','Jog'],['running-run','Run'],['running-sprint','Sprint'],
 ['running-brake','Brake'],['running-turn','Turn'],['running-pace','Change pace']
].map(([id,title])=>Object.freeze({id,title})));
export function runningLabIntent(id,side,tick){
 if(!RUNNING_LAB_SCENARIOS.some(s=>s.id===id)||!['home','away'].includes(side)||
  !Number.isSafeInteger(tick)||tick<0)throw new TypeError('Known running LAB, side and current tick required');
 const dir=side==='home'?1:-1;
 let intensity=id==='running-jog'?'slow':id==='running-run'?'moderate':'sprint';
 let x=25,y=0;
 if(id==='running-brake'&&tick>=180)x=0;
 if(id==='running-turn'&&tick>=180){x=0;y=20;}
 if(id==='running-pace')intensity=tick<180?'slow':tick<360?'moderate':tick<540?'sprint':'slow';
 return Object.freeze({intensity,target:Object.freeze({x:dir*x,y})});
}
