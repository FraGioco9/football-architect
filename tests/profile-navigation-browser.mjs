import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createPreviewServer} from '../tools/dev-standings-preview.mjs';
const playwright=await import(process.env.FA_ACCOUNT_PLAYWRIGHT||'playwright');
const browser=await playwright[process.env.FA_AUTH_BROWSER||'chromium'].launch({headless:true,...(process.env.FA_ACCOUNT_CHROME&&process.env.FA_AUTH_BROWSER!=='webkit'?{executablePath:process.env.FA_ACCOUNT_CHROME,args:['--no-sandbox']}: {})});
const preview=createPreviewServer({subdomains:true,devPreview:false});
let checks=0;
try{
 preview.listen(2000,'127.0.0.1');await once(preview,'listening');
 const labels={en:'Profile',de:'Profil',es:'Perfil',fr:'Profil',it:'Profilo'};
 for(const language of Object.keys(labels))for(const width of [320,390,1440])for(const authenticated of [false,true]){
  const context=await browser.newContext({viewport:{width,height:900}});
  try{
   await context.addInitScript(lang=>localStorage.setItem('football-architect:language',lang),language);
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   let sessions=0, sessionLists=0;
   const portraitRequests=[];
   await page.route('**/assets/players/portraits/*.webp',async route=>{
    portraitRequests.push(new URL(route.request().url()).pathname);
    await route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN2sAAAAASUVORK5CYII=','base64')});
   });
   const delayProfile=authenticated&&language==='en'&&width===1440;
   let releaseProfile;
   const profileGate=new Promise(resolve=>{releaseProfile=resolve;});
   await page.route('**/api/player/session',async r=>{
    sessions++;
    if(delayProfile&&sessions===2)await profileGate;
    await r.fulfill({status:authenticated?200:401,contentType:'application/json',body:authenticated?JSON.stringify({authenticated:true,actor:{id:'synthetic-player',email:'synthetic@example.invalid'},csrfToken:'a'.repeat(64),permissions:[],profile:width===1440?{username:null,nationality:null,city:null}:{username:'synthetic_player',nationality:'IT',city:'Rome'}}):'{}'});
   });
   const delayCareer=authenticated&&language==='en'&&width===390;
   let releaseCareer;
   const careerGate=new Promise(resolve=>{releaseCareer=resolve;});
   await page.route('**/api/player/account/career',async r=>{if(delayCareer)await careerGate;return r.fulfill({status:200,json:{
    arcDenomination:'arc-denomination-v2',jobs:{status:'unavailable'},players:{status:'available',count:2,items:[
     {playerId:42,displayName:'Alpha Player',portraitApproved:true,position:'ST',age:23,status:'under_contract',contract:{clubKey:'IT-1',salaryPerSeasonArc:240000,expiresSeason:2,endTick:112}},
     {playerId:43,displayName:'Beta Player',portraitApproved:false,position:'CM',age:21,status:'free_agent',contract:null}
    ]},history:{jobsStatus:'unavailable',mandates:[{playerId:42,displayName:'Alpha Player',portraitApproved:true,startTick:0,endTick:null}]}
   }});});
   await page.route('**/api/player/sessions',r=>{
    sessionLists++;
    return r.fulfill({status:200,contentType:'application/json',body:'{"sessions":[]}'});
   });
   await page.goto('http://app.localhost:2000/dashboard');
   const profile=page.locator('#app-nav-profile');await profile.waitFor();
   assert.equal(await profile.getAttribute('aria-label'),labels[language]);
   assert.equal(new URL(await page.locator('.app-brand').getAttribute('href'),page.url()).pathname,'/dashboard');
   if(language==='en')assert.equal(new URL(await profile.getAttribute('href')).searchParams.has('lang'),false);
   assert.equal(await page.locator('#app-nav-settings').evaluate(el=>el.nextElementSibling.id),'app-nav-profile');
   assert.equal(sessions,0,'Public page load does not probe player session');
   await profile.click();
   if(authenticated){
    await page.waitForURL(url=>url.pathname==='/account');
    if(delayProfile){
     try{
      const loading=page.locator('#protected[aria-busy=true][inert]');
      await loading.locator('#profile-panel .app-skeleton-bar').first().waitFor();
      assert.equal(await loading.locator('#profile-panel .app-skeleton-bar:visible').count(),4);
      assert.equal(await page.getByText('Checking your session').count(),0);
     }finally{releaseProfile();}
    }
    await page.locator('#protected[aria-busy=false]').waitFor();
    assert.equal(await page.locator('#protected .app-skeleton-bar').count(),0);
    assert.equal(await page.locator('.fa-shell-topbar').isVisible(),true);
    assert.equal(await page.locator('#fa-skip-link').getAttribute('href'),'#main-content');
    assert.equal(await page.locator('.fa-shell-nav [aria-current="page"]').getAttribute('id'),'app-nav-profile');
    assert.equal(await page.locator('h1').textContent(),labels[language]);
    assert.equal(await page.locator('#identity').textContent(),'synthetic@example.invalid');
    assert.equal(await page.locator('#username-row').isVisible(),true);
    assert.equal(await page.locator('#nationality-row').isVisible(),true);
    assert.equal(await page.locator('#city-row').isVisible(),true);
    if(width!==1440){
     assert.equal(await page.locator('#username-value').textContent(),'synthetic_player');
     const country=new Intl.DisplayNames([language],{type:'region'}).of('IT');
     assert.equal(await page.locator('#nationality-value').textContent(),country);
     assert.equal(await page.locator('#city-value').textContent(),'Rome');
    }
    const table=await page.locator('#profile-panel > .app-profile-table:first-of-type').boundingBox();
    const layout=await page.locator('.app-profile').boundingBox();
    const title=await page.locator('#title').boundingBox();
    const signOut=await page.locator('#logout-button').boundingBox();
    assert.ok(Math.abs((table.x+table.width/2)-(layout.x+layout.width/2))<1,'Table is centered');
    assert.ok(Math.abs(title.x-layout.x)<1,'Title stays at the start of the page');
    assert.ok(Math.abs((signOut.x+signOut.width)-(table.x+table.width))<1,'Sign out aligns with the table edge');
    assert.equal(await page.locator('#change-form').isVisible(),false);
    assert.equal(await page.locator('#profile-tab').getAttribute('aria-selected'),'true');
    assert.equal(await page.locator('[data-profile-edit]').count(),3);
    assert.equal(await page.locator('#edit-profile-form').isVisible(),false);
    await page.locator('[data-profile-edit="city"]').click();
    const cancel=await page.locator('#cancel-profile-button').boundingBox();
    const save=await page.locator('#save-profile-button').boundingBox();
    assert.ok(Math.abs(cancel.y-save.y)<1&&save.x-(cancel.x+cancel.width)>=12);
    assert.ok(Math.abs(cancel.width-save.width)<1&&Math.abs(cancel.height-save.height)<1);
    if(language==='en'){
     assert.equal(await page.locator('#cancel-profile-button').textContent(),'Cancel');
     assert.equal(await page.locator('#save-profile-button').textContent(),'Save');
    }
    await page.locator('#cancel-profile-button').click();
    await page.locator('#profile-tab').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#jobs-tab').getAttribute('aria-selected'),'true');
    assert.equal(await page.locator('#profile-panel').isVisible(),false);
    assert.equal(new URL(page.url()).searchParams.get('view'),'jobs');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#players-tab').getAttribute('aria-selected'),'true');
    const playerTable=page.locator('#players-panel .profile-career-table');
    const widths=()=>playerTable.locator('thead th').evaluateAll(cells=>cells.map(c=>c.getBoundingClientRect().width));
    let firstPaintWidths;
    if(delayCareer){
     try{
      assert.equal(await page.locator('#career-player-rows tr[aria-hidden=true]').count(),3);
      assert.equal(await page.locator('#career-search').isDisabled(),true);
      firstPaintWidths=await widths();
     }finally{releaseCareer();}
    }
    await page.locator('#career-player-rows a[href="/players/42"]').waitFor();
    if(firstPaintWidths)assert.deepEqual(await widths(),firstPaintWidths,'Fixed column tracks survive hydration');
    const scroll=page.locator('#players-panel .profile-career-scroll');
    assert.equal(await scroll.evaluate(el=>el.scrollWidth>=el.clientWidth),true);
    assert.ok(await scroll.evaluate(el=>el.getBoundingClientRect().right<=document.documentElement.clientWidth+1),'Table scroll stays inside viewport');
    const alpha=page.locator('#career-player-rows tr').filter({has:page.locator('a[href="/players/42"]')});
    const beta=page.locator('#career-player-rows tr').filter({has:page.locator('a[href="/players/43"]')});
    assert.equal(await alpha.locator('.profile-career-portrait img').getAttribute('src'),'/assets/players/portraits/42.webp');
    assert.equal(await beta.locator('.profile-career-portrait img').count(),0);
    assert.equal(await beta.locator('.profile-career-portrait').getAttribute('data-portrait-state'),'missing');
    assert.equal(await alpha.locator('a[href="/clubs/it/1/overview"]').count(),1);
    assert.equal(await portraitRequests.some(p=>p.endsWith('/43.webp')),false);
    const expectedSalary=await page.evaluate(lang=>window.faMarketValue.formatCompactArc(240000,lang),language);
    assert.equal(await page.locator('#career-player-rows tr').first().locator('td').nth(4).textContent(),expectedSalary);
    if(language==='en')assert.equal(expectedSalary,'240K $ARC');
    if(language==='en'&&width===390){
     await page.locator('#career-search').fill('not-a-player');
     assert.equal(await page.locator('#career-player-rows tr').count(),0);
     assert.equal(await page.locator('#career-players-message').textContent(),'No players match the filters.');
     assert.deepEqual(await widths(),firstPaintWidths,'Filtering preserves column tracks');
     await page.locator('#career-search').fill('Beta');
     assert.equal(await page.locator('#career-player-rows tr').count(),1);
     assert.equal(await page.locator('#career-player-rows a').first().textContent(),'Beta Player');
     await page.locator('#career-search').fill('');
     await page.locator('#career-status').selectOption('free_agent');
     assert.equal(await page.locator('#career-player-rows tr').count(),1);
     await page.locator('#career-status').selectOption('');
     await page.locator('[data-career-sort=age]').click();
     assert.equal(await page.locator('#career-player-rows a').first().textContent(),'Beta Player');
     await page.locator('#players-tab').focus();
    }
    await page.keyboard.press('End');
    assert.equal(await page.locator('#history-tab').getAttribute('aria-selected'),'true');
    await page.locator('#career-history-rows a[href="/players/42"]').waitFor();
    if(language==='en'&&width===390){
     await page.locator('#career-history-filter').selectOption('jobs');
     assert.equal(await page.locator('#career-history-rows tr').count(),0);
     await page.locator('#career-history-filter').selectOption('players');
     assert.equal(await page.locator('#career-history-rows tr').count(),1);
     await page.goBack();
     assert.equal(await page.locator('#players-tab').getAttribute('aria-selected'),'true');
     await page.goForward();
     assert.equal(await page.locator('#history-tab').getAttribute('aria-selected'),'true');
     await page.reload();
     await page.locator('#protected[aria-busy=false]').waitFor();
     assert.equal(await page.locator('#history-tab').getAttribute('aria-selected'),'true');
     assert.equal(await page.locator('#profile-panel').isVisible(),false);
     await page.locator('#career-history-rows a[href="/players/42"]').waitFor();
     await page.locator('#history-tab').focus();
    }
    await page.keyboard.press('Home');
    assert.equal(await page.locator('#profile-tab').getAttribute('aria-selected'),'true');
    await page.locator('#security-tab').click();
    assert.equal(await page.locator('#security-tab').getAttribute('aria-expanded'),'true');
    const securityTable=page.locator('#security-panel .app-profile-table');
    assert.deepEqual(await securityTable.locator('th').evaluateAll(cells=>cells.map(cell=>cell.id)),
     ['security-email-label','security-password-label']);
    assert.equal(await page.locator('#security-email-value').textContent(),'synthetic@example.invalid');
    assert.equal(await page.locator('#security-password-mask').textContent(),'********');
    const securityBounds=await securityTable.boundingBox();
    assert.ok(Math.abs(securityBounds.x-table.x)<1&&Math.abs(securityBounds.width-table.width)<1);
    assert.equal(await page.locator('#change-email-form').isVisible(),false);
    assert.equal(await page.locator('#change-email-title').isVisible(),true);
    await page.locator('#change-title').click();
    assert.equal(await page.locator('#change-form').isVisible(),true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#change-form').isVisible(),false);
    assert.equal(await page.locator('#change-title').getAttribute('aria-expanded'),'false');
    if(language==='en'&&width===390){
     await page.route('**/api/player/account/change-email',async route=>{
      assert.equal(route.request().headers()['x-csrf-token'],'a'.repeat(64));
      assert.deepEqual(route.request().postDataJSON(),{email:'updated@example.invalid',currentPassword:'current-password-2026'});
      await route.fulfill({status:202,json:{accepted:true,verificationRequired:true}});
     });
     await page.locator('#change-email-title').click();
     await page.locator('#change-email-form [name=email]').fill('updated@example.invalid');
     await page.locator('#change-email-form [name=currentPassword]').fill('current-password-2026');
     await page.locator('#change-email-button').click();
     await page.locator('#status[data-kind=success]').filter({hasText:'both addresses'}).waitFor();
     await page.locator('#security-tab').click();
     assert.equal(await page.locator('#identity').textContent(),'synthetic@example.invalid');
     let current={username:'synthetic_player',nationality:'IT',city:'Rome'};
     for(const [field,value,display] of [['username','renamed_player','renamed_player'],['city','Milan','Milan'],['nationality','FR','France']]){
      const expected={...current,[field]:value};
      await page.route('**/api/player/account/profile',async route=>{
       assert.deepEqual(route.request().postDataJSON(),{[field]:value});
       await route.fulfill({status:200,json:{profile:expected}});
      },{times:1});
      const pencil=page.locator(`[data-profile-edit="${field}"]`);
      await pencil.click();
      const form=page.locator(`#${field}-row #edit-profile-form`);
      assert.equal(await form.locator('input:visible, [role=combobox]:visible').count(),1);
      const input=form.locator(`[name="${field}"]`);
      if(field==='nationality'){
       const dropdown=form.getByRole('combobox');
       assert.equal(await input.isVisible(),false);
       await dropdown.click();
       const list=form.getByRole('listbox');
       await list.waitFor();
       await page.keyboard.press('Escape');
       assert.equal(await list.isVisible(),false);
       assert.equal(await form.isVisible(),true);
       await dropdown.click();
       await list.locator('[data-menu-value="'+value+'"]').click();
       assert.equal(await dropdown.getAttribute('aria-expanded'),'false');
      }else await input.fill(value);
      await form.locator('#save-profile-button').click();
      await page.locator(`#${field}-value`).filter({hasText:display}).waitFor();
      assert.equal(await pencil.getAttribute('aria-expanded'),'false');
      current=expected;
     }
     await page.locator('[data-profile-edit="city"]').click();
     await page.locator('#edit-profile-form [name=city]').fill('Uncommitted');
     await page.locator('#cancel-profile-button').click();
     assert.equal(await page.locator('#city-value').textContent(),'Milan');
    }
    assert.equal(await page.locator('#security, #delete-form, #revoke-button').count(),0);
    assert.equal(sessionLists,0,'Profile does not request the session list');
   }else{
    await page.waitForURL(url=>url.pathname==='/account/login');
    assert.equal(new URL(page.url()).searchParams.get('next'),null);
    await page.route('**/api/player/login',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
    await page.locator('[name=email]').fill('synthetic@example.invalid');
    await page.locator('[name=password]').fill('synthetic-password-123');
    await page.locator('#submit').click();await page.waitForURL(url=>url.pathname==='/dashboard');
   }
   assert.equal(new URL(page.url()).hostname,'app.localhost');
   assert.equal(await page.locator('html').getAttribute('lang'),language);
   assert.deepEqual(errors,[]);checks++;
  }finally{await context.close();}
 }
 const journey=await browser.newContext();
 try{
  const page=await journey.newPage();let attempts=0;
  await page.route('**/api/player/session',r=>r.fulfill({status:401,contentType:'application/json',body:'{}'}));
  await page.route('**/api/player/login',r=>r.fulfill({status:++attempts===1?401:200,contentType:'application/json',body:'{}'}));
  await page.goto('http://app.localhost:2000/calendar?season=1&week=3');
  const previous=page.url();await page.locator('#app-nav-profile').click();
  await page.waitForURL(url=>url.pathname==='/account/login');
  assert.equal(new URL(page.url()).searchParams.has('next'),false);
  await page.locator('#register-link').click();await page.locator('#login-link').click();
  await page.reload();
  for(let attempt=0;attempt<2;attempt++){
   await page.locator('[name=email]').fill('synthetic@example.invalid');
   await page.locator('[name=password]').fill('synthetic-password-123');
   await page.locator('#submit').click();
   if(attempt===0){await page.locator('#message[data-kind="error"]').filter({hasText:/credentials/i}).waitFor();assert.equal(await page.evaluate(()=>sessionStorage.getItem('football-architect:login-return')),new URL(previous).pathname+new URL(previous).search);}
  }
  await page.waitForURL(previous);checks++;
 }finally{await journey.close()}
 const tabs=await browser.newContext();
 try{
  await tabs.route('**/api/player/session',r=>r.fulfill({status:401,contentType:'application/json',body:'{}'}));
  await tabs.route('**/api/admin/**',r=>r.fulfill({status:401,contentType:'application/json',body:'{}'}));
  await tabs.route('**/api/player/login',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
  const pages=[];
  for(const route of ['/calendar?season=1&week=3','/clubs?q=Rome','/admin']){
   const page=await tabs.newPage();await page.goto('http://app.localhost:2000'+route);const previous=page.url();
   await page.locator('#app-nav-profile').click();
   await page.waitForURL(url=>/^\/account\/login\/?$/.test(url.pathname));
   assert.equal(new URL(page.url()).searchParams.has('next'),false);pages.push([page,previous]);
  }
  for(const [page,previous] of pages){
   await page.locator('[name=email]').fill('synthetic@example.invalid');
   await page.locator('[name=password]').fill('synthetic-password-123');await page.locator('#submit').click();
   await page.waitForURL(previous);checks++;
  }
 }finally{await tabs.close()}
 const fallback=await browser.newContext();
 try{
  const page=await fallback.newPage(),visited=[];
  page.on('request',r=>{if(r.isNavigationRequest())visited.push(new URL(r.url()).pathname)});
  await page.route('**/api/player/session',r=>r.fulfill({status:404,contentType:'application/json',body:'{}'}));
  await page.goto('http://app.localhost:2000/dashboard');await page.locator('#app-nav-profile').click();
  await page.waitForURL(url=>url.pathname==='/account/login');
  assert.equal(visited.includes('/account'),false);checks++;
 }finally{await fallback.close()}
 console.log('Profile sidebar browser matrix PASS: '+checks+' cases');
}finally{preview.closeAllConnections();await new Promise(r=>preview.close(r));await browser.close();}
