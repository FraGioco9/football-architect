// #532: deterministic browser-only progress, keyboard and DOM/network cost audit.
// This uses a synthetic intercepted API and never touches D1 or user data.
import assert from 'node:assert/strict';

export async function verifyPlayersScrollBrowser(browser){
 const total=1000,pageSize=50,requests=[],bytes=[];
 const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 try{
  // Ensure auto-loading is unavailable, so the native keyboard fallback is
  // exercised deterministically rather than racing IntersectionObserver.
  await context.addInitScript(()=>{
   window.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};
  });
  await context.route('**/api/players?*',route=>{
   const url=new URL(route.request().url());
   const offset=Number(url.searchParams.get('offset'));
   assert.ok(Number.isSafeInteger(offset)&&offset>=0&&offset<total&&offset%pageSize===0);
   const sort=url.searchParams.get('sort'),order=url.searchParams.get('order');
   const age=id=>16+id%24;
   const ids=Array.from({length:total},(_,i)=>total-i);
   if(sort==='name'||sort==='age'){
    const value=id=>sort==='name'?id:age(id);
    ids.sort((a,b)=>(order==='asc'?1:-1)*(value(a)-value(b))||a-b);
   }
   const players=ids.slice(offset,offset+pageSize).map(id=>({
    id,display_name:'Player '+String(id).padStart(4,'0'),nationality:'ITA',primary_position:'CM',
    secondary_positions:[],age:age(id),height_cm:180,preferred_foot:'right',
    attributes:{passing:1+id%99,vision:1+id%70},clubKey:null,clubName:null
   }));
   const payload=JSON.stringify({arcDenomination:'arc-denomination-v2',players,count:total,page:offset/pageSize+1,
    pageSize,totalPages:Math.ceil(total/pageSize)});
   requests.push(offset);bytes.push(Buffer.byteLength(payload));
   return route.fulfill({status:200,contentType:'application/json',body:payload});
  });
  const page=await context.newPage();
  const start=Date.now();
  const response=await page.goto('http://app.localhost:2000/players?view=overview',
   {waitUntil:'domcontentloaded',timeout:30000});
  assert.equal(response?.status(),200,'Players public route');
  await page.waitForFunction(()=>document.querySelectorAll('.app-players-table tbody tr').length===50&&
   !document.querySelector('.app-players-loading-row'),null,{timeout:15000});
  const firstDataMs=Date.now()-start;
  const status=page.locator('[data-players-append-status]');
  await status.waitFor({state:'attached'});
  assert.equal(await status.getAttribute('role'),'status');
  assert.equal(await status.getAttribute('aria-live'),'polite');
  assert.equal(await status.getAttribute('aria-atomic'),'true');
  const button=page.locator('[data-players-load-more]');
  await button.waitFor({state:'attached'});
  const rows=()=>page.locator('.app-players-table tbody tr').count();
  assert.equal(await rows(),50);

  // One genuine keyboard activation; disabling the button hands focus to the
  // existing focusable scroll region rather than removing keyboard focus.
  await button.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelectorAll('.app-players-table tbody tr').length===100);
  assert.equal(await page.evaluate(()=>
   document.activeElement===document.querySelector('.app-players-table-scroll')),true,
   'keyboard focus persists when Load more becomes disabled');
  assert.match(await status.textContent(),/New players: 50.*Shown: 100 of 1,000/);
  await page.waitForFunction(()=>!document.querySelector('[data-players-load-more]')?.disabled);

  const snapshots=[],durations=[];
  async function snapshot(count){
   const data=await page.evaluate(()=>({
    rows:document.querySelectorAll('.app-players-table tbody tr').length,
    domNodes:document.querySelectorAll('*').length,
    heapBytes:Number.isFinite(performance.memory?.usedJSHeapSize)
     ?performance.memory.usedJSHeapSize:null
   }));
   assert.equal(data.rows,count);
   snapshots.push(data);
  }
  await snapshot(100);
  for(let loaded=150;loaded<=total;loaded+=50){
   const before=Date.now();
   // Keep the UX unchanged: invoke the native fallback programmatically
   // after the initial real keyboard activation, without scrolling the page
   // into an auto-append trigger.
   await button.evaluate(node=>node.click());
   await page.waitForFunction(n=>document.querySelectorAll('.app-players-table tbody tr').length===n,
    loaded,{timeout:15000});
   durations.push(Date.now()-before);
   if(loaded<total)await page.waitForFunction(()=>!document.querySelector('[data-players-load-more]')?.disabled);
   if(loaded===250||loaded===total)await snapshot(loaded);
  }
  assert.equal(await rows(),total,'current implementation retains all appended DOM rows');
  assert.equal(await page.locator('[data-players-progress]').evaluate(n=>n.hidden),true,
   'no visible fallback after EOF');
  assert.equal(await status.count(),1,'live region persists when pager hides');
  assert.match(await status.textContent(),/All players loaded/);
  assert.deepEqual(requests,Array.from({length:total/pageSize},(_,i)=>i*pageSize),
   'one synthetic request per offset');
  const ordered=[...durations].sort((a,b)=>a-b);
  const p95=ordered[Math.ceil(ordered.length*0.95)-1];
  const diagnostics={mode:'synthetic intercepted API, Chromium; NOT hosted D1',
   rows:total,firstDataMs,requests:requests.length,
   responseBytes:bytes.reduce((sum,n)=>sum+n,0),
   appendMedianMs:ordered[Math.floor(ordered.length/2)],appendP95Ms:p95,snapshots};
  console.log('#532 browser-only Players diagnostic: '+JSON.stringify(diagnostics));
  // #904: exercise real event handlers, not merely URL mutation. Assert the
  // selected tab, actual table data, headers and effective sort together.
  const snapshotView=async(view,key,direction,firstId,expectedCell)=>{
   await page.waitForFunction(({view,key,direction,firstId,expectedCell})=>{
    const table=document.querySelector('.app-players-table');
    const active=document.querySelector('[data-players-view][aria-selected=true]');
    const first=table?.tBodies[0]?.rows[0];
    const header=table?.querySelector('[data-players-sort="'+key+'"]');
    return active?.dataset.playersView===view&&document.documentElement.dataset.playersView===view&&
     table?.dataset.playersTableMode===view&&header?.closest('th')?.getAttribute('aria-sort')===direction&&
     first?.querySelector('a.app-player-name-link')?.getAttribute('href')==='/players/'+firstId&&
     first?.cells[3]?.textContent===String(expectedCell);
   },{view,key,direction,firstId,expectedCell},{timeout:15000});
  };
  const sortBy=key=>page.locator('[data-players-sort="'+key+'"]').click();
  const selectView=view=>page.locator('[data-players-view="'+view+'"]').click();
  await sortBy('name');
  await snapshotView('overview','name','descending',1000,32);
  await sortBy('name');
  await snapshotView('overview','name','ascending',1,17);
  const beforeShared=requests.length;
  await selectView('attributes');
  await snapshotView('attributes','name','ascending',1,2);
  assert.equal(requests.length,beforeShared,'shared sort does not refetch the same public rows');
  await selectView('overview');
  await snapshotView('overview','name','ascending',1,17);
  await sortBy('age');
  await snapshotView('overview','age','descending',23,39);
  const beforeHidden=requests.length;
  await page.setViewportSize({width:390,height:844});
  await selectView('attributes');
  await snapshotView('attributes','name','none',23,24);
  assert.equal(new URL(page.url()).searchParams.get('sort'),'age');
  assert.equal(new URL(page.url()).searchParams.get('order'),'desc');
  assert.equal(await page.locator('[data-players-sort="age"]').count(),0);
  await page.locator('button[data-players-group="mental"]').click();
  await snapshotView('attributes','name','none',23,24);
  assert.equal(await page.locator('button[data-players-group="mental"]').getAttribute('aria-selected'),'true');
  await selectView('overview');
  await snapshotView('overview','age','descending',23,39);
  assert.equal(requests.length,beforeHidden,'hidden sort does not refetch or reorder rows');
  await page.goBack();
  await snapshotView('attributes','name','none',23,24);
  await page.goForward();
  await snapshotView('overview','age','descending',23,39);
  return 1;
 }finally{await context.close()}
}
