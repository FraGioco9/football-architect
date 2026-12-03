// #628 solo Carry: evidence-only phase selection at fixed 60Hz.
// No timed script, fake collision, possession, teleport or ball speed clamp.
import {validateSoloCarryAttributes,uniformSoloCarryAttributes,
 calibrateSoloCarryKinematics,calibrateNativeCarryRunning,calibrateSoloCarryTouch} from './solo-carry-attribute-calibration.mjs';
import {attackDirection,goalwardCarryUnit,nativeOpenCarryUnit,nativeCarryPursuitTarget,inNativeGroundShotRange} from './match-directions.mjs';
import {planOpenCarryCycle} from './native-open-carry-cycle.mjs';
import {referenceRunningCapacity,historicalRunningCapacity,REFERENCE_RUNNING_ACCELERATION_TAPER} from './running-capacity.mjs';
export const SOLO_CARRY_PHASES=Object.freeze(['control','moderate','sprint']);
// #893: a requested football movement, never a contact or possession grant.
// World-space heading is a unit vector, independent of the attacked goal.
// null retains the exact original autonomous/archived behavior.
export function validateCarryMovementIntent(intent){
 if(intent===null)return null;
 if(!intent||!SOLO_CARRY_PHASES.includes(intent.phase)||
    typeof intent.stop!=='boolean'||![intent.heading?.x,intent.heading?.y].every(Number.isFinite)||
    Math.abs(Math.hypot(intent.heading.x,intent.heading.y)-1)>1e-6)
  throw new TypeError('Carry movement intent requires phase, unit heading and stop flag');
 return Object.freeze({phase:intent.phase,heading:Object.freeze({x:intent.heading.x,y:intent.heading.y}),stop:intent.stop});
}
const profiles=Object.freeze({
 control:Object.freeze({
  label:'Control',...historicalRunningCapacity('slow'),
  ballTargetOffsetM:-0.14,shoeFrequencyBaseHz:1.25,
  shoeFrequencySpeedHz:0.08,shoeForwardStrokeM:0.075
 }),
 moderate:Object.freeze({
  label:'Moderate',maxSpeedMps:4.0,accelerationMps2:6,brakingMps2:9,
  ballTargetOffsetM:-0.10,shoeFrequencyBaseHz:1.35,
  shoeFrequencySpeedHz:0.35,shoeForwardStrokeM:0.075
 }),
 sprint:Object.freeze({
  label:'Sprint',maxSpeedMps:4.5,accelerationMps2:8,brakingMps2:11,
  ballTargetOffsetM:-0.07,shoeFrequencyBaseHz:1.17,
  shoeFrequencySpeedHz:0.24,shoeForwardStrokeM:0.055
 })
});
export function soloCarryPhaseConfiguration(phase){
 if(!SOLO_CARRY_PHASES.includes(phase))
  throw new TypeError('Unknown solo Carry physical phase');
 return profiles[phase];
}
export function advanceSoloCarryPhase({previousPhase='control',tick,
 playerSpeedMps,ballSpeedMps,ballGapM,lockedPhase=null,playerAttributes=null,historicalKinematics=false,historicalFixedCarry=false,previousCycle=null}={}){
 if(typeof historicalKinematics!=='boolean'||typeof historicalFixedCarry!=='boolean'||!SOLO_CARRY_PHASES.includes(previousPhase)||
    (lockedPhase!==null&&!SOLO_CARRY_PHASES.includes(lockedPhase))||
    (lockedPhase===null&&playerAttributes!==null)||
    !Number.isSafeInteger(tick)||tick<1||
    ![playerSpeedMps,ballSpeedMps,ballGapM].every(n=>
     typeof n==='number'&&Number.isFinite(n)&&n>=0))
  throw new TypeError('Solo Carry phase requires original nonnegative 60Hz speed/gap');
 // Locked research constrains the available pace; automatic movement shares
 // the same observed transition policy as continuing collective carry.
 const phase=lockedPhase??selectNativeOpenCarryPhase({previousPhase,playerSpeedMps,ballSpeedMps,ballGapM,previousCycle:historicalKinematics?null:previousCycle});
 const attributeInputs=lockedPhase===null?null:
  playerAttributes===null?uniformSoloCarryAttributes(50):
   validateSoloCarryAttributes(playerAttributes);
 const calibrated=historicalKinematics&&attributeInputs===null?profiles[phase]:nativeReferenceCarryKinematics(phase,attributeInputs??uniformSoloCarryAttributes(50),{historicalFixedCarry:historicalKinematics||historicalFixedCarry});
 return Object.freeze({
  tick,phase,previousPhase,changed:phase!==previousPhase,
  ...(lockedPhase!==null?{lockedPhase}:{}),
  playerSpeedMps,ballSpeedMps,ballGapM,...calibrated,
  ...(attributeInputs!==null?{carryPlayerAttributes:attributeInputs}:{}),
  originalCanonicalPlayer:true,originalRapierBall:true,
  nativeShoeEventCreated:false,ballImpulseCreated:false,
  officialPossession:false
 });
}

// The accepted reference pace profiles define intent, not a LAB identity.
const CARRY_TOUCH_PROFILES=Object.freeze({
 control:Object.freeze({targetSpeedMps:2.6,maxImpulseNs:1.10,
  spacingTicks:48}),
 moderate:Object.freeze({targetSpeedMps:3.55,maxImpulseNs:1.50,
  spacingTicks:32}),
 sprint:Object.freeze({targetSpeedMps:5.8,maxImpulseNs:2.55,
  spacingTicks:82})
});

export function selectNativeOpenCarryPhase({playerSpeedMps,ballSpeedMps,ballGapM,previousPhase=null,previousCycle=null}={}){
 if(![playerSpeedMps,ballSpeedMps,ballGapM].every(n=>Number.isFinite(n)&&n>=0)||
    previousPhase!==null&&!SOLO_CARRY_PHASES.includes(previousPhase))throw new TypeError('Observed carry phase geometry required');
 // A witnessed close rolling ball need not first reach the old, style-
 // specific gap to permit the runner to choose a faster running intent.
 // This avoids a feedback loop: the slower style itself limits the speed
 // and separation required to select the faster style. Keep unwitnessed
 // acquisition and archived research on their original geometry gates.
 const continuing=previousPhase!==null&&previousCycle?.phase===previousPhase&&
  Number.isSafeInteger(previousCycle.witnessTick)&&previousCycle.witnessTick>0&&
  ['release','roll','intercept','strike'].includes(previousCycle.stage)&&ballGapM<=1.35;
 // Use the existing moderate drop floor as the common close-ball safety
 // guard for witnessed promotions; no target separation or timed switch.
 const closeRolling=continuing&&ballGapM>=0.31;
 const sprint=playerSpeedMps>=2.58&&ballSpeedMps>=2.20&&(ballGapM>=0.46||closeRolling);
 const moderate=playerSpeedMps>=1.45&&ballSpeedMps>=0.90&&(ballGapM>=0.40||closeRolling);
 // A newly selected carry may already be at speed; only consecutive
 // same-actor carry decisions inherit the preceding phase.
 if(previousPhase===null)return sprint?'sprint':moderate?'moderate':'control';
 // Within the same witnessed rolling episode, a momentarily close
 // ball at the strike/release boundary is not a reduction in running
 // pace. Retain the previous phase only while both live speeds remain
 // above the existing hysteresis floors and the ball remains reachable.

 if(continuing&&previousPhase==='sprint'&&playerSpeedMps>=2.45&&ballSpeedMps>=1.75)return 'sprint';
 if(continuing&&previousPhase==='moderate'&&playerSpeedMps>=1&&ballSpeedMps>=.55&&!sprint)return 'moderate';
 if(previousPhase==='control')return moderate?'moderate':'control';
 if(previousPhase==='moderate')return playerSpeedMps<1.0||ballSpeedMps<0.55||ballGapM<0.31?'control':sprint?'sprint':'moderate';
 return playerSpeedMps<2.45||ballSpeedMps<1.75||ballGapM<0.38?'moderate':'sprint';
}
// The previous phase is evidence, not a persistent entitlement to carry.
export function previousNativeCarryPhase(decisions,actorId,tick){
 const d=decisions?.find(d=>d.id===actorId&&d.tick===tick&&d.kind==='carry-ball');
 return SOLO_CARRY_PHASES.includes(d?.carryPhase)?d.carryPhase:null;
}
// Pure physical proposal. Caller must authenticate the exclusive contact;
// this helper neither applies an impulse nor certifies a shoe event.
// Current shared reference: a real strike should roll ahead of the runner.
// Archived fixed-pace A/B experiments explicitly keep their original inputs.
const SHARED_ROLLING_TOUCH_PROFILES=Object.freeze({
 control:Object.freeze({targetSpeedMps:3.35,maxImpulseNs:1.10,spacingTicks:48}),
 moderate:Object.freeze({targetSpeedMps:4.65,maxImpulseNs:1.50,spacingTicks:32}),
 sprint:Object.freeze({targetSpeedMps:7.20,maxImpulseNs:2.55,spacingTicks:82})
});
// A live open-space touch must remain recoverable with the runner's actual
// acceleration, not only the boot's impulse budget. Assume the released ball
// does NOT slow down; integrate relative gap until the runner reaches its
// speed under the shared acceleration taper. This is a conservative proposal,
// not an imposed ball velocity or guarantee of control. Preserve the existing
// 1.15m control envelope and reserve 0.10m for discrete/contact uncertainty.
export function recoverableCarryReleaseSpeed({configuration,runnerForwardMps,ballGapM}={}){
 if(![configuration?.maxSpeedMps,configuration?.accelerationMps2,runnerForwardMps,ballGapM].every(Number.isFinite)||
    configuration.maxSpeedMps<=0||configuration.accelerationMps2<=0||runnerForwardMps<0||ballGapM<0)
  throw new TypeError('Actual carry release geometry and running capacity required');
 const runner=Math.min(configuration.maxSpeedMps,runnerForwardMps);
 const room=Math.max(0,1.15-.10-ballGapM);
 let lo=runner,hi=configuration.maxSpeedMps;
 // Lower-bound acceleration throughout the catch-up interval using its
 // value at the trial final speed. The relative displacement is at most
 // deltaV²/(2*aMin), without relying on unobserved ball deceleration.
 for(let i=0;i<32;i++){
  const mid=(lo+hi)/2,delta=mid-runner;
  const a=configuration.accelerationMps2*(1-REFERENCE_RUNNING_ACCELERATION_TAPER*mid/configuration.maxSpeedMps);
  if(delta*delta/(2*a)<=room)lo=mid;else hi=mid;
 }
 return lo;
}
export function planNativeCarryPhaseImpulse({phase,playerAttributes=uniformSoloCarryAttributes(50),player,attackingSide,ballVelocity,ballPosition=null,attackPolarity=1,nativeFixedSprintLongStride=false,historicalFixedCarry=false,compactCarry=false,unit=null,carryIntent=null}={}){
 if(!Object.hasOwn(CARRY_TOUCH_PROFILES,phase)||player?.team!==attackingSide||
    ![player.vx,player.vy,ballVelocity?.x,ballVelocity?.y].every(Number.isFinite)||
    typeof compactCarry!=='boolean'||typeof historicalFixedCarry!=='boolean'||typeof nativeFixedSprintLongStride!=='boolean'||nativeFixedSprintLongStride&&phase!=='sprint')throw new TypeError('Live carry phase state required');
 const shortTouch=historicalFixedCarry||compactCarry;
 const requested=validateCarryMovementIntent(carryIntent);
 if(requested&&(shortTouch||nativeFixedSprintLongStride||requested.phase!==phase))
  throw new TypeError('Explicit Carry intent requires the matching current rolling phase');
 const profile=shortTouch?CARRY_TOUCH_PROFILES[phase]:SHARED_ROLLING_TOUCH_PROFILES[phase];
 const attrs=validateSoloCarryAttributes(playerAttributes),config=calibrateSoloCarryTouch(profile,attrs);
 const forward=attackDirection(attackingSide,attackPolarity);
 const heading=requested?.heading??(shortTouch||unit===null?{x:forward,y:0}:unit);
 if(![heading.x,heading.y].every(Number.isFinite)||Math.abs(Math.hypot(heading.x,heading.y)-1)>1e-6||(!requested&&heading.x*forward<=0))throw new TypeError('Forward unit carry bearing required');
 const playerForward=Math.max(0,heading.x*player.vx+heading.y*player.vy),ballForward=heading.x*ballVelocity.x+heading.y*ballVelocity.y;
 const lateral=-heading.y*ballVelocity.x+heading.x*ballVelocity.y;
 const massKg=.43;
 let controlledTarget,impulseNs;
 if(requested?.stop){
  // A stop intent proposes only removal of existing horizontal momentum.
  // The actual executor must independently verify a suitable exclusive shoe
  // START and contact direction. A rear shoe cannot pull the ball backwards.
  // Never reverse the observed velocity or exceed the current touch budget.
  controlledTarget=0;
  const speed=Math.hypot(ballVelocity.x,ballVelocity.y);
  const reachable=ballPosition!==null&&
   [player.x,player.y,ballPosition.x,ballPosition.y].every(Number.isFinite)&&
   Math.hypot(ballPosition.x-player.x,ballPosition.y-player.y)<=.85;
  const scale=reachable&&speed>.12?Math.min(massKg,config.maxImpulseNs/speed):0;
  impulseNs=scale>0?Object.freeze({x:-ballVelocity.x*scale,y:-ballVelocity.y*scale,z:0}):null;
 }else if(shortTouch){
  // Preserve the explicit historical and compact comparison.
  const lead=phase==='sprint'?(nativeFixedSprintLongStride?1.40:1.05):phase==='moderate'?0.85:0.48;
  controlledTarget=Math.min(config.targetSpeedMps,Math.max(.8,playerForward+lead));
  const delta=controlledTarget-ballForward;
  impulseNs=delta<=.12?null:Object.freeze({x:forward*Math.min(config.maxImpulseNs,massKg*delta),y:0,z:0});
 }else{
  // One live touch law for all styles. The selected impulse budget is
  // converted to a possible velocity increment using the same ball mass.
  // The runner's actual velocity supplies the moving reference, and the
  // existing speed ceiling is a safety bound, not a demanded speed.
  // No launch fraction, per-style lead, timed cadence or special spin.
  const budget=config.maxImpulseNs;
  const correcting=Math.abs(lateral)>.25||Math.abs(heading.y)>1e-8;
  const planarCap=config.targetSpeedMps*.98;
  const ceiling=correcting?planarCap:Math.sqrt(Math.max(0,planarCap**2-lateral**2));
  const reachable=ballPosition===null?Infinity:recoverableCarryReleaseSpeed({
   configuration:nativeReferenceCarryKinematics(phase,attrs),runnerForwardMps:playerForward,
   ballGapM:Math.hypot(ballPosition.x-player.x,ballPosition.y-player.y)});
  controlledTarget=Math.min(ceiling,playerForward+budget/massKg,reachable);
  const delta=controlledTarget-ballForward;
  const dx=heading.x*delta+(correcting?heading.y*lateral:0);
  const dy=heading.y*delta-(correcting?heading.x*lateral:0);
  const norm=Math.hypot(dx,dy);
  const scale=norm>.12&&(correcting||delta>.12)?Math.min(massKg,budget/norm):0;
  impulseNs=scale>0?Object.freeze({x:dx*scale,y:dy*scale,z:0}):null;
 }
 return Object.freeze({phase,attributes:attrs,nativeFixedSprintLongStride,playerForwardSpeedMps:playerForward,
  observedPreImpulseBallForwardMps:ballForward,calibratedTargetSpeedMps:config.targetSpeedMps,
  controlledTargetSpeedMps:controlledTarget,impulseNs});
}

// Archived U-06e diagnostic helper (not used by current Carry physics).
// Provisional effective upper-foot rolling push, not a measured contact
// point. Native START and a real applied linear impulse remain mandatory
// at the executor. A bounded angular impulse represents a finite lever
// arm (at most 0.68 of the radius), never a velocity setter or grass override.
export function planNativeSprintRollingTorque({proposal,impulseNs,position,velocity,angularVelocity,principalInertia,ballRadiusM}={}){
 const blend=proposal?.rollingSprintPushBlend;
 if(proposal?.phase!=='sprint'||!Number.isFinite(blend)||blend<=0||blend>1||
    ![impulseNs?.x,impulseNs?.y,impulseNs?.z,position?.z,velocity?.x,velocity?.z,angularVelocity?.y,principalInertia?.y,ballRadiusM].every(Number.isFinite)||
    ballRadiusM<=0||principalInertia.y<=0||position.z<ballRadiusM-.02||position.z>ballRadiusM+.02||Math.abs(velocity.z)>.25||
    impulseNs.y!==0||impulseNs.z!==0||impulseNs.x===0)return null;
 const direction=Math.sign(impulseNs.x);
 if(direction*velocity.x<=0)return null;
 const slipRadS=Math.max(0,direction*(velocity.x/ballRadiusM-angularVelocity.y));
 const magnitude=Math.min(principalInertia.y*slipRadS,.68*ballRadiusM*Math.abs(impulseNs.x)*blend);
 if(magnitude<=1e-9)return null;
 return Object.freeze({source:'native-sprint-rolling-push-candidate',torqueImpulseNms:Object.freeze({x:0,y:direction*magnitude,z:0}),preTorqueForwardSlipMps:slipRadS*ballRadiusM,effectiveLeverArmM:magnitude/Math.abs(impulseNs.x)});
}

export function nativeReferenceCarryKinematics(phase,playerAttributes=uniformSoloCarryAttributes(50),{historicalFixedCarry=false}={}){
 if(typeof historicalFixedCarry!=='boolean'||!SOLO_CARRY_PHASES.includes(phase))throw new TypeError('Unknown native Carry phase');
 const capacity=historicalFixedCarry?historicalRunningCapacity:referenceRunningCapacity;
 const intensity=phase==='control'?'slow':phase;
 const override={...capacity(intensity),ballTargetOffsetM:phase==='moderate'?-0.30:phase==='sprint'?-0.62:profiles.control.ballTargetOffsetM};
 const tuned=Object.freeze({...profiles[phase],...override});
 const running=historicalFixedCarry?calibrateSoloCarryKinematics(tuned,playerAttributes):calibrateNativeCarryRunning(tuned,playerAttributes);
 return Object.freeze({...tuned,...running});
}
// Common conservative pressure boundary, candidate pending physical QA.
export const NATIVE_OPEN_CARRY_GAP_M=6;
export function hasNativeOpenCarrySpace(ball,opponent=null){
 if(![ball?.x,ball?.y].every(Number.isFinite)||opponent!==null&&![opponent.x,opponent.y].every(Number.isFinite))
  throw new TypeError('Live carry space geometry required');
 return opponent===null||Math.hypot(opponent.x-ball.x,opponent.y-ball.y)>NATIVE_OPEN_CARRY_GAP_M;
}
// Both movement and contact policy use the same live, active participants.
// Sorting a copy preserves canonical actor ordering and deterministic ties.
export function nearestNativeCarryOpponent(player,ball,activePlayers){
 return activePlayers.filter(p=>p.team!==player.team).sort((a,b)=>
  Math.hypot(a.x-ball.x,a.y-ball.y)-Math.hypot(b.x-ball.x,b.y-ball.y)||a.id.localeCompare(b.id))[0]??null;
}
// A carry phase is a movement intent, not permission to override recovery,
// an already selected physical intervention, a delivery or a restart.
// Share the loose-ground-ball safety and priority gates between actual
// Carry acquisition and a movement-only recovery approach.
function nativeGroundCarryApproachEligible({player,ball,velocity,opponent=null,control,attackPolarity=1,carryAllowed=false,shotAllowed=false,continuing=false}){
 if(!carryAllowed||control?.kind!=='loose'||control.delivery||control.keeperHold||
    player?.role==='goalkeeper'||!['home','away'].includes(player?.team)||
    ![player?.x,player?.y,ball?.x,ball?.y,ball?.z,velocity?.x,velocity?.y,velocity?.z].every(Number.isFinite)||
    ball.z<.095||ball.z>.23||Math.abs(velocity.z)>.8||Math.hypot(velocity.x,velocity.y)>(continuing?7.2:4.5)||
    !hasNativeOpenCarrySpace(ball,opponent))return false;
 // Do not replace the ordinary loose-ball approach in the shared shot
 // envelope when shooting is permitted. Contact-time lane ranking still
 // decides whether a shot, pass or carry is actually appropriate.
 if(shotAllowed&&inNativeGroundShotRange(ball,player.team,attackPolarity))return false;
 return true;
}
// Deliberate acquisition of a reachable loose ground ball is a carry
// movement intent, not an awarded possession or permission to kick.
// Use the same live open-space geometry for every participant count.
export function nativeLooseBallCarryIntent({player,ball,velocity,opponent=null,control,attackPolarity=1,carryAllowed=false,shotAllowed=false,previousCycle=null,carryIntent=null}={}){
 const requested=validateCarryMovementIntent(carryIntent);
 // A previously witnessed open-space cycle may need to recover a rolling
 // ball after control is temporarily loose. This authorizes movement only.
 const continuing=Number.isSafeInteger(previousCycle?.witnessTick)&&
  (['release','roll','intercept','strike'].includes(previousCycle.stage)||
   !!requested&&previousCycle.stage==='acquire');
 if(!nativeGroundCarryApproachEligible({player,ball,velocity,opponent,control,attackPolarity,carryAllowed,shotAllowed,continuing}))return false;
 const dir=attackDirection(player.team,attackPolarity),ahead=(ball.x-player.x)*dir,lateral=ball.y-player.y;
 const gap=Math.hypot(ahead,lateral);
 // Explicit stop/turn may legitimately put the sphere beside or behind
 // the original goalward line. Keep the existing bounded loose-ball
 // approach envelope, not the legacy goalward-only alignment predicate.
 // This is movement eligibility only: the cycle and native shoe executor
 // still decide the real strike. Outside reach, ordinary pursuit wins.
 if(requested)return gap<=(continuing?1.35:.90);
 // A slow ball alongside or underneath the runner is a recovery
 // problem, not a reason to run through it. Keep the open carry
 // controller in charge of reacquisition when there is no shot priority.
 // An unwitnessed ordinary approach may enter the rear-quarter
 // recovery only when virtually on top of a slow ball. Wider recovery
 // requires the previous authenticated rolling cycle.
 const recover=(continuing&&gap<=.85||!shotAllowed&&gap<=.30)&&ahead<.12&&Math.hypot(velocity.x,velocity.y)<=2.5;
 return recover||ahead>=.15&&gap<=(continuing?1.35:.90)&&Math.abs(lateral)<=.40&&velocity.x*dir>=-.20;
}
// A failed Brake may leave the ball beyond acquisition reach. Keep the
// ordinary approach duty (no carry cycle, contact or ownership grant),
// but prepare the same incoming-side recovery as the reachable Brake.
// First approach with lateral clearance; only then pass the ball.
// The canonical mover applies the requested limits; no added reach.
export function planExplicitCarryLooseApproach({player,ball,velocity,opponent=null,control,attackPolarity=1,carryAllowed=false,shotAllowed=false,carryIntent=null}={}){
 const requested=validateCarryMovementIntent(carryIntent);
 if(!requested?.stop||!nativeGroundCarryApproachEligible({player,ball,velocity,opponent,control,attackPolarity,carryAllowed,shotAllowed}))return null;
 const dx=ball.x-player.x,dy=ball.y-player.y;
 const gap=Math.hypot(dx,dy);
 if(gap<=.90)return null;
 const speed=Math.hypot(velocity.x,velocity.y);
 // The reachable Brake uses the opposite of live ball velocity. Use
 // that bearing here too; reversing the reference at acquisition would
 // send the actor back into a detour from the opposite side.
 const unit=speed>.12?{x:-velocity.x/speed,y:-velocity.y/speed}:requested.heading;
 const ahead=dx*unit.x+dy*unit.y,lateral=-dx*unit.y+dy*unit.x;
 const side=Math.abs(lateral)>.035?-Math.sign(lateral):1;
 // Far behind the sphere, approach no closer than the trailing lane
 // margin until the lateral clearance is established. This permits
 // forward progress without pointing through the ball.
 const along=ahead<.12&&-side*lateral<.35?Math.min(-ahead,.75):-.42;
 const offset=ahead<.34?side*.48:0;
 const target=nativeCarryPursuitTarget({target:{x:ball.x+unit.x*along-unit.y*offset,
  y:ball.y+unit.y*along+unit.x*offset},player,ball,unit,team:player.team,polarity:attackPolarity});
 return Object.freeze({target,configuration:nativeReferenceCarryKinematics(requested.phase)});
}
export function nativeCarryMotionHasPriority({movementKind,restartPlacement=null,recoveryLocked=false,balance=null,slide=null,shoulder=null,deliveryPlan=null}={}){
 return movementKind==='carry-ball'&&!restartPlacement&&!recoveryLocked&&!balance&&!slide&&!shoulder&&!deliveryPlan;
}
// #893: when the requested line crosses the sphere, take a bounded
// rear-quarter waypoint rather than treating a reverse kick as a turn.
// Only movement intent: the ordinary 60Hz mover, collision handling and
// shoe bridge still own displacement, orientation and contact.
export function planExplicitCarryTurnRecovery({player,ball,velocity,unit,configuration,previous=null,trackRollingQuarter=false,trackIncomingLane=false,anticipateBrake=false,anticipateTurn=false}={}){
 const dx=ball.x-player.x,dy=ball.y-player.y;
 const gap=Math.hypot(dx,dy),ahead=dx*unit.x+dy*unit.y,lateral=-dx*unit.y+dy*unit.x;
 const continuing=previous?.turnRecovery===true||previous?.turnContactHandoff===true;
 // Match the existing witnessed loose-ball movement envelope. Without
 // an authenticated rolling episode, retain the previous outer bound.
 const witnessed=Number.isSafeInteger(previous?.witnessTick)&&previous.witnessTick>0;
 if(gap>(witnessed?1.35:1.15)||(!continuing&&ahead>=.12&&Math.abs(lateral)<=.26))return null;
 const slowIncomingLane=trackIncomingLane&&Math.hypot(velocity.x,velocity.y)<1;
 const runnerLateral=Math.abs(-player.vx*unit.y+player.vy*unit.x);
 if(continuing&&ahead>=.34&&Math.abs(lateral)<=.20&&
    !(slowIncomingLane&&runnerLateral>.65))return null;
 // Side is relative to the requested heading, so rotating all the
 // geometry by pi produces the exact mirrored recovery. Keep the chosen
 // side until the rear approach is reached, instead of oscillating.
 const sameBearing=!previous?.turnBearing||
  previous.turnBearing.x*unit.x+previous.turnBearing.y*unit.y>=.95;
 const side=continuing&&sameBearing&&[1,-1].includes(previous.turnSide)?previous.turnSide:
  Math.abs(lateral)>.035?-Math.sign(lateral):1;
 const radius=.48;
 let along,offset;
 if(ahead<.12&&-side*lateral<.35){
  // First establish clearance on the chosen side. Once that lane is
  // reached, advance along it even if the ball is still outside
  // immediate reach: holding the lateral waypoint would strand the
  // runner at an unchanged position. Signed clearance also prevents
  // moving through the ball from the wrong side of a retained lane.
  along=-ahead;offset=side*radius;
  // A controlled stop must prepare the receiving side while the ball
  // is still moving, not first stop the runner and then chase it. Follow
  // a short prediction of the trailing quarter of the rolling sphere
  // while establishing lateral clearance. The offset is measured in
  // the live ball frame; canonical acceleration, braking, turn rate and
  // the existing contact-side gate remain unchanged. No timed movement.
  const rollAway=-(velocity.x*unit.x+velocity.y*unit.y);
  const runnerAlong=-(player.vx*unit.x+player.vy*unit.y);
  if(anticipateBrake&&trackIncomingLane&&ahead<-.30&&rollAway>1&&runnerAlong>0){
   const closing=Math.max(0,runnerAlong-rollAway);
   const rearMargin=Math.max(.30,Math.min(.48,.30+closing**2/(2*configuration.brakingMps2)));
   const lead=Math.min(.85,rollAway*.25);
   along=rearMargin-lead;
  }else if(trackIncomingLane&&ahead<-.48&&rollAway>2.5&&rollAway>runnerAlong){
   const relativeLead=Math.min(.12,(rollAway-runnerAlong)*.20);
   along=Math.min(-ahead,Math.max(.30,.42-relativeLead));
  }
 }else if(ahead<.34){
  along=-.42;offset=side*radius;
  // A witnessed crosswise roll is moving the rear-quarter waypoint away.
  // Follow its short predicted transverse position while the runner is
  // already on the safe side, rather than repeatedly braking toward the
  // ball's old location. This is a movement target, not a strike proposal.
  // Keep the rear margin, canonical speed/braking limits and live contact
  // gate. Never use this anticipation for the separately certified stop.
  const transverse=-velocity.x*unit.y+velocity.y*unit.x;
  const runnerTransverse=-player.vx*unit.y+player.vy*unit.x;
  const clearance=-side*lateral;
  if(anticipateTurn&&trackRollingQuarter&&!trackIncomingLane&&!anticipateBrake&&witnessed&&
     clearance>=.35&&-side*transverse>.55&&-side*runnerTransverse>.15){
   const lead=Math.min(.65,(-side*transverse)*.25,clearance-.20+.25);
   offset-=side*lead;
  }
  // Once lateral clearance is established, intercept the moving ball's
  // receiving quarter rather than following a waypoint at its speed.
  // The prediction is the same bounded horizon as the trailing stage.
  // Keep the side lane until the runner is actually ahead of the ball.
  if(anticipateBrake&&trackIncomingLane){
   const rollAway=Math.max(0,-(velocity.x*unit.x+velocity.y*unit.y));
   // With actual signed lateral clearance established, use the runner's
   // available closing capacity instead of merely matching ball speed.
   // Taper the extra intercept lead as the body enters the receiving
   // quarter so it can brake before contact rather than overshoot it.
   // Keep the original short lead before clearance and at handoff.
   const cleared=Math.max(0,Math.min(1,(-side*lateral-.35)/.10));
   const remaining=Math.max(0,Math.min(1,(.22-ahead)/.34));
   const headroom=Math.max(0,configuration.maxSpeedMps-rollAway);
   const extraLead=Math.min(.55,headroom*.30)*cleared*remaining;
   along-=Math.min(.85,rollAway*.25)+extraLead;
   if(ahead>=.22&&-side*lateral>=.20)offset=side*.12;
  }
 }else{
  along=-.42;offset=0;
  if(anticipateBrake&&trackIncomingLane){
   const rollAway=Math.max(0,-(velocity.x*unit.x+velocity.y*unit.y));
   along-=Math.min(.85,rollAway*.25);
   offset=side*.12;
  }
  // A slow incoming sphere needs a settled receiving boot, not a
  // sideways lunge. Brake lateral momentum at the inner quarter
  // before making the final physical approach; keep the same rear
  // margin and never widen the strike envelope.
  if(slowIncomingLane)offset=side*.12;
  // Once safely behind the sphere, track its live transverse roll
  // instead of repeatedly braking toward a point it has already left.
  // Limit prediction to the existing .20s projection horizon, a .25m
  // lead and the remaining lateral error. Stay at the rear quarter;
  // neither the contact envelope nor readiness is expanded.
  const transverse=-velocity.x*unit.y+velocity.y*unit.x;
  if(trackRollingQuarter&&witnessed&&-side*lateral>.35&&
     -side*transverse>.55){
   offset=-side*Math.min(.25,Math.abs(transverse)*.20,Math.abs(lateral)-.20);
  }
  // In the final quarter, a moving transverse target can still strand the
  // runner behind the sphere until it has almost stopped. Lead that target
  // using the observed roll and relative closing speed. Reserve the existing
  // .20m alignment margin: taper to the live position as the gap closes.
  // This is steering only; the ordinary readiness and actual shoe START
  // still decide whether the next impulse is possible.
  const clearance=-side*lateral,rolling=-side*transverse;
  const runner=-side*(-player.vx*unit.y+player.vy*unit.x);
  if(anticipateTurn&&trackRollingQuarter&&!trackIncomingLane&&!anticipateBrake&&witnessed&&
     clearance>.20&&rolling>.55&&runner>.15){
   const relativeClosing=Math.max(0,runner-rolling);
   const brakingRoom=Math.max(0,clearance-.20-relativeClosing**2/(2*configuration.brakingMps2));
   const blend=Math.min(1,brakingRoom/.25);
   // The final approach needs a smaller prediction than initial pursuit:
   // reserve the existing rear-quarter distance and .20s projection horizon.
   // A faster redirection must not trade away close ball control.
   const lead=Math.min(.42,rolling*.20+brakingRoom*.5);
   const current=-side*offset;
   offset=-side*Math.max(current,lead*blend);
  }
 }
 // During established safe-side travel, the old finite lead can ask for
 // less transverse speed than the ball itself: the diagonal rear target
 // consumes part of the same speed budget. Invert the canonical stopping-
 // distance target law on that axis, keeping the .42m rear margin.
 // This is a virtual movement target, not a velocity/contact override.
 let turnRollMatching=false;
 if(anticipateTurn&&trackRollingQuarter&&!trackIncomingLane&&!anticipateBrake&&
    continuing&&sameBearing&&witnessed&&previous?.brakeRequested!==true&&
    ahead<.34&&-side*lateral>=.35&&gap<=.85&&along===-.42){
  const rolling=-side*(-velocity.x*unit.y+velocity.y*unit.x);
  const runner=-side*(-player.vx*unit.y+player.vy*unit.x);
  const forward=velocity.x*unit.x+velocity.y*unit.y;
  if(rolling>.55&&rolling>runner&&runner>.15&&Math.abs(forward)<rolling){
   const remaining=Math.abs(ahead+along),current=-side*lateral-side*offset;
   // The existing maximum speed and stopping law bound the virtual
   // target distance. Match transverse roll only (no added catch-up),
   // while preserving the original safe rear-quarter direction.
   const maximum=configuration.maxSpeedMps**2/(2*configuration.brakingMps2);
   const upper=Math.sqrt(Math.max(0,maximum**2-remaining**2));
   const transverseSpeed=d=>{
    const distance=Math.hypot(d,remaining);
    return distance>0?d/distance*Math.min(configuration.maxSpeedMps,
     Math.sqrt(2*configuration.brakingMps2*distance)):0;
   };
   const desired=Math.min(rolling,configuration.maxSpeedMps);
   if(current>=0&&upper>current&&transverseSpeed(current)<desired){
    let lo=current,hi=upper;
    for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(transverseSpeed(mid)<desired)lo=mid;else hi=mid;}
    offset=-side*(Math.min(hi,upper)+side*lateral);
    turnRollMatching=true;
   }
  }
 }
 const target=Object.freeze({x:ball.x+unit.x*along-unit.y*offset,
  y:ball.y+unit.y*along+unit.x*offset});
 const distance=Math.hypot(target.x-player.x,target.y-player.y);
 return Object.freeze({target,turnSide:side,turnRecovery:true,turnBearing:Object.freeze({x:unit.x,y:unit.y}),
  ...(turnRollMatching?{turnRollMatching:true}:{}),
  requestedSpeedMps:Math.min(configuration.maxSpeedMps,
   Math.sqrt(2*configuration.brakingMps2*distance))});
}
// A side-foot correction has two distinct bearings: the live body/ball
// approach and the requested outgoing ball direction. Only use the former
// to check the ordinary strike envelope during an existing witnessed turn.
// The full requested impulse is unchanged; body radial projection is only
// a planning proxy, never a substitute for the actual shoe START gate.
export function planExplicitCarryLateralContact({player,ball,velocity,requested,configuration,previousCycle,witnessTick,playerAttributes=uniformSoloCarryAttributes(50),attackPolarity=1}={}){
 if(!requested||requested.stop||!Number.isSafeInteger(previousCycle?.witnessTick)||previousCycle.witnessTick<=0||
    witnessTick!==previousCycle.witnessTick||previousCycle.brakeRequested===true||
    !(previousCycle.turnRecovery===true||previousCycle.turnContactHandoff===true)||
    ![player?.facingRad,previousCycle.turnBearing?.x,previousCycle.turnBearing?.y].every(Number.isFinite))return null;
 const unit=requested.heading,body={x:Math.cos(player.facingRad),y:Math.sin(player.facingRad)};
 if(previousCycle.turnBearing.x*unit.x+previousCycle.turnBearing.y*unit.y<.95||
    body.x*unit.x+body.y*unit.y<Math.SQRT1_2)return null;
 const forward=velocity.x*unit.x+velocity.y*unit.y,transverse=-velocity.x*unit.y+velocity.y*unit.x;
 if(Math.abs(transverse)<=.55||Math.abs(forward)>Math.abs(transverse))return null;
 // Re-evaluate the ordinary envelope from acquisition on every attempt;
 // do not inherit strike hysteresis from the old or outgoing bearing.
 const contact=planOpenCarryCycle({phase:requested.phase,configuration,player,ball,velocity,unit:body,
  previous:{phase:requested.phase,stage:'acquire',witnessTick},witnessTick});
 if(!contact.strikeReady||contact.rearRecovery===true)return null;
 const dx=ball.x-player.x,dy=ball.y-player.y,gap=Math.hypot(dx,dy);
 const proposal=planNativeCarryPhaseImpulse({phase:requested.phase,playerAttributes,player,attackingSide:player.team,
  ballVelocity:velocity,ballPosition:ball,carryIntent:requested,attackPolarity});
 const j=proposal.impulseNs,magnitude=Math.hypot(j?.x??0,j?.y??0);
 if(magnitude<.025||dx*j.x+dy*j.y<=.1*gap*magnitude)return null;
 return Object.freeze({contactBearing:Object.freeze(body),impulseBearing:Object.freeze({x:j.x/magnitude,y:j.y/magnitude}),cycle:contact});
}
// After a real lateral handoff, the ball may already be rolling on the
// requested line while the body retains momentum across it. Finish the
// same movement using a braking-distance-compensated receiving waypoint.
// This is a geometric movement target, not a velocity write or a strike.
export function planExplicitCarryTurnFollowThrough({player,ball,velocity,requested,configuration,previousCycle,witnessTick}={}){
 if(!requested||requested.stop||previousCycle?.brakeRequested===true||
    !Number.isSafeInteger(witnessTick)||witnessTick<=0||
    !Number.isSafeInteger(previousCycle?.witnessTick)||previousCycle.witnessTick<=0||
    ![previousCycle.turnBearing?.x,previousCycle.turnBearing?.y].every(Number.isFinite))return null;
 const unit=requested.heading;
 if(previousCycle.turnBearing.x*unit.x+previousCycle.turnBearing.y*unit.y<.95)return null;
 const entry=previousCycle.turnContactHandoff===true&&!!previousCycle.turnContactBearing&&
  !!previousCycle.turnImpulseBearing&&witnessTick>previousCycle.witnessTick;
 const continuing=previousCycle.turnFollowThrough===true&&witnessTick===previousCycle.witnessTick;
 if(!entry&&!continuing)return null;
 const dx=ball.x-player.x,dy=ball.y-player.y,gap=Math.hypot(dx,dy);
 const ahead=dx*unit.x+dy*unit.y,lateral=-dx*unit.y+dy*unit.x;
 const forward=velocity.x*unit.x+velocity.y*unit.y,transverse=-velocity.x*unit.y+velocity.y*unit.x;
 const relative=-player.vx*unit.y+player.vy*unit.x-transverse;
 if(gap>.85||ahead<.12||Math.abs(lateral)>.45||forward<=.55||
    Math.abs(transverse)>forward||Math.abs(relative)<=.65)return null;
 // Predict the existing short roll horizon and reserve the .42m rear
 // quarter. Compensate for residual relative lateral stopping distance,
 // capped by that same margin; never prescribe a new player velocity.
 // The canonical mover shares its acceleration budget between forward
 // running and transverse correction. Its accelerating branch also
 // tapers with current speed. Do not assume full braking capacity for
 // a continuing diagonal movement. Use the existing available running
 // acceleration as a conservative prediction scale, not a velocity write.
 const speed=Math.hypot(player.vx,player.vy);
 const available=configuration.accelerationMps2*(1-REFERENCE_RUNNING_ACCELERATION_TAPER*
  Math.min(1,speed/configuration.maxSpeedMps));
 const compensationCapacity=continuing&&Number.isFinite(available)&&available>0?
  Math.min(configuration.brakingMps2,available):configuration.brakingMps2;
 const correction=Math.sign(relative)*Math.min(.42,relative**2/(2*compensationCapacity));
 let targetX=ball.x+velocity.x*.20-unit.x*.42+unit.y*correction,
  targetY=ball.y+velocity.y*.20-unit.y*.42-unit.x*correction;
 // Only an already witnessed continuing recovery may add forward lead.
 // When separation is projected past the ordinary roll boundary, reuse
 // the ordinary .65m/s catch-up allowance and .30m rear stopping margin.
 // Invert the same stopping-distance law with the lateral waypoint fixed.
 // This requests movement, not a velocity write or a strike.
 let turnForwardRecovery=false;
 const runner=player.vx*unit.x+player.vy*unit.y;
 if(continuing&&gap>.59&&runner<forward&&ahead+Math.max(0,forward-runner)*.20>=.72){
  const along=(targetX-player.x)*unit.x+(targetY-player.y)*unit.y;
  const side=-(targetX-player.x)*unit.y+(targetY-player.y)*unit.x;
  const braking=configuration.brakingMps2,max=configuration.maxSpeedMps;
  const desired=Math.min(max,forward+.65,forward+Math.sqrt(2*braking*Math.max(0,ahead-.30)));
  const maxDistance=max**2/(2*braking);
  const upper=Math.sqrt(Math.max(0,maxDistance**2-side**2));
  const component=d=>{
   const distance=Math.hypot(d,side);
   return distance>0?d/distance*Math.min(max,Math.sqrt(2*braking*distance)):0;
  };
  if(along>=0&&upper>along&&component(along)<desired){
   let lo=along,hi=upper;
   for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(component(mid)<desired)lo=mid;else hi=mid;}
   const lead=lo-along;
   if(lead>0){targetX+=unit.x*lead;targetY+=unit.y*lead;turnForwardRecovery=true;}
  }
 }
 const target=Object.freeze({x:targetX,y:targetY});
 return Object.freeze({target,turnFollowThrough:true,turnBearing:Object.freeze({x:unit.x,y:unit.y}),
  ...(turnForwardRecovery?{turnForwardRecovery:true}:{}),
  requestedSpeedMps:Math.min(configuration.maxSpeedMps,
   Math.sqrt(2*configuration.brakingMps2*Math.hypot(target.x-player.x,target.y-player.y)))});
}
export function planNativeOpenCarryMotion({player,ball,velocity,opponent=null,phase=null,previousPhase=null,attackPolarity=1,playerAttributes=uniformSoloCarryAttributes(50),sprintLeadM=0.25,historicalFixedCarry=false,previousCycle=null,witnessTick=null,carryIntent=null,priorBrakeApproach=false}={}){
 const requested=validateCarryMovementIntent(carryIntent);
 if(requested&&historicalFixedCarry)throw new TypeError('Explicit Carry intent is current physics only');
 if(!player||!hasNativeOpenCarrySpace(ball,opponent))return null;
 const selected=requested?.phase??phase??selectNativeOpenCarryPhase({previousPhase,previousCycle:historicalFixedCarry?null:previousCycle,playerSpeedMps:Math.hypot(player.vx,player.vy),
  ballSpeedMps:Math.hypot(velocity.x,velocity.y),ballGapM:Math.hypot(player.x-ball.x,player.y-ball.y)});
 const configuration=nativeReferenceCarryKinematics(selected,playerAttributes,{historicalFixedCarry});
 const dir=attackDirection(player.team,attackPolarity);
 const unit=requested?.heading??(opponent===null?(historicalFixedCarry?{x:dir,y:0}:nativeOpenCarryUnit(ball,player.team,attackPolarity)):goalwardCarryUnit(ball,player.team,attackPolarity));
 // Archived fixed research retains its original pursuit. All current
 // open-space movement now uses the same physical carry cycle.
 if(!historicalFixedCarry){
  const sameReleaseBearing=!!requested&&!requested.stop&&previousCycle?.brakeRequested!==true&&
   Number.isSafeInteger(witnessTick)&&witnessTick>0&&witnessTick===previousCycle?.witnessTick&&
   previousCycle.turnReleaseBearing?.x*unit.x+previousCycle.turnReleaseBearing?.y*unit.y>=.95&&
   (previousCycle.stage==='release'||previousCycle.stage==='roll');
  // Carry only movement provenance from an authenticated lateral follow-through
  // through ordinary same-bearing approach. It never grants contact readiness.
  const approachBearing=previousCycle?.turnFollowThrough===true?previousCycle.turnBearing:previousCycle?.turnApproachBearing;
  const dx=ball.x-player.x,dy=ball.y-player.y;
  const approachEnvelope=!!requested&&!requested.stop&&previousCycle?.brakeRequested!==true&&
   Number.isSafeInteger(witnessTick)&&witnessTick>0&&Number.isSafeInteger(previousCycle?.witnessTick)&&
   previousCycle.witnessTick>0&&approachBearing?.x*unit.x+approachBearing?.y*unit.y>=.95&&
   Math.hypot(dx,dy)<=.85&&dx*unit.x+dy*unit.y>=.12&&
   Math.abs(-dx*unit.y+dy*unit.x)<=.45&&velocity.x*unit.x+velocity.y*unit.y>=0;
  const sameTurnApproach=approachEnvelope&&witnessTick===previousCycle.witnessTick;
  const freshApproachRelease=approachEnvelope&&!!previousCycle.turnApproachBearing&&
   previousCycle.stage==='strike'&&previousCycle.strikeReady===true&&!previousCycle.rearRecovery&&
   !previousCycle.turnContactBearing&&!previousCycle.turnImpulseBearing&&witnessTick>previousCycle.witnessTick;
  const freshTurnRelease=!!requested&&!requested.stop&&previousCycle?.brakeRequested!==true&&
   previousCycle?.turnContactHandoff===true&&!previousCycle.turnContactBearing&&!previousCycle.turnImpulseBearing&&
   Number.isSafeInteger(previousCycle.witnessTick)&&previousCycle.witnessTick>0&&
   Number.isSafeInteger(witnessTick)&&witnessTick>previousCycle.witnessTick&&
   previousCycle.turnBearing?.x*unit.x+previousCycle.turnBearing?.y*unit.y>=.95;
  const cycle=planOpenCarryCycle({phase:selected,configuration,player,ball,velocity,unit,previous:previousCycle,witnessTick,
   predictTurnRelease:sameReleaseBearing});
  if(requested?.stop){
   const dx=ball.x-player.x,dy=ball.y-player.y,gap=Math.hypot(dx,dy);
   // If the rolling ball escaped reach, recover via the same pursuit
   // cycle; do not claim retention or keep chasing a synthetic target.
   // Within reach, brake the runner and allow a cushioning attempt only
   // when the live sphere is actually coming toward a front-facing shoe.
   const recover=gap>.85;
   const c=Math.cos(player.facingRad),sn=Math.sin(player.facingRad);
   const speed=Math.hypot(velocity.x,velocity.y);
   // A diagonal body-to-ball line can satisfy the incoming cone while
   // the actual shoe meets the side of the rolling sphere. Complete the
   // same rear-quarter lane alignment before proposing a strike.
   // Keep the existing independent post-solver shoe direction gate.
   const lateralRunnerMps=speed>.12?Math.abs(player.vx*velocity.y-player.vy*velocity.x)/speed:0;
   const incoming=Number.isFinite(player.facingRad)&&
    (speed>=1||lateralRunnerMps<=.65)&&
    dx*c+dy*sn>=.12&&dx*c+dy*sn<=.69&&Math.abs(-dx*sn+dy*c)<=.26&&
    gap<=.85&&speed>.12&&dx*velocity.x+dy*velocity.y<=-.5*gap*speed&&
    Math.abs(dx*velocity.y-dy*velocity.x)<=.20*speed&&
    -(c*velocity.x+sn*velocity.y)>=Math.SQRT1_2*speed;
   // First brake the runner. After an actual escape and pursuit, merely
   // stopping behind a still-rolling ball cannot cushion it. Reuse the
   // shared rear-quarter recovery on the live incoming bearing (opposite
   // ball velocity), with no change to physical reach or impulse authority.
   const separating=gap>1e-8?(dx*(velocity.x-player.vx)+dy*(velocity.y-player.vy))/gap:0;
   // A runner closing too quickly cannot simply stop at the current
   // centre: relative stopping distance would consume the rear margin.
   // Begin a lateral recovery before running underneath the sphere.
   const closing=Math.max(0,-separating);
   const closingDistance=closing**2/(2*configuration.brakingMps2);
   const overrunRisk=closingDistance>Math.max(0,gap-.30);
   // The preceding ordinary recovery approach is movement evidence
   // only; it resumes geometric recovery, not an authenticated touch.
   // Prepare a legal receiving-side contact immediately when the runner
   // is following a fast rolling ball. Waiting for an escape before
   // establishing the side lane creates an avoidable stop-and-chase.
   const trailingRoll=speed>2.5&&gap<=.65&&Number.isFinite(player.facingRad)&&
    Number.isSafeInteger(cycle.witnessTick)&&cycle.witnessTick>0&&
    dx*velocity.x+dy*velocity.y>.5*gap*speed&&
    player.vx*velocity.x+player.vy*velocity.y>=speed*speed;
   const anticipateBrake=trailingRoll||previousCycle?.brakeAnticipation===true;
   // When the actual rolling ball has stopped, complete the body's
   // deceleration relative to it. A moving receiver still has inertia:
   // targeting its own position lets it coast away from the contact.
   // Preserve the same .42m receiving quarter, with a small tolerance,
   // and keep both feet in withdrawal/acquire rather than striking.
   // This is a geometric settling intent, not evidence of possession
   // or proof that an authenticated braking impulse has occurred.
   if(anticipateBrake&&speed<=.12&&gap>=.44&&gap<=.85){
    const distance=gap-.44;
    const target=nativeCarryPursuitTarget({target:{x:player.x+dx/gap*distance,y:player.y+dy/gap*distance},
     player,ball,unit,team:player.team,polarity:attackPolarity});
    return Object.freeze({phase:selected,configuration,carryIntent:requested,target,
     cycle:Object.freeze({...cycle,brakeRequested:true,brakeAnticipation:true,brakeSettling:true,
      rearRecovery:true,stage:'acquire',strikeReady:false,target,
      requestedSpeedMps:Math.min(configuration.maxSpeedMps,Math.sqrt(2*configuration.brakingMps2*distance))})});
   }
   const recoveringStop=trailingRoll||overrunRisk||priorBrakeApproach===true||previousCycle?.brakeRequested===true&&
    (recover||previousCycle.stage==='intercept'||previousCycle.brakeRecovery===true||
     gap+Math.max(0,separating)*.20>.85);
   // Stay in the witnessed loose-ball recovery envelope; outside it
   // ordinary pursuit remains available. Do not wait until a central
   // chase has already brought the runner underneath the sphere.
   if(!incoming&&recoveringStop&&speed>.12&&gap<=1.35){
    const incomingUnit={x:-velocity.x/speed,y:-velocity.y/speed};
    const alignment=planExplicitCarryTurnRecovery({player,ball,velocity,unit:incomingUnit,configuration,
     previous:previousCycle?.brakeRecovery===true?previousCycle:
      Number.isSafeInteger(cycle.witnessTick)&&cycle.witnessTick>0?{witnessTick:cycle.witnessTick}:null,
     trackIncomingLane:true,anticipateBrake});
    const ahead=dx*incomingUnit.x+dy*incomingUnit.y;
    const lateral=-dx*incomingUnit.y+dy*incomingUnit.x;
    const side=alignment?.turnSide??(previousCycle?.brakeRecovery===true&&[1,-1].includes(previousCycle.turnSide)?
     previousCycle.turnSide:Math.abs(lateral)>.035?-Math.sign(lateral):1);
    // Use the same signed side-lane progression as a turn. In the
    // unwitnessed outer band, still establish lateral clearance before
    // advancing. Neither route crosses the sphere to reach its front.
    const along=ahead<.12&&-side*lateral<.35?-ahead:-.42;
    const offset=ahead<.34?side*.48:0;
    const waypoint=alignment?.target??{x:ball.x+incomingUnit.x*along-incomingUnit.y*offset,
     y:ball.y+incomingUnit.y*along+incomingUnit.x*offset};
    const target=nativeCarryPursuitTarget({target:waypoint,player,ball,unit:incomingUnit,team:player.team,polarity:attackPolarity});
    const distance=Math.hypot(target.x-player.x,target.y-player.y);
    return Object.freeze({phase:selected,configuration,carryIntent:requested,target,
     cycle:Object.freeze({...cycle,...alignment,target,brakeRequested:true,brakeRecovery:true,...(anticipateBrake?{brakeAnticipation:true}:{}),turnSide:side,
      turnRecovery:true,turnBearing:Object.freeze(incomingUnit),rearRecovery:true,stage:recover?'intercept':'acquire',strikeReady:false,
      requestedSpeedMps:Math.min(configuration.maxSpeedMps,Math.sqrt(2*configuration.brakingMps2*distance))})});
   }
   // A slow incoming ball can stop before it reaches the shoe. Close
   // only the remaining rear-contact distance after a short prediction
   // of its live motion; fast arrivals can meet a stationary runner.
   // Preserve the alignment episode across a failed/missed strike.
   const close=incoming?Math.max(0,gap-.55-Math.max(0,-(dx*velocity.x+dy*velocity.y)/gap)*.18):0;
   const target=recover?nativeCarryPursuitTarget({target:cycle.target,player,ball,unit,team:player.team,polarity:attackPolarity}):
    close>0?nativeCarryPursuitTarget({target:{x:player.x+dx/gap*close,y:player.y+dy/gap*close},
     player,ball,unit,team:player.team,polarity:attackPolarity}):Object.freeze({x:player.x,y:player.y});
   return Object.freeze({phase:selected,configuration,carryIntent:requested,target,
    cycle:Object.freeze({...cycle,brakeRequested:true,...(anticipateBrake&&speed>.12?{brakeAnticipation:true}:{}),stage:recover?'intercept':incoming?'strike':'acquire',
     ...(incoming?{rearRecovery:true,brakeRecovery:true,turnRecovery:true,
      turnBearing:Object.freeze({x:-velocity.x/speed,y:-velocity.y/speed}),
      ...(previousCycle?.brakeRecovery===true&&[1,-1].includes(previousCycle.turnSide)?{turnSide:previousCycle.turnSide}:{})}:{}),
     strikeReady:!recover&&incoming,requestedSpeedMps:recover?cycle.requestedSpeedMps:
      Math.min(configuration.maxSpeedMps,Math.sqrt(2*configuration.brakingMps2*close)),target}),target});
  }
  if(requested){
   const follow=planExplicitCarryTurnFollowThrough({player,ball,velocity,requested,configuration,
    previousCycle,witnessTick:cycle.witnessTick});
   if(follow){
    const target=nativeCarryPursuitTarget({target:follow.target,player,ball,unit,team:player.team,polarity:attackPolarity});
    return Object.freeze({phase:selected,configuration,carryIntent:requested,target,
     cycle:Object.freeze({...cycle,...follow,target,stage:'intercept',strikeReady:false,rearRecovery:true})});
   }
   const recovery=planExplicitCarryTurnRecovery({player,ball,velocity,unit,configuration,
    previous:previousCycle,trackRollingQuarter:true,anticipateTurn:true});
   if(recovery){
    const target=nativeCarryPursuitTarget({target:recovery.target,player,ball,unit,team:player.team,polarity:attackPolarity});
    const lateral=planExplicitCarryLateralContact({player,ball,velocity,requested,configuration,previousCycle,
     witnessTick:cycle.witnessTick,playerAttributes,attackPolarity});
    if(lateral){
     // Keep the safe recovery waypoint and its speed, but prepare the
     // original shoe using the live body-relative strike geometry.
     // Existing withdrawal and physical separating-impulse gate decide
     // whether this attempt can actually become a touch.
     return Object.freeze({phase:selected,configuration,carryIntent:requested,target,
      cycle:Object.freeze({...lateral.cycle,target,requestedSpeedMps:Math.min(recovery.requestedSpeedMps,lateral.cycle.requestedSpeedMps),
       turnContactHandoff:true,turnSide:recovery.turnSide,turnBearing:requested.heading,
       turnContactBearing:lateral.contactBearing,turnImpulseBearing:lateral.impulseBearing})});
    }
    return Object.freeze({phase:selected,configuration,carryIntent:requested,target,
     cycle:Object.freeze({...cycle,...recovery,target,stage:'acquire',strikeReady:false,rearRecovery:true})});
   }
   // The old movement can retain an authenticated rolling episode across
   // a direction change, but cannot strike until the real body aligns.
   const facing=Number.isFinite(player.facingRad)?
    Math.cos(player.facingRad)*unit.x+Math.sin(player.facingRad)*unit.y:0;
   // A geometric rear-quarter recovery is not complete until the
   // actual body faces the next touch. Keep ball-facing orientation
   // while closing to the rear contact point instead of facing the
   // lateral retreat velocity as soon as the waypoint is reached.
   if(facing<Math.SQRT1_2&&(previousCycle?.turnRecovery===true||previousCycle?.turnContactHandoff===true)&&
      Math.hypot(ball.x-player.x,ball.y-player.y)<=.85){
    const target=nativeCarryPursuitTarget({target:{x:ball.x-unit.x*.42,y:ball.y-unit.y*.42},
     player,ball,unit,team:player.team,polarity:attackPolarity});
    const distance=Math.hypot(target.x-player.x,target.y-player.y);
    return Object.freeze({phase:selected,configuration,carryIntent:requested,target,
     cycle:Object.freeze({...cycle,target,turnRecovery:true,turnSide:previousCycle.turnSide,
      turnBearing:Object.freeze({x:unit.x,y:unit.y}),rearRecovery:true,stage:'acquire',strikeReady:false,
      requestedSpeedMps:Math.min(configuration.maxSpeedMps,Math.sqrt(2*configuration.brakingMps2*distance))})});
   }
   const target=nativeCarryPursuitTarget({target:cycle.target,player,ball,unit,team:player.team,polarity:attackPolarity});
   // Retain ball-facing movement during the actual strike attempt after
   // a turn. Dropping rearRecovery at geometric alignment makes the body
   // immediately follow its residual lateral velocity, precisely when
   // the shoe needs to approach the sphere. The existing mover still
   // bounds the rotation; a new witness or changed bearing ends this
   // handoff. Keep the orientation request distinct from geometric
   // recovery: recovery never grants strike readiness, while this flag
   // only accompanies an already-ready cycle. No contact authority added.
   const turnHandoff=cycle.strikeReady&&facing>=Math.SQRT1_2&&
    (previousCycle?.turnRecovery===true||previousCycle?.turnContactHandoff===true)&&
    previousCycle.brakeRequested!==true&&
    previousCycle.turnBearing?.x*unit.x+previousCycle.turnBearing?.y*unit.y>=.95&&
    cycle.witnessTick===previousCycle.witnessTick;
   const nextCycle=facing<Math.SQRT1_2?Object.freeze({...cycle,strikeReady:false}):
    turnHandoff?Object.freeze({...cycle,turnContactHandoff:true,
     turnSide:previousCycle.turnSide,turnBearing:Object.freeze({x:unit.x,y:unit.y})}):cycle;
   const releaseCycle=(freshTurnRelease||freshApproachRelease||sameReleaseBearing)&&!nextCycle.strikeReady&&
    !nextCycle.rearRecovery&&(nextCycle.stage==='release'||nextCycle.stage==='roll')?
    Object.freeze({...nextCycle,turnReleaseBearing:Object.freeze({x:unit.x,y:unit.y})}):nextCycle;
   const approachCycle=sameTurnApproach&&!releaseCycle.rearRecovery&&!releaseCycle.turnContactBearing&&
    !releaseCycle.turnImpulseBearing&&['acquire','intercept','strike'].includes(releaseCycle.stage)?
    Object.freeze({...releaseCycle,turnApproachBearing:Object.freeze({x:unit.x,y:unit.y})}):releaseCycle;
   return Object.freeze({phase:selected,configuration,carryIntent:requested,target,cycle:approachCycle});
  }
  return Object.freeze({phase:selected,configuration,cycle,
   target:nativeCarryPursuitTarget({target:cycle.target,player,ball,unit,team:player.team,polarity:attackPolarity})});
 }
 const offset=nativeCarryPursuitOffset({phase:selected,configuration,player,ball,velocity,attackPolarity,sprintLeadM,historicalFixedCarry});
 return Object.freeze({phase:selected,configuration,target:Object.freeze({x:Math.max(-52.06,Math.min(52.06,ball.x+unit.x*offset)),y:Math.max(-33.56,Math.min(33.56,ball.y+unit.y*offset))})});
}
export function nativeCarryPursuitOffset({phase,configuration,player,ball,velocity,attackPolarity=1,sprintLeadM=0.25,historicalFixedCarry=false}={}){
 if(typeof historicalFixedCarry!=='boolean'||!SOLO_CARRY_PHASES.includes(phase)||![configuration?.ballTargetOffsetM,player?.x,ball?.x,velocity?.x,velocity?.y,sprintLeadM].every(Number.isFinite)||sprintLeadM<0||sprintLeadM>0.25)throw new TypeError('Live carry pursuit geometry required');
 const direction=attackDirection(player.team,attackPolarity);
 const ahead=(ball.x-player.x)*direction;
 const scale=Math.max(0,Math.min(1,(ahead-0.44)/0.16));
 // Leave room for a forward rolling ball; restore the original approach
 // as the gap closes or ball slows. Steering only, no touch suppression.
 const rolling=Math.max(0,Math.min(1,(velocity.x*direction-0.8)/1.2));
 const moderateOffset=-0.06-0.08*scale*rolling;
 if(phase==='control')return configuration.ballTargetOffsetM;
 if(phase==='moderate'){
  if(historicalFixedCarry)return moderateOffset;
  const forward=velocity.x*direction;
  // Moderate runs with a moving ball, rather than braking to a static
  // nearby point. Preserve acquisition and the historical comparator.
  const blend=Math.max(0,Math.min(1,(forward-2.5)/1.0))*scale;
  const speed=Math.min(configuration.maxSpeedMps,Math.max(0,forward+.35+2*(ahead-.65)));
  const target=Math.max(-.14,Math.min(.35,speed**2/(2*configuration.brakingMps2)-ahead));
  return moderateOffset+(target-moderateOffset)*blend;
 }
 const originalOffset=Math.hypot(velocity.x,velocity.y)<0.45?-0.18:0.08+sprintLeadM*scale;
 if(historicalFixedCarry)return originalOffset;
 // Running toward a moving ball is not the same as braking to a point.
 // Use the same canonical stopping-distance law to request a speed that
 // tracks the rolling ball at a larger lead, restoring catchup naturally.
 const forward=velocity.x*direction;
 const rollingWeight=Math.max(0,Math.min(1,(forward-1.5)/1.5));
 const reachWeight=Math.max(0,Math.min(1,(ahead-.35)/.15));
 const blend=rollingWeight*reachWeight;
 // A fast rolling ball can lead the runner. As it slows, close the
 // gap sooner rather than tracking a slow ball at a fixed distance.
 // This adjusts pursuit only; native contact still authorizes every touch.
 const speedBlend=Math.max(0,Math.min(1,(forward-3.5)/1.5));
 const desiredGapM=.50+.35*speedBlend;
 // Recover while the ball still has useful running speed instead of
 // following its entire deceleration cycle. At fast rolling speeds the
 // established free-roll lead remains unchanged. This is pursuit intent
 // only; the two real shoes and contact authority remain untouched.
 const decelerationRecovery=.80*Math.max(0,Math.min(1,(5.2-forward)/1.7))*Math.max(0,Math.min(1,(forward-2.5)/.8));
 const baseSpeed=Math.max(0,Math.min(configuration.maxSpeedMps,forward+2.4*(ahead-desiredGapM)+decelerationRecovery));
 // Do not chase each new high-speed push immediately. In established
 // Sprint, pace the release, then intercept the decelerating ball.
 // Relative geometry, not elapsed time, sets the transition.
 const runner=Math.max(0,(player.vx??0)*direction);
 const running=Math.max(0,Math.min(1,(runner-3.2)/1.2))*Math.max(0,Math.min(1,(forward-3.6)/1.0));
 const fast=Math.max(0,Math.min(1,(forward-4.9)/.8));
 const releaseSpeed=Math.max(4.6,Math.min(5.85,5.25+2.0*(ahead-.72)));
 const interceptSpeed=Math.min(6.1,Math.max(0,forward+.40+2.0*(ahead-.66)));
 // If the witnessed forward gap is about to leave reach, intercept
 // sooner. Preserve the existing reach observer; do not extend it.
 const projectedGap=ahead+Math.max(0,forward-runner)*.20;
 const reachRecovery=Math.max(0,Math.min(1,(projectedGap-.98)/.15));
 const pace=releaseSpeed*fast+interceptSpeed*(1-fast);
 const cycleSpeed=Math.min(configuration.maxSpeedMps,pace+reachRecovery*Math.max(0,forward+.35-pace));
 const desiredSpeed=baseSpeed+(cycleSpeed-baseSpeed)*running;
 const stoppingDistance=desiredSpeed**2/(2*configuration.brakingMps2);
 const matchedOffset=Math.max(-.50,Math.min(.50+.45*running,stoppingDistance-ahead));
 return originalOffset+(matchedOffset-originalOffset)*blend;
}
