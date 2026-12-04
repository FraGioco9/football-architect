// Pairwise coverage, not a Cartesian matrix or physical Safari certification.
import assert from 'node:assert/strict';
export const areaRoutes=Object.freeze({calendar:'/calendar',clubs:'/clubs/it/1/overview',competitions:'/competitions/it-1/standings',guide:'/guide',admin:'/admin'});
// Only Chromium FULL preflight may reuse the two identical, already completed
// INT24 supplemental checks. Ordinary TARGETED and all WebKit runs retain them.
export function competitionSupplementalPlan(area,engine,{afterInt24=false}={}){
 assert.ok(!afterInt24||(area==='competitions'&&engine==='chromium'),'INT24 reuse requires Chromium competition preflight');
 return afterInt24?['published-network']:['compact-network','player-stats','published-network'];
}
export function browserCases(){
 return ['en','de','es','fr','it'].flatMap((language,i)=>[320,390,768,1440].map((width,j)=>{
  const theme=['dark','light'][(i+j)%2];
  return {language,theme,width,touch:width<768};
 }));
}
export async function verifyArea(page,area,{touch}){
 const activate=async locator=>touch?locator.tap():locator.click();
 if(area==='admin'){
  await page.locator('#app-admin[data-admin-access="denied"]').waitFor({state:'attached'});
  assert.equal(await page.locator('#main-content').innerText(),'');
  assert.equal(await page.locator('[data-admin-signin-link] a').isVisible(),false);
  assert.equal(await page.locator('[data-admin-reset]').count(),0);
  await activate(page.locator('#app-nav-profile'));await page.waitForURL(url=>url.pathname==='/account/login');
  assert.equal(new URL(page.url()).searchParams.has('next'),false);
  await page.goBack({waitUntil:'domcontentloaded'});
  await page.locator('#app-admin[data-admin-access="denied"]').waitFor({state:'attached'});
  assert.equal(await page.locator('#main-content').innerText(),'');
 }else if(area==='calendar'){
  const picker=page.locator('#calendar-season-picker');
  await activate(picker);
  await page.locator('#calendar-season-menu [role=option]').first().waitFor({state:'attached'});
  assert.equal(await page.locator('#calendar-season-menu [role=option]').count(),1);
  await activate(picker);
 }else if(area==='competitions'){
  // This matrix tests hydrated navigation, not parser-time interaction.
  // The route API and two-frame tab restoration can become ready before the
  // remaining competition dependencies and DEV standings finish booting.
  // Wait for the existing loading contract and font metrics before dispatching
  // a real pointer interaction (WebKit, German light theme, 768px).
  await page.waitForFunction(()=>typeof window.fcCompetitionRoute?.set==='function'&&
    document.documentElement.dataset.fcTabsRestored==='true'&&!!window.fcCompetitionContext?.definition&&
    document.documentElement.dataset.fcStandingsLoading==='false'&&
    document.fonts.status==='loaded');
  const tab=page.locator('#competition-tab-fixtures');
  await activate(tab);
  await page.waitForFunction(()=>document.querySelector('#competition-tab-fixtures')?.getAttribute('aria-selected')==='true');
  assert.equal(new URL(page.url()).pathname,'/competitions/it-1/fixtures');
  assert.equal(await tab.getAttribute('aria-selected'),'true');
  await tab.focus();await page.keyboard.press('Home');
  await page.waitForFunction(()=>document.querySelector('#competition-tab-standings')?.getAttribute('aria-selected')==='true');
  assert.equal(await page.locator('#competition-tab-standings').getAttribute('aria-selected'),'true');
 }else if(area==='clubs'){
  const tab=page.locator('.club-tabs a[href$="/history"]');
  await activate(tab);
  await page.waitForURL('**/history');
  assert.equal(await tab.getAttribute('aria-current'),'page');
  await tab.focus();await page.keyboard.press('Home');await page.keyboard.press('Enter');
  await page.waitForURL('**/overview');
 }else if(area==='guide'){
  const link=page.locator('a[data-guide-section="clubs"]').filter({visible:true}).first();
  await activate(link);
  assert.equal(await link.getAttribute('aria-current'),'location');
  const first=page.locator('a[data-guide-section="divisions"]').filter({visible:true}).first();
  await first.focus();await page.keyboard.press('Enter');
  assert.equal(await first.getAttribute('aria-current'),'location');
 }else throw Error('Unknown browser area: '+area);
 // Follow a real visible local navigation link with the keyboard.
 const drawer=page.locator('#shell-menu');
 if(await drawer.isVisible())await activate(drawer);
 const nav=page.locator('a.brand-mark,a.app-brand').filter({visible:true}).first();
 const home=new URL(await nav.getAttribute('href'),page.url());
 assert.ok(['localhost','app.localhost'].includes(home.hostname)&&home.port==='2000'&&['/','/dashboard','/dashboard/'].includes(home.pathname), 'Known loopback home destination');
 await nav.focus();await page.keyboard.press('Enter');
 await page.waitForURL(home.href);
}
