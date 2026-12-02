// #893 shared causal sole Brake proposal, validated first in the real
// Rapier contact fixture. Not yet dispatched by the ordinary carry cycle.
// Inputs are measured in a caller-supplied forward frame, in metres,
// seconds and m/s. Commands never grant contact or action authority.
// The numerical margins are research candidates, not anatomical bounds.
const LEAD_BAND_M=.09;
const PRE_CONTACT_RESERVE_M=.26;
const CONTACT_RESERVE_M=.10;
const BODY_STOP_MARGIN_M=.42;
const BODY_SHOE_OFFSET_M=.30;
const BALL_STOP_PROJECTION_MPS2=9;
const stages=new Set(['lift','lower','brake','raise-release','retract','return-ground','done']);
function finite(...values){return values.every(Number.isFinite);}
export function proposeNativeSoleBrakeShoe({stage,shoeForwardM,shoeZ,shoeSpeedMps,
 ballForwardM,ballSpeedMps,bodyForwardM,bodySpeedMps,active,vertical,restTicks,
 tangentHeightM,groundHeightM,withdrawalClearanceM,brakingMps2,dt}){
 if(!stages.has(stage)||!finite(shoeForwardM,shoeZ,shoeSpeedMps,ballForwardM,ballSpeedMps,
  bodyForwardM,bodySpeedMps,tangentHeightM,groundHeightM,withdrawalClearanceM,brakingMps2,dt)||
  ballSpeedMps<0||bodySpeedMps<0||brakingMps2<=0||dt<=0||withdrawalClearanceM<=0||
  typeof active!=='boolean'||typeof vertical!=='boolean'||!Number.isSafeInteger(restTicks)||restTicks<0)
  throw new TypeError('Finite causal sole Brake sample required');
 const transitions=[];
 const setStage=next=>{if(stage!==next){transitions.push(next);stage=next;}};
 const lead=shoeForwardM-ballForwardM,leadError=.06-lead;
 const raise=tangentHeightM+.065,sole=tangentHeightM-.005;
 const relative=shoeSpeedMps-ballSpeedMps;
 if(stage==='lift'&&shoeZ>=raise-1e-8&&Math.abs(leadError)<=.025&&Math.abs(relative)<=.20)setStage('lower');
 if(stage==='lower'&&active)setStage(vertical?'brake':'raise-release');
 if(stage==='brake'&&(!active||restTicks>=3&&Math.abs(shoeSpeedMps)<=.02&&bodySpeedMps<=.12))setStage('raise-release');
 if(stage==='raise-release'&&!active&&shoeZ>=raise-1e-8&&bodySpeedMps<=.12)setStage('retract');
 const retreatX=bodyForwardM-.03;
 if(stage==='retract'&&Math.abs(shoeForwardM-retreatX)<=.002&&ballForwardM-shoeForwardM>=withdrawalClearanceM)setStage('return-ground');
 if(stage==='return-ground'&&shoeZ<=groundHeightM+1e-8)setStage('done');
 let plannedEndpoint=null,targetZ,verticalLimit;
 if(stage==='lift'||stage==='lower'){
  const approach=stage==='lift'?Math.sign(leadError)*Math.min(2.2,Math.sqrt(22*Math.abs(leadError))):
   Math.max(-.25,Math.min(.25,4*leadError));
  const requested=ballSpeedMps+approach;
  shoeSpeedMps+=Math.max(-11*dt,Math.min(11*dt,requested-shoeSpeedMps));
  const alignEta=Math.max(0,Math.abs(leadError)/1.1+Math.abs(relative)/22);
  const liftEta=Math.max(0,raise-shoeZ)/1.5;
  const lowerEta=stage==='lift'?(raise-sole)/.8:Math.max(0,shoeZ-sole)/.8;
  plannedEndpoint=ballForwardM+ballSpeedMps*(Math.max(alignEta,liftEta)+lowerEta)+.06+
   ballSpeedMps**2/(2*brakingMps2)-PRE_CONTACT_RESERVE_M;
  targetZ=stage==='lift'?raise:sole;verticalLimit=stage==='lift'?1.5:.8;
 }else if(stage==='brake'){
  const nominal=Math.max(0,shoeSpeedMps-brakingMps2*dt);
  const predictedLead=lead+(nominal-ballSpeedMps)*dt;
  const desiredLead=Math.max(-LEAD_BAND_M,Math.min(LEAD_BAND_M,predictedLead));
  const requested=nominal+(desiredLead-predictedLead)/dt;
  shoeSpeedMps=Math.max(0,shoeSpeedMps+Math.max(-11*dt,Math.min(11*dt,requested-shoeSpeedMps)));
  plannedEndpoint=shoeForwardM+shoeSpeedMps*dt+shoeSpeedMps**2/(2*brakingMps2)-CONTACT_RESERVE_M;
  targetZ=sole;verticalLimit=.8;
 }else if(stage==='retract'){
  shoeSpeedMps=Math.max(-1.2,Math.min(1.2,(retreatX-shoeForwardM)/dt));
  targetZ=raise;verticalLimit=.8;
 }else{
  shoeSpeedMps=0;targetZ=stage==='return-ground'||stage==='done'?groundHeightM:raise;verticalLimit=.8;
 }
 return Object.freeze({stage,transitions:Object.freeze(transitions),shoeSpeedMps,plannedEndpoint,targetZ,verticalLimit});
}
// Use the bounded shoe centre, not an unattainable target. The original
// canonical mover must integrate the returned distance; this function
// neither moves the body nor sets the ball or shoe pose.
export function proposeNativeSoleBrakeBody({stage,shoeForwardM,shoeSpeedMps,bodyForwardM,
 bodyForwardSpeedMps,ballForwardM,ballSpeedMps,plannedEndpoint,brakingMps2,maxSpeedMps}){
 if(!stages.has(stage)||!finite(shoeForwardM,shoeSpeedMps,bodyForwardM,bodyForwardSpeedMps,
  ballForwardM,ballSpeedMps,brakingMps2,maxSpeedMps)||ballSpeedMps<0||brakingMps2<=0||maxSpeedMps<0||
  plannedEndpoint!==null&&!Number.isFinite(plannedEndpoint))throw new TypeError('Finite sole Brake body sample required');
 const delta=shoeForwardM-bodyForwardM-BODY_SHOE_OFFSET_M;
 const stopSpeedLimit=plannedEndpoint===null?0:Math.sqrt(2*brakingMps2*Math.max(0,plannedEndpoint-BODY_STOP_MARGIN_M-bodyForwardM));
 let bodyPolicyLimit=Infinity;
 if(stage==='brake'){
  bodyPolicyLimit=Math.max(0,bodyForwardSpeedMps);
  const remaining=Math.max(0,ballForwardM-bodyForwardM-.30+ballSpeedMps*ballSpeedMps/(2*BALL_STOP_PROJECTION_MPS2));
  bodyPolicyLimit=Math.min(bodyPolicyLimit,Math.sqrt(2*brakingMps2*remaining));
 }
 const requestedSpeedMps=Math.max(0,Math.min(maxSpeedMps,shoeSpeedMps+4*delta,stopSpeedLimit,bodyPolicyLimit));
 return Object.freeze({requestedSpeedMps,distanceM:requestedSpeedMps**2/(2*brakingMps2)});
}
