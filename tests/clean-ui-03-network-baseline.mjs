// Read-only browser resource timing inventory. Does not change delivery or script order.
import {chromium} from "playwright";
import {mkdirSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
import {createLocalNetworkTracker} from "../tools/ci-local-network-tracker.mjs";
const origin="http://app.localhost:2000";
const routes=["/dashboard","/calendar","/settings","/admin","/competitions","/clubs","/competitions/it-1/standings","/guide"];
const browser=await chromium.launch({headless:true});
const results=[];
let incompleteRoute=null;
try{
 for(const route of routes){
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
  try{
   const page=await context.newPage();
   const responses=[];
   const tracker=createLocalNetworkTracker(origin);
   page.on("request",r=>tracker.start(r));
   page.on("requestfinished",r=>tracker.finish(r));
   page.on("requestfailed",r=>tracker.finish(r,true));
   page.on("response",r=>{if(new URL(r.url()).origin===origin){
    const headers=r.headers();
    tracker.response(r.request(),r.status(),headers);
    responses.push({url:r.url(),status:r.status(),type:r.request().resourceType(),method:r.request().method(),workerUnavailable:headers["x-fc-dev-worker-unavailable"]==="1"&&headers["content-length"]==="0"});
   }});
   const deadline=performance.now()+30000;
   try{
    const response=await page.goto(origin+route,{waitUntil:"domcontentloaded",timeout:30000});
    assert.equal(response?.status(),200,route);
    tracker.ready();
    // Require all observed local requests to finish and a 500ms quiet window.
    // Do not wait on unrelated origins or silently accept a stuck local request.
    while(!tracker.settled()){
     assert.ok(performance.now()<deadline,route+" local network did not settle: "+JSON.stringify(tracker.snapshot()));
     await sleep(Math.min(50,Math.max(1,deadline-performance.now())));
    }
    assert.ok(performance.now()<=deadline,route+" local network settled after the deadline");
    assert.deepEqual(tracker.snapshot().transportFailures,[],route+" local transport failures");
   const timings=await page.evaluate(()=>performance.getEntriesByType("resource").map(e=>({name:e.name,initiatorType:e.initiatorType,transferSize:e.transferSize,encodedBodySize:e.encodedBodySize,decodedBodySize:e.decodedBodySize,duration:e.duration})));
   const resources=timings.filter(x=>x.name.startsWith(origin+"/"));
   const unknownTransfer=resources.filter(x=>x.transferSize===0&&x.decodedBodySize>0).length;
   results.push({route,requests:responses.length,failed:responses.filter(x=>x.status>=400),timedResources:resources.length,transferBytes:resources.reduce((n,x)=>n+x.transferSize,0),decodedBytes:resources.reduce((n,x)=>n+x.decodedBodySize,0),unknownTransfer,resources,emptyUnavailable:tracker.snapshot().emptyUnavailable,cancelledEmpty:tracker.snapshot().cancelledEmpty});
   }catch(error){
    incompleteRoute={route,error:String(error),...tracker.snapshot(),responses};
    console.error("Network baseline incomplete:",JSON.stringify(incompleteRoute));
    throw error;
   }
  }finally{await context.close()}
 }
}finally{
 try{await browser.close()}finally{
  mkdirSync("int24-browser-artifacts",{recursive:true});
  writeFileSync("int24-browser-artifacts/clean-ui-03-network-baseline.json",JSON.stringify({measurement:"Chromium loopback DEV, cold context per route; DOM ready + 500ms same-origin request quiet window; transferSize may be 0 due to browser timing restrictions/cache",results,incompleteRoute},null,2));
 }
}
// The standalone loopback preview has no Worker attached. Only explicitly
// marked zero-body 404s for the known GET probes are expected; all other HTTP
// and transport errors remain strict. World and permissions are bounded to one
// probe per cold document, with Admin session allowed only on /admin.
for(const x of results){
 const unavailable=(r,path)=>r.url===origin+path&&r.status===404&&r.type==="fetch"&&r.method==="GET"&&r.workerUnavailable;
 const unavailableWorld=x.failed.filter(r=>unavailable(r,"/api/world"));
 const unavailablePermissions=x.failed.filter(r=>unavailable(r,"/api/account/permissions"));
 const unavailableAdminSession=x.failed.filter(r=>x.route==="/admin"&&unavailable(r,"/api/admin/session"));
 assert.ok(unavailableWorld.length<=1,"unexpected repeated world probe "+x.route);
 assert.ok(unavailablePermissions.length<=1,"unexpected repeated permission probe "+x.route);
 assert.ok(unavailableAdminSession.length<=1,"unexpected repeated Admin session probe "+x.route);
 const unavailableAuth=[...unavailableWorld,...unavailablePermissions,...unavailableAdminSession];
 const unexpected=x.failed.filter(r=>!unavailableAuth.includes(r));
 assert.deepEqual(unexpected,[],x.route);
 assert.ok(x.requests>=1,x.route);
 console.log(`${x.route}: ${x.requests} responses, ${x.transferBytes} transfer bytes, ${x.decodedBytes} decoded bytes, unknown transfer: ${x.unknownTransfer}, unavailable Worker endpoints: ${unavailableAuth.length}`);
}
