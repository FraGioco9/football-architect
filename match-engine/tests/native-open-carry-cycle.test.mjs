import test from 'node:test';
import assert from 'node:assert/strict';
import {planOpenCarryCycle,planOpenCarryShoeTargets} from '../src/native-open-carry-cycle.mjs';
import {nativeReferenceCarryKinematics,planNativeOpenCarryMotion} from '../src/solo-carry-phases.mjs';

test('U-11 a witnessed carry releases, rolls and intercepts from live geometry in all mirrored phases',()=>{
 for(const phase of ['control','moderate','sprint'])for(const dir of [-1,1]){
  const configuration=nativeReferenceCarryKinematics(phase),unit={x:dir,y:0};
  const pace={control:2.75,moderate:3.85,sprint:5.75}[phase];
  const lead={control:.66,moderate:.83,sprint:1.00}[phase];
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
