import {planNativeCarryRollingTorque} from '../src/private-physical-action-executor.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {planLateralCarryShoeTarget,boundOpenCarryShoeStep,keepOpenCarryWithdrawal,planOpenCarryCycle,planOpenCarryShoeTargets} from '../src/native-open-carry-cycle.mjs';
import {planExplicitCarryTurnFollowThrough,planExplicitCarryLateralContact,planExplicitCarryLooseApproach,planExplicitCarryTurnRecovery,validateCarryMovementIntent,advanceSoloCarryPhase,nativeLooseBallCarryIntent,nativeReferenceCarryKinematics,planNativeOpenCarryMotion,selectNativeOpenCarryPhase,planNativeCarryPhaseImpulse,recoverableCarryReleaseSpeed} from '../src/solo-carry-phases.mjs';
import {nativeOpenCarryUnit,nativeCarryPursuitTarget,nativeCarryBodyMaxX} from '../src/match-directions.mjs';
import {advanceFreePlayerKinematics} from '../src/individual-kinematics.mjs';
import {nativeCarryActionWitnessTick} from '../src/native-carry-contact-events.mjs';
import {uniformSoloCarryAttributes} from '../src/solo-carry-attribute-calibration.mjs';
import {nativeCarryActionGeometry} from '../src/player-ball-uniform-autonomous-action.mjs';
import {planNativeCarryTouch} from '../src/isolated-dribble-touches.mjs';

test('U-11 a witnessed carry releases, rolls and intercepts from live geometry in all mirrored phases',()=>{
 for(const phase of ['control','moderate','sprint'])for(const dir of [-1,1]){
  const configuration=nativeReferenceCarryKinematics(phase),unit={x:dir,y:0};
  const pace=configuration.maxSpeedMps*.88;
  const lead=.72; // common contact-clearance boundary, not a phase-specific gap
  const run=(ahead,runner,forward,previous=null,witnessTick=null)=>planOpenCarryCycle({phase,configuration,
   player:{x:dir*5,y:0,vx:dir*runner,vy:0},ball:{x:dir*(5+ahead),y:0},velocity:{x:dir*forward,y:0},unit,previous,witnessTick});
  const ready=run(.40,pace*.8,0);
  assert.equal(ready.stage,'strike');assert.equal(ready.witnessTick,null);
  const release=run(.45,pace,pace+.5,ready,7);
  assert.equal(release.stage,'release');assert.equal(release.strikeReady,false);
  assert.ok(release.requestedSpeedMps<pace+.5);
  const roll=run(lead+.015,pace,pace+.25,release,7);
  assert.equal(roll.stage,'roll');assert.equal(roll.strikeReady,false);
  const intercept=run(lead,pace,pace-.35,roll,7);
  assert.equal(intercept.stage,'intercept');assert.ok(intercept.requestedSpeedMps>pace-.35);
  const strike=run(.42,pace,pace-.35,intercept,7);
  assert.equal(strike.stage,'strike');assert.equal(strike.strikeReady,true);
  const repeat=run(.45,pace,pace+.5,strike,11);
  assert.equal(repeat.stage,'release');assert.equal(repeat.witnessTick,11);
  const escape=run(1.13,pace,pace+1,repeat,11);
  assert.equal(escape.stage,'intercept');assert.equal(escape.strikeReady,false);
  const lost=run(-.2,pace,-1,escape,null);
  assert.equal(lost.stage,'acquire');assert.equal(lost.strikeReady,false);
  for(const sample of [ready,release,roll,intercept,strike,repeat,escape,lost]){
   assert.ok(Number.isFinite(sample.target.x)&&Number.isFinite(sample.target.y));
   assert.ok(sample.requestedSpeedMps<=configuration.maxSpeedMps);
  }
 }
});

test('U-11 rolling and withdrawal clear both shoe tracks; only selected strike boot approaches',()=>{
 for(const facingRad of [0,Math.PI,Math.PI/2,-Math.PI/2]){
  const c=Math.cos(facingRad),s=Math.sin(facingRad),player={x:2,y:3,facingRad};
  const at=(f,l)=>({...player,x:player.x+f*c-l*s,y:player.y+f*s+l*c});
  const stance={left:at(.03,.085),right:at(-.03,-.085)},profile={halfLengthM:.105,halfWidthM:.052,roundingM:.02};
  const args={player,ball:at(.49,.04),stance,profile,radiusM:.11,forwardOffsetM:.22};
  const side=f=>-(f.x-player.x)*s+(f.y-player.y)*c;
  const forward=f=>(f.x-player.x)*c+(f.y-player.y)*s;
  for(const stage of ['release','roll','intercept']){
   const free=planOpenCarryShoeTargets({...args,cycle:{stage,strikeReady:false}});
   assert.equal(free.selectedFoot,null);
   assert.ok(side(free.left)>.20&&side(free.right)<-.17);
  }
  const strike=planOpenCarryShoeTargets({...args,cycle:{stage:'strike',strikeReady:true},foot:'left'});
  assert.equal(strike.selectedFoot,'left');
  assert.ok(Math.abs(side(strike.left)-.04)<1e-9);
  assert.ok(side(strike.right)<-.17&&forward(strike.right)<=-.10+1e-9);
  const withdrawal=planOpenCarryShoeTargets({...args,cycle:{stage:'strike',strikeReady:true},foot:'left',withdrawing:true});
  assert.equal(withdrawal.selectedFoot,null);
  assert.ok(side(withdrawal.left)>.20&&side(withdrawal.right)<-.17);
  assert.ok(forward(withdrawal.left)<=-.08+1e-9&&forward(withdrawal.right)<=-.08+1e-9);
  const far=planOpenCarryShoeTargets({...args,ball:at(1.2,0),cycle:{stage:'roll',strikeReady:false}});
  assert.equal(far.left,stance.left);assert.equal(far.right,stance.right);
 }
});
test('U-11 live shared movement uses cycle; historical fixed comparison has no new controller',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,player={team,x:dir*10,y:0,vx:dir*3,vy:0},ball={x:dir*10.6,y:0},velocity={x:dir*3.5,y:0};
  const live=planNativeOpenCarryMotion({phase:'moderate',player,ball,velocity,witnessTick:5});
  assert.equal(live.cycle.stage,'release');assert.equal(live.cycle.witnessTick,5);
  const historical=planNativeOpenCarryMotion({phase:'moderate',player,ball,velocity,historicalFixedCarry:true});
  assert.equal(historical.cycle,undefined);
 }
});


test('U-12 pace transitions preserve the witnessed physical cycle and do not replay a touch',()=>{
 for(const dir of [-1,1]){
  const run=(phase,ahead,runner,forward,previous,witnessTick)=>planOpenCarryCycle({phase,configuration:nativeReferenceCarryKinematics(phase),
   player:{x:dir*5,y:0,vx:dir*runner,vy:0},ball:{x:dir*(5+ahead),y:0},velocity:{x:dir*forward,y:0},unit:{x:dir,y:0},previous,witnessTick});
  const release=run('control',.45,2,3,null,17);
  const faster=run('moderate',.60,2.8,3.8,release,17);
  assert.equal(faster.stage,'release');assert.equal(faster.witnessTick,17);
  const missing=run('sprint',.65,4,5.4,faster,null);
  assert.equal(missing.stage,'release');assert.equal(missing.witnessTick,17);
  const roll=run('sprint',1.01,5.5,5.7,missing,17);
  assert.equal(roll.stage,'roll');
  const slower=run('moderate',.75,4,3.8,roll,17);
  assert.equal(slower.stage,'intercept');assert.equal(slower.strikeReady,false);
  const strike=run('moderate',.45,4,3,slower,17);
  assert.equal(strike.stage,'strike');
  const switchWhileStriking=run('sprint',.45,4,3,strike,17);
  assert.equal(switchWhileStriking.stage,'strike');
  assert.equal(run('sprint',.45,4,5,switchWhileStriking,31).stage,'release');
 }
});
test('U-12 carry withdrawal survives a ground approach interruption but not unrelated actions',()=>{
 const args={cycle:null,previousCycleActive:true,withdrawalPending:true,activeContact:false,movementKind:'approach-ball',grounded:true};
 assert.equal(keepOpenCarryWithdrawal(args),true);
 assert.equal(keepOpenCarryWithdrawal({...args,movementKind:'carry-ball'}),true);
 assert.equal(keepOpenCarryWithdrawal({...args,withdrawalPending:false,activeContact:true}),true);
 for(const kind of ['shot','pass-ball','press-ball','intercept-ball','getting-up','hold-pass-target',undefined])
  assert.equal(keepOpenCarryWithdrawal({...args,movementKind:kind}),false);
 assert.equal(keepOpenCarryWithdrawal({...args,grounded:false}),false);
 assert.equal(keepOpenCarryWithdrawal({...args,previousCycleActive:false}),false);
 assert.equal(keepOpenCarryWithdrawal({...args,withdrawalPending:false}),false);
 assert.equal(keepOpenCarryWithdrawal({...args,cycle:{stage:'release'}}),true);
});
test('U-12 withdrawal retreats the previous physical shoe instead of advancing with the runner',()=>{
 for(const facingRad of [0,Math.PI,Math.PI/2,-Math.PI/2]){
  const c=Math.cos(facingRad),s=Math.sin(facingRad),player={x:2,y:3,facingRad};
  const at=(f,l)=>({...player,x:player.x+f*c-l*s,y:player.y+f*s+l*c});
  const stance={left:at(.03,.085),right:at(-.03,-.085)},profile={halfLengthM:.105,halfWidthM:.052,roundingM:.02};
  const actualFeet={left:at(-.18,.05),right:at(-.20,-.08)};
  const forward=f=>(f.x-player.x)*c+(f.y-player.y)*s;
  const side=f=>-(f.x-player.x)*s+(f.y-player.y)*c;
  const target=planOpenCarryShoeTargets({player,ball:at(.40,.04),stance,profile,radiusM:.11,forwardOffsetM:.22,
   cycle:{stage:'strike',strikeReady:true},withdrawing:true,actualFeet});
  assert.equal(target.selectedFoot,null);
  // Both starting shoes in this fixture are already outside the
  // sphere envelope; their ordinary recovery can return to the lanes.
  assert.ok(forward(target.left)<=-.08+1e-9&&forward(target.right)<=-.08+1e-9);
  assert.ok(side(target.left)>.20&&side(target.right)<-.17);
 }
});
test('U-12 continuation pursues a loose rolling ball without granting possession or overriding a delivery',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const args={player:{team,x:dir*10,y:0,role:'outfield'},ball:{x:dir*11.2,y:0,z:.11},velocity:{x:dir*5.5,y:0,z:0},
   control:{kind:'loose'},carryAllowed:true,previousCycle:{phase:'sprint',stage:'release',witnessTick:17}};
  assert.equal(nativeLooseBallCarryIntent(args),true);
  assert.equal(nativeLooseBallCarryIntent({...args,previousCycle:null}),false);
  assert.equal(nativeLooseBallCarryIntent({...args,control:{kind:'loose',delivery:{}}}),false);
  assert.equal(nativeLooseBallCarryIntent({...args,carryAllowed:false}),false);
  assert.equal(nativeLooseBallCarryIntent({...args,ball:{...args.ball,z:.5}}),false);
  assert.equal(nativeLooseBallCarryIntent({...args,opponent:{x:args.ball.x,y:0}}),false);
 }
});


test('U-13 withdrawal escapes radially even if the actual shoe is ahead of the ball',()=>{
 for(const facingRad of [0,Math.PI,Math.PI/2,-Math.PI/2]){
  const c=Math.cos(facingRad),s=Math.sin(facingRad),player={x:2,y:3,facingRad};
  const at=(f,l)=>({...player,x:player.x+f*c-l*s,y:player.y+f*s+l*c});
  const profile={halfLengthM:.105,halfWidthM:.052,roundingM:.02},ball=at(.30,0),stance={left:at(.03,.085),right:at(-.03,-.085)};
  for(const sign of [-1,1]){
   const actualFeet={left:at(.08+sign*.12,.02),right:at(.08+sign*.12,-.02)};
   const target=planOpenCarryShoeTargets({player,ball,stance,profile,radiusM:.11,forwardOffsetM:.22,cycle:{stage:'strike',strikeReady:true},withdrawing:true,actualFeet});
   const distance=f=>Math.hypot(f.x+.22*c-ball.x,f.y+.22*s-ball.y);
   for(const name of ['left','right'])assert.ok(distance(target[name])>distance(actualFeet[name])+.0799);
   assert.equal(target.selectedFoot,null);
  }
 }
});
test('U-13 non-strike swept shoe path cannot close on a nearby stationary ball',()=>{
 for(const facingRad of [0,Math.PI,Math.PI/2,-Math.PI/2])for(const direction of [-1,1]){
  const c=Math.cos(facingRad),s=Math.sin(facingRad),previous={x:2,y:3,facingRad};
  const at=(f,l)=>({...previous,x:previous.x+f*c-l*s,y:previous.y+f*s+l*c});
  const profile={halfLengthM:.105,halfWidthM:.052,roundingM:.02};
  const ball=at(.22+direction*.22,0),desired=at(direction*.09,.02),args={previous,desired,ball,velocity:{x:0,y:0},profile,radiusM:.11,forwardOffsetM:.22};
  const forward=f=>((f.x-previous.x)*c+(f.y-previous.y)*s)*direction;
  const lateral=f=>-(f.x-previous.x)*s+(f.y-previous.y)*c;
  const safe=boundOpenCarryShoeStep(args);
  assert.ok(forward(safe)<=1e-9);assert.ok(lateral(safe)>.0199);
  const strike=boundOpenCarryShoeStep({...args,strike:true});
  assert.ok(forward(strike)<=2/60+1e-9&&forward(strike)>0);
  assert.ok(Math.hypot(strike.x-previous.x,strike.y-previous.y)<=7/60);
  const far=boundOpenCarryShoeStep({...args,ball:at(.22+direction*2,0)});assert.equal(far,desired);
 }
});
test('U-13 witnessed rolling phase does not flicker on close contact geometry',()=>{
 for(const phase of ['moderate','sprint']){
  const speed=phase==='sprint'?3:1.6,ballSpeedMps=phase==='sprint'?2:1.2;
  const input={previousPhase:phase,previousCycle:{phase,stage:'strike',witnessTick:17},playerSpeedMps:speed,ballSpeedMps,ballGapM:.29};
  assert.equal(selectNativeOpenCarryPhase(input),phase);
  assert.equal(advanceSoloCarryPhase({...input,tick:19}).phase,phase);
  assert.equal(selectNativeOpenCarryPhase({...input,previousCycle:null}),phase==='sprint'?'moderate':'control');
  assert.equal(selectNativeOpenCarryPhase({...input,playerSpeedMps:0,ballSpeedMps:0}),phase==='sprint'?'moderate':'control');
 }
});


test('U-15 open goal-mouth virtual pursuit retains forward intent without moving the actual body boundary',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1]){
  const dir=(team==='home'?1:-1)*polarity,player={team,x:dir*51.8,y:0,vx:dir*4.5,vy:0},ball={x:dir*52.3,y:0},velocity={x:dir*5,y:0};
  const unit=nativeOpenCarryUnit(ball,team,polarity);
  assert.equal(unit.x,dir);assert.equal(unit.y,0);
  const target=nativeCarryPursuitTarget({target:{x:dir*53.2,y:0},player,ball,unit,team,polarity});
  assert.ok(dir*target.x>52.06&&dir*target.x<=53.5);
  const motion=planNativeOpenCarryMotion({phase:'sprint',player,ball,velocity,attackPolarity:polarity});
  assert.ok(dir*motion.target.x>=dir*ball.x);
  const wide={...ball,y:4},bearing=nativeOpenCarryUnit(wide,team,polarity);
  assert.ok(dir*bearing.x>0&&bearing.y<0);
  assert.equal(nativeCarryPursuitTarget({target:{x:dir*53.2,y:4},player,ball:wide,unit:bearing,team,polarity}).x,dir*52.06);
  const behind={...ball,x:dir*51.7};
  assert.equal(nativeCarryPursuitTarget({target:{x:dir*53.2,y:0},player,ball:behind,unit,team,polarity}).x,dir*52.06);
 }
});

test('U-16 actual goal-mouth player step can pass the old centre inset without bypassing speed or goal line',()=>{
 const limits={dt:1/60,maxSpeed:7,acceleration:9,braking:12,turnRate:6,maxX:52.06,maxY:33.56};
 for(const team of ['home','away'])for(const polarity of [-1,1]){
  const dir=(team==='home'?1:-1)*polarity;
  let player={team,x:dir*52.06,y:0,vx:dir*4.5,vy:0};
  const ball={x:dir*52.52,y:0},target={x:dir*53.2,y:0};
  const args={player,ball,target,polarity,carryActive:true};
  assert.equal(nativeCarryBodyMaxX(args),52.5);
  assert.equal(nativeCarryBodyMaxX({...args,carryActive:false}),52.06);
  assert.equal(nativeCarryBodyMaxX({...args,ball:{...ball,y:4}}),52.06);
  assert.equal(nativeCarryBodyMaxX({...args,player:{...player,y:3.3}}),52.06);
  assert.equal(nativeCarryBodyMaxX({...args,target:{x:dir*52,y:0}}),52.06);
  const old=advanceFreePlayerKinematics(player,target,limits);
  assert.equal(dir*old.x,52.06);
  for(let k=0;k<8;k++){
   const maxX=nativeCarryBodyMaxX({...args,player});
   const next=advanceFreePlayerKinematics(player,target,{...limits,maxX});
   assert.ok(Math.hypot(next.x-player.x,next.y-player.y)<=limits.maxSpeed*limits.dt+1e-8);
   assert.ok(dir*next.x<=52.5+1e-8);
   player={...player,...next};
  }
  assert.ok(dir*player.x>52.06);
  const retained=nativeCarryBodyMaxX({...args,player,carryActive:false});
  assert.equal(retained,Math.abs(player.x));
  const leave=advanceFreePlayerKinematics({...player,vx:0,vy:0},{x:dir*51,y:0},{...limits,maxX:retained});
  assert.ok(dir*leave.x<dir*player.x);
  assert.ok(Math.abs(leave.x-player.x)<=limits.maxSpeed*limits.dt);
 }
});

test('U-17 open carry corrects measured sideways velocity within the existing impulse budget',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1])for(const phase of ['control','moderate','sprint']){
  const dir=(team==='home'?1:-1)*polarity;
  const player={team,vx:dir*2,vy:0},ball={x:dir*30,y:0};
  const unit=nativeOpenCarryUnit(ball,team,polarity);
  for(const side of [-1,1]){
   const velocity={x:dir*2,y:side*2},args={phase,player,attackingSide:team,attackPolarity:polarity,ballVelocity:velocity,unit};
   const proposal=planNativeCarryPhaseImpulse(args);
   assert.ok(proposal.impulseNs&&proposal.impulseNs.y*side<0);
   assert.ok(Math.abs(velocity.y+proposal.impulseNs.y/.43)<Math.abs(velocity.y));
   assert.ok(Math.hypot(proposal.impulseNs.x,proposal.impulseNs.y)<=({"control":1.1,"moderate":1.5,"sprint":2.55}[phase])+1e-8);
   const historical=planNativeCarryPhaseImpulse({...args,historicalFixedCarry:true});
   assert.ok(historical.impulseNs===null||historical.impulseNs.y===0);
   const wide=nativeOpenCarryUnit({...ball,y:side*8},team,polarity);
   assert.ok(wide.x*dir>0&&wide.y*side<0);
  }
  const straight={phase,player,attackingSide:team,attackPolarity:polarity,ballVelocity:{x:dir*2,y:0}};
  const legacy=planNativeCarryPhaseImpulse(straight),current=planNativeCarryPhaseImpulse({...straight,unit});
  assert.equal(current.impulseNs?.x,legacy.impulseNs?.x);
  assert.equal(current.impulseNs?.y,legacy.impulseNs?.y);
 }
});

test('U-18 live carry retains a legal action affordance up to actual goal-line crossing',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1]){
  const attack=(team==='home'?1:-1)*polarity,id=team+'-10',tick=100;
  const movement={id,tick,kind:'carry-ball',originalCanonicalMover:true,readOnly:true};
  const args={ball:{x:attack*52.3,y:0},velocity:{x:attack,y:0},attack,liveRanking:true,playerId:id,tick,movement};
  assert.equal(nativeCarryActionGeometry(args),true);
  assert.equal(nativeCarryActionGeometry({...args,movement:null}),false);
  assert.equal(nativeCarryActionGeometry({...args,movement:null,shotAllowed:false}),true);
  assert.equal(nativeCarryActionGeometry({...args,movement:{...movement,tick:99}}),false);
  assert.equal(nativeCarryActionGeometry({...args,ball:{x:attack*52.7,y:0}}),false);
  assert.equal(nativeCarryActionGeometry({...args,velocity:{x:attack*9,y:0}}),false);
  assert.equal(nativeCarryActionGeometry({...args,liveRanking:false}),false);
 }
});
test('U-18 close loose ball reacquisition restores a genuine rear strike approach',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1])for(const phase of ['control','moderate','sprint']){
  const dir=(team==='home'?1:-1)*polarity,player={team,role:'outfield',x:dir*44.001,y:0,vx:0,vy:0};
  const ball={x:dir*44,y:0,z:.11},velocity={x:0,y:0,z:0};
  const args={player,ball,velocity,control:{kind:'loose'},carryAllowed:true,shotAllowed:false,attackPolarity:polarity};
  assert.equal(nativeLooseBallCarryIntent(args),true);
  assert.equal(nativeLooseBallCarryIntent({...args,shotAllowed:true}),false);
  assert.equal(nativeLooseBallCarryIntent({...args,control:{kind:'loose',delivery:{}}}),false);
  assert.equal(nativeLooseBallCarryIntent({...args,opponent:{x:ball.x,y:.5}}),false);
  const motion=planNativeOpenCarryMotion({phase,player,ball,velocity,attackPolarity:polarity});
  assert.equal(motion.cycle.stage,'acquire');
  assert.equal(motion.cycle.strikeReady,false);
  assert.ok(dir*(ball.x-motion.target.x)>=.4);
  assert.ok(Math.hypot(motion.target.x-ball.x,motion.target.y-ball.y)>.4);
  const aligned=planNativeOpenCarryMotion({phase,player:{...player,x:ball.x-dir*.42},ball,velocity,attackPolarity:polarity,previousCycle:motion.cycle});
  assert.equal(aligned.cycle.stage,'strike');
  assert.equal(aligned.cycle.strikeReady,true);
 }
});

test('U-19 identical live geometry and running capacity produce identical carry recovery in all styles',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1]){
  const dir=(team==='home'?1:-1)*polarity;
  const configuration=nativeReferenceCarryKinematics('moderate');
  for(const [ahead,lateral,runner,forward] of [[.42,0,2,0],[.45,0,3,4],[.8,0,3,3.8],[1.2,.15,3,3.6],[-.05,.03,0,0]]){
   const run=phase=>planOpenCarryCycle({phase,configuration,player:{x:dir*5,y:0,vx:dir*runner,vy:0},ball:{x:dir*(5+ahead),y:lateral},velocity:{x:dir*forward,y:0},unit:{x:dir,y:0},previous:{phase,stage:'release',witnessTick:17},witnessTick:17});
   const base=run('control');
   for(const phase of ['moderate','sprint']){
    const actual=run(phase);
    for(const key of ['stage','strikeReady','requestedSpeedMps','releaseGapM','aheadM','relativeForwardMps','witnessTick'])assert.equal(actual[key],base[key]);
    assert.equal(actual.target.x,base.target.x);assert.equal(actual.target.y,base.target.y);
   }
  }
  const limits=['control','moderate','sprint'].map(phase=>nativeReferenceCarryKinematics(phase));
  assert.ok(limits[0].maxSpeedMps<limits[1].maxSpeedMps&&limits[1].maxSpeedMps<limits[2].maxSpeedMps);
 }
});
test('U-19 unowned recovery does not preempt normal approach outside near-overlap',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,player={team,role:'forward',x:0,y:0};
  const args={player,ball:{x:dir*.55,y:0,z:.11},velocity:{x:0,y:0,z:0},control:{kind:'loose'},carryAllowed:true};
  assert.equal(nativeLooseBallCarryIntent(args),true);
  for(const change of [{ball:{...args.ball,x:dir*1.2}},{ball:{...args.ball,x:-dir*.55}},{ball:{...args.ball,y:.5}},{velocity:{...args.velocity,x:-dir}}])
   assert.equal(nativeLooseBallCarryIntent({...args,...change}),false);
  assert.equal(nativeLooseBallCarryIntent({...args,ball:{...args.ball,x:0},shotAllowed:false}),true);
  assert.equal(nativeLooseBallCarryIntent({...args,ball:{...args.ball,x:-dir*.55},previousCycle:{phase:'control',stage:'strike',witnessTick:17}}),true);
 }
});

test('U-20 fixed style changes only available linear push at identical stationary state',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1]){
  const dir=(team==='home'?1:-1)*polarity,player={team,vx:0,vy:0},ballVelocity={x:0,y:0};
  const results=['control','moderate','sprint'].map(phase=>planNativeCarryPhaseImpulse({phase,player,attackingSide:team,attackPolarity:polarity,ballVelocity}));
  for(const [j,budget] of [1.10,1.50,2.55].entries()){
   const p=results[j];
   assert.ok(Math.abs(dir*p.impulseNs.x-budget)<1e-9);
   assert.ok(Math.abs(p.controlledTargetSpeedMps-budget/.43)<1e-9);
   assert.equal(p.impulseNs.y,0);assert.equal(p.impulseNs.z,0);
   assert.equal(p.rollingSprintPushBlend,undefined);
  }
 }
});

test('U-21 witnessed rolling carry can choose a faster style without first opening a style-specific gap',()=>{
 for(const team of ['home','away'])for(const attackPolarity of [-1,1]){
  const dir=(team==='home'?1:-1)*attackPolarity;
  for(const [previousPhase,phase,playerSpeedMps,ballSpeedMps] of [
   ['control','moderate',1.8,1.3],['moderate','sprint',2.8,2.4]]){
   const ballGapM=.34,previousCycle={phase:previousPhase,stage:'intercept',witnessTick:17};
   const input={previousPhase,previousCycle,playerSpeedMps,ballSpeedMps,ballGapM};
   assert.equal(selectNativeOpenCarryPhase(input),phase);
   assert.equal(advanceSoloCarryPhase({...input,tick:20}).phase,phase);
   assert.equal(advanceSoloCarryPhase({...input,tick:20,historicalKinematics:true}).phase,previousPhase==='control'?'control':'moderate');
   const player={team,x:dir*5,y:0,vx:dir*playerSpeedMps,vy:0};
   const ball={x:player.x+dir*ballGapM,y:0,z:.11};
   const velocity={x:dir*ballSpeedMps,y:0,z:0};
   const motion=planNativeOpenCarryMotion({player,ball,velocity,attackPolarity,previousPhase,previousCycle});
   assert.equal(motion.phase,phase);
   assert.equal(motion.cycle.witnessTick,17);
   assert.deepEqual(motion.configuration,nativeReferenceCarryKinematics(phase));
   for(const witness of [null,0,-1]){
    assert.notEqual(selectNativeOpenCarryPhase({...input,previousCycle:{...previousCycle,witnessTick:witness}}),phase);
   }
   assert.notEqual(selectNativeOpenCarryPhase({...input,previousCycle:null}),phase);
   assert.notEqual(selectNativeOpenCarryPhase({...input,ballGapM:.15}),phase);
   assert.notEqual(selectNativeOpenCarryPhase({...input,ballSpeedMps:0}),phase);
   assert.equal(advanceSoloCarryPhase({...input,tick:20,lockedPhase:previousPhase}).phase,previousPhase);
  }
 }
});

test('U-22 the same physical carry cycle receives the preceding verified action without collective control',()=>{
 for(const team of ['home','away'])for(const attackPolarity of [-1,1]){
  const dir=(team==='home'?1:-1)*attackPolarity,id=team+'-10',tick=17;
  const proposal={actorId:id,tick,phaseProposal:{phase:'control'}};
  const action={tick,playerId:id,action:'carry',appliedByRapier:true,actualPhysicsImpulseApplied:true,nativeShoeContactVerified:true,decisionContext:{nativeCarryTouch:proposal}};
  const witness=nativeCarryActionWitnessTick(action,id,tick);
  assert.equal(witness,tick);
  for(const wrong of [{tick:16},{playerId:'other'},{action:'shot'},{appliedByRapier:false},{actualPhysicsImpulseApplied:false},{nativeShoeContactVerified:false},{decisionContext:{nativeCarryTouch:{...proposal,tick:16}}},{decisionContext:{nativeCarryTouch:{...proposal,actorId:'other'}}},{decisionContext:{nativeCarryTouch:{...proposal,phaseProposal:{phase:'other'}}}}])
   assert.equal(nativeCarryActionWitnessTick({...action,...wrong},id,tick),null);
  assert.equal(nativeCarryActionWitnessTick(null,id,tick),null);
  const player={id,team,x:dir*5,y:0,vx:dir*1.8,vy:0},ball={x:dir*5.34,y:0,z:.11},velocity={x:dir*1.3,y:0,z:0};
  const initial=planNativeOpenCarryMotion({player,ball,velocity,attackPolarity,phase:'control'});
  const rolling=planNativeOpenCarryMotion({player,ball,velocity,attackPolarity,phase:'control',previousCycle:initial.cycle,witnessTick:witness});
  assert.equal(rolling.cycle.witnessTick,tick);
  const automatic=planNativeOpenCarryMotion({player,ball,velocity,attackPolarity,previousPhase:'control',previousCycle:rolling.cycle});
  assert.equal(automatic.phase,'moderate');
  assert.equal(automatic.cycle.witnessTick,tick);
 }
});

test('U-22 shared running capacity preserves frozen archived research; live reference-50 uses LOC-04',()=>{
 const base=uniformSoloCarryAttributes(50);
 for(const phase of ['control','moderate','sprint']){
  const live=(a)=>nativeReferenceCarryKinematics(phase,a);
  const archived=(a)=>nativeReferenceCarryKinematics(phase,a,{historicalFixedCarry:true});
  const archive50=archived(base),current=live(base);
  assert.deepEqual([archive50.maxSpeedMps,archive50.accelerationMps2,archive50.brakingMps2],({control:[3,6,10],moderate:[4.7,9,11],sprint:[7,14,14]})[phase]);
  assert.equal(current.maxSpeedMps,phase==='sprint'?8:archive50.maxSpeedMps);
  assert.ok(current.accelerationMps2<archive50.accelerationMps2&&current.brakingMps2<archive50.brakingMps2);
  for(const key of Object.keys(archive50).filter(k=>!['maxSpeedMps','accelerationMps2','brakingMps2'].includes(k)))assert.equal(current[key],archive50[key]);
  const slow=live({...base,speed:25}),fast=live({...base,speed:75});
  const low=live({...base,dribbling:25}),high=live({...base,dribbling:75});
  assert.ok(slow.maxSpeedMps<fast.maxSpeedMps&&slow.accelerationMps2<fast.accelerationMps2);
  assert.ok(low.maxSpeedMps<high.maxSpeedMps&&low.accelerationMps2<high.accelerationMps2&&low.brakingMps2<high.brakingMps2);
  assert.deepEqual(live({...base,agility:75,technique:75}),live(base));
  assert.equal(low.ballTargetOffsetM,high.ballTargetOffsetM);
  assert.ok(fast.maxSpeedMps<=8&&high.maxSpeedMps<=8);
  const attrs=uniformSoloCarryAttributes(75);
  const observed={previousPhase:phase,lockedPhase:phase,tick:1,playerSpeedMps:0,ballSpeedMps:0,ballGapM:.4,playerAttributes:attrs};
  const fixed=advanceSoloCarryPhase(observed),old=advanceSoloCarryPhase({...observed,historicalFixedCarry:true});
  for(const k of Object.keys(live(attrs))){
   assert.equal(fixed[k],live(attrs)[k]);assert.equal(old[k],archived(attrs)[k]);
  }
  for(const team of ['home','away'])for(const attackPolarity of [-1,1]){
   const dir=(team==='home'?1:-1)*attackPolarity,player={team,x:dir*5,y:0,vx:dir*2,vy:0},ball={x:dir*5.4,y:0,z:.11},velocity={x:dir*2,y:0,z:0};
   assert.deepEqual(planNativeOpenCarryMotion({player,ball,velocity,attackPolarity,phase,playerAttributes:attrs}).configuration,live(attrs));
   assert.deepEqual(planNativeOpenCarryMotion({player,ball,velocity,attackPolarity,phase,playerAttributes:attrs,historicalFixedCarry:true}).configuration,archived(attrs));
  }
 }
});


test('U-24 close strike approach brakes using live relative stopping distance in every style',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1])for(const phase of ['control','moderate','sprint']){
  const dir=(team==='home'?1:-1)*polarity,configuration=nativeReferenceCarryKinematics(phase),unit={x:dir,y:0};
  const run=ahead=>planOpenCarryCycle({phase,configuration,player:{x:dir*5,y:0,vx:dir*3.4,vy:0},
   ball:{x:dir*(5+ahead),y:0},velocity:{x:dir*1.58,y:0},unit,previous:{phase,stage:'strike',witnessTick:15}});
  const far=run(.58),near=run(.38),close=run(.30);
  assert.equal(near.stage,'strike');assert.equal(near.strikeReady,true);
  assert.ok(near.requestedSpeedMps<=1.58+Math.sqrt(2*configuration.brakingMps2*.08)+1e-9);
  assert.ok(close.requestedSpeedMps<=1.58+1e-9);
  assert.ok(near.requestedSpeedMps<=far.requestedSpeedMps);
  assert.equal(close.witnessTick,15);
 }
});
test('U-24 rear recovery persists across pace and near-side changes until real rear alignment',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1]){
  const dir=(team==='home'?1:-1)*polarity,ball={x:dir*5,y:0},velocity={x:dir*.2,y:0},unit={x:dir,y:0};
  const run=(phase,ahead,lateral,previous)=>planOpenCarryCycle({phase,configuration:nativeReferenceCarryKinematics(phase),
   player:{x:ball.x-dir*ahead,y:-dir*lateral,vx:0,vy:0},ball,velocity,unit,previous});
  const overlap=run('control',.04,.01,{phase:'control',stage:'strike',witnessTick:15});
  assert.equal(overlap.rearRecovery,true);assert.equal(overlap.strikeReady,false);
  const side=overlap.recoverySide;
  const changed=run('moderate',.08,-.06,overlap);
  assert.equal(changed.recoverySide,side);
  const behind=run('moderate',.20,.12,changed);
  assert.equal(behind.rearRecovery,true);assert.equal(behind.strikeReady,false);
  assert.ok(Math.abs(behind.target.y-ball.y)<1e-9);
  assert.ok(Math.abs(dir*(ball.x-behind.target.x)-.42)<1e-9);
  const aligned=run('control',.42,0,behind);
  assert.equal(aligned.rearRecovery,undefined);assert.equal(aligned.stage,'strike');
  assert.equal(aligned.witnessTick,15);
 }
});

test('U-25 release preserves live forward separation instead of imposing a cruise-speed floor',()=>{
 for(const team of ['home','away'])for(const polarity of [-1,1])for(const phase of ['control','moderate','sprint']){
  const dir=(team==='home'?1:-1)*polarity,configuration=nativeReferenceCarryKinematics(phase),unit={x:dir,y:0};
  const pace=configuration.maxSpeedMps*.88;
  const run=(ahead,runner,forward,previous,witnessTick)=>planOpenCarryCycle({phase,configuration,player:{x:dir*5,y:0,vx:dir*runner,vy:0},
   ball:{x:dir*(5+ahead),y:0},velocity:{x:dir*forward,y:0},unit,previous,witnessTick});
  const quick=run(.45,pace*.90,pace+1,null,17);
  assert.equal(quick.stage,'release');
  assert.ok(quick.requestedSpeedMps<=pace*.90+1e-9);
  assert.ok(quick.requestedSpeedMps<=pace+1-.55+1e-9);
  const slow=run(.45,pace*.9,1.1,null,18);
  assert.equal(slow.stage,'release');
  assert.ok(slow.requestedSpeedMps<=.55+1e-9);
  assert.equal(slow.strikeReady,false);
  // Keep the same sub-threshold projected gap at the higher reference cap.
  const roll=run(.76,pace*.72,Math.min(pace*.95,pace*.72+1.5),{phase,stage:'roll',witnessTick:17},null);
  assert.equal(roll.stage,'roll');
  assert.equal(roll.witnessTick,17);
  assert.equal(roll.strikeReady,false);
  const intercept=run(.76,pace*.9,pace*.8,roll,null);
  assert.equal(intercept.stage,'intercept');
  const escaping=run(1.12,pace*.72,pace*.95,roll,null);
  assert.equal(escaping.stage,'intercept');
  assert.equal(escaping.strikeReady,false);
 }
});

test('U-27 same-impulse rolling moment has a common bound for all bearings and strengths',()=>{
 const radius=.11,mass=.43,inertia=2/3*mass*radius**2;
 const base={position:{z:radius},principalInertia:{x:inertia,y:inertia,z:inertia},ballRadiusM:radius};
 for(const j of [.25,1.10,1.50,2.55])for(const angle of [0,Math.PI,Math.PI/2,-Math.PI/2,.7,-2.1]){
  const ux=Math.cos(angle),uy=Math.sin(angle);
  const a={...base,impulseNs:{x:j*ux,y:j*uy,z:0},velocity:{x:5*ux,y:5*uy,z:0},angularVelocity:{x:-uy/radius,y:ux/radius,z:0}};
  const p=planNativeCarryRollingTorque(a);
  assert.ok(p&&p.effectiveLeverArmM<=.5*radius+1e-12);
  const t=p.torqueImpulseNms,post={x:a.angularVelocity.x+t.x/inertia,y:a.angularVelocity.y+t.y/inertia};
  const slip=5-radius*(ux*post.y-uy*post.x);
  assert.ok(slip>=-1e-10&&slip<4);
  assert.ok(Math.abs(t.x*ux+t.y*uy)<1e-10);
  assert.equal(t.z,0);
  assert.equal(planNativeCarryRollingTorque({...a,position:{z:radius+.1}}),null);
  assert.equal(planNativeCarryRollingTorque({...a,velocity:{...a.velocity,z:1}}),null);
  assert.equal(planNativeCarryRollingTorque({...a,impulseNs:{...a.impulseNs,z:.1}}),null);
  assert.equal(planNativeCarryRollingTorque({...a,angularVelocity:{x:-uy*6/radius,y:ux*6/radius,z:0}}),null);
  assert.equal(planNativeCarryRollingTorque({...a,velocity:{x:-ux,y:-uy,z:0}}),null);
  assert.equal(planNativeCarryRollingTorque({...a,impulseNs:{x:0,y:0,z:0}}),null);
  const near=planNativeCarryRollingTorque({...a,angularVelocity:{x:-uy*4.99/radius,y:ux*4.99/radius,z:0}});
  assert.ok(near&&near.effectiveLeverArmM<p.effectiveLeverArmM);
  assert.ok(Math.abs(Math.hypot(near.torqueImpulseNms.x,near.torqueImpulseNms.y)*radius/inertia-.01)<1e-10);
 }
});

test('LOC-06 real release geometry bounds first touch by shared tapered catch-up capacity',()=>{
 for(const phase of ['control','moderate','sprint'])for(const dir of [-1,1]){
  const team=dir===1?'home':'away',configuration=nativeReferenceCarryKinematics(phase);
  for(const runner of [0,.23,1,2.5])for(const gap of [.35,.55,.75]){
   const player={team,x:dir*5,y:0,vx:dir*runner,vy:0};
   const ballPosition={x:dir*(5+gap),y:0},ballVelocity={x:0,y:0};
   const p=planNativeCarryPhaseImpulse({phase,player,attackingSide:team,ballVelocity,ballPosition});
   const release=recoverableCarryReleaseSpeed({configuration,runnerForwardMps:runner,ballGapM:gap});
   assert.ok(p.controlledTargetSpeedMps<=release+1e-8);
   assert.ok(Math.hypot(p.impulseNs?.x??0,p.impulseNs?.y??0)<=2.55+1e-8);
   const v=Math.max(0,p.controlledTargetSpeedMps-runner);
   const a=configuration.accelerationMps2*(1-.65*p.controlledTargetSpeedMps/configuration.maxSpeedMps);
   assert.ok(gap+v*v/(2*a)<=1.05+1e-8);
   if(p.impulseNs)assert.ok(dir*p.impulseNs.x>0);
  }
  const slow=recoverableCarryReleaseSpeed({configuration,runnerForwardMps:.23,ballGapM:.55});
  const faster=recoverableCarryReleaseSpeed({configuration,runnerForwardMps:2.5,ballGapM:.55});
  assert.ok(faster>slow);
 }
});

test('LOC-07 a witnessed slow rolling release is intercepted instead of passively following it',()=>{
 for(const phase of ['control','moderate','sprint'])for(const dir of [-1,1]){
  const configuration=nativeReferenceCarryKinematics(phase),pace=configuration.maxSpeedMps*.88;
  const state={phase,configuration,player:{x:dir*5,y:0,vx:dir*.25*pace,vy:0},ball:{x:dir*5.82,y:0},velocity:{x:dir*.50*pace,y:0},unit:{x:dir,y:0}};
  const previous={phase,stage:'roll',witnessTick:17};
  const slow=planOpenCarryCycle({...state,previous});
  assert.equal(slow.stage,'intercept');assert.equal(slow.witnessTick,17);
  assert.ok(slow.requestedSpeedMps>.5*pace);assert.equal(slow.strikeReady,false);
  const quick=planOpenCarryCycle({...state,player:{...state.player,vx:dir*.8*pace},velocity:{x:dir*.95*pace,y:0},previous});
  assert.equal(quick.stage,'roll');assert.equal(quick.strikeReady,false);
 }
});

test('LOC-08 witnessed slow release outside strike reach may recover before nominal roll gap',()=>{
 // Rounded live Rapier HOME 0 observations at LOC-08A ticks 11, 71, 136.
 const samples=[
  ['control',.64312,.43819,1.02279],
  ['moderate',.62255,1.44719,1.98853],
  ['sprint',.62125,2.87618,3.41634]
 ];
 for(const [phase,ahead,runner,forward] of samples)for(const dir of [-1,1]){
  const configuration=nativeReferenceCarryKinematics(phase),pace=configuration.maxSpeedMps*.88;
  const previous={phase,stage:'release',witnessTick:4};
  const run=(gap,speed,prior=previous,witnessTick=null)=>planOpenCarryCycle({phase,configuration,
   player:{x:dir*5,y:0,vx:dir*runner,vy:0},ball:{x:dir*(5+gap),y:0},
   velocity:{x:dir*speed,y:0},unit:{x:dir,y:0},previous:prior,witnessTick});
  const recovery=run(ahead,forward);
  assert.equal(recovery.stage,'intercept');assert.equal(recovery.witnessTick,4);
  assert.equal(recovery.strikeReady,false);
  assert.ok(recovery.requestedSpeedMps>runner);
  assert.ok(recovery.requestedSpeedMps<=configuration.maxSpeedMps);
  assert.ok(recovery.requestedSpeedMps<=forward+Math.sqrt(2*configuration.brakingMps2*(ahead-.30))+1e-9);
  // Close ball, faster roll and absent witness must not gain the early path.
  for(const sample of [run(.55,forward),run(ahead,pace*.61),
    run(ahead,forward,{phase,stage:'release',witnessTick:null}),
    run(ahead,forward,previous,18)]){
   assert.equal(sample.stage,'release');assert.equal(sample.strikeReady,false);
  }
  assert.equal(run(.74,forward).stage,'roll');
 }
});

test('#893 generic Carry intent is immutable, mirrored and leaves defaults unchanged',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const player={team,x:dir*5,y:0,vx:dir*2,vy:0};
  const ball={x:dir*5.45,y:0},velocity={x:dir*2.5,y:0};
  const args={player,ball,velocity,phase:'moderate'};
  assert.deepEqual(planNativeOpenCarryMotion(args),planNativeOpenCarryMotion({...args,carryIntent:null}));
  const first=planNativeOpenCarryMotion({...args,witnessTick:7});
  for(const phase of ['control','moderate','sprint']){
   const carryIntent={phase,heading:{x:dir,y:0},stop:false};
   const motion=planNativeOpenCarryMotion({...args,previousCycle:first.cycle,carryIntent});
   assert.equal(motion.phase,phase);
   assert.equal(motion.cycle.witnessTick,7);
   assert.deepEqual(motion.configuration,nativeReferenceCarryKinematics(phase));
   assert.ok(Object.isFrozen(motion.carryIntent)&&Object.isFrozen(motion.carryIntent.heading));
  }
  for(const heading of [{x:0,y:dir},{x:-dir,y:0}]){
   const carryIntent={phase:'control',heading,stop:false};
   const turned=planNativeOpenCarryMotion({...args,carryIntent,previousCycle:first.cycle});
   assert.equal(turned.cycle.witnessTick,7);
   assert.deepEqual(turned.carryIntent.heading,heading);
   assert.ok(Number.isFinite(turned.target.x)&&Number.isFinite(turned.target.y));
   const proposal=planNativeCarryPhaseImpulse({phase:'control',player,attackingSide:team,
    ballVelocity:velocity,ballPosition:ball,carryIntent});
   assert.ok(proposal.impulseNs===null||Number.isFinite(Math.hypot(proposal.impulseNs.x,proposal.impulseNs.y)));
  }
  const stop={phase:'control',heading:{x:dir,y:0},stop:true};
  const braking=planNativeOpenCarryMotion({...args,carryIntent:stop,previousCycle:first.cycle});
  assert.deepEqual(braking.target,{x:player.x,y:player.y});
  assert.equal(braking.cycle.requestedSpeedMps,0);
  assert.equal(braking.cycle.strikeReady,false);
  assert.equal(braking.cycle.witnessTick,7);
  const impulseArgs={phase:'control',player,attackingSide:team,ballVelocity:velocity,ballPosition:ball};
  assert.deepEqual(planNativeCarryPhaseImpulse(impulseArgs),planNativeCarryPhaseImpulse({...impulseArgs,carryIntent:null}));
  const coast=planNativeCarryPhaseImpulse({...impulseArgs,carryIntent:stop});
  assert.ok(coast.impulseNs.x*dir<0);
  assert.ok(Math.abs(coast.impulseNs.x)<=.43*2.5+1e-9);
  assert.equal(planNativeCarryPhaseImpulse({...impulseArgs,ballPosition:null,carryIntent:stop}).impulseNs,null);
  assert.deepEqual(velocity,{x:dir*2.5,y:0},'stop intent never edits real ball velocity');
  assert.throws(()=>planNativeOpenCarryMotion({...args,carryIntent:stop,historicalFixedCarry:true}));
  assert.throws(()=>planNativeCarryPhaseImpulse({...impulseArgs,carryIntent:stop,historicalFixedCarry:true}));
  assert.throws(()=>planNativeCarryPhaseImpulse({...impulseArgs,carryIntent:{...stop,phase:'sprint'}}));
 }
 for(const bad of [undefined,{}, {phase:'run',heading:{x:1,y:0},stop:false},
  {phase:'control',heading:{x:0,y:0},stop:false},{phase:'control',heading:{x:Infinity,y:0},stop:false},
  {phase:'control',heading:{x:1,y:0},stop:'yes'}])assert.throws(()=>validateCarryMovementIntent(bad));
});

test('#893 live Carry touch uses requested heading only after physical body alignment',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const attacker={team,x:dir*5,y:0,vx:dir,vy:0,facingRad:dir===1?0:Math.PI};
  const args={attacker,attackingSide:team,ballPosition:{x:dir*5.45,y:0},ballVelocity:{x:dir,y:0},phase:'control'};
  assert.deepEqual(planNativeCarryTouch(args),planNativeCarryTouch({...args,carryIntent:null}));
  const stop={phase:'control',heading:{x:dir,y:0},stop:true};
  const coast=planNativeCarryTouch({...args,carryIntent:stop});
  assert.ok(coast.magnitudeNs>0&&coast.magnitudeNs<=.43+1e-9);
  assert.ok(coast.dx*dir<0);
  assert.equal(coast.genuineRapierShoeStartRequired,true);
  const reverse={...stop,stop:false,heading:{x:-dir,y:0}};
  assert.equal(planNativeCarryTouch({...args,carryIntent:reverse}),null);
  const turn={...stop,stop:false,heading:{x:0,y:dir}};
  assert.equal(planNativeCarryTouch({...args,carryIntent:turn}),null);
  const aligned=planNativeCarryTouch({...args,attacker:{...attacker,facingRad:dir*Math.PI/2},carryIntent:turn});
  assert.deepEqual(aligned.carryIntent.heading,turn.heading);
  assert.equal(aligned.officialPossession,false);
  assert.equal(aligned.genuineRapierShoeStartRequired,true);
  assert.ok(Number.isFinite(aligned.magnitudeNs));
  assert.equal(planNativeCarryTouch({...args,carryIntent:turn,
   defender:{team:team==='home'?'away':'home',x:args.ballPosition.x,y:0.6}}),null);
 }
});

test('#893 braking proposal removes only bounded momentum and distinguishes escaped ball',()=>{
 for(const team of ['home','away'])for(const phase of ['control','moderate','sprint']){
  const dir=team==='home'?1:-1,player={team,x:dir*5,y:0,vx:dir*2,vy:0,facingRad:dir===1?0:Math.PI};
  const intent={phase,heading:{x:dir,y:0},stop:true};
  const ball={x:dir*5.45,y:0};
  for(const speed of [0,.1,.5,2,7]){
   const velocity={x:dir*speed,y:speed*.1};
   const p=planNativeCarryPhaseImpulse({phase,player,attackingSide:team,ballVelocity:velocity,ballPosition:ball,carryIntent:intent});
   if(speed<=.1)assert.equal(p.impulseNs,null);
   else{
    const j=p.impulseNs,after={x:velocity.x+j.x/.43,y:velocity.y+j.y/.43};
    assert.ok(Math.hypot(after.x,after.y)<Math.hypot(velocity.x,velocity.y));
    assert.ok(after.x*velocity.x+after.y*velocity.y>=-1e-8);
    assert.ok(Math.hypot(j.x,j.y)<=.43*Math.hypot(velocity.x,velocity.y)+1e-9);
   }
  }
  const motion=v=>planNativeOpenCarryMotion({player,ball,velocity:v,carryIntent:intent,witnessTick:7});
  assert.equal(motion({x:dir*2,y:0}).cycle.strikeReady,false);
  assert.equal(motion({x:-dir*2,y:0}).cycle.strikeReady,true);
  const far={x:dir*7,y:0};
  const recovery=planNativeOpenCarryMotion({player,ball:far,velocity:{x:dir*2,y:0},carryIntent:intent,witnessTick:7});
  assert.equal(recovery.cycle.stage,'intercept');assert.equal(recovery.cycle.strikeReady,false);
  assert.equal(recovery.cycle.witnessTick,7);
  assert.equal(planNativeCarryPhaseImpulse({phase,player,attackingSide:team,ballVelocity:{x:dir*2,y:0},ballPosition:far,carryIntent:intent}).impulseNs,null);
 }
});

test('#893 a mirrored turn approaches a rear quarter before another strike',()=>{
 for(const dir of [-1,1]){
  const team=dir===1?'home':'away',ball={x:dir*5.45,y:0};
  const player={team,x:dir*5,y:0,vx:dir*2,vy:0,facingRad:dir===1?0:Math.PI};
  const velocity={x:dir*2.5,y:0},configuration=nativeReferenceCarryKinematics('control');
  const unit={x:-dir,y:0},intent={phase:'control',heading:unit,stop:false};
  const args={player,ball,velocity,unit,configuration};
  const side=planExplicitCarryTurnRecovery(args);
  assert.equal(side.turnRecovery,true);
  assert.equal(side.target.x,player.x,'first move sideways rather than through ball');
  assert.ok(Math.abs(side.target.y)>=.47);
  const midway={...player,...side.target};
  const rear=planExplicitCarryTurnRecovery({...args,player:midway,previous:side});
  assert.equal(rear.turnSide,side.turnSide);
  assert.ok((ball.x-rear.target.x)*unit.x>=.34);
  assert.equal(rear.target.y,side.target.y);
  const aligned={...player,x:ball.x-unit.x*.42,y:0,facingRad:dir===1?Math.PI:0};
  assert.equal(planExplicitCarryTurnRecovery({...args,player:aligned,previous:rear}),null);
  const unaligned={...aligned,facingRad:player.facingRad,vx:0,vy:0};
  const wait=planNativeOpenCarryMotion({player:unaligned,ball,velocity,carryIntent:intent,
   previousCycle:{...rear,phase:'control',stage:'acquire',witnessTick:9}});
  assert.equal(wait.cycle.rearRecovery,true);
  assert.equal(wait.cycle.turnRecovery,true);
  assert.equal(wait.cycle.strikeReady,false);
  assert.equal(wait.cycle.witnessTick,9);
  assert.ok(Math.hypot(wait.target.x-unaligned.x,wait.target.y-unaligned.y)<1e-8);
  const motion=planNativeOpenCarryMotion({player,ball,velocity,carryIntent:intent,witnessTick:9});
  assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.witnessTick,9);
  assert.equal(motion.cycle.turnRecovery,true);
  assert.deepEqual(motion.target,side.target);
  const lateral={phase:'control',heading:{x:0,y:dir},stop:false};
  const turn=planNativeOpenCarryMotion({player,ball,velocity,carryIntent:lateral,witnessTick:9});
  assert.equal(turn.cycle.strikeReady,false);
  assert.ok(Number.isFinite(turn.target.y));
 }
});

test('#893 pace transitions preserve actual rolling witness without synthesizing a strike',()=>{
 for(const dir of [-1,1]){
  const team=dir===1?'home':'away',player={team,x:dir*5,y:0,vx:dir*2,vy:0,facingRad:dir===1?0:Math.PI};
  const ball={x:dir*5.74,y:0},velocity={x:dir*3,y:0},heading={x:dir,y:0};
  let previous={phase:'control',stage:'roll',witnessTick:7};
  for(const phase of ['control','moderate','sprint','moderate','control']){
   const motion=planNativeOpenCarryMotion({player,ball,velocity,carryIntent:{phase,heading,stop:false},previousCycle:previous});
   assert.equal(motion.phase,phase);assert.equal(motion.cycle.witnessTick,7);
   assert.equal(motion.cycle.strikeReady,false);
   assert.ok(motion.cycle.requestedSpeedMps<=motion.configuration.maxSpeedMps);
   previous=motion.cycle;
  }
 }
});

test('#893 explicit loose-ball reacquisition preserves bounded mirrored turn and stop requests',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const player={team,role:'forward',x:0,y:0};
  const turn={phase:'control',heading:{x:0,y:dir},stop:false};
  const stop={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const args={player,ball:{x:-dir*.5,y:dir*.65,z:.11},velocity:{x:0,y:dir*1.5,z:0},
   control:{kind:'loose'},carryAllowed:true};
  assert.equal(nativeLooseBallCarryIntent(args),false,'legacy goalward path unchanged');
  for(const carryIntent of [turn,stop]){
   const explicit={...args,carryIntent};
   assert.equal(nativeLooseBallCarryIntent(explicit),true);
   const farther={...explicit,ball:{x:0,y:dir*1.2,z:.11}};
   assert.equal(nativeLooseBallCarryIntent(farther),false,'unwitnessed reach unchanged');
   const witnessed={...farther,previousCycle:{phase:'control',stage:'acquire',witnessTick:17}};
   assert.equal(nativeLooseBallCarryIntent(witnessed),true);
   assert.equal(nativeLooseBallCarryIntent({...witnessed,carryIntent:null}),false,'legacy acquire is unchanged');
   for(const changed of [
    {ball:{...farther.ball,y:dir*1.36}},{ball:{...farther.ball,z:.5}},
    {velocity:{x:0,y:dir*7.3,z:0}},{velocity:{x:0,y:0,z:1}},
    {control:{kind:'loose',delivery:{}}},{control:{kind:'loose',keeperHold:{}}},
    {control:{kind:'controlled'}},{carryAllowed:false},{opponent:{x:0,y:dir*1.2}}
   ])assert.equal(nativeLooseBallCarryIntent({...witnessed,...changed}),false);
   assert.equal(nativeLooseBallCarryIntent({...explicit,player:{...player,x:dir*40},
    ball:{x:dir*40,y:dir*.5,z:.11},shotAllowed:true}),false);
  }
 }
});

test('#893 braking after escape uses shared incoming-side recovery without forced contact',()=>{
 for(const team of ['home','away'])for(const phase of ['control','moderate','sprint']){
  const dir=team==='home'?1:-1;
  const player={team,x:dir*5,y:0,vx:dir*2,vy:0,facingRad:dir===1?0:Math.PI};
  const ball={x:dir*5.45,y:0},velocity={x:dir*1.5,y:0};
  const carryIntent={phase,heading:{x:dir,y:0},stop:true};
  const args={player,ball,velocity,carryIntent,witnessTick:7};
  const first=planNativeOpenCarryMotion(args);
  assert.deepEqual(first.target,{x:player.x,y:player.y},'first stop brakes the runner');
  assert.equal(first.cycle.brakeRequested,true);
  assert.equal(first.cycle.strikeReady,false);
  const escaped=planNativeOpenCarryMotion({...args,ball:{x:dir*6.2,y:0},previousCycle:first.cycle});
  assert.equal(escaped.cycle.stage,'intercept');
  assert.equal(escaped.cycle.brakeRecovery,true);
  assert.equal(escaped.cycle.strikeReady,false);
  assert.ok(Math.abs(escaped.target.y)>=.47,'catch up outside the rolling sphere lane');
  assert.ok(Math.abs(escaped.target.x-player.x)<1e-8,'establish clearance before advancing');
  const escapedSide=planNativeOpenCarryMotion({...args,player:{...player,...escaped.target},
   ball:{x:dir*6.2,y:0},previousCycle:escaped.cycle});
  assert.ok(dir*(escapedSide.target.x-escaped.target.x)>0,'advance after reaching the side lane');
  assert.equal(escapedSide.cycle.strikeReady,false);
  const recovered=planNativeOpenCarryMotion({...args,previousCycle:escaped.cycle});
  assert.equal(recovered.cycle.brakeRecovery,true);
  assert.equal(recovered.cycle.rearRecovery,true);
  assert.equal(recovered.cycle.strikeReady,false);
  assert.equal(recovered.cycle.witnessTick,7);
  assert.equal(recovered.target.x,player.x);
  assert.ok(Math.abs(recovered.target.y)>=.47);
  assert.ok(recovered.cycle.requestedSpeedMps<=recovered.configuration.maxSpeedMps);
  const next=planNativeOpenCarryMotion({...args,player:{...player,...recovered.target},previousCycle:recovered.cycle});
  assert.equal(next.cycle.brakeRecovery,true);
  assert.equal(next.cycle.turnSide,recovered.cycle.turnSide);
  assert.ok(dir*(next.target.x-ball.x)>=.34);
  assert.equal(next.cycle.strikeReady,false);
  const aligned={...player,x:ball.x+dir*.42,y:0,facingRad:dir===1?Math.PI:0};
  const incoming=planNativeOpenCarryMotion({...args,player:aligned,previousCycle:next.cycle});
  assert.equal(incoming.cycle.strikeReady,true,'incoming physical geometry may request a cushioning contact');
  assert.equal(incoming.cycle.rearRecovery,true,'keep facing the ball during the physical braking attempt');
  assert.equal(incoming.cycle.brakeRecovery,true,'a contact attempt is not a completed stop');
  assert.deepEqual(incoming.target,{x:aligned.x,y:aligned.y});
  const rest=planNativeOpenCarryMotion({...args,velocity:{x:0,y:0},previousCycle:next.cycle});
  assert.deepEqual(rest.target,{x:player.x,y:player.y});
  assert.equal(rest.cycle.strikeReady,false);
  assert.equal(rest.cycle.brakeRecovery,undefined);
  assert.deepEqual(velocity,{x:dir*1.5,y:0});
 }
});

test('#893 witnessed turn recovery uses full movement envelope without increasing strike reach',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,unit={x:-dir,y:0};
  const player={team,x:dir*5,y:0,vx:dir*2,vy:0,facingRad:dir===1?0:Math.PI};
  const ball={x:dir*6.23,y:0},velocity={x:dir*2,y:0},configuration=nativeReferenceCarryKinematics('control');
  const args={player,ball,velocity,unit,configuration};
  assert.equal(planExplicitCarryTurnRecovery(args),null,'unwitnessed bound preserved');
  const previous={phase:'control',stage:'intercept',witnessTick:7,turnRecovery:true,turnSide:1,turnBearing:unit};
  const recovered=planExplicitCarryTurnRecovery({...args,previous});
  assert.ok(recovered);
  assert.equal(recovered.turnSide,1);
  assert.equal(recovered.target.x,player.x,'move sideways before crossing');
  assert.ok(Math.abs(recovered.target.y)>=.47);
  assert.equal(planExplicitCarryTurnRecovery({...args,ball:{...ball,x:dir*6.36},previous}),null);
  const carryIntent={phase:'control',heading:unit,stop:false};
  const motion=planNativeOpenCarryMotion({player,ball,velocity,carryIntent,previousCycle:previous});
  assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.witnessTick,7);
  assert.equal(motion.cycle.turnRecovery,true);
  const turn={x:0,y:dir};
  const moved={...player,x:ball.x+dir*.4,y:0};
  const rotated=planExplicitCarryTurnRecovery({...args,player:moved,unit:turn,
   previous:{...previous,turnSide:1}});
  assert.equal(rotated.turnSide,-1,'changed bearing chooses side from live geometry');
  assert.deepEqual(rotated.turnBearing,turn);
 }
});

test('#893 a witnessed distant turn advances after reaching its side lane',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,unit={x:-dir,y:0};
  const ball={x:dir*6.05,y:0},velocity={x:dir*.1,y:0};
  const configuration=nativeReferenceCarryKinematics('control');
  const previous={phase:'control',stage:'acquire',witnessTick:7,turnRecovery:true,turnSide:1,turnBearing:unit};
  const player={team,x:dir*5.05,y:-dir*.48,vx:0,vy:0,facingRad:dir===1?0:Math.PI};
  const args={player,ball,velocity,unit,configuration,previous};
  const motion=planExplicitCarryTurnRecovery(args);
  assert.ok(motion);
  assert.ok(dir*(motion.target.x-player.x)>1,'side-lane arrival must advance to rear quarter');
  assert.equal(motion.target.y,player.y,'retain lateral clearance while passing the ball');
  assert.ok(motion.requestedSpeedMps>0);
  assert.ok(motion.requestedSpeedMps<=configuration.maxSpeedMps);
  const wrongSide={...player,y:dir*.48};
  const clearance=planExplicitCarryTurnRecovery({...args,player:wrongSide});
  assert.equal(clearance.target.x,wrongSide.x,'do not advance across the ball on the wrong side');
  assert.ok(dir*clearance.target.y<0);
  const planned=planNativeOpenCarryMotion({player,ball,velocity,carryIntent:{phase:'control',heading:unit,stop:false},previousCycle:previous});
  assert.deepEqual(planned.target,motion.target);
  assert.equal(planned.cycle.strikeReady,false);
  assert.equal(planned.cycle.witnessTick,7);
 }
});

test('#893 a close overrun risk triggers lateral braking recovery without a strike',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,player={team,x:dir*5,y:0,vx:dir*4,vy:0,facingRad:dir===1?0:Math.PI};
  const ball={x:dir*5.35,y:0},velocity={x:dir*.5,y:0};
  const carryIntent={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const args={player,ball,velocity,carryIntent,witnessTick:7};
  const motion=planNativeOpenCarryMotion(args);
  assert.equal(motion.cycle.brakeRecovery,true);
  assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.witnessTick,7);
  assert.ok(Math.abs(motion.target.x-player.x)<1e-8);
  assert.ok(Math.abs(motion.target.y)>=.47);
  assert.ok(motion.cycle.requestedSpeedMps<=motion.configuration.maxSpeedMps);
  const slower=planNativeOpenCarryMotion({...args,player:{...player,vx:dir*.6}});
  assert.equal(slower.cycle.brakeRecovery,undefined);
  assert.deepEqual(slower.target,{x:player.x,y:player.y});
  assert.deepEqual(velocity,{x:dir*.5,y:0});
 }
});

test('#893 a lost Brake approaches from the trailing quarter without expanding Carry acquisition',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,player={team,role:'forward',x:dir*5,y:0};
  const carryIntent={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const ball={x:dir*6.6,y:0,z:.11},velocity={x:dir*2,y:0,z:0};
  const args={player,ball,velocity,carryIntent,control:{kind:'loose'},carryAllowed:true};
  assert.equal(nativeLooseBallCarryIntent(args),false);
  const approach=planExplicitCarryLooseApproach(args);
  assert.ok(approach);
  assert.ok(dir*(approach.target.x-ball.x)<0,'approach stays behind live rolling ball');
  assert.ok(Math.abs(approach.target.y)>=.47);
  assert.deepEqual(approach.configuration,nativeReferenceCarryKinematics('moderate'));
  assert.equal(approach.cycle,undefined);
  assert.equal(approach.carryIntent,undefined);
  const lane={...player,y:-dir*.48};
  const side=planExplicitCarryLooseApproach({...args,player:lane});
  assert.ok(dir*(side.target.x-ball.x)>.34,'advance in the cleared incoming-side lane');
  assert.equal(side.target.y,lane.y);
  const ahead={...player,x:dir*7.7};
  const front=planExplicitCarryLooseApproach({...args,player:ahead});
  assert.ok(dir*(front.target.x-ball.x)>.34,'approach already on incoming side without crossing');
  assert.equal(front.target.y,0);
  for(const changed of [{carryIntent:null},{carryIntent:{...carryIntent,stop:false}},
    {ball:{...ball,x:dir*5.8}},{ball:{...ball,z:.5}},{velocity:{...velocity,z:1}},
    {velocity:{...velocity,x:dir*4.6}},{opponent:{x:ball.x,y:.5}},
    {control:{kind:'loose',delivery:{}}},{control:{kind:'controlled'}},{carryAllowed:false},
    {shotAllowed:true,player:{...player,x:dir*39},ball:{...ball,x:dir*41}}])
   assert.equal(planExplicitCarryLooseApproach({...args,...changed}),null);
 }
});

test('#893 braking reacquisition resumes incoming-side alignment without inventing a witness',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const player={team,role:'forward',x:dir*5,y:-dir*.48,vx:0,vy:0,facingRad:dir===1?0:Math.PI};
  const ball={x:dir*5.65,y:0,z:.11},velocity={x:dir*.5,y:0,z:0};
  const carryIntent={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const args={player,ball,velocity,carryIntent};
  const initial=planNativeOpenCarryMotion(args);
  assert.deepEqual(initial.target,{x:player.x,y:player.y});
  const resumed=planNativeOpenCarryMotion({...args,priorBrakeApproach:true});
  assert.equal(resumed.cycle.brakeRecovery,true);
  assert.equal(resumed.cycle.strikeReady,false);
  assert.equal(resumed.cycle.witnessTick,null);
  assert.ok(dir*(resumed.target.x-ball.x)>.34);
  assert.equal(resumed.target.y,player.y);
  assert.ok(resumed.cycle.requestedSpeedMps<=resumed.configuration.maxSpeedMps);
  assert.deepEqual(planNativeOpenCarryMotion({...args,carryIntent:null,priorBrakeApproach:true}),
   planNativeOpenCarryMotion({...args,carryIntent:null}));
 }
});

test('#893 a slow incoming Brake closes only the remaining contact distance and retains recovery',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const player={team,x:dir*5,y:0,vx:0,vy:0,facingRad:dir===1?0:Math.PI};
  const ball={x:dir*5.68,y:0},velocity={x:-dir*.25,y:0};
  const carryIntent={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const args={player,ball,velocity,carryIntent,witnessTick:7};
  const slow=planNativeOpenCarryMotion(args);
  assert.equal(slow.cycle.strikeReady,true);
  assert.equal(slow.cycle.brakeRecovery,true);
  assert.equal(slow.cycle.witnessTick,7);
  assert.ok(dir*(slow.target.x-player.x)>0);
  assert.ok(dir*(slow.target.x-player.x)<.13);
  assert.equal(slow.target.y,player.y);
  assert.ok(slow.cycle.requestedSpeedMps<=slow.configuration.maxSpeedMps);
  const fast=planNativeOpenCarryMotion({...args,velocity:{x:-dir*2,y:0}});
  assert.equal(fast.cycle.strikeReady,true);
  assert.deepEqual(fast.target,{x:player.x,y:player.y});
  const missed=planNativeOpenCarryMotion({...args,velocity:{x:-dir*.2,y:dir*1},previousCycle:slow.cycle});
  assert.equal(missed.cycle.strikeReady,false,'a tangential trajectory is not an incoming cushioning attempt');
  assert.equal(missed.cycle.brakeRecovery,true,'continue alignment after a missed attempt');
  assert.equal(missed.cycle.witnessTick,7);
  const rest=planNativeOpenCarryMotion({...args,velocity:{x:0,y:0},previousCycle:slow.cycle});
  assert.equal(rest.cycle.strikeReady,false);
  assert.equal(rest.cycle.brakeRecovery,undefined);
  assert.deepEqual(rest.target,{x:player.x,y:player.y});
 }
});

test('#893 braking must leave the side lane before proposing an incoming contact',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const ball={x:dir*5,y:0},velocity={x:dir*.65,y:0};
  const carryIntent={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const previousCycle={phase:'moderate',stage:'acquire',witnessTick:7,
   brakeRequested:true,brakeRecovery:true,turnRecovery:true,turnSide:1,turnBearing:{x:-dir,y:0}};
  const player={team,x:dir*5.30,y:-dir*.48,vx:dir*.65,vy:0,
   facingRad:Math.atan2(dir*.48,-dir*.30)};
  const args={player,ball,velocity,carryIntent,previousCycle};
  // This is the observed failure geometry: the player faces the ball,
  // but remains in the lateral lane, so a side shoe would meet it.
  const side=planNativeOpenCarryMotion(args);
  assert.equal(side.cycle.strikeReady,false);
  assert.equal(side.cycle.brakeRecovery,true);
  assert.ok(dir*(side.target.x-ball.x)>=.34);
  assert.ok(Math.abs(side.target.y-player.y)<1e-8);
  const quarter={...player,x:dir*5.42};
  const centre=planNativeOpenCarryMotion({...args,player:quarter,previousCycle:side.cycle});
  assert.equal(centre.cycle.strikeReady,false);
  assert.ok(Math.abs(centre.target.y+dir*.12)<1e-8,'settle at inner quarter before completing lateral alignment');
  const aligned={...quarter,y:0,vx:0,facingRad:dir===1?Math.PI:0};
  const ready=planNativeOpenCarryMotion({...args,player:aligned,previousCycle:centre.cycle});
  assert.equal(ready.cycle.strikeReady,true);
  assert.equal(ready.cycle.witnessTick,7);
  const angled={...aligned,facingRad:dir===1?Math.PI/2:-Math.PI/2};
  const notFacing=planNativeOpenCarryMotion({...args,player:angled,previousCycle:centre.cycle});
  assert.equal(notFacing.cycle.strikeReady,false);
  assert.equal(notFacing.cycle.brakeRecovery,true);
  assert.deepEqual(velocity,{x:dir*.65,y:0});
 }
});

test('#893 a turn retains ball-facing movement during strike readiness until a new contact witness',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,unit={x:0,y:dir};
  const ball={x:dir*5,y:dir*.42},velocity={x:0,y:0};
  const player={team,x:dir*5,y:0,vx:dir*1.1,vy:0,facingRad:dir*Math.PI/2};
  const carryIntent={phase:'control',heading:unit,stop:false};
  const previousCycle={phase:'control',stage:'acquire',witnessTick:7,
   turnRecovery:true,turnSide:1,turnBearing:unit};
  const args={player,ball,velocity,carryIntent,previousCycle};
  const ready=planNativeOpenCarryMotion(args);
  assert.equal(ready.cycle.strikeReady,true);
  assert.equal(ready.cycle.turnContactHandoff,true,'retain ball-facing orientation despite lateral running velocity');
  assert.notEqual(ready.cycle.turnRecovery,true,'strike readiness is not geometric recovery');
  assert.notEqual(ready.cycle.rearRecovery,true);
  assert.equal(ready.cycle.witnessTick,7);
  const retry=planNativeOpenCarryMotion({...args,previousCycle:ready.cycle});
  assert.equal(retry.cycle.turnContactHandoff,true);
  assert.notEqual(retry.cycle.turnRecovery,true);
  const lostAlignment=planNativeOpenCarryMotion({...args,player:{...player,facingRad:dir===1?0:Math.PI},
   previousCycle:ready.cycle});
  assert.equal(lostAlignment.cycle.turnRecovery,true);
  assert.equal(lostAlignment.cycle.strikeReady,false);
  assert.notEqual(lostAlignment.cycle.turnContactHandoff,true);
  const next=planNativeOpenCarryMotion({...args,previousCycle:ready.cycle,witnessTick:8});
  assert.equal(next.cycle.turnContactHandoff,undefined,'new contact witness ends the movement handoff');
  assert.equal(next.cycle.witnessTick,8);
  const ordinary=planNativeOpenCarryMotion({...args,previousCycle:null});
  assert.equal(ordinary.cycle.turnContactHandoff,undefined);
  assert.equal(ordinary.cycle.strikeReady,ready.cycle.strikeReady);
  assert.deepEqual(ordinary.target,ready.target);
  const changed=planNativeOpenCarryMotion({...args,previousCycle:{...previousCycle,turnBearing:{x:dir,y:0}}});
  assert.equal(changed.cycle.turnContactHandoff,undefined,'do not inherit handoff from an earlier bearing');
  assert.deepEqual(velocity,{x:0,y:0});
 }
});

test('#893 a witnessed rolling turn tracks a bounded moving rear quarter without expanding reach',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,unit={x:0,y:dir};
  const ball={x:dir*5,y:dir*.48},velocity={x:dir*2,y:0};
  const player={team,x:dir*4,y:0,vx:dir*1.6,vy:0,facingRad:dir*Math.PI/2};
  const configuration=nativeReferenceCarryKinematics('control');
  const previous={phase:'control',stage:'acquire',witnessTick:7,turnRecovery:true,turnSide:1,turnBearing:unit};
  const args={player,ball,velocity,unit,configuration,previous};
  const stationary=planExplicitCarryTurnRecovery(args);
  const tracking=planExplicitCarryTurnRecovery({...args,trackRollingQuarter:true});
  assert.ok(Math.abs(tracking.target.x-stationary.target.x-dir*.25)<1e-8);
  assert.equal(tracking.target.y,stationary.target.y);
  assert.ok(Math.abs((ball.y-tracking.target.y)*dir-.42)<1e-8);
  assert.ok(tracking.requestedSpeedMps>=stationary.requestedSpeedMps);
  assert.ok(tracking.requestedSpeedMps<=configuration.maxSpeedMps);
  const motion=planNativeOpenCarryMotion({player,ball,velocity,previousCycle:previous,
   carryIntent:{phase:'control',heading:unit,stop:false}});
  // Preserve the original tracking-only contract above. The current shared
  // explicit Turn also consumes the independently bounded final approach.
  const anticipated=planExplicitCarryTurnRecovery({...args,trackRollingQuarter:true,anticipateTurn:true});
  assert.ok(Math.abs((anticipated.target.x-ball.x)*dir-.42)<1e-8);
  assert.equal(anticipated.target.y,tracking.target.y);
  assert.ok(anticipated.requestedSpeedMps>=tracking.requestedSpeedMps);
  assert.ok(anticipated.requestedSpeedMps<=configuration.maxSpeedMps);
  assert.deepEqual(motion.target,anticipated.target);
  assert.equal(motion.cycle.stage,'acquire');
  assert.equal(motion.cycle.turnRecovery,true);
  assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.witnessTick,7);
  for(const changed of [{previous:{...previous,witnessTick:null}},
    {velocity:{x:-dir*2,y:0}},{velocity:{x:dir*.2,y:0}},
    {player:{...player,y:dir*.4}},{player:{...player,x:dir*5.7}}]){
   const input={...args,...changed};
   assert.deepEqual(planExplicitCarryTurnRecovery({...input,trackRollingQuarter:true}),
    planExplicitCarryTurnRecovery(input),'no lead without live rolling-away rear-quarter geometry');
  }
  assert.equal(planExplicitCarryTurnRecovery({...args,trackRollingQuarter:true,player:{...player,x:dir*3}}),null);
  assert.deepEqual(velocity,{x:dir*2,y:0});
 }
});

test('#893 a fast escaping Brake tracks the trailing quarter while establishing clearance',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1,unit={x:-dir,y:0};
  const player={team,x:dir*5,y:0,vx:dir*2.08,vy:0,facingRad:dir===1?0:Math.PI};
  const ball={x:dir*5.70,y:0},velocity={x:dir*3.07,y:0};
  const configuration=nativeReferenceCarryKinematics('moderate');
  const previous={phase:'moderate',stage:'acquire',witnessTick:7,brakeRequested:true,
   brakeRecovery:true,turnRecovery:true,turnSide:1,turnBearing:unit};
  const args={player,ball,velocity,unit,configuration,previous};
  const original=planExplicitCarryTurnRecovery(args);
  const tracked=planExplicitCarryTurnRecovery({...args,trackIncomingLane:true});
  assert.ok(dir*(tracked.target.x-player.x)>.25,'maintain forward progress in moving side lane');
  assert.ok(dir*(ball.x-tracked.target.x)>=.30-1e-8,'never aim through the live ball');
  assert.equal(tracked.target.y,original.target.y);
  assert.ok(tracked.requestedSpeedMps>original.requestedSpeedMps);
  assert.ok(tracked.requestedSpeedMps<=configuration.maxSpeedMps);
  const motion=planNativeOpenCarryMotion({player,ball,velocity,previousCycle:previous,
   carryIntent:{phase:'moderate',heading:{x:dir,y:0},stop:true}});
  assert.deepEqual(motion.target,tracked.target);
  assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.brakeRecovery,true);
  assert.equal(motion.cycle.witnessTick,7);
  for(const changed of [{velocity:{x:dir*2,y:0}},{player:{...player,vx:dir*3.2}},
    {player:{...player,x:dir*5.3}},{player:{...player,y:-dir*.48}},
    {velocity:{x:-dir*3.07,y:0}}]){
   const input={...args,...changed};
   assert.deepEqual(planExplicitCarryTurnRecovery({...input,trackIncomingLane:true}),
    planExplicitCarryTurnRecovery(input),'retain existing recovery when not chasing fast separating roll');
  }
  assert.deepEqual(velocity,{x:dir*3.07,y:0});
 }
});

test('#893 a slow incoming Brake must settle transverse momentum before striking',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const ball={x:dir*5,y:0},velocity={x:dir*.25,y:0};
  const carryIntent={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const previousCycle={phase:'moderate',stage:'acquire',witnessTick:7,
   brakeRequested:true,brakeRecovery:true,turnRecovery:true,turnSide:1,turnBearing:{x:-dir,y:0}};
  const player={team,x:dir*5.42,y:-dir*.13,vx:dir*.23,vy:dir*1.01,
   facingRad:Math.atan2(dir*.13,-dir*.42)};
  const args={player,ball,velocity,carryIntent,previousCycle};
  const fast=planNativeOpenCarryMotion(args);
  assert.equal(fast.cycle.strikeReady,false);
  assert.equal(fast.cycle.brakeRecovery,true);
  assert.equal(fast.cycle.witnessTick,7);
  assert.ok(Math.abs(fast.target.y+dir*.12)<1e-8);
  assert.ok(Math.abs(fast.target.x-dir*5.42)<1e-8);
  const settled=planNativeOpenCarryMotion({...args,player:{...player,vy:dir*.4}});
  assert.equal(settled.cycle.strikeReady,true);
  assert.equal(settled.cycle.witnessTick,7);
  const fastBall=planNativeOpenCarryMotion({...args,velocity:{x:dir*1.5,y:0}});
  assert.equal(fastBall.cycle.strikeReady,true);
  assert.deepEqual(velocity,{x:dir*.25,y:0});
 }
});

test('#893 a slow incoming Brake shoe yields along the live ball ray instead of kicking into it',()=>{
 for(const dir of [-1,1]){
  const facingRad=dir===1?0:Math.PI;
  const previous={x:dir*5,y:0,facingRad};
  const desired={...previous,x:dir*5.055,y:dir*.02};
  const ball={x:dir*5.45,y:0},velocity={x:-dir*.25,y:0};
  const profile={halfLengthM:.105,halfWidthM:.052,roundingM:.02};
  const args={previous,desired,ball,velocity,profile,radiusM:.11,forwardOffsetM:.22,strike:true};
  const ordinary=boundOpenCarryShoeStep(args);
  const receiving=boundOpenCarryShoeStep({...args,brake:true});
  assert.ok(dir*(ordinary.x-previous.x)>0);
  assert.ok(dir*(receiving.x-previous.x)<=-.15/60+1e-8,'cushion by yielding to the incoming roll');
  assert.ok(Math.abs(receiving.y-previous.y)<=.15/60+1e-8);
  const approach=boundOpenCarryShoeStep({...args,brake:true,ball:{x:dir*5.48,y:0}});
  assert.ok(dir*(approach.x-previous.x)>0,'close remaining free space before cushioning');
  assert.ok(dir*(approach.x-previous.x)<=.65/60+1e-8,'bounded relative approach before contact');
  const intermediate=boundOpenCarryShoeStep({...args,brake:true,ball:{x:dir*5.46,y:0}});
  assert.ok(dir*(intermediate.x-previous.x)<dir*(approach.x-previous.x));
  assert.ok(Math.hypot(receiving.x-previous.x,receiving.y-previous.y)<=7/60);
  assert.equal(receiving.facingRad,facingRad);
  for(const changed of [{velocity:{x:dir*.25,y:0}},{velocity:{x:-dir*1.5,y:0}},
    {ball:{x:dir*7,y:0}},{strike:false}]){
   const input={...args,...changed};
   assert.deepEqual(boundOpenCarryShoeStep({...input,brake:true}),boundOpenCarryShoeStep(input));
  }
  assert.deepEqual(velocity,{x:-dir*.25,y:0});
 }
});


test('#893 a close witnessed fast Brake prepares the receiving lane without changing the escaped recovery',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const player={team,x:dir*5,y:0,vx:dir*4.08,vy:0,facingRad:dir===1?0:Math.PI};
  const ball={x:dir*5.60,y:0},velocity={x:dir*3.42,y:0};
  const carryIntent={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const result=planNativeOpenCarryMotion({player,ball,velocity,carryIntent,witnessTick:7});
  assert.equal(result.cycle.brakeAnticipation,true);
  assert.equal(result.cycle.strikeReady,false);
  assert.ok(Math.abs(result.target.y)>=.47);
  assert.equal(result.cycle.witnessTick,7);
  const escaped=planNativeOpenCarryMotion({player,ball:{x:dir*6.2,y:0},velocity,carryIntent,witnessTick:7});
  assert.notEqual(escaped.cycle.brakeAnticipation,true);
  assert.deepEqual(velocity,{x:dir*3.42,y:0});
 }
});


test('#893 a completed rolling Brake settles the body within receiving reach without another strike',()=>{
 for(const team of ['home','away']){
  const dir=team==='home'?1:-1;
  const player={team,x:dir*5.56,y:0,vx:dir*1.1,vy:0,facingRad:dir===1?Math.PI:0};
  const ball={x:dir*5,y:0},velocity={x:0,y:0};
  const carryIntent={phase:'moderate',heading:{x:dir,y:0},stop:true};
  const previousCycle={phase:'moderate',stage:'strike',witnessTick:7,brakeRequested:true,brakeAnticipation:true};
  const result=planNativeOpenCarryMotion({player,ball,velocity,carryIntent,previousCycle});
  assert.equal(result.cycle.brakeSettling,true);
  assert.equal(result.cycle.strikeReady,false);
  assert.equal(result.cycle.witnessTick,7);
  assert.ok(Math.abs(result.target.x-dir*5.44)<1e-8);
  assert.ok(result.cycle.requestedSpeedMps<=result.configuration.maxSpeedMps);
  const rested=planNativeOpenCarryMotion({player:{...player,x:dir*5.43,vx:0},ball,velocity,carryIntent,previousCycle:result.cycle});
  assert.equal(rested.cycle.strikeReady,false);
  assert.deepEqual(rested.target,{x:dir*5.43,y:0});
  assert.deepEqual(velocity,{x:0,y:0});
 }
});


test('#893 a witnessed Brake uses available closing capacity only after signed side clearance',()=>{
 for(const dir of [-1,1]){
  const unit={x:-dir,y:0},team=dir===1?'home':'away';
  const configuration=nativeReferenceCarryKinematics('moderate');
  const ball={x:dir*5,y:0},velocity={x:dir*2.7,y:0};
  const player={team,x:dir*4.85,y:-dir*.48,vx:dir*3.1,vy:0,facingRad:dir===1?0:Math.PI};
  const previous={phase:'moderate',stage:'acquire',witnessTick:7,turnRecovery:true,turnSide:1,turnBearing:unit,brakeAnticipation:true};
  const args={player,ball,velocity,unit,configuration,previous,trackIncomingLane:true,anticipateBrake:true};
  const intercepted=planExplicitCarryTurnRecovery(args);
  assert.ok(dir*(intercepted.target.x-ball.x)>.42+2.7*.25,'use bounded extra forward lead once clear');
  assert.ok(dir*(intercepted.target.x-ball.x)<=.42+.85+.55+1e-8);
  assert.ok(Math.abs(intercepted.target.y+dir*.48)<1e-8,'keep physical side clearance');
  assert.ok(intercepted.requestedSpeedMps<=configuration.maxSpeedMps);
  const handoff=planExplicitCarryTurnRecovery({...args,player:{...player,x:dir*5.25}});
  assert.ok(Math.abs(handoff.target.x-dir*(5+.42+2.7*.25))<1e-8,'remove extra lead at receiving handoff');
  assert.ok(Math.abs(handoff.target.y+dir*.12)<1e-8);
  assert.deepEqual(velocity,{x:dir*2.7,y:0});
 }
});

test('#893 a witnessed crosswise turn anticipates the moving rear quarter without granting contact',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',unit={x:0,y:dir};
  const player={team,x:dir*2.333446688,y:dir*(-.151225446),vx:dir*2.115,vy:dir*(-.166),facingRad:dir===1?0:Math.PI};
  const ball={x:dir*2.849372864,y:dir*(-.193366915)},velocity={x:dir*2.746,y:dir*(-.122)};
  const configuration=nativeReferenceCarryKinematics('control');
  const previous={phase:'control',stage:'release',witnessTick:115};
  const args={player,ball,velocity,unit,configuration,previous,trackRollingQuarter:true};
  const old=planExplicitCarryTurnRecovery(args),next=planExplicitCarryTurnRecovery({...args,anticipateTurn:true});
  assert.ok(old&&next);const advance=dir*(next.target.x-old.target.x);
  assert.ok(advance>.5&&advance<=.65+1e-9);
  assert.equal(next.target.y,old.target.y);
  assert.ok(Math.abs((ball.y-next.target.y)*dir-.42)<1e-9);
  assert.ok(next.requestedSpeedMps<=configuration.maxSpeedMps);
  const motion=planNativeOpenCarryMotion({player,ball,velocity,previousCycle:previous,
   carryIntent:{phase:'control',heading:unit,stop:false}});
  assert.deepEqual(motion.target,next.target);assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.witnessTick,115);
  for(const changed of [{previous:{...previous,witnessTick:null}},
    {velocity:{x:dir*.2,y:0}},{velocity:{x:-dir*2,y:0}},
    {player:{...player,vx:0}},{trackIncomingLane:true},{anticipateBrake:true},
    {player:{...player,x:ball.x-dir*.25}}]){
   const input={...args,...changed};
   assert.deepEqual(planExplicitCarryTurnRecovery({...input,anticipateTurn:true}),planExplicitCarryTurnRecovery(input));
  }
 }
});

test('#893 a witnessed final turn quarter leads the real transverse roll and tapers before contact',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',unit={x:0,y:dir};
  const configuration=nativeReferenceCarryKinematics('control');
  const ball={x:dir*5.2,y:dir*(-.30)},velocity={x:dir*1.95,y:dir*(-.086)};
  const player={team,x:dir*4.54,y:dir*(-.64),vx:dir*2.16,vy:dir*(-.28),facingRad:dir===1?.49:Math.PI+.49};
  const previous={phase:'control',stage:'acquire',witnessTick:115,turnRecovery:true,turnSide:1,turnBearing:unit};
  const args={player,ball,velocity,unit,configuration,previous,trackRollingQuarter:true};
  const before=planExplicitCarryTurnRecovery(args),after=planExplicitCarryTurnRecovery({...args,anticipateTurn:true});
  assert.ok(dir*(after.target.x-before.target.x)>.10);
  assert.ok(dir*(after.target.x-ball.x)<=.42+1e-9);
  assert.equal(after.target.y,before.target.y);
  assert.ok(after.requestedSpeedMps<=configuration.maxSpeedMps);
  const approach={...args,player:{...player,x:ball.x-dir*.25}};
  const close=planExplicitCarryTurnRecovery({...approach,anticipateTurn:true});
  assert.ok(Math.abs(close.target.x-ball.x)<.15,'lead tapers before contact');
  const motion=planNativeOpenCarryMotion({player,ball,velocity,previousCycle:previous,
   carryIntent:{phase:'control',heading:unit,stop:false}});
  assert.equal(motion.cycle.strikeReady,false);
  assert.deepEqual(motion.target,after.target);
  for(const changed of [{previous:{...previous,witnessTick:null}},
    {velocity:{x:dir*.2,y:0}},{velocity:{x:-dir*2,y:0}},
    {player:{...player,vx:0}},{trackIncomingLane:true},{anticipateBrake:true}]){
   const input={...args,...changed};
   assert.deepEqual(planExplicitCarryTurnRecovery({...input,anticipateTurn:true}),planExplicitCarryTurnRecovery(input));
  }
 }
});

test('#893 a witnessed lateral contact separates body approach from full outgoing intent',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',unit={x:0,y:dir},requested={phase:'control',heading:unit,stop:false};
  const previousCycle={phase:'control',stage:'acquire',witnessTick:115,turnRecovery:true,turnBearing:unit,turnSide:1};
  // Rounded V3 tick-240 geometry; the earlier tick-210 radial direction
  // is unsuitable even though the body has reached the strike envelope.
  const player={team,x:dir*6.530708596,y:dir*(-.772559899),vx:dir*1.358678416,vy:dir*(-.076951570),
   facingRad:dir===1?1.088671922:Math.PI+1.088671922};
  const ball={x:dir*6.762804985,y:dir*(-.367101371)},velocity={x:dir*1.154388309,y:dir*(-.051248435)};
  const configuration=nativeReferenceCarryKinematics('control');
  const args={player,ball,velocity,requested,configuration,previousCycle,witnessTick:115};
  const recovery=planExplicitCarryTurnRecovery({player,ball,velocity,unit,configuration,previous:previousCycle,
   trackRollingQuarter:true,anticipateTurn:true});
  assert.ok(recovery);
  const approach=planExplicitCarryLateralContact(args);
  assert.ok(approach&&approach.cycle.strikeReady);
  const motion=planNativeOpenCarryMotion({...args,carryIntent:requested});
  assert.deepEqual(motion.carryIntent,requested);
  assert.deepEqual(motion.target,recovery.target);
  assert.deepEqual(motion.cycle.turnBearing,unit);
  assert.deepEqual(motion.cycle.turnContactBearing,approach.contactBearing);
  assert.equal(motion.cycle.turnContactHandoff,true);
  assert.equal(motion.cycle.strikeReady,true);
  assert.notEqual(motion.cycle.turnRecovery,true);
  assert.notEqual(motion.cycle.rearRecovery,true);
  assert.equal(motion.cycle.witnessTick,115);
  assert.ok(motion.cycle.requestedSpeedMps<=recovery.requestedSpeedMps+1e-9);
  const earlyPlayer={team,x:dir*5.694510425,y:dir*(-.726250853),vx:dir*2.100918322,vy:dir*(-.103950139),
   facingRad:dir===1?.822954764:Math.PI+.822954764};
  const earlyBall={x:dir*6.082812309,y:dir*(-.336913407)},earlyVelocity={x:dir*1.552008867,y:dir*(-.068900354)};
  const early={...args,player:earlyPlayer,ball:earlyBall,velocity:earlyVelocity};
  assert.equal(planExplicitCarryLateralContact(early),null,'body approach alone cannot justify a non-separating full impulse');
  assert.equal(planNativeOpenCarryMotion({...early,carryIntent:requested}).cycle.strikeReady,false);
  for(const changed of [{previousCycle:null},{witnessTick:116},{previousCycle:{...previousCycle,brakeRequested:true}},
   {previousCycle:{...previousCycle,turnBearing:{x:dir,y:0}}},
   {requested:{...requested,stop:true}},{velocity:{x:0,y:dir*1.2}},
   {player:{...player,facingRad:dir===1?0:Math.PI}},{ball:{...ball,y:ball.y+dir*.25}}]){
   assert.equal(planExplicitCarryLateralContact({...args,...changed}),null);
  }
  assert.deepEqual(velocity,{x:dir*1.154388309,y:dir*(-.051248435)});
 }
});

test('#893 a lateral turn aims one reachable shoe behind the actual proposed impulse',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',unit={x:0,y:dir},requested={phase:'control',heading:unit,stop:false};
  const previousCycle={phase:'control',stage:'acquire',witnessTick:115,turnRecovery:true,turnBearing:unit,turnSide:1};
  const player={team,x:dir*6.530708596,y:dir*(-.772559899),vx:dir*1.358678416,vy:dir*(-.076951570),
   facingRad:dir===1?1.088671922:Math.PI+1.088671922};
  const ball={x:dir*6.762804985,y:dir*(-.367101371)},velocity={x:dir*1.154388309,y:dir*(-.051248435)};
  const motion=planNativeOpenCarryMotion({player,ball,velocity,carryIntent:requested,previousCycle,witnessTick:115});
  const cycle=motion.cycle,impulseBearing=cycle.turnImpulseBearing;
  assert.ok(cycle.strikeReady&&impulseBearing);
  const profile={halfLengthM:.105,halfWidthM:.052,roundingM:.02},radiusM=.11,forwardOffsetM=.22;
  const c=Math.cos(player.facingRad),s=Math.sin(player.facingRad);
  const at=(f,l)=>({...player,x:player.x+f*c-l*s,y:player.y+f*s+l*c});
  const stance={left:at(.03,.085),right:at(-.03,-.085)};
  const args={player,ball,profile,radiusM,forwardOffsetM,stance,cycle};
  const target=planLateralCarryShoeTarget({...args,impulseBearing});
  assert.ok(target&&target.alignment>.1);
  assert.ok(target.forward>=-.09&&target.forward<=.16&&Math.abs(target.side)<=.16);
  const shoes=planOpenCarryShoeTargets(args);
  assert.equal(shoes.selectedFoot,target.side>=0?'left':'right');
  const foot=shoes[shoes.selectedFoot];
  const dx=ball.x-foot.x-forwardOffsetM*c,dy=ball.y-foot.y-forwardOffsetM*s;
  assert.ok((dx*impulseBearing.x+dy*impulseBearing.y)/Math.hypot(dx,dy)>.1);
  const surface=Math.hypot(Math.max(0,Math.abs(dx*c+dy*s)-profile.halfLengthM),
   Math.max(0,Math.abs(-dx*s+dy*c)-profile.halfWidthM));
  assert.ok(surface<=radiusM+profile.roundingM&&surface>=radiusM+profile.roundingM-.015-1e-6);
  assert.equal(planOpenCarryShoeTargets({...args,withdrawing:true}).selectedFoot,null);
  assert.equal(planOpenCarryShoeTargets({...args,foot:shoes.selectedFoot==='left'?'right':'left'}).selectedFoot,null);
  assert.equal(planOpenCarryShoeTargets({...args,cycle:{...cycle,strikeReady:false}}).selectedFoot,null);
  const unreachable=at(.62,.25);
  assert.equal(planLateralCarryShoeTarget({...args,ball:unreachable,impulseBearing:{x:-c,y:-s}}),null);
  assert.equal(planOpenCarryShoeTargets({...args,ball:unreachable,cycle:{...cycle,turnImpulseBearing:{x:-c,y:-s}}}).selectedFoot,null);
  const ordinary={...cycle};delete ordinary.turnImpulseBearing;
  assert.deepEqual(planOpenCarryShoeTargets({...args,cycle:ordinary}),
   planOpenCarryShoeTargets({...args,cycle:{...ordinary,turnContactBearing:undefined}}));
  assert.deepEqual(velocity,{x:dir*1.154388309,y:dir*(-.051248435)});
 }
});

test('#893 a crosswise turn tapers the selected shoe closing step without changing ordinary carry or Brake',()=>{
 for(const facingRad of [0,Math.PI,Math.PI/2,-Math.PI/2]){
  const c=Math.cos(facingRad),s=Math.sin(facingRad),previous={x:2,y:3,facingRad};
  const at=(f,l)=>({...previous,x:previous.x+f*c-l*s,y:previous.y+f*s+l*c});
  const profile={halfLengthM:.105,halfWidthM:.052,roundingM:.02};
  const ball=at(.22+.235,0),velocity={x:.4*c,y:.4*s};
  const desired=at(.09,.02),args={previous,desired,ball,velocity,profile,radiusM:.11,forwardOffsetM:.22,strike:true};
  const forward=f=>(f.x-previous.x)*c+(f.y-previous.y)*s;
  const lateral=f=>-(f.x-previous.x)*s+(f.y-previous.y)*c;
  const ordinary=boundOpenCarryShoeStep(args),limited=boundOpenCarryShoeStep({...args,turnApproach:true});
  assert.ok(forward(ordinary)>forward(limited)+.015);
  assert.ok(forward(limited)<= (.4+.55)/60+1e-8);
  assert.ok(Math.abs(lateral(limited))<=.55/60+1e-8);
  assert.ok(Math.hypot(limited.x-previous.x,limited.y-previous.y)<=7/60);
  assert.deepEqual(boundOpenCarryShoeStep({...args,strike:false,turnApproach:true}),boundOpenCarryShoeStep({...args,strike:false}));
  assert.deepEqual(boundOpenCarryShoeStep({...args,brake:true,turnApproach:true}),boundOpenCarryShoeStep({...args,brake:true}));
  const distant={...args,ball:at(2,0)};
  assert.deepEqual(boundOpenCarryShoeStep({...distant,turnApproach:true}),boundOpenCarryShoeStep(distant));
  const away={...args,desired:at(-.03,0)};
  assert.deepEqual(boundOpenCarryShoeStep({...away,turnApproach:true}),boundOpenCarryShoeStep(away));
 }
});

test('#893 a new lateral redirect witness allows bounded momentum follow-through but no new strike',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',heading={x:0,y:dir},requested={phase:'control',heading,stop:false};
  const configuration=nativeReferenceCarryKinematics('control');
  const player={team,x:dir*6.130162,y:-dir*.749652,vx:dir*1.686251,vy:-dir*.095392,facingRad:dir===1?.972432:.972432-Math.PI};
  const ball={x:dir*6.423032,y:-dir*.342013},velocity={x:0,y:dir*1.384929};
  const previousCycle={phase:'control',stage:'strike',strikeReady:true,witnessTick:115,
   turnContactHandoff:true,turnBearing:heading,turnContactBearing:{x:dir*.56,y:dir*.83},turnImpulseBearing:{x:-dir*.9,y:dir*.435}};
  const args={player,ball,velocity,requested,configuration,previousCycle,witnessTick:224};
  const follow=planExplicitCarryTurnFollowThrough(args);
  assert.ok(follow);assert.equal(follow.turnFollowThrough,true);
  assert.ok(dir*(follow.target.x-ball.x)<0);assert.ok(Math.abs(follow.target.x-ball.x)<=.42);
  assert.ok(dir*(follow.target.y-player.y)>0);
  assert.ok(follow.requestedSpeedMps<=configuration.maxSpeedMps);
  const motion=planNativeOpenCarryMotion({...args,carryIntent:requested});
  assert.equal(motion.cycle.turnFollowThrough,true);assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.witnessTick,224);assert.equal(motion.cycle.rearRecovery,true);
  assert.ok(planExplicitCarryTurnFollowThrough({...args,previousCycle:motion.cycle}));
  for(const overrides of [{witnessTick:115},{witnessTick:null},
   {requested:{...requested,stop:true}},{requested:{...requested,heading:{x:-dir,y:0}}},
   {previousCycle:{...previousCycle,turnContactBearing:null}},
   {player:{...player,vx:dir*.6}},{velocity:{x:0,y:dir*.5}},
   {velocity:{x:dir*2,y:dir*.6}},{ball:{...ball,y:dir*2}}])
   assert.equal(planExplicitCarryTurnFollowThrough({...args,...overrides}),null);
 }
});

test('#893 continuing turn compensation accounts for existing speed-tapered acceleration without changing entry',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',heading={x:0,y:dir},requested={phase:'control',heading,stop:false};
  const configuration=nativeReferenceCarryKinematics('control');
  const player={team,x:dir*6.468869,y:-dir*.712436,vx:dir*.980433,vy:dir*.332370,facingRad:dir===1?1.590006:1.590006-Math.PI};
  const ball={x:dir*6.459280,y:-dir*.080441},velocity={x:dir*.134705,y:dir*.835595};
  const previousCycle={phase:'control',stage:'intercept',witnessTick:224,turnFollowThrough:true,turnBearing:heading,rearRecovery:true};
  const args={player,ball,velocity,requested,configuration,previousCycle,witnessTick:224};
  const entry={...previousCycle,witnessTick:115,turnFollowThrough:false,turnContactHandoff:true,turnContactBearing:heading,turnImpulseBearing:heading};
  const fresh=planExplicitCarryTurnFollowThrough({...args,previousCycle:entry});
  const continuing=planExplicitCarryTurnFollowThrough(args);
  assert.ok(fresh&&continuing);
  assert.ok(dir*(fresh.target.x-continuing.target.x)>0);
  assert.equal(continuing.target.y,fresh.target.y);
  assert.ok(Math.abs(continuing.target.x-ball.x-velocity.x*.20)<=.42+1e-9);
  assert.ok(continuing.requestedSpeedMps<=configuration.maxSpeedMps);
  const motion=planNativeOpenCarryMotion({...args,carryIntent:requested});
  assert.equal(motion.cycle.strikeReady,false);assert.equal(motion.cycle.witnessTick,224);
  assert.deepEqual(motion.target,continuing.target);
  for(const override of [{witnessTick:225},{requested:{...requested,stop:true}},
   {requested:{...requested,heading:{x:-dir,y:0}}},{ball:{...ball,y:dir*2}},
   {velocity:{...velocity,y:dir*.5}},{player:{...player,vx:dir*.6}}]){
   assert.equal(planExplicitCarryTurnFollowThrough({...args,...override}),null);
  }
 }
});

test('#893 projected post-turn release enters ordinary roll only with same witnessed bearing and safe separation',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',heading={x:0,y:dir},requested={phase:'control',heading,stop:false};
  const configuration=nativeReferenceCarryKinematics('control');
  const player={team,x:dir*5,y:0,vx:-dir*.25,vy:dir*1.03,facingRad:dir*Math.PI/2};
  const ball={x:dir*(5-.171309),y:dir*.593335},velocity={x:-dir*.10,y:dir*1.701682};
  const previousCycle={phase:'control',stage:'release',witnessTick:286,turnReleaseBearing:heading};
  const args={phase:'control',configuration,player,ball,velocity,unit:heading,previous:previousCycle,witnessTick:286};
  const ordinary=planOpenCarryCycle(args),roll=planOpenCarryCycle({...args,predictTurnRelease:true});
  assert.equal(ordinary.stage,'release');assert.equal(roll.stage,'roll');
  assert.equal(roll.strikeReady,false);assert.equal(roll.witnessTick,286);
  assert.ok(roll.requestedSpeedMps>ordinary.requestedSpeedMps);
  assert.ok(roll.requestedSpeedMps<dir*velocity.y);
  const motion=planNativeOpenCarryMotion({...args,previousCycle,carryIntent:requested});
  assert.equal(motion.cycle.stage,'roll');assert.equal(motion.cycle.strikeReady,false);
  assert.deepEqual(motion.cycle.turnReleaseBearing,heading);
  const without=planNativeOpenCarryMotion({...args,previousCycle:{...previousCycle,turnReleaseBearing:null},carryIntent:requested});
  assert.equal(without.cycle.stage,'release');
  const fresh=planNativeOpenCarryMotion({...args,previousCycle:{phase:'control',stage:'strike',witnessTick:224,
   turnContactHandoff:true,turnBearing:heading},carryIntent:requested});
  assert.equal(fresh.cycle.stage,'release');assert.equal(fresh.cycle.strikeReady,false);
  assert.deepEqual(fresh.cycle.turnReleaseBearing,heading);
  const crosswise=planNativeOpenCarryMotion({...args,previousCycle:{phase:'control',stage:'strike',witnessTick:224,
   turnContactHandoff:true,turnBearing:heading,turnContactBearing:heading,turnImpulseBearing:heading},carryIntent:requested});
  assert.equal(crosswise.cycle.turnReleaseBearing,undefined);
  for(const override of [{witnessTick:287},{witnessTick:null},{ball:{...ball,y:dir*.58}},
   {ball:{...ball,x:dir*4.77}},{player:{...player,vy:0}},
   {velocity:{...velocity,y:dir*1.4}},{velocity:{...velocity,y:dir*3.1}}]){
   assert.notEqual(planOpenCarryCycle({...args,predictTurnRelease:true,...override}).stage,'roll');
  }
  for(const previous of [{...previousCycle,turnReleaseBearing:{x:dir,y:0}},
   {...previousCycle,brakeRequested:true}]){
   assert.equal(planNativeOpenCarryMotion({...args,previousCycle:previous,carryIntent:requested}).cycle.turnReleaseBearing,undefined);
  }
  assert.equal(planNativeOpenCarryMotion({...args,previousCycle,carryIntent:{...requested,stop:true}}).cycle.turnReleaseBearing,undefined);
 }
});

test('#893 a witnessed lateral follow-through retains same-bearing movement provenance until ordinary retouch and release',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',heading={x:0,y:dir},requested={phase:'control',heading,stop:false};
  const run=(previousCycle,witnessTick,ahead,lateral,forward,transverse,runner,relative,override={})=>
   planNativeOpenCarryMotion({player:{team,x:dir*5,y:0,vx:-dir*(transverse+relative),vy:dir*runner,facingRad:dir*Math.PI/2},
    ball:{x:dir*(5-lateral),y:dir*ahead},velocity:{x:-dir*transverse,y:dir*forward},
    carryIntent:requested,previousCycle,witnessTick,...override}).cycle;
  const cross={phase:'control',stage:'strike',strikeReady:true,witnessTick:115,turnContactHandoff:true,
   turnBearing:heading,turnContactBearing:{x:dir*.56,y:dir*.83},turnImpulseBearing:{x:-dir*.9,y:dir*.435}};
  const follow=run(cross,224,.407639,-.29287,1.384929,0,-.095392,-1.686251);
  assert.equal(follow.turnFollowThrough,true);assert.equal(follow.strikeReady,false);
  const intercept=run(follow,224,.700710,.071105,.756753,-.121995,.329,-.639129);
  assert.equal(intercept.stage,'intercept');assert.deepEqual(intercept.turnApproachBearing,heading);
  const acquire=run(intercept,224,.722427,.200028,.546392,-.088083,.76,-.341337);
  assert.equal(acquire.stage,'acquire');assert.deepEqual(acquire.turnApproachBearing,heading);
  const strike=run(acquire,224,.534671,.228820,.283229,-.045659,1.1,.155445);
  assert.equal(strike.stage,'strike');assert.equal(strike.strikeReady,true);
  assert.deepEqual(strike.turnApproachBearing,heading);
  const release=run(strike,286,.477448,.209107,2.315485,0,1.22,.230406);
  assert.equal(release.stage,'release');assert.equal(release.strikeReady,false);
  assert.deepEqual(release.turnReleaseBearing,heading);
  const roll=run(release,286,.593335,.171309,1.701682,.185165,1.03,.326461);
  assert.equal(roll.stage,'roll');assert.equal(roll.strikeReady,false);
  assert.deepEqual(roll.turnReleaseBearing,heading);
  const ordinary=run({...release,turnReleaseBearing:undefined},286,.593335,.171309,1.701682,.185165,1.03,.326461);
  assert.equal(ordinary.stage,'release');assert.ok(roll.requestedSpeedMps>ordinary.requestedSpeedMps);
  assert.equal(roll.witnessTick,286);
  for(const [prior,w,a,l,f,opts] of [[intercept,null,.6,.1,.4,{}],[intercept,225,.6,.1,.4,{}],
   [intercept,224,.95,.1,.4,{}],[intercept,224,.6,.46,.4,{}],[intercept,224,.6,.1,-.1,{}],
   [intercept,224,.6,.1,.4,{carryIntent:{...requested,stop:true}}],
   [intercept,224,.6,.1,.4,{carryIntent:{...requested,heading:{x:dir,y:0}}}],
   [{...intercept,brakeRequested:true},224,.6,.1,.4,{}]]){
   const c=run(prior,w,a,l,f,0,.5,0,opts);
   assert.equal(c.turnApproachBearing,undefined);assert.equal(c.turnReleaseBearing,undefined);
  }
  assert.equal(run(strike,224,.477448,.209107,2.315485,0,1.22,.230406).turnReleaseBearing,undefined);
  assert.equal(run({...strike,turnApproachBearing:undefined},286,.477448,.209107,2.315485,0,1.22,.230406).turnReleaseBearing,undefined);
 }
});

test('#893 a separating crosswise roll preserves the rear margin while matching the moving quarter',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',unit={x:0,y:dir},configuration=nativeReferenceCarryKinematics('control');
  const player={team,x:dir*2.369410,y:dir*(-.153852),vx:dir*2.157799,vy:dir*(-.157621),facingRad:dir===1?-.082143:Math.PI-.082143};
  const ball={x:dir*2.895146,y:dir*(-.195399)},velocity={x:dir*2.733085,y:dir*(-.121333)};
  const previous={phase:'control',stage:'acquire',witnessTick:115,turnRecovery:true,turnSide:1,turnBearing:unit};
  const args={player,ball,velocity,unit,configuration,previous,trackRollingQuarter:true,anticipateTurn:true};
  const next=planExplicitCarryTurnRecovery(args);
  const first=planExplicitCarryTurnRecovery({...args,previous:{phase:'control',stage:'release',witnessTick:115}});
  const speed=m=>dir*(m.target.x-player.x)/Math.hypot(m.target.x-player.x,m.target.y-player.y)*m.requestedSpeedMps;
  assert.equal(next.turnRollMatching,true);
  assert.ok(speed(next)>speed(first));
  assert.ok(Math.abs(speed(next)-dir*velocity.x)<1e-5);
  assert.ok(Math.abs((ball.y-next.target.y)*dir-.42)<1e-9);
  assert.ok(next.requestedSpeedMps<=configuration.maxSpeedMps);
  assert.ok(Math.hypot(next.target.x-player.x,next.target.y-player.y)<=configuration.maxSpeedMps**2/(2*configuration.brakingMps2)+1e-8);
  const motion=planNativeOpenCarryMotion({player,ball,velocity,previousCycle:previous,
   carryIntent:{phase:'control',heading:unit,stop:false},witnessTick:115});
  assert.deepEqual(motion.target,next.target);assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.witnessTick,115);
  assert.equal(motion.cycle.turnRollMatching,true);
  for(const changed of [{previous:{...previous,witnessTick:null}},{previous:{...previous,brakeRequested:true}},
   {previous:{...previous,turnBearing:{x:dir,y:0}}},{player:{...player,vx:dir*2.9}},
   {player:{...player,vx:0}},{velocity:{x:dir*.2,y:0}},{velocity:{x:-dir*2,y:0}},
   {player:{...player,x:ball.x-dir*.25}},{player:{...player,x:ball.x-dir*.9}},
   {player:{...player,y:ball.y-dir*.4}},{trackIncomingLane:true},{anticipateBrake:true}]){
   const result=planExplicitCarryTurnRecovery({...args,...changed});
   assert.equal(result?.turnRollMatching,undefined);
  }
 }
});

test('#893 a witnessed rear-lane approach closes crosswise separation within the existing stopping budget',()=>{
 for(const dir of [1,-1]){
  const team=dir===1?'home':'away',unit={x:0,y:dir},configuration=nativeReferenceCarryKinematics('control');
  const player={team,x:dir*4.577124,y:dir*(-.632244),vx:dir*2.106774,vy:dir*(-.293210),facingRad:dir===1?.514264:Math.PI+.514264};
  const ball={x:dir*5.204187,y:dir*(-.297907)},velocity={x:dir*1.949607,y:dir*(-.086552)};
  const previous={phase:'control',stage:'acquire',witnessTick:115,turnRecovery:true,turnSide:1,turnBearing:unit};
  const args={player,ball,velocity,unit,configuration,previous,trackRollingQuarter:true,anticipateTurn:true};
  const next=planExplicitCarryTurnRecovery(args);
  const old=planExplicitCarryTurnRecovery({...args,anticipateTurn:false});
  const speed=m=>dir*(m.target.x-player.x)/Math.hypot(m.target.x-player.x,m.target.y-player.y)*m.requestedSpeedMps;
  assert.equal(next.turnRollClosing,true);
  assert.ok(speed(next)>speed(old));
  assert.ok(speed(next)>dir*player.vx);
  assert.ok((speed(next)-dir*velocity.x)**2/(2*configuration.brakingMps2)<=dir*(ball.x-player.x)-.20+1e-8);
  assert.ok(Math.abs((ball.y-next.target.y)*dir-.42)<1e-9);
  assert.ok(next.requestedSpeedMps<=configuration.maxSpeedMps);
  assert.ok(Math.hypot(next.target.x-player.x,next.target.y-player.y)<=configuration.maxSpeedMps**2/(2*configuration.brakingMps2)+1e-8);
  const motion=planNativeOpenCarryMotion({player,ball,velocity,previousCycle:previous,
   carryIntent:{phase:'control',heading:unit,stop:false},witnessTick:115});
  assert.deepEqual(motion.target,next.target);assert.equal(motion.cycle.strikeReady,false);
  assert.equal(motion.cycle.witnessTick,115);
  assert.equal(motion.cycle.turnRollClosing,true);
  for(const changed of [{previous:{...previous,witnessTick:null}},{previous:{...previous,brakeRequested:true}},
   {previous:{...previous,turnBearing:{x:dir,y:0}}},{player:{...player,vx:0}},
   {velocity:{x:dir*.2,y:0}},{velocity:{x:-dir*2,y:0}},{velocity:{x:dir*1.5,y:dir*2}},
   {player:{...player,x:ball.x-dir*.34}},{player:{...player,x:ball.x-dir*.9}},
   {player:{...player,y:ball.y-dir*.10}},{trackIncomingLane:true},{anticipateBrake:true}]){
   assert.equal(planExplicitCarryTurnRecovery({...args,...changed})?.turnRollClosing,undefined);
  }
  const final=planExplicitCarryTurnRecovery({...args,player:{...player,y:ball.y-dir*.4}});
  assert.ok(dir*(final.target.x-ball.x)<=.42+1e-8);
 }
});
