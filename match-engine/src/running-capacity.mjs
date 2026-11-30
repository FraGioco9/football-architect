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
