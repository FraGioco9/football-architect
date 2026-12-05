// Measure only the local origin, rather than Playwright's global networkidle.
export function createLocalNetworkTracker(origin, now=()=>performance.now()){
 const pending=new Map(), emptyResponses=new Map(), failures=[], emptyUnavailable=[], cancelledEmpty=[];
 let lastActivity=now(), documentReady=false;
 const local=request=>new URL(request.url()).origin===origin;
 return {
  start(request){
   if(!local(request))return;
   pending.set(request,{url:request.url(),type:request.resourceType()});
   lastActivity=now();
  },
  response(request,status,headers){
   const details=pending.get(request);
   if(!details||details.type!=='fetch'||request.method()!=='GET'||status!==404||
      headers['content-length']!=='0'||headers['x-fc-dev-worker-unavailable']!=='1'||
      !['/api/world','/api/account/permissions','/api/admin/session'].some(path=>details.url===origin+path))return;
   // A zero-byte HTTP response is complete at its headers. Chromium may not
   // emit requestfinished when the application intentionally ignores/cancels it.
   pending.delete(request);emptyResponses.set(request,details);emptyUnavailable.push(details);lastActivity=now();
  },
  finish(request,failed=false){
   if(emptyResponses.has(request)){
    const details=emptyResponses.get(request);emptyResponses.delete(request);
    if(failed){
     const error=request.failure()?.errorText||'unknown transport failure';
     if(error==='net::ERR_ABORTED')cancelledEmpty.push({...details,error});
     else failures.push({...details,error});
    }
    lastActivity=now();return;
   }
   if(!pending.has(request))return;
   const details=pending.get(request);
   pending.delete(request);
   if(failed)failures.push({...details,error:request.failure()?.errorText||'unknown transport failure'});
   lastActivity=now();
  },
  ready(){documentReady=true;lastActivity=now()},
  settled(quietMs=500){return documentReady&&pending.size===0&&now()-lastActivity>=quietMs},
  snapshot(){return {pending:[...pending.values()],transportFailures:[...failures],emptyUnavailable:[...emptyUnavailable],cancelledEmpty:[...cancelledEmpty]}}
 };
}
