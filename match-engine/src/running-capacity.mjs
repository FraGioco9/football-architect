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
