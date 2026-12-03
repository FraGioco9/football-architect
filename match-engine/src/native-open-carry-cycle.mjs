// Shared open-space Carry controller: an approach to a physical strike,
// a free rolling release, and an interception of the original ball.
// No clock-driven kick, hidden possession, ball transform, synthetic event,
// or alternate physics world. The native shoe bridge owns physical contact.
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
// One recovery/contact geometry. Styles no longer prescribe their own
// release distance, strike reach or catch-up gains. Running intensity is
// already carried by the player's canonical kinematic configuration.
const CARRY_STYLES=new Set(['control','moderate','sprint']);
const SHARED_CARRY_GEOMETRY=Object.freeze({releaseGap:.72,strikeGap:.59,separationSpeed:.55,catchup:.65,cruiseFraction:.88});
export function planOpenCarryCycle({phase,configuration,player,ball,velocity,unit,previous=null,witnessTick=null}={}){
 const profile=SHARED_CARRY_GEOMETRY;
 if(!CARRY_STYLES.has(phase)||![configuration?.maxSpeedMps,configuration?.brakingMps2,player?.x,player?.y,player?.vx,player?.vy,ball?.x,ball?.y,velocity?.x,velocity?.y,unit?.x,unit?.y].every(Number.isFinite)||configuration.brakingMps2<=0||
  Math.abs(Math.hypot(unit.x,unit.y)-1)>1e-6)throw new TypeError('Real carry geometry required');
 const dx=ball.x-player.x,dy=ball.y-player.y,ahead=dx*unit.x+dy*unit.y,lateral=-dx*unit.y+dy*unit.x;
 const forward=velocity.x*unit.x+velocity.y*unit.y,runner=player.vx*unit.x+player.vy*unit.y;
 const gap=Math.hypot(dx,dy),pace=configuration.maxSpeedMps*profile.cruiseFraction;
 const witnessed=Number.isSafeInteger(witnessTick)&&witnessTick>0?witnessTick:null;
 // A change of pace is not a new physical touch. Carry ownership of
 // the ongoing release/intercept and its authenticated witness across phases.
 const prior=CARRY_STYLES.has(previous?.phase)?previous:null;
 const newTouch=witnessed!==null&&witnessed!==prior?.witnessTick;
 const ballAhead=forward>.55&&ahead>0&&Math.abs(lateral)<.45;
 const projected=ahead+Math.max(0,forward-runner)*.20;
 // A witnessed touch starts release. A ball actually accelerating away
 // after a strike attempt also cues safe running geometry, not possession.
 let stage=prior?.stage??'acquire';
 if(!ballAhead)stage='acquire';
 else if(newTouch||(stage==='strike'&&forward-runner>.60&&ahead>.46))stage='release';
 else if(stage==='release'){
  if(ahead>=profile.releaseGap)stage='roll';
  else if(forward<=runner+.12&&forward<=pace+.35)stage='intercept';
  // LOC-08: a real release already outside the strike envelope need
  // not keep braking the runner to manufacture the nominal roll gap.
  // Use the existing slow-roll criterion before that gap is reached.
  // No new strike is ready here; native withdrawal/START still owns it.
  else if(Number.isSafeInteger(prior?.witnessTick)&&prior.witnessTick>0&&
   ahead>profile.strikeGap&&forward<=pace*.60)stage='intercept';
 }else if(stage==='roll'&&forward<=pace+.20&&(forward<=runner+.12||
  // A witnessed, cleared release that has slowed substantially can be
  // intercepted before the runner has matched its speed. Otherwise the
  // roll-following waypoint keeps a slow runner behind a decelerating ball.
  (prior?.witnessTick!=null&&ahead>=profile.releaseGap&&forward<=pace*.60)))stage='intercept';
 else if(stage==='strike'&&gap>profile.strikeGap+.10)stage='intercept';
 else if(stage==='acquire'&&ballAhead)stage='intercept';
 if((stage==='release'||stage==='roll')&&(projected>1.08||Math.abs(lateral)>.38))stage='intercept';
 const reachable=gap<=profile.strikeGap&&ahead>=.12&&Math.abs(lateral)<=.24&&
  (forward<=.55||forward-runner<=.45);
 if((stage==='acquire'||stage==='intercept')&&reachable)stage='strike';
 let requestedSpeed;
 if(stage==='release'){
  // Never accelerate merely to reach the new style's cruise speed
  // immediately after a genuine touch. A slower moving ball must not
  // be overtaken by the old minimum-cruise floor. Actual separation,
  // current running momentum and the existing reach guard own release.
  requestedSpeed=Math.min(pace,Math.max(0,forward-profile.separationSpeed),
   Math.max(pace*.78,runner));
 }else if(stage==='roll'){
  // Continue the free rolling episode until relative motion calls for
  // interception. A nominal pace alone cannot end the rolling episode.
  requestedSpeed=clamp(forward+.35*(ahead-profile.releaseGap),0,configuration.maxSpeedMps);
 }else if(stage==='intercept'||stage==='strike'){
  // Approach the predicted intercept, not a fixed distance behind the ball.
  const recovery=profile.catchup+Math.max(0,ahead-profile.releaseGap)*1.6;
  requestedSpeed=forward>.55?Math.min(configuration.maxSpeedMps,Math.max(pace*.83,forward+recovery)):
   Math.min(pace,Math.sqrt(2*configuration.brakingMps2*Math.max(.015,gap-.16)));
 }else requestedSpeed=Math.min(pace,Math.sqrt(2*configuration.brakingMps2*Math.max(.015,gap-.16)));
 // A missed native strike must not turn interception into running
 // through the sphere. The existing runner braking capacity determines
 // how much closing speed is safe before the common rear contact margin.
 // This is a relative stopping-distance bound, not a velocity override.
 if(ballAhead&&(stage==='intercept'||stage==='strike')){
  const closingRoom=Math.max(0,ahead-.30);
  const safeForward=Math.max(0,forward)+Math.sqrt(2*configuration.brakingMps2*closingRoom);
  requestedSpeed=Math.min(requestedSpeed,safeForward);
 }
 if(!ballAhead&&ahead<.08)requestedSpeed=Math.min(pace,Math.sqrt(2*configuration.brakingMps2*gap));
 // The canonical free mover uses a stopping-distance law. Supply a
 // virtual target on the ball's intended line, not a velocity override.
 const distance=requestedSpeed**2/(2*configuration.brakingMps2);
 const offset=-ahead+Math.sqrt(Math.max(0,distance**2-lateral**2));
 // Recover a stationary or slowly rolling ball from its rear quarter.
 // The generic centre-to-centre chase can leave a player directly on
 // top of the sphere, where neither shoe has a valid forward strike.
 const slowBall=Math.hypot(velocity.x,velocity.y)<=2.5;
 const rearAligned=ahead>=.34&&Math.abs(lateral)<=.20;
 // Preserve a geometric recovery intent until the runner is back
 // behind the ball; changing pace or crossing the .12m trigger must
 // not alternate rear recovery with an immediate new strike.
 const reorient=slowBall&&gap<=.85&&
  (ahead<.12||prior?.rearRecovery===true&&!rearAligned);
 let target,recoverySide=null;
 if(reorient){
  stage='acquire';
  recoverySide=prior?.rearRecovery===true&&[1,-1].includes(prior.recoverySide)?
   prior.recoverySide:Math.abs(lateral)>.035?-Math.sign(lateral):Math.sign(unit.x)||1;
  const clearance=ahead<.12?.32:0;
  target={x:ball.x-unit.x*.42-unit.y*recoverySide*clearance,y:ball.y-unit.y*.42+unit.x*recoverySide*clearance};
 }else target=ahead<.08?{x:ball.x,y:ball.y}:{x:ball.x+unit.x*offset,y:ball.y+unit.y*offset};
 return Object.freeze({phase,stage,witnessTick:witnessed??prior?.witnessTick??null,
  ...(reorient?{rearRecovery:true,recoverySide}:{}),
  strikeReady:stage==='strike',requestedSpeedMps:requestedSpeed,releaseGapM:profile.releaseGap,
  aheadM:ahead,relativeForwardMps:forward-runner,target:Object.freeze(target)});
}

// A temporary loss of the Carry movement proposal must not abandon an
// unfinished physical withdrawal during an ordinary ground-ball approach.
// A different action (shot, pass, defensive intervention) retains priority.
export function keepOpenCarryWithdrawal({cycle,previousCycleActive,withdrawalPending,activeContact,movementKind,grounded}={}){
 return !!cycle||!!(grounded&&previousCycleActive&&(withdrawalPending||activeContact)&&
  (movementKind==='carry-ball'||movementKind==='approach-ball'));
}

// Foot intent is explicitly separate from the running gait. The support
// boot cannot aim at the ball; one selected boot can approach it only in
// the strike state. Physical Rapier START/END remains authoritative.
export function planOpenCarryShoeTargets({player,ball,stance,profile,radiusM,forwardOffsetM,cycle,foot=null,withdrawing=false,actualFeet=null,pushHeading=null}={}){
 const c=Math.cos(player.facingRad),s=Math.sin(player.facingRad);
 const dx=ball.x-player.x,dy=ball.y-player.y,ahead=dx*c+dy*s,lateral=-dx*s+dy*c;
 const clearance=radiusM+profile.halfWidthM+profile.roundingM+.035;
 const local=f=>({forward:(f.x-player.x)*c+(f.y-player.y)*s,side:-(f.x-player.x)*s+(f.y-player.y)*c});
 const at=(f,forward,side)=>Object.freeze({...f,x:player.x+forward*c-side*s,y:player.y+forward*s+side*c});
 const receiving=cycle.brakeAnticipation===true&&cycle.brakeRequested===true&&cycle.turnBearing&&actualFeet;
 const receiveCenter=receiving?{x:ball.x-cycle.turnBearing.x*(radiusM+profile.halfLengthM+profile.roundingM),y:ball.y-cycle.turnBearing.y*(radiusM+profile.halfLengthM+profile.roundingM)}:null;
 const distanceToReceive=name=>{
  const f=actualFeet[name];
  return Math.hypot(f.x+forwardOffsetM*Math.cos(f.facingRad)-receiveCenter.x,f.y+forwardOffsetM*Math.sin(f.facingRad)-receiveCenter.y);
 };
 // A braking boot must actually be on its way to the incoming side.
 // Choosing by body-local lateral bearing alone can select the trailing
 // boot while the other one is already at the legal receiving quarter.
 let choose=foot??(receiving?(distanceToReceive('left')<distanceToReceive('right')?'left':'right'):
  Math.abs(lateral)>.045?(lateral>0?'left':'right'):
  local(stance.left).forward>local(stance.right).forward?'left':'right');
 const near=ahead>-.10&&ahead<.88&&Math.abs(lateral)<.38;
 const strike=!withdrawing&&cycle.strikeReady&&ahead>=.12&&ahead<=.69&&Math.abs(lateral)<=.26;
 // Prefer the existing boot on the separating side of a crosswise
 // requested push before locking the ordinary striking foot. No change
 // to shoe targets, readiness or the real post-step direction gate.
 if(strike&&foot===null&&!cycle.brakeRequested&&actualFeet&&pushHeading&&
    Math.abs(c*pushHeading.x+s*pushHeading.y)<Math.SQRT1_2){
  const separating=name=>{
   const f=actualFeet[name];
   if(![f?.x,f?.y,f?.facingRad].every(Number.isFinite))return false;
   const x=ball.x-f.x-forwardOffsetM*Math.cos(f.facingRad);
   const y=ball.y-f.y-forwardOffsetM*Math.sin(f.facingRad);
   return x*pushHeading.x+y*pushHeading.y>.1*Math.hypot(x,y);
  };
  const alternate=choose==='left'?'right':'left';
  if(!separating(choose)&&separating(alternate))choose=alternate;
 }
 const target=(name,sign)=>{
  const f=stance[name],p=local(f);
  if(strike&&name===choose){
   const reach=forwardOffsetM+profile.halfLengthM+profile.roundingM+radiusM;
   if(receiving){
    const rx=receiveCenter.x-player.x,ry=receiveCenter.y-player.y;
    return at(f,clamp(rx*c+ry*s-forwardOffsetM,-.09,.16),clamp(-rx*s+ry*c,-.16,.16));
   }
   const forward=clamp(ahead-reach+.015,-.09,.16);
   let side=clamp(lateral,-.16,.16);
   // A purely rear-centred strike can aim through its own shoe when
   // the requested push is crosswise. Use the existing lateral reach
   // for the smallest separating-side adjustment of the selected boot.
   // Preserve the ordinary forward target and all physical START gates.
   if(pushHeading&&!cycle.brakeRequested){
    const along=c*pushHeading.x+s*pushHeading.y;
    const cross=-s*pushHeading.x+c*pushHeading.y;
    if(Math.abs(along)<Math.SQRT1_2){
     const pc=Math.cos(f.facingRad),ps=Math.sin(f.facingRad);
     const x=ahead-forward-forwardOffsetM*(pc*c+ps*s);
     const y=lateral-side-forwardOffsetM*(-pc*s+ps*c);
     const projection=x*along+y*cross;
     // Same separating cone (.1) as the executor, with the existing
     // .035m shoe clearance as a geometric approach margin. Limit
     // lateral adjustment to that clearance, never expand reach.
     if(projection<=.1*Math.hypot(x,y)){
      const correction=Math.min(.035,Math.max(0,(.1*Math.hypot(x,y)-projection+.005)/Math.abs(cross)));
      const candidate=clamp(side-Math.sign(cross)*correction,-.16,.16);
      const nextY=y+side-candidate;
      const length=Math.hypot(x,y),nextLength=Math.hypot(x,nextY);
      // A greater raw projection can still worsen the normalized cone.
      // Keep the ordinary target unless the bounded adjustment improves it.
      if(length>1e-9&&nextLength>1e-9&&
         (x*along+nextY*cross)*length>projection*nextLength)side=candidate;
     }
    }
   }
   return at(f,forward,side);
  }
  if(!near&&!withdrawing)return f;
  const lane=(withdrawing?lateral:clamp(lateral,-.10,.10))+sign*clearance;
  const side=sign>0?Math.max(p.side,lane):Math.min(p.side,lane);
  if(withdrawing&&actualFeet?.[name]){
   // Retreat away from the actual sphere, not blindly backwards along
   // the runner's heading. A shoe ahead of a ball must never retreat
   // through it. Keep the physical shoe orientation during nearby escape.
   const prior=actualFeet[name],pc=Math.cos(prior.facingRad),ps=Math.sin(prior.facingRad);
   const x=prior.x+forwardOffsetM*pc,y=prior.y+forwardOffsetM*ps;
   const dx=x-ball.x,dy=y-ball.y,d=Math.hypot(dx,dy);
   const envelope=radiusM+Math.hypot(profile.halfLengthM,profile.halfWidthM)+profile.roundingM+.035;
   if(d<envelope){
    const ux=d>1e-8?dx/d:-s*sign,uy=d>1e-8?dy/d:c*sign;
    return Object.freeze({...prior,x:prior.x+.08*ux,y:prior.y+.08*uy});
   }
   // Once geometrically clear, recover the ordinary lateral running
   // lane. The swept-step guard also protects this return trajectory.
   return at(f,Math.min(p.forward,-.08),clamp(side,-.42,.42));
  }
  return at(f,Math.min(p.forward,withdrawing?-.08:strike?-.10:.015),clamp(side,-.32,.32));
 };
 return Object.freeze({left:target('left',1),right:target('right',-1),
  selectedFoot:strike?choose:null,stage:withdrawing?'withdrawal':cycle.stage,
  source:'shared-native-carry-cycle',realContactsOnly:true,physicsImposed:false});
}

// Bound a current open-carry shoe's real proxy trajectory in the ball's
// radial frame. The support/withdrawing boot must not deliberately close
// the gap; the selected strike boot may close at a bounded relative pace.
// This limits only proposed shoe translation (not Rapier, ball or events).
export function boundOpenCarryShoeStep({desired,previous,ball,velocity,profile,radiusM,forwardOffsetM,strike=false,brake=false,bodyStep=null}={}){
 const center=f=>({x:f.x+forwardOffsetM*Math.cos(f.facingRad),y:f.y+forwardOffsetM*Math.sin(f.facingRad)});
 const a=center(previous),z=center(desired),dx=ball.x-a.x,dy=ball.y-a.y,d=Math.hypot(dx,dy);
 if(d<1e-8)return desired;
 const ux=dx/d,uy=dy/d;
 let sx=z.x-a.x,sy=z.y-a.y;
 const radial=sx*ux+sy*uy,ballRadial=(velocity.x*ux+velocity.y*uy)/60;
 const envelope=radiusM+Math.hypot(profile.halfLengthM,profile.halfWidthM)+profile.roundingM;
 if(d-envelope>Math.hypot(sx,sy)+Math.hypot(velocity.x,velocity.y)/60+.025)return desired;
 // An incoming Brake is a receiving motion, not a forward kick.
 // Yield with the measured incoming sphere instead of driving the
 // selected boot into it at the ordinary 2m/s closing allowance.
 // Restrict only the near-contact kinematic target; the real solver,
 // contact START and independent braking direction gate still decide.
 const cushioning=brake&&strike&&ballRadial<0&&(Math.hypot(velocity.x,velocity.y)<1||bodyStep!==null);
 // The bounding circle is an early warning, not the actual contact
 // surface. Use the existing rounded shoe's planar clearance to close
 // the remaining free space before yielding near its physical surface.
 // This is a conservative movement estimate, never a contact witness.
 const pc=Math.cos(previous.facingRad),ps=Math.sin(previous.facingRad);
 const forward=dx*pc+dy*ps,side=-dx*ps+dy*pc;
 const clearance=Math.max(0,Math.hypot(Math.max(0,Math.abs(forward)-profile.halfLengthM),
  Math.max(0,Math.abs(side)-profile.halfWidthM))-profile.roundingM-radiusM);
 const relativeBudget=Math.max(-ballRadial*.40,Math.min(.9/60,Math.max(0,clearance-.003)));
 const cap=cushioning?ballRadial+relativeBudget:Math.max(0,ballRadial+(strike?2/60:0));
 const tangent=-sx*uy+sy*ux;
 const tangentCap=cushioning?(clearance>.015?.35:.15)/60:Infinity;
 if(radial<=cap&&Math.abs(tangent)<=tangentCap)return desired;
 // Project to a tangent/outgoing trajectory; unlike scaling a closing
 // vector to zero, this still allows a genuine lateral release step.
 const safeRadial=Math.min(radial,cap);
 const safeTangent=clamp(tangent,-tangentCap,tangentCap);
 sx=safeRadial*ux-safeTangent*uy;sy=safeRadial*uy+safeTangent*ux;
 const c=Math.cos(desired.facingRad),s=Math.sin(desired.facingRad);
 const lateral=Math.abs(-sx*s+sy*c),length=Math.hypot(sx,sy);
 // The ball-clearance projection must not reintroduce a world-space
 // lateral cap that strands both shoes behind a translating body.
 const bodyLateral=brake&&bodyStep!==null?Math.abs(-bodyStep.x*s+bodyStep.y*c):0;
 const q=Math.min(1,(7/60-1e-6)/Math.max(length,1e-9),(1.6/60+bodyLateral)/Math.max(lateral,1e-9));
 return Object.freeze({...desired,x:a.x+q*sx-forwardOffsetM*c,y:a.y+q*sy-forwardOffsetM*s});
}
