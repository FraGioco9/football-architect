import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createPreviewServer} from '../tools/dev-standings-preview.mjs';
const playwright=await import(process.env.FC_ACCOUNT_PLAYWRIGHT||'playwright');
const browser=await playwright[process.env.FC_AUTH_BROWSER||'chromium'].launch({headless:true,...(process.env.FC_ACCOUNT_CHROME&&process.env.FC_AUTH_BROWSER!=='webkit'?{executablePath:process.env.FC_ACCOUNT_CHROME,args:['--no-sandbox']}: {})});
const server=createPreviewServer({subdomains:true,devPreview:false});let checks=0;
try{
 server.listen(2000,'127.0.0.1');await once(server,'listening');
 const required={en:'Complete the required fields.',it:'Compila i campi obbligatori.',de:'Fülle die Pflichtfelder aus.',es:'Completa los campos obligatorios.',fr:'Remplissez les champs obligatoires.'};
 for(const lang of Object.keys(required))for(const width of [320,1440])for(const route of ['login','register']){
  const context=await browser.newContext({viewport:{width,height:1000}});
  try{
   await context.addInitScript(language=>{
    localStorage.setItem('football-conductor:language',language);window.accountFrames=[];
    const sample=()=>{const el=document.querySelector('.app-authentication-body');if(el&&getComputedStyle(document.body).visibility==='visible'){const r=el.getBoundingClientRect();window.accountFrames.push([r.x,r.y,r.width]);}requestAnimationFrame(sample);};requestAnimationFrame(sample);
   },lang);
   const page=await context.newPage();let writes=0;
   await page.route('**/api/account/**',r=>{if(r.request().method()==='POST')writes++;return r.fulfill({status:401,body:'{}',contentType:'application/json'});});
   await page.goto('http://app.localhost:2000/account/'+route+'/');
   await page.waitForFunction(()=>document.documentElement.dataset.accountReady==='true'&&window.accountFrames.length>1);
   assert.equal(await page.locator('#account-language,#account-language-trigger').count(),0);
   const frames=await page.evaluate(()=>window.accountFrames);
   assert.ok(frames.every(row=>row.every((value,i)=>Math.abs(value-frames[0][i])<1)),'Authentication container preserves horizontal geometry and top alignment during hydration');
   if(route==='login')assert.equal(await page.locator('#message').isVisible(),false,'An empty login status reserves no panel space');
   await page.locator('#submit').click();
   const message=page.locator('.account-field-error').first();await message.waitFor();
   assert.equal(await message.textContent(),required[lang]);assert.equal(writes,0);
   assert.equal(await message.getAttribute('aria-live'),'polite');
   const field=page.locator(route==='login'?'[name=email]':'[name=username]');
   assert.equal(await field.evaluate(el=>getComputedStyle(el).outlineStyle),'none');
   assert.equal(await page.locator('h1').evaluate(el=>(getComputedStyle(el).getPropertyValue('user-select')||getComputedStyle(el).getPropertyValue('-webkit-user-select'))),'none');
   await field.fill(route==='login'?'synthetic@example.invalid':'Synthetic_User');
   assert.ok((await field.inputValue()).length>0,'Fields remain editable');
   if(route==='login'){
    await page.locator('[name=password]').fill('synthetic-password-2026');await page.locator('#submit').click();
    await page.locator('#message').waitFor({state:'visible'});
    assert.equal(await page.locator('#message').getAttribute('data-kind'),'error');
    assert.equal(await page.locator('#message').isVisible(),true,'Server errors still expand the panel when present');
    assert.equal(writes,1);
   }
   checks++;
  }finally{await context.close();}
 }
 // Verification success, rejected/expired token and provider-unavailable feedback in every locale.
 for(const lang of Object.keys(required))for(const status of [200,400,503]){
  const context=await browser.newContext();
  try{
   await context.addInitScript(language=>localStorage.setItem('football-conductor:language',language),lang);
   const page=await context.newPage();let calls=0;
   await page.route('**/api/account/verify-email',r=>{
    calls++;assert.equal(r.request().postDataJSON().token,'a'.repeat(64));
    return r.fulfill({status,contentType:'application/json',body:JSON.stringify(status===200?{verified:true}:{error:{code:'verification_unavailable'}})});
   });
   await page.goto('http://app.localhost:2000/account/verify-email/?token='+'a'.repeat(64));
   await page.waitForFunction(kind=>document.getElementById('status').dataset.kind===kind,status===200?'success':'error');
   assert.equal(await page.locator('html').getAttribute('lang'),lang);
   assert.equal(new URL(page.url()).searchParams.has('token'),false);assert.equal(calls,1);
   assert.ok((await page.locator('#status').textContent()).trim().length>0);
   checks++;
  }finally{await context.close();}
 }
 const recovery=await browser.newContext();
 try{
  const page=await recovery.newPage();let requests=0;
  await page.route('**/api/account/verify-email',r=>{requests++;return r.abort()});
  await page.goto('http://app.localhost:2000/account/verify-email/?token='+'a'.repeat(64));
  await page.waitForFunction(()=>document.getElementById('status').textContent.includes('unavailable'));
  assert.equal(await page.locator('#status').getAttribute('data-kind'),'error');
  assert.equal(new URL(page.url()).searchParams.has('token'),false);assert.equal(requests,1);checks++;
 }finally{await recovery.close()}
 console.log('Account feedback/first-paint browser PASS: '+checks+' cases');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));await browser.close();}
