// U-06f: read-only audit of native paired shoe contact. No physics changes.
export function createCarryContactEpisodeAudit(side){
 const dir=side==='home'?1:-1,id=side+'-10',open=new Map(),feet=[],actorEpisodes=[];
 let actor=null,lastTick=0,bothFeetTicks=0,forceOutsideActiveTicks=0;
 const make=(foot,tick,x,phase)=>({foot,startTick:tick,endTick:tick,ticks:0,phase,phases:[],startBallX:x,lastBallX:x,forceTicks:0,solverTicks:0,postStartForceTicks:0,postStartSolverTicks:0,postStartForceEstimateNs:0,positivePostStartWorldDeltaTicks:0,postStartWorldForwardDeltaMps:0,appliedCarryTicks:0,maxForceRunTicks:0,forceRunTicks:0});
 const finish=(e,censored=false)=>({...e,durationMs:1000*e.ticks/60,forwardTravelM:dir*(e.lastBallX-e.startBallX),censored});
 const add=(e,tick,x,phase,force,mag,solver,dv,applied)=>{
  e.endTick=tick;e.lastBallX=x;e.ticks++;
  if(!e.phases.includes(phase))e.phases.push(phase);
  e.forceTicks+=Number(force);e.solverTicks+=Number(solver);e.appliedCarryTicks+=Number(applied);
  e.forceRunTicks=force?e.forceRunTicks+1:0;e.maxForceRunTicks=Math.max(e.maxForceRunTicks,e.forceRunTicks);
  if(tick>e.startTick){e.postStartForceTicks+=Number(force);e.postStartSolverTicks+=Number(solver);e.postStartForceEstimateNs+=mag/60;e.postStartWorldForwardDeltaMps+=dv;e.positivePostStartWorldDeltaTicks+=Number(dv>.02);}
 };
 function observe(f){
  const tick=f.physicsTick,pair=f.nativePairedFootEvidence?.[id],d=f.soloNativeFeet?.dynamics??f.contactEvidence?.foot?.nativeSoloFeet?.dynamics;
  if(tick!==lastTick+1||!pair||d?.tick!==tick||!d.feet?.left||!d.feet?.right)throw Error('U-06f requires consecutive real per-shoe Rapier dynamics');
  lastTick=tick;
  const x=f.ball.position.x,phase=f.soloCarryPhase?.phase??null,dv=dir*d.worldStepBallVelocityDeltaMps.x;
  const applied=f.action?.tick===tick&&f.action.playerId===id&&f.action.action==='carry'&&f.action.actualPhysicsImpulseApplied===true;
  const active=pair.active;if(active.length===2)bothFeetTicks++;
  let total=0,anyForce=false,anySolver=false;
  for(const foot of ['left','right']){
   const read=d.feet[foot],mag=read.totalReportedForceMagnitudeN;
   if(!Number.isFinite(mag)||mag<0)throw Error('Invalid native force magnitude');
   const force=read.nativeForceEventCount>0&&mag>1e-6,solver=read.solverContacts>0;
   if(!active.includes(foot)){
    if(open.has(foot)){feet.push(finish(open.get(foot)));open.delete(foot);}
    if(force||solver)forceOutsideActiveTicks++;
    continue;
   }
   total+=mag;anyForce||=force;anySolver||=solver;
   if(pair.started.includes(foot)&&open.has(foot)){feet.push(finish(open.get(foot)));open.delete(foot);}
   if(!open.has(foot))open.set(foot,make(foot,tick,x,phase));
   add(open.get(foot),tick,x,phase,force,mag,solver,dv,applied&&pair.started.includes(foot));
  }
  if(active.length){if(!actor)actor=make('either',tick,x,phase);add(actor,tick,x,phase,anyForce,total,anySolver,dv,applied);}
  else if(actor){actorEpisodes.push(finish(actor));actor=null;}
 }
 function report(){
  const shoes=[...feet,...[...open.values()].map(x=>finish(x,true))],all=[...actorEpisodes,...(actor?[finish(actor,true)]:[])];
  const max=(xs,k)=>Math.max(0,...xs.map(x=>x[k])),sum=(xs,k)=>xs.reduce((a,x)=>a+x[k],0);
  return {ticks:lastTick,shoeEpisodes:shoes.length,actorEpisodes:all.length,bothFeetTicks,forceOutsideActiveTicks,maxShoeContactTicks:max(shoes,'ticks'),maxActorContactTicks:max(all,'ticks'),maxConsecutiveForceTicks:max(all,'maxForceRunTicks'),postStartForceTicks:sum(all,'postStartForceTicks'),postStartSolverTicks:sum(all,'postStartSolverTicks'),postStartForceEstimateNs:sum(all,'postStartForceEstimateNs'),positivePostStartWorldDeltaTicks:sum(all,'positivePostStartWorldDeltaTicks'),
  // Review flags, not physiological limits. Force magnitude times dt is
  // an estimate, not directional impulse; world delta includes turf.
  reviewEpisodes:all.filter(x=>x.ticks>=6||x.postStartForceTicks>=3),episodes:all,perShoe:shoes};
 }
 return {observe,report};
}
