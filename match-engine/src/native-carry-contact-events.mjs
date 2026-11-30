// Shared read-only carry episode evidence. No ball writes or action authority.
const empty=Object.freeze([]);
const phases=new Set(['control','moderate','sprint']);
export function observedCarryPhase(frame,id){
 const d=frame.smallSidedMovementDecisions?.find(d=>d.id===id&&d.tick===frame.physicsTick&&d.kind==='carry-ball'&&d.originalCanonicalMover===true&&d.readOnly===true);
 return phases.has(d?.carryPhase)?d.carryPhase:null;
}
export function carryPhaseLabel(phase){return phases.has(phase)?'Carry · '+phase[0].toUpperCase()+phase.slice(1):'Carry';}
function carryIntent(frame,id){
 return frame.smallSidedMovementDecisions?.some(d=>d.id===id&&d.tick===frame.physicsTick&&d.kind==='carry-ball'&&d.originalCanonicalMover===true&&d.readOnly===true);
}
function competing(frame,id){
 const body=frame.smallSidedNativeBodyGuard,solver=frame.nativeActionContactSolver;
 return !!(frame.blocked||Object.entries(frame.nativePairedFootEvidence??{}).some(([other,p])=>other!==id&&(p.started?.length||p.active?.length))||
 body?.lowerLegBallStarts?.length||body?.lowerLegBallContacts?.length||body?.headBallContacts?.length||body?.aerialControlContacts?.length||
 frame.action?.tick===frame.physicsTick&&frame.action.actualPhysicsImpulseApplied===true||
 solver?.pairs?.some(p=>p.id!==id&&(p.collisionActive||p.manifolds?.some(m=>m.solverContacts>0))));
}
function exclusiveStart(pair){
 return pair?.exclusivePhysicalStart===true&&pair.started?.length===1&&pair.active?.length===1&&pair.started[0]===pair.active[0];
}
function impulseEvidence(frame,id,foot,contactStartTick,carryPhase){
 const source=frame.nativeActionContactSolver?.pairs?.find(p=>p.id===id);
 if(frame.nativeActionContactSolver?.tick!==frame.physicsTick||!source?.manifolds?.some(m=>m.solverContacts>0))return null;
 const eventEstimate=source.rapierForceReported===true&&Number.isFinite(source.derivedNetImpulseMagnitudeNs)&&source.derivedNetImpulseMagnitudeNs>0?source.derivedNetImpulseMagnitudeNs:null;
 const normalSum=source.manifolds.reduce((sum,m)=>sum+(m.solverContacts>0&&Number.isFinite(m.normalImpulseSumNs)&&m.normalImpulseSumNs>0?m.normalImpulseSumNs:0),0);
 if(eventEstimate===null&&normalSum<=0)return null;
 return Object.freeze({id,kind:'carry',label:carryPhaseLabel(carryPhase),carryPhase,source:'native-solver-contact',foot,contactStartTick,tick:frame.physicsTick,solverImpulseEstimateNs:eventEstimate,manifoldNormalImpulseSumNs:normalSum>0?normalSum:null,solverImpulseEvidence:eventEstimate!==null?'pair-force-event':'native-manifold-normal-impulse',additionalImpulseApplied:false});
}
export function observeSolverCarryTouch(frame,id){
 const tick=frame.physicsTick,pair=frame.nativePairedFootEvidence?.[id];
 if(!Number.isSafeInteger(tick)||tick<=0||!exclusiveStart(pair)||!carryIntent(frame,id)||competing(frame,id))return null;
 return impulseEvidence(frame,id,pair.started[0],tick,observedCarryPhase(frame,id));
}
// START opens a candidate; later solver force can confirm that same
// uninterrupted exclusive contact. Never count a second kick for ACTIVE.
export function createNativeCarryContactObserver(){
 const pending=new Map();let lastTick=0,events=empty;
 function observe(frame){
  const tick=frame.physicsTick;
  if(!Number.isSafeInteger(tick)||tick!==lastTick+1)throw new TypeError('Consecutive native carry contact ticks required');
  lastTick=tick;
  const next=[];
  for(const [id,pair] of Object.entries(frame.nativePairedFootEvidence??{})){
   let candidate=pending.get(id);
   if(candidate&&(!carryIntent(frame,id)||competing(frame,id)||pair.active?.length!==1||pair.active[0]!==candidate.foot||pair.started?.length||pair.ended?.includes(candidate.foot))){
    pending.delete(id);candidate=null;
   }
   if(exclusiveStart(pair)&&carryIntent(frame,id)&&!competing(frame,id)){
    candidate={foot:pair.started[0],start:tick,carryPhase:observedCarryPhase(frame,id)};pending.set(id,candidate);
   }
   if(!candidate)continue;
   const event=impulseEvidence(frame,id,candidate.foot,candidate.start,candidate.carryPhase);
   if(event){next.push(event);pending.delete(id);}
  }
  for(const id of pending.keys())if(!frame.nativePairedFootEvidence?.[id])pending.delete(id);
  events=Object.freeze(next);return events;
 }
 return Object.freeze({observe,snapshot:()=>events,clear:()=>{pending.clear();events=empty;}});
}

// Read the preceding authentic, applied Carry action as movement evidence.
// This grants no contact, impulse, possession or action authority.
export function nativeCarryActionWitnessTick(action,id,tick){
 const proposal=action?.decisionContext?.nativeCarryTouch;
 return Number.isSafeInteger(tick)&&tick>0&&typeof id==='string'&&
  action?.tick===tick&&action.playerId===id&&action.action==='carry'&&
  action.appliedByRapier===true&&action.actualPhysicsImpulseApplied===true&&
  action.nativeShoeContactVerified===true&&proposal?.actorId===id&&
  proposal.tick===tick&&phases.has(proposal.phaseProposal?.phase)?tick:null;
}
