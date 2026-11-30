// #628 solo Carry: evidence-only phase selection at fixed 60Hz.
// No timed script, fake collision, possession, teleport or ball speed clamp.
import {validateSoloCarryAttributes,uniformSoloCarryAttributes,
 calibrateSoloCarryKinematics,calibrateSoloCarryTouch} from './solo-carry-attribute-calibration.mjs';
import {attackDirection,goalwardCarryUnit,nativeOpenCarryUnit,nativeCarryPursuitTarget,inNativeGroundShotRange} from './match-directions.mjs';
import {planOpenCarryCycle} from './native-open-carry-cycle.mjs';
export const SOLO_CARRY_PHASES=Object.freeze(['control','moderate','sprint']);
const profiles=Object.freeze({
 control:Object.freeze({
  label:'Control',maxSpeedMps:3.0,accelerationMps2:6,brakingMps2:10,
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
 playerSpeedMps,ballSpeedMps,ballGapM,lockedPhase=null,playerAttributes=null,historicalKinematics=false,previousCycle=null}={}){
 if(typeof historicalKinematics!=='boolean'||!SOLO_CARRY_PHASES.includes(previousPhase)||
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
 const calibrated=historicalKinematics&&attributeInputs===null?profiles[phase]:nativeReferenceCarryKinematics(phase,attributeInputs??uniformSoloCarryAttributes(50));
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
 const sprint=playerSpeedMps>=2.58&&ballSpeedMps>=2.20&&ballGapM>=0.46;
 const moderate=playerSpeedMps>=1.45&&ballSpeedMps>=0.90&&ballGapM>=0.40;
 // A newly selected carry may already be at speed; only consecutive
 // same-actor carry decisions inherit the preceding phase.
 if(previousPhase===null)return sprint?'sprint':moderate?'moderate':'control';
 // Within the same witnessed rolling episode, a momentarily close
 // ball at the strike/release boundary is not a reduction in running
 // pace. Retain the previous phase only while both live speeds remain
 // above the existing hysteresis floors and the ball remains reachable.
 const continuing=previousCycle?.phase===previousPhase&&Number.isSafeInteger(previousCycle.witnessTick)&&
  ['release','roll','intercept','strike'].includes(previousCycle.stage)&&ballGapM<=1.35;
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
 control:Object.freeze({targetSpeedMps:3.35,maxImpulseNs:1.10,spacingTicks:48,leadMps:.90,launchFraction:.82}),
 moderate:Object.freeze({targetSpeedMps:4.65,maxImpulseNs:1.50,spacingTicks:32,leadMps:1.45,launchFraction:3.48/4.65}),
 sprint:Object.freeze({targetSpeedMps:7.20,maxImpulseNs:2.55,spacingTicks:82,leadMps:1.70,launchFraction:.85})
});
export function planNativeCarryPhaseImpulse({phase,playerAttributes=uniformSoloCarryAttributes(50),player,attackingSide,ballVelocity,attackPolarity=1,nativeFixedSprintLongStride=false,historicalFixedCarry=false,compactCarry=false,unit=null}={}){
 if(!Object.hasOwn(CARRY_TOUCH_PROFILES,phase)||player?.team!==attackingSide||
    ![player.vx,player.vy,ballVelocity?.x,ballVelocity?.y].every(Number.isFinite)||
    typeof compactCarry!=='boolean'||typeof historicalFixedCarry!=='boolean'||typeof nativeFixedSprintLongStride!=='boolean'||nativeFixedSprintLongStride&&phase!=='sprint')throw new TypeError('Live carry phase state required');
 const shortTouch=historicalFixedCarry||compactCarry;
 const profile=shortTouch?CARRY_TOUCH_PROFILES[phase]:SHARED_ROLLING_TOUCH_PROFILES[phase];
 const attrs=validateSoloCarryAttributes(playerAttributes),config=calibrateSoloCarryTouch(profile,attrs);
 const forward=attackDirection(attackingSide,attackPolarity);
 const heading=shortTouch||unit===null?{x:forward,y:0}:unit;
 if(![heading.x,heading.y].every(Number.isFinite)||Math.abs(Math.hypot(heading.x,heading.y)-1)>1e-6||heading.x*forward<=0)throw new TypeError('Forward unit carry bearing required');
 const directed=!shortTouch&&unit!==null;
 const playerForward=Math.max(0,heading.x*player.vx+heading.y*player.vy),ballForward=heading.x*ballVelocity.x+heading.y*ballVelocity.y;
 const lateral=-heading.y*ballVelocity.x+heading.x*ballVelocity.y;
 const aheadAllowance=shortTouch?(phase==='sprint'?(nativeFixedSprintLongStride?1.40:1.05):phase==='moderate'?0.85:0.48):profile.leadMps;
 // A slow runner striking a stationary/slow ball still needs a forward
 // rolling lead. The target is bounded by the phase ceiling, and the
 // existing exclusive physical START and impulse cap remain authoritative.
 // A runner already moving with a rolling ball can sustain a stronger
 // forward push than the initial acceleration touch. Keep the same
 // phase ceiling, genuine START authority and existing impulse cap.
 const rollingSprint=!shortTouch&&phase==='sprint';
 const runningBlend=rollingSprint?
  Math.max(0,Math.min(1,(playerForward-2.4)/.6))*Math.max(0,Math.min(1,(ballForward-1.5)/1)):0;
 // Keep slow launch unchanged. A longer touch is available only to
 // a runner already at pace, not to an actor standing still.
 const establishedRun=rollingSprint?Math.max(0,Math.min(1,(playerForward-3.6)/1.4))*runningBlend:0;
 const launchFraction=shortTouch?0:profile.launchFraction+(.94-profile.launchFraction)*runningBlend;
 const launchFloor=shortTouch?.8:rollingSprint?
  config.targetSpeedMps*launchFraction*(6.3/7.2+(1-6.3/7.2)*establishedRun):
  config.targetSpeedMps*launchFraction;
 // The ceiling is a planar speed budget, not an independent forward
 // allowance. Leave 2% headroom for residual solver velocity and keep
 // the existing lateral motion; only limit the proposed forward push.
 const planarBudget=config.targetSpeedMps*.98;
 // Preserve the straight-line phase law unless a real lateral drift
 // requires correcting the next touch. Spend the SAME impulse budget on
 // the vector difference, rather than rotating a forward-only increment.
 const correcting=directed&&(Math.abs(lateral)>.25||Math.abs(heading.y)>1e-8);
 const forwardCeiling=rollingSprint&&!correcting?Math.sqrt(Math.max(0,planarBudget**2-lateral**2)):config.targetSpeedMps;
 const controlledTarget=Math.min(forwardCeiling,Math.max(launchFloor,playerForward+aheadAllowance));
 const requiredDelta=controlledTarget-ballForward;
 let impulseNs;
 if(correcting){
  const correction=-lateral;
  // Do not accelerate an already faster rolling ball just to correct its
  // direction. The finite impulse can also brake excessive forward pace.
  const dx=heading.x*requiredDelta-heading.y*correction,dy=heading.y*requiredDelta+heading.x*correction;
  const delta=Math.hypot(dx,dy),scale=delta>.12?Math.min(.43,config.maxImpulseNs/delta):0;
  impulseNs=scale>0?Object.freeze({x:dx*scale,y:dy*scale,z:0}):null;
 }else impulseNs=requiredDelta<=.12?null:Object.freeze({x:heading.x*Math.min(config.maxImpulseNs,.43*requiredDelta),y:heading.y*Math.min(config.maxImpulseNs,.43*requiredDelta),z:0});
 return Object.freeze({phase,attributes:attrs,nativeFixedSprintLongStride,playerForwardSpeedMps:playerForward,
  observedPreImpulseBallForwardMps:ballForward,calibratedTargetSpeedMps:config.targetSpeedMps,
  controlledTargetSpeedMps:controlledTarget,impulseNs,...(runningBlend>0?{rollingSprintPushBlend:runningBlend}:{})});
}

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

export function nativeReferenceCarryKinematics(phase,playerAttributes=uniformSoloCarryAttributes(50)){
 if(!SOLO_CARRY_PHASES.includes(phase))throw new TypeError('Unknown native Carry phase');
 const override=phase==='moderate'?{maxSpeedMps:4.7,accelerationMps2:9,brakingMps2:11,ballTargetOffsetM:-0.30}:
  phase==='sprint'?{maxSpeedMps:7.0,accelerationMps2:14,brakingMps2:14,ballTargetOffsetM:-0.62}:null;
 const tuned=override===null?profiles[phase]:Object.freeze({...profiles[phase],...override});
 return Object.freeze({...tuned,...calibrateSoloCarryKinematics(tuned,playerAttributes)});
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
// Deliberate acquisition of a reachable loose ground ball is a carry
// movement intent, not an awarded possession or permission to kick.
// Use the same live open-space geometry for every participant count.
export function nativeLooseBallCarryIntent({player,ball,velocity,opponent=null,control,attackPolarity=1,carryAllowed=false,shotAllowed=false,previousCycle=null}={}){
 // A previously witnessed open-space cycle may need to recover a rolling
 // ball after control is temporarily loose. This authorizes movement only.
 const continuing=Number.isSafeInteger(previousCycle?.witnessTick)&&
  ['release','roll','intercept','strike'].includes(previousCycle.stage);
 if(!carryAllowed||control?.kind!=='loose'||control.delivery||control.keeperHold||
    player?.role==='goalkeeper'||!['home','away'].includes(player?.team)||
    ![player?.x,player?.y,ball?.x,ball?.y,ball?.z,velocity?.x,velocity?.y,velocity?.z].every(Number.isFinite)||
    ball.z<.095||ball.z>.23||Math.abs(velocity.z)>.8||Math.hypot(velocity.x,velocity.y)>(continuing?7.2:4.5)||
    !hasNativeOpenCarrySpace(ball,opponent))return false;
 // Do not replace the ordinary loose-ball approach in the shared shot
 // envelope when shooting is permitted. Contact-time lane ranking still
 // decides whether a shot, pass or carry is actually appropriate.
 if(shotAllowed&&inNativeGroundShotRange(ball,player.team,attackPolarity))return false;
 const dir=attackDirection(player.team,attackPolarity),ahead=(ball.x-player.x)*dir,lateral=ball.y-player.y;
 const gap=Math.hypot(ahead,lateral);
 // A slow ball alongside or underneath the runner is a recovery
 // problem, not a reason to run through it. Keep the open carry
 // controller in charge of reacquisition when there is no shot priority.
 // An unwitnessed ordinary approach may enter the rear-quarter
 // recovery only when virtually on top of a slow ball. Wider recovery
 // requires the previous authenticated rolling cycle.
 const recover=(continuing&&gap<=.85||!shotAllowed&&gap<=.30)&&ahead<.12&&Math.hypot(velocity.x,velocity.y)<=2.5;
 return recover||ahead>=.15&&gap<=(continuing?1.35:.90)&&Math.abs(lateral)<=.40&&velocity.x*dir>=-.20;
}
export function nativeCarryMotionHasPriority({movementKind,restartPlacement=null,recoveryLocked=false,balance=null,slide=null,shoulder=null,deliveryPlan=null}={}){
 return movementKind==='carry-ball'&&!restartPlacement&&!recoveryLocked&&!balance&&!slide&&!shoulder&&!deliveryPlan;
}
export function planNativeOpenCarryMotion({player,ball,velocity,opponent=null,phase=null,previousPhase=null,attackPolarity=1,playerAttributes=uniformSoloCarryAttributes(50),sprintLeadM=0.25,historicalFixedCarry=false,previousCycle=null,witnessTick=null}={}){
 if(!player||!hasNativeOpenCarrySpace(ball,opponent))return null;
 const selected=phase??selectNativeOpenCarryPhase({previousPhase,previousCycle:historicalFixedCarry?null:previousCycle,playerSpeedMps:Math.hypot(player.vx,player.vy),
  ballSpeedMps:Math.hypot(velocity.x,velocity.y),ballGapM:Math.hypot(player.x-ball.x,player.y-ball.y)});
 const configuration=nativeReferenceCarryKinematics(selected,playerAttributes);
 const dir=attackDirection(player.team,attackPolarity);
 const unit=opponent===null?(historicalFixedCarry?{x:dir,y:0}:nativeOpenCarryUnit(ball,player.team,attackPolarity)):goalwardCarryUnit(ball,player.team,attackPolarity);
 // Archived fixed research retains its original pursuit. All current
 // open-space movement now uses the same physical carry cycle.
 if(!historicalFixedCarry){
  const cycle=planOpenCarryCycle({phase:selected,configuration,player,ball,velocity,unit,previous:previousCycle,witnessTick});
  return Object.freeze({phase:selected,configuration,cycle,target:nativeCarryPursuitTarget({target:cycle.target,player,ball,unit,team:player.team,polarity:attackPolarity})});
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
