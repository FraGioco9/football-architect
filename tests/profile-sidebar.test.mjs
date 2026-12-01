import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';
import {renderSidebar} from '../tools/render-sidebar.mjs';
test('shared sidebar renders Profile directly below Settings',()=>{
 const template=readFileSync(new URL('../templates/app-page.html',import.meta.url),'utf8').replace('@@FC_LINE_044@@','<a id="app-nav-settings" href="/settings">').replace('@@FC_WORLD_LINK@@','<a id="app-nav-divisions" href="/competitions">');
 const html=renderSidebar(template),settings=html.indexOf('id="app-nav-settings"'),profile=html.indexOf('id="app-nav-profile"');
 assert.ok(profile>settings);
 assert.match(html.slice(settings,profile),/Settings<\/span>\s*<\/a>\s*<a class="fa-shell-link" $/);
 assert.equal((html.match(/id="app-nav-profile"/g)||[]).length,1);
 assert.match(html,/id="app-nav-profile" href="\/account"/);
});

test('account uses the shared app shell with a profile table and a collapsed password form',()=>{
 const html=readFileSync(new URL('../account/index.html',import.meta.url),'utf8');
 assert.match(html,/<header class="fa-shell-topbar">/);
 assert.match(html,/<nav class="fa-shell-nav" data-nav01-static/);
 assert.match(html,/<h1[^>]*>Profile<\/h1>/);
 assert.match(html,/id="protected" aria-busy="true" inert/);
 assert.doesNotMatch(html,/Checking your session/);
 assert.equal((html.match(/class="app-skeleton-bar" aria-hidden="true"/g)||[]).length,5);
 assert.match(html,/<table class="app-profile-table"[\s\S]*?<th scope="row" id="username-label">[\s\S]*?id="identity"[\s\S]*?<tr id="nationality-row"[\s\S]*?id="city-row">/);
 for(const field of ['username','nationality','city']){
  assert.match(html,new RegExp(`data-profile-edit="${field}" aria-labelledby="profile-edit-label ${field}-label"`));
 }
 assert.match(html,/id="profile-tab" role="tab" aria-selected="true"/);
 assert.match(html,/id="security-panel" role="tabpanel" aria-labelledby="security-tab" hidden/);
 assert.match(html,/id="edit-profile-form"[\s\S]*?id="security-panel"[\s\S]*?id="change-email-form"/);
 assert.match(html,/<symbol id="profile-pencil-icon" viewBox="0 0 24 24">/);
 assert.match(html,/<table class="app-profile-table" aria-labelledby="security-tab">[\s\S]*?id="security-email-label"[\s\S]*?id="change-email-form" hidden[\s\S]*?id="security-password-label"[\s\S]*?id="security-password-mask" aria-hidden="true">\*{8}<\/span>[\s\S]*?id="change-form" hidden/);
 assert.equal((html.match(/<use href="#profile-pencil-icon"/g)||[]).length,5);
 assert.match(html,/src="\/assets\/competition-tabs.js" defer/);
 assert.match(html,/id="profile-nationality-control" data-account-select-control hidden[\s\S]*?id="profile-nationality-trigger" role="combobox"[\s\S]*?id="profile-nationality-menu" role="listbox"/);
 assert.doesNotMatch(html,/id="(?:security|sessions-summary|revoke-button|delete-form)"/);
 assert.match(html,/<button[^>]*id="logout-button"/);
});

test('profile can load the shared dropdown binder without the competition model',()=>{
 const script=readFileSync(new URL('../assets/competition-tabs.js',import.meta.url),'utf8');
 const window={};
 runInNewContext(script,{window,document:{querySelector:()=>({})}});
 assert.equal(typeof window.faBindCompetitionMenu,'function');
});

test('public pages reuse the Admin permission snapshot across full route navigations, not a second 401',()=>{
 const require=createRequire(import.meta.url);
 const {publicPermissionsCache}=require('../assets/profile-navigation.js');
 const data=new Map();
 const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 const page=type=>({sessionStorage:storage,performance:{getEntriesByType:()=>[{type}]}});
 const first=publicPermissionsCache(page('navigate'));
 assert.equal(first.read(),null);
 first.write([]);
 assert.deepEqual(publicPermissionsCache(page('navigate')).read(),[]);
 first.write(['admin.access','admin.world.read']);
 assert.deepEqual(publicPermissionsCache(page('navigate')).read(),['admin.access','admin.world.read']);
 assert.equal(publicPermissionsCache(page('reload')).read(),null);
});
test('public sidebar cannot treat malformed cached values as Admin authorization',()=>{
 const require=createRequire(import.meta.url);
 const {publicPermissionsCache}=require('../assets/profile-navigation.js');
 const data=new Map([['fc:admin:permissions:v1',JSON.stringify({version:1,permissions:['<script>']})]]);
 const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 const cache=publicPermissionsCache({sessionStorage:storage,performance:{getEntriesByType:()=>[{type:'navigate'}]}});
 assert.equal(cache.read(),null);
 assert.equal(data.has('fc:admin:permissions:v1'),false);
 const nav=readFileSync(new URL('../assets/profile-navigation.js',import.meta.url),'utf8');
 assert.doesNotMatch(nav,/pageshow[^\n]*check\(/);
});

test('anonymous Profile navigation avoids redundant 401 requests on Login',()=>{
 const nav=readFileSync(new URL('../assets/profile-navigation.js',import.meta.url),'utf8');
 const login=readFileSync(new URL('../assets/account-login.js',import.meta.url),'utf8');
 const profile=readFileSync(new URL('../assets/account-settings.js',import.meta.url),'utf8');
 assert.match(nav,/else if\(accountPage\)[\s\S]*?const cached=permissionsCache\.read\(\);[\s\S]*?if\(cached!==null\)show\(canAccessAdmin\(cached\)\);else paint\(\)/);
 assert.match(nav,/fc:player:anonymous:v1/);
 assert.match(nav,/fc:player:skip-login-session-probe:v1/);
 assert.match(login,/const skip=window\.sessionStorage\.getItem\(key\)==='1'/);
 assert.match(login,/if\(skip\)return/);
 assert.match(login,/fc:player:anonymous:v1/);
 assert.match(profile,/window\.sessionStorage\.setItem\('fc:player:skip-login-session-probe:v1','1'\)/);
});

test('public permissions navigation releases unused 401/503 response bodies without changing authorization',async()=>{
 const require=createRequire(import.meta.url);
 const {mount,publicPermissionsCache}=require('../assets/profile-navigation.js');
 for(const status of [401,503]){
  const entries=new Map(),calls=[],cleaned=[],events=[],listeners=new Map();
  const storage={getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
  const win={
   document:{getElementById:id=>id==='app-nav-settings'?{href:'http://app.localhost:2000/settings'}:null},
   location:{pathname:'/dashboard'},
   sessionStorage:storage,performance:{getEntriesByType:()=>[{type:'navigate'}]},
   AbortController,setTimeout,clearTimeout,
   addEventListener:(type,listener)=>listeners.set(type,listener),
   dispatchEvent:event=>events.push(event.type),
   fetch:async path=>{
    calls.push(path);
    return {ok:false,status,body:{cancel:async()=>{cleaned.push(status)}}};
   }
  };
  mount(win);
  assert.equal(typeof listeners.get('fc:inbox-session-invalidated'),'function');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,['/api/player/permissions'],'one authorization lookup only');
  assert.deepEqual(cleaned,[status],'failed response body is released promptly');
  assert.deepEqual(events,status===401?['fc:navigation-change']:[],'Only a changed anonymous hint notifies the canonical role shell');
  const cached=publicPermissionsCache({...win,performance:{getEntriesByType:()=>[{type:'navigate'}]}}).read();
  assert.deepEqual(cached,status===401?[]:null,
   '401 is cached as anonymous; unavailable permissions remain uncached');
 }
});

test('Admin first-paint UI hint is separate from API authorization',()=>{
 const boot=readFileSync(new URL('../assets/sidebar-first-paint.js',import.meta.url),'utf8');
 const nav=readFileSync(new URL('../assets/profile-navigation.js',import.meta.url),'utf8');
 const license=readFileSync(new URL('../assets/admin-licenses.js',import.meta.url),'utf8');
 const players=readFileSync(new URL('../assets/admin-players.js',import.meta.url),'utf8');
 const calendar=readFileSync(new URL('../assets/admin-settings.js',import.meta.url),'utf8');
 assert.match(boot,/prepaintAdmin\(\)/);
 assert.match(boot,/fc:admin:nav-visible:v1/);
 assert.match(boot,/p\.includes\('admin\.access'\).*p\.includes\('admin\.world\.read'\)/s);
 assert.match(nav,/doc\.getElementById\('app-nav-admin'\)/);
 assert.doesNotMatch(nav,/const ticket=\+\+request;show\(false\)/);
 assert.match(nav,/Transient API errors do not change sidebar geometry/);
 assert.match(license,/announceAccess\(true\)/);
 assert.match(license,/announceAccess\(false\)/);
 assert.match(players,/paint\(false,false,false\)/);
 assert.match(calendar,/signedIn','signedOut','forbidden/);
});

test('Preview player details publish only verified Admin authorization to the sidebar',()=>{
 const source=readFileSync(new URL('../assets/player-detail.js',import.meta.url),'utf8');
 assert.match(source,/if\(preview&&\(state==='ready'\|\|state==='denied'\)\)/);
 assert.match(source,/window\.dispatchEvent\(new CustomEvent\('fc:admin-access'/);
});

test('shared role navigation uses one event name across profile and Admin producers',()=>{
 const nav=readFileSync(new URL('../assets/profile-navigation.js',import.meta.url),'utf8');
 const players=readFileSync(new URL('../assets/admin-players.js',import.meta.url),'utf8');
 const role=readFileSync(new URL('../assets/role-navigation.js',import.meta.url),'utf8');
 assert.match(nav,/addEventListener\('fc:navigation-change',paint\)/);
 assert.match(nav,/previousAnonymous!==anonymousHint\(\).*new Event\('fc:navigation-change'\)/);
 assert.match(nav,/pageshow[^\n]*new Event\('fc:navigation-change'\)/);
 assert.match(players,/if\(changed\)win\.dispatchEvent\(new Event\('fc:navigation-change'\)\)/);
 assert.match(role,/addEventListener\('fc:navigation-change',paint\)/);
 for(const source of [nav,players,role])assert.doesNotMatch(source,/['"]fa:navigation-change['"]/);
});
