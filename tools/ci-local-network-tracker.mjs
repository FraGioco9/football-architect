// Measure only the local origin, rather than Playwright's global networkidle.
export function createLocalNetworkTracker(origin, now=()=>performance.now()){
 const pending=new Map(), failures=[];
 let lastActivity=now(), documentReady=false;
 const local=request=>new URL(request.url()).origin===origin;
 return {
  start(request){
   if(!local(request))return;
   pending.set(request,{url:request.url(),type:request.resourceType()});
   lastActivity=now();
  },
  finish(request,failed=false){
   if(!pending.has(request))return;
   const details=pending.get(request);
   pending.delete(request);
   if(failed)failures.push({...details,error:request.failure()?.errorText||'unknown transport failure'});
   lastActivity=now();
  },
  ready(){documentReady=true;lastActivity=now()},
  settled(quietMs=500){return documentReady&&pending.size===0&&now()-lastActivity>=quietMs},
  snapshot(){return {pending:[...pending.values()],transportFailures:[...failures]}}
 };
}
