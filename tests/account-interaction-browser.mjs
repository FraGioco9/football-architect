// Real account UI, isolated synthetic API responses: never sends email or uses remote D1.
import assert from 'node:assert/strict';
import {createBrowserTiming} from '../tools/ci-browser-timing.mjs';
import {once} from 'node:events';
import {createPreviewServer} from '../tools/dev-standings-preview.mjs';
import {runIndependentAccountMatrix} from '../tools/ci-opt-06-account-matrix.mjs';
const playwright=await import(process.env.FC_ACCOUNT_PLAYWRIGHT||'playwright');
const engine=process.env.FC_AUTH_BROWSER||'chromium';
const timing=createBrowserTiming('account-interaction',engine);
const browser=await playwright[engine].launch({headless:true,...(process.env.FC_ACCOUNT_CHROME&&engine==='chromium'?{executablePath:process.env.FC_ACCOUNT_CHROME,args:['--no-sandbox']}: {})});
timing.mark('browser-ready');
const server=createPreviewServer({subdomains:true,devPreview:false});let checks=0;
const surfaces='input:not([type=hidden]),textarea,.language-trigger';
try{
 server.listen(2000,'127.0.0.1');await once(server,'listening');timing.mark('preview-ready');
 await runIndependentAccountMatrix(['en','de','es','fr','it'],['dark','light'],[false,true],async({language,theme,variant:mobile})=>{
  const contextStart=timing.now();
  const context=await browser.newContext({viewport:{width:mobile?390:1440,height:1000},isMobile:mobile,hasTouch:mobile});
  try{
   await context.addInitScript(({language,theme})=>{localStorage.setItem('football-conductor:language',language);localStorage.setItem('football-conductor:theme',theme);},{language,theme});
   const page=await context.newPage();timing.sample('context-page-ready',timing.now()-contextStart);const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/api/account/**',r=>{
    const path=new URL(r.request().url()).pathname;
    const body=path.endsWith('/session')?{authenticated:true,actor:{id:'synthetic-player',email:'synthetic@example.invalid'},csrfToken:'a'.repeat(64),permissions:[]}:path.endsWith('/sessions')?{sessions:[]}:{};
    return r.fulfill({status:path.endsWith('/session')||path.endsWith('/sessions')?200:503,contentType:'application/json',body:JSON.stringify(body)});
   });
   for(const route of ['register','recover','verify-email','account','login']){
    // Only account home gets a restored session; login remains visible.
    if(route==='login')await page.route('**/api/account/session',r=>r.fulfill({status:401,body:'{}',contentType:'application/json'}));
    const routeStart=timing.now();
    await page.goto('http://app.localhost:2000/account/'+(route==='account'?'':route+'/'));
    await page.waitForFunction(()=>document.documentElement.dataset.accountReady==='true');
    if(route==='account')await page.locator('#protected[aria-busy=false]').waitFor();
    timing.sample('route-ready',timing.now()-routeStart);
    assert.equal(new URL(page.url()).pathname.endsWith('/'),false,'Account URL is canonical');
    assert.equal(await page.locator('.fc-shell-topbar').count(),1);
    const account=page.locator('.fc-shell-topbar #app-nav-profile');
    assert.equal(await account.count(),1);
    assert.equal(await account.getAttribute('aria-current'),route==='account'?'page':null);
    assert.equal(await account.getAttribute('data-shell-identity'),route==='account'?'account':'signin');
    assert.equal(new URL(await account.getAttribute('href'),page.url()).pathname,route==='account'?'/account':'/account/login');
    assert.deepEqual(await page.locator('a[href]').evaluateAll(links=>links.filter(a=>a.origin===location.origin&&a.pathname!=='/'&&a.pathname.endsWith('/')).map(a=>a.href)),[],'Internal links have no trailing slash');
    assert.equal(await page.locator('html').getAttribute('lang'),language);
    assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
    assert.equal(await page.locator('#account-language-trigger,#account-go-back').count(),0,'Account and authentication pages have no local language or back controls');
    if(route==='login'){
     await page.locator('#email-label').click();
     assert.equal(await page.locator('input[name="email"]').evaluate(el=>document.activeElement===el),true,'Native Email label activates its input');
    }
    await page.locator('h1').click();
    if(route==='account'){
     await page.locator('#security-tab').click();
     await page.locator('#change-title').click();
     const password=page.locator('#account-currentPassword');
     assert.equal(await password.evaluate(el=>el===document.activeElement),true,'The pencil focuses the first password input');
     await password.blur();
    }
    const fields=page.locator('input:not([type=hidden]):visible');
    for(const field of await fields.all()){
     if(!mobile){
      await field.hover();assert.equal(await field.getAttribute('data-field-pointer-hover'),'');
      // Assert the settled hover tokens, not just the hit-test marker.
      await page.waitForFunction(el=>{const sample=document.createElement('span');sample.style.color='var(--fc-field-hover-border)';el.after(sample);const expected=getComputedStyle(sample).color;sample.remove();return getComputedStyle(el).borderTopColor===expected},await field.elementHandle());
     }
     await field.fill('Synthetic_text_2026');
     if(await field.getAttribute('type')!=='email'){
      await field.selectText();assert.equal(await field.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),'Synthetic_text_2026');
      await field.press('Backspace');assert.equal(await field.inputValue(),'');
     }
     await field.evaluate(el=>el.blur());
    }
    for(const copy of await page.locator('label span,small,.account-field-error,[role=status]').all()){
     if(await copy.evaluate(el=>!!el.closest('.language-trigger'))||!await copy.isVisible()||!(await copy.textContent()).trim())continue;
     if(!mobile){await copy.hover();assert.equal(await page.locator('[data-field-pointer-hover]').count(),0,'Label/help/error does not highlight a field: '+await copy.evaluate(el=>el.outerHTML)+' hovered '+await page.locator('[data-field-pointer-hover]').evaluateAll(els=>els.map(el=>el.outerHTML)));}
    }
    // Plain country menu preserves its selection on ESC and highlights it on reopening.
    if(route==='register'){
     assert.equal(await page.locator('#nationality-search').count(),0);
     const country=page.locator('#nationality-trigger');await country.click();
     const bounds=await country.boundingBox(),menu=await page.locator('#nationality-menu').boundingBox();
     assert.ok(Math.abs(bounds.width-menu.width)<1);assert.ok(menu.x>=0&&menu.x+menu.width<=await page.evaluate(()=>innerWidth));
     await page.locator('#nationality-menu [data-menu-value=IT]').click();
     await country.click();await page.keyboard.press('End');await page.keyboard.press('Escape');
     assert.equal(await page.locator('#nationality').inputValue(),'IT');assert.equal(await country.evaluate(el=>el===document.activeElement),true);
     await country.click();assert.equal(await page.locator('#nationality-menu [data-active=true]').getAttribute('data-menu-value'),'IT');await page.keyboard.press('Escape');
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(errors,[]);checks++;console.log(engine,language,theme,mobile?'mobile':'desktop',route,'PASS');
   }
  }finally{await context.close();}
 },{maxConcurrent:engine==='webkit'?1:2});
 timing.mark('cases-complete');
  console.log(engine+' account interaction matrix PASS: '+checks+' cases');
}finally{
 try{server.closeAllConnections();await new Promise(r=>server.close(r));await browser.close();}
 finally{timing.mark('cleanup-complete');timing.report();}
}
