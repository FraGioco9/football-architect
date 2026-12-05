import test from "node:test";
import assert from "node:assert/strict";
import {parseRoute,buildRoute,canonicalizeRoute,resolveRouteIdentity,countries,competitionViews,cupViews,clubViews} from "../assets/routes-registry.mjs";
test("A03: all division, cup and club identities round-trip deterministically",()=>{
 for(const c of countries)for(const tier of [1,2])for(const v of competitionViews){const path=buildRoute({kind:"competition",id:c+"-"+tier,view:v});assert.equal(parseRoute(path).canonical,path);assert.equal(canonicalizeRoute(path+"/"),path);}
 for(const id of ["int-1","int-2"])for(const v of cupViews){const path=buildRoute({kind:"cup",id,view:v});assert.equal(parseRoute(path).canonical,path);}
 for(const c of countries)for(let n=1;n<=40;n++)for(const v of clubViews){const path=buildRoute({kind:"club",country:c,id:String(n),view:v});assert.equal(parseRoute(path).canonical,path);}
 assert.deepEqual(resolveRouteIdentity("/competitions/int-1/fixtures"),{kind:"cup",base:"/competitions/int-1",view:"fixtures"});
});
test("A03: malformed, unsupported and ambiguous URLs fail closed",()=>{
 for(const path of ["/competitions/it-3","/competitions/IT-1/fixtures","/competitions/int-1/overview","/competitions/int-1","/clubs/it/0","/clubs/it/01","/clubs/it/41","/clubs/zz/1/overview","/clubs/it/%31/overview","/clubs/it/1//overview","/app/competitions/it-1","/competitions/it-1/nope"])assert.equal(parseRoute(path),null,path);
 assert.throws(()=>buildRoute({kind:"cup",id:"int-1",view:"teams"}));
 for(const c of countries)for(const tier of [1,2]){
  const id=c+"-"+tier,base="/competitions/"+id;
  assert.equal(parseRoute(base).canonical,base+"/standings");
  assert.equal(buildRoute({kind:"competition",id}),base+"/standings");
  for(const view of ["overview","teams"]){
   assert.equal(parseRoute(base+"/"+view),null);
   assert.equal(parseRoute(base+"/"+view+"/"),null);
   assert.throws(()=>buildRoute({kind:"competition",id,view}));
  }
 }
 assert.throws(()=>buildRoute({kind:"club",country:"it",id:"01",view:"overview"}));
});

import {existsSync,readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as esm from '../assets/routes-registry.mjs';
test('A03-04D: classic and CommonJS route cores expose the same immutable pure API as ESM',()=>{
 const file=new URL('../assets/routes-registry.js',import.meta.url);
 assert.ok(existsSync(file),'Shared classic route core must exist');
 const source=readFileSync(file,'utf8'),window={};
 runInNewContext(source,{window});
 assert.equal(Object.hasOwn(window,'fa'+'RoutesRegistry'),false,'retired browser global must not be published');
 const common={module:{exports:{}}};runInNewContext(source,common);
 const plain=value=>JSON.parse(JSON.stringify(value));
 const paths=['/competitions/it-1','/competitions/it-1/fixtures/','/competitions/int-1/fixtures','/competitions/int-2/history','/clubs/br/40/history','/clubs/it/01/overview','/clubs/it/%31/overview','/competitions/int-1','/dashboard','bad//path'];
 for(const api of [window.fcRoutesRegistry,common.module.exports]){
  assert.ok(Object.isFrozen(api));
  for(const key of ['countries','competitionViews','cupViews','clubViews','pages']){
   assert.ok(Object.isFrozen(api[key]));assert.deepEqual(plain(api[key]),esm[key]);
  }
  for(const path of paths){
   assert.deepEqual(plain(api.parseRoute(path)),esm.parseRoute(path),path);
   assert.deepEqual(plain(api.resolveRouteIdentity(path)),esm.resolveRouteIdentity(path),path);
   assert.equal(api.canonicalizeRoute(path),esm.canonicalizeRoute(path),path);
  }
  for(const identity of [{kind:'club',country:'br',id:40,view:'history'},{kind:'competition',id:'it-1',view:'standings'},{kind:'cup',id:'int-2',view:'fixtures'},{kind:'page',id:'calendar'}])assert.equal(api.buildRoute(identity),esm.buildRoute(identity));
  assert.throws(()=>api.buildRoute({kind:'cup',id:'int-1',view:'teams'}),{name:'TypeError'});
  assert.throws(()=>api.buildRoute({kind:'club',country:'it',id:'01'}),{name:'TypeError'});
  const before=api.buildRoute;assert.equal(Reflect.set(api,'buildRoute',null),false);assert.equal(api.buildRoute,before);
 }
});

import {resolvePersistentTarget, createPageLifetime, createNavigationCoordinator, calendarEntry, persistentFamily, matchInitialScript, clubRouteBase, validatePublicProfileDocument} from '../assets/persistent-navigation.mjs';
const origin = 'https://app.example.test';
const registered = () => new Map([['/dashboard', async () => 'dashboard'], ['/transfers', async () => 'transfers']]);

test('NAV-PERSIST-01 only explicit compatible public pilot routes are eligible', () => {
  const adapters = registered(), from = origin + '/dashboard';
  assert.equal(resolvePersistentTarget(from, '/transfers?lang=it#results', adapters).href, origin + '/transfers?lang=it#results');
  for (const to of ['/dashboard?lang=it', '/account', '/account/login', '/admin', '/admin/calendar', '/api/world', '/profile/User123', '/guide', '/404', '/players/1', '/transfers/', '/%74ransfers', 'https://site.example.test/transfers', 'https://u:p@app.example.test/transfers', 'javascript:void(0)']) {
    assert.equal(resolvePersistentTarget(from, to, adapters), null, to);
  }
  assert.equal(resolvePersistentTarget(origin + '/admin', '/transfers', adapters), null);
  adapters.delete('/dashboard');
  assert.equal(resolvePersistentTarget(from, '/transfers', adapters), null);
});

test('NAV-PERSIST-01 page disposal aborts and releases every resource once', () => {
  const lifetime = createPageLifetime(), calls = [];
  lifetime.own(() => calls.push('first'));
  lifetime.own(() => {calls.push('failed'); throw Error('cleanup');});
  lifetime.own(() => calls.push('last'));
  assert.equal(lifetime.active(), true);
  assert.throws(() => lifetime.dispose(), AggregateError);
  assert.equal(lifetime.signal.aborted, true);
  assert.equal(lifetime.active(), false);
  lifetime.dispose();
  lifetime.own(() => calls.push('late'));
  assert.deepEqual(calls, ['last', 'failed', 'first', 'late']);
});

test('NAV-PERSIST-01 latest navigation alone may commit; preserve query/hash and pop mode', async () => {
  const adapters = registered(), commits = [], failures = [], pending = [];
  adapters.set('/transfers', ({signal}) => new Promise(resolve => pending.push({signal, resolve})));
  const router = createNavigationCoordinator({adapters, commit: value => commits.push(value), fallback: value => failures.push(value)});
  const first = router.navigate({from: origin+'/dashboard', to:'/transfers?name=A'});
  const second = router.navigate({from: origin+'/dashboard', to:'/transfers?name=B#results', mode:'pop'});
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve('B');
  assert.equal(await second, 'committed');
  pending[0].resolve('A');
  assert.equal(await first, 'superseded');
  assert.equal(commits.length, 1);
  assert.equal(commits[0].url.href, origin+'/transfers?name=B#results');
  assert.equal(commits[0].mode, 'pop');
  assert.equal(commits[0].prepared, 'B');
  assert.deepEqual(failures, []);
});

test('NAV-PERSIST-01 unsupported destination cancels old work, current failure falls back', async () => {
  const adapters = registered(), commits = [], failures = [];
  let rejectOld;
  adapters.set('/transfers', () => new Promise((_, reject) => {rejectOld = reject;}));
  const router = createNavigationCoordinator({adapters, commit: value => commits.push(value), fallback: value => failures.push(value)});
  const old = router.navigate({from: origin+'/dashboard', to:'/transfers'});
  assert.equal(await router.navigate({from: origin+'/dashboard', to:'/account'}), 'native');
  rejectOld(Error('late failure'));
  assert.equal(await old, 'superseded');
  assert.deepEqual(failures, []);
  adapters.set('/transfers', async () => {throw Error('network');});
  assert.equal(await router.navigate({from:origin+'/dashboard', to:'/transfers'}), 'fallback');
  assert.equal(failures.length, 1);
  assert.deepEqual(commits, []);
});

test('NAV-PERSIST-01 Transfers disposes requests, listeners and observers and ignores cross-route history',async()=>{
 const source=readFileSync(new URL('../assets/transfers-page.mjs',import.meta.url),'utf8')
  .replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
 const observers=[],requests=[],historyCalls=[];
 const node=()=>Object.assign(new EventTarget(),{innerHTML:'skeleton',textContent:'',value:'',children:[],
  setAttribute(){},removeAttribute(){},setCustomValidity(){},reportValidity(){},replaceChildren(...v){this.children=v},
  closest(){return this},querySelector(){return this}});
 const makeRoot=()=>{
  const nodes=new Map();
  return {querySelector(s){if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)},querySelectorAll(){return []}};
 };
 const win=new EventTarget();
 const location={pathname:'/transfers',search:'?name=Alice'};
 const doc={title:'',documentElement:{lang:'en'},getElementById:()=>null};
 const history={replaceState(_state,_title,url){historyCalls.push(url);location.search=new URL(url,'https://app.example.test').search},
  pushState(_state,_title,url){this.replaceState(_state,_title,url)}};
 const scope={document:doc,window:win,location,history,URLSearchParams,AbortController,Intl,PAGE_SIZE:100,
  fcMarketValue:{label:()=> 'Market value',PUBLIC_CURRENCY:Object.freeze({symbol:'$CC'})},
  transfersDiscoveryRequest:state=>'/api/players?name='+state.name,
  projectTransfersDiscovery:()=>{throw Error('obsolete response must not be projected')},
  MutationObserver:class{constructor(fn){this.fn=fn;this.disconnected=false;observers.push(this)}observe(){}disconnect(){this.disconnected=true}},
  fetch:(url,opts)=>new Promise(resolve=>requests.push({url,signal:opts.signal,resolve}))};
 // The controller reads globalThis.fcMarketValue, as in the actual browser.
 scope.globalThis=scope;
 runInNewContext(source+'\nthis.mount=mountTransfers;',scope);
 const root=makeRoot(),dispose=scope.mount(root);
 try{
  assert.equal(scope.mount(root),dispose);assert.equal(requests.length,1);assert.equal(observers.length,1);
  assert.equal(requests[0].url,'/api/players?name=Alice');
  location.pathname='/dashboard';location.search='?keep=1';doc.title='Dashboard';
  const n=historyCalls.length;
  win.dispatchEvent(new Event('popstate'));observers[0].fn();
  assert.equal(historyCalls.length,n);assert.equal(location.search,'?keep=1');
  assert.equal(doc.title,'Dashboard');assert.equal(requests.length,1);
  dispose();dispose();assert.equal(requests[0].signal.aborted,true);assert.equal(observers[0].disconnected,true);
  requests[0].resolve({ok:true,json:async()=>({})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(doc.title,'Dashboard');assert.equal(historyCalls.length,n);
  location.pathname='/transfers';location.search='?name=Bob';
  const second=makeRoot(),disposeSecond=scope.mount(second);
  try{
   assert.equal(requests.length,2);assert.equal(requests[1].url,'/api/players?name=Bob');
   root.querySelector('#transfers-reset').dispatchEvent(new Event('click'));
   observers[0].fn();assert.equal(requests.length,2);
   win.dispatchEvent(new Event('popstate'));assert.equal(requests.length,3);
   assert.equal(requests[1].signal.aborted,true);
  }finally{disposeSecond()}
  assert.equal(requests[2].signal.aborted,true);assert.equal(observers[1].disconnected,true);
 }finally{dispose();for(const request of requests)request.resolve({ok:false,status:503})}
});

test('NAV-PERSIST-01 Clubs is eligible only when its adapter is explicitly registered',()=>{
 const adapters=registered();
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/clubs?q=Torino',adapters),null);
 adapters.set('/clubs',async()=> 'clubs');
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/clubs?q=Torino',adapters).href,origin+'/clubs?q=Torino');
 assert.equal(resolvePersistentTarget(origin+'/clubs','/transfers',adapters).pathname,'/transfers');
 assert.equal(resolvePersistentTarget(origin+'/clubs','/clubs/it/1/overview',adapters),null);
 assert.equal(resolvePersistentTarget(origin+'/clubs','/clubs?q=Other',adapters),null);
});

test('NAV-PERSIST-01 Competitions requires an explicit directory adapter, never a detail route',()=>{
 const adapters=registered();
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/competitions#international',adapters),null);
 adapters.set('/competitions',async()=> 'competitions');
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/competitions#international',adapters).href,origin+'/competitions#international');
 assert.equal(resolvePersistentTarget(origin+'/competitions','/transfers',adapters).pathname,'/transfers');
 assert.equal(resolvePersistentTarget(origin+'/competitions','/competitions/it-1/standings',adapters),null);
 assert.equal(resolvePersistentTarget(origin+'/competitions','/competitions#domestic',adapters),null);
});

test('NAV-PERSIST-01 Players directory is explicit and never authorizes player detail',()=>{
 const adapters=registered();
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/players?view=attributes&group=mental',adapters),null);
 adapters.set('/players',async()=> 'players');
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/players?view=attributes&group=mental',adapters).pathname,'/players');
 assert.equal(resolvePersistentTarget(origin+'/players','/transfers',adapters).pathname,'/transfers');
 assert.equal(resolvePersistentTarget(origin+'/players','/players/123',adapters),null);
 assert.equal(resolvePersistentTarget(origin+'/players','/players?view=overview',adapters),null);
});

test('NAV-PERSIST-01 Matches, History and Settings require explicit page adapters',()=>{
 const adapters=registered();
 for(const path of ['/matches','/history','/settings']){
  assert.equal(resolvePersistentTarget(origin+'/dashboard',path,adapters),null);
  adapters.set(path,async()=>path);
  assert.equal(resolvePersistentTarget(origin+'/dashboard',path,adapters).pathname,path);
  assert.equal(resolvePersistentTarget(origin+path,'/transfers',adapters).pathname,'/transfers');
 }
 assert.equal(resolvePersistentTarget(origin+'/matches','/matches/123',adapters),null);
 assert.equal(resolvePersistentTarget(origin+'/settings','/admin',adapters),null);
});

test('NAV-PERSIST-01 Calendar entry preserves public cold-load selection without DEV state',()=>{
 const adapters=registered();
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/calendar',adapters),null);
 adapters.set('/calendar',async()=> 'calendar');
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/calendar?calendarView=week&week=4',adapters).pathname,'/calendar');
 for(const [suffix,mobile,view,week,season,explicit] of [
  ['',false,'season',1,null,false],['',true,'week',1,null,false],
  ['?week=4',false,'week',4,null,true],['?calendarView=season&week=4',true,'season',1,null,false],
  ['?season=2&calendarView=week&week=8',false,'week',8,2,true],
  ['?season=0&calendarView=bad&week=99',true,'week',1,null,false]
 ]){
  const entry=calendarEntry(new URL(origin+'/calendar'+suffix),mobile);
  assert.equal(entry.view,view);assert.equal(entry.week,week);assert.equal(entry.season,season);
  assert.equal(entry.explicitWeek,explicit);assert.equal(entry.query.has('season'),season!==null);
  assert.equal(entry.query.has('week'),explicit);
 }
 assert.equal(calendarEntry(new URL(origin+'/calendar?lang=it&day=4'),false).query.toString(),'calendarView=season&lang=it');
});


test('NAV-PERSIST-01 numeric match identity requires a registered family; distinct IDs may navigate',async()=>{
 const adapters=registered(),family='/matches/:id';
 assert.equal(resolvePersistentTarget(origin+'/dashboard','/matches/42',adapters),null);
 adapters.set(family,async({url})=>url.pathname);
 for(const path of ['/matches/42','/matches/9007199254740991']){
  assert.equal(persistentFamily(path),family);
  assert.equal(resolvePersistentTarget(origin+'/dashboard',path,adapters).pathname,path);
 }
 for(const path of ['/matches/:id','/matches/01','/matches/0','/matches/9007199254740992','/matches/_shared','/matches/42/','/matches/%34%32','/api/matches/42','/players/_shared'])assert.equal(persistentFamily(path),null,path);
 assert.equal(resolvePersistentTarget(origin+'/matches/42','/matches/43',adapters).pathname,'/matches/43');
 assert.equal(resolvePersistentTarget(origin+'/matches/42','/matches/42#stats',adapters),null);
 const committed=[];
 const router=createNavigationCoordinator({adapters,commit:v=>committed.push(v),fallback:()=>assert.fail('unexpected fallback')});
 assert.equal(await router.navigate({from:origin+'/matches/42',to:'/matches/43'}),'committed');
 assert.equal(committed[0].prepared,'/matches/43');
});

test('NAV-PERSIST-01 embedded match JSON is inert, optional and bound to the exact ID',()=>{
 const script=(matchId)=>({tagName:'SCRIPT',type:'application/json',attributes:[{},{}],hasAttribute:()=>false,textContent:JSON.stringify({match:{matchId}})});
 const doc=(...nodes)=>({querySelectorAll:()=>nodes});
 const good=script('42');
 assert.equal(matchInitialScript(doc(),'/matches/42'),null);
 assert.equal(matchInitialScript(doc(good),'/matches/42'),good);
 assert.throws(()=>matchInitialScript(doc(good),'/matches/43'));
 assert.throws(()=>matchInitialScript(doc(good,good),'/matches/42'));
 assert.throws(()=>matchInitialScript(doc({...good,type:'text/javascript'}),'/matches/42'));
 assert.throws(()=>matchInitialScript(doc({...good,textContent:'not JSON'}),'/matches/42'));
});


test('NAV-PERSIST-01 public player identity requires its own registered numeric family',async()=>{
 const adapters=registered(),family='/players/:id';
 adapters.set('/players',async()=> 'directory');
 assert.equal(resolvePersistentTarget(origin+'/players','/players/42',adapters),null);
 adapters.set(family,async({url})=>url.pathname);
 for(const path of ['/players/42','/players/9007199254740991']){
  assert.equal(persistentFamily(path),family);
  assert.equal(resolvePersistentTarget(origin+'/players',path,adapters).pathname,path);
 }
 for(const path of ['/players/:id','/players/0','/players/01','/players/9007199254740992','/players/_shared','/players/42/','/players/%34%32','/api/players/42','/admin/players/preview/player'])assert.equal(persistentFamily(path),null,path);
 assert.equal(resolvePersistentTarget(origin+'/players/42','/players/42?view=stats',adapters),null);
 const committed=[];
 const router=createNavigationCoordinator({adapters,commit:v=>committed.push(v),fallback:()=>assert.fail('unexpected fallback')});
 assert.equal(await router.navigate({from:origin+'/players/42',to:'/players/43?view=history'}),'committed');
 assert.equal(committed[0].prepared,'/players/43');
});


test('NAV-PERSIST-01 Club Detail registers only canonical identities; intra-club paths remain locally owned',async()=>{
 const adapters=registered(),family='/clubs/:country/:id/:view';
 adapters.set('/clubs',async()=> 'directory');
 assert.equal(resolvePersistentTarget(origin+'/clubs','/clubs/it/1/overview',adapters),null);
 adapters.set(family,async({url})=>url.pathname);
 for(const country of ['it','eng','es','de','fr','pt','nl','br'])for(const id of [1,40])for(const view of ['overview','roster','fixtures','records','history']){
  const path='/clubs/'+country+'/'+id+'/'+view;
  assert.equal(clubRouteBase(path),'/clubs/'+country+'/'+id);
  assert.equal(persistentFamily(path),family);
  assert.equal(resolvePersistentTarget(origin+'/clubs',path,adapters).pathname,path);
 }
 for(const path of ['/clubs/it/1','/clubs/it/01/overview','/clubs/it/0/overview','/clubs/it/41/overview','/clubs/xx/1/overview','/clubs/IT/1/overview','/clubs/it/1/stats','/clubs/it/1/overview/','/clubs/_shared/index.html','/api/clubs/it/1/history','/clubs/it/%31/overview'])assert.equal(persistentFamily(path),null,path);
 assert.equal(resolvePersistentTarget(origin+'/clubs/it/1/overview','/clubs/it/1/roster',adapters),null);
 assert.equal(resolvePersistentTarget(origin+'/clubs/it/1/roster','/clubs/it/1/overview',adapters),null);
 assert.equal(resolvePersistentTarget(origin+'/clubs/it/1/roster','/clubs/it/2/roster',adapters).pathname,'/clubs/it/2/roster');
 const committed=[];
 const router=createNavigationCoordinator({adapters,commit:v=>committed.push(v),fallback:()=>assert.fail('unexpected fallback')});
 assert.equal(await router.navigate({from:origin+'/clubs/it/1/roster',to:'/clubs/it/2/history'}),'committed');
 assert.equal(committed[0].prepared,'/clubs/it/2/history');
});


test('NAV-PERSIST-01 only exact public Profile handles may join the registered adapter',()=>{
 const adapters=new Map([...registered(),['/profile/:username',async()=>null]]);
 for(const path of ['/profile/Agent01','/profile/agent_2','/profile/ABC','/profile/123456789012345678901234']){
  assert.equal(persistentFamily(path),'/profile/:username');
  assert.equal(resolvePersistentTarget(origin+'/dashboard',path,adapters)?.pathname,path);
  assert.equal(resolvePersistentTarget(origin+path,'/settings',new Map([...adapters,['/settings',async()=>null]]))?.pathname,'/settings');
 }
 for(const path of ['/profile/ab','/profile/a-b','/profile/1234567890123456789012345','/profile/Agent01/','/profile/%41gent01','/account','/inbox','/admin','/api/profiles/Agent01'])assert.equal(persistentFamily(path),null,path);
 assert.equal(resolvePersistentTarget(origin+'/profile/Agent01','/account',adapters),null);
 assert.equal(resolvePersistentTarget(origin+'/profile/Agent01','/profile/Second02?lang=it#record',adapters)?.href,origin+'/profile/Second02?lang=it#record');
});


test('NAV-PERSIST-01 public Profile document rejects protected, malformed and policy-incompatible payloads',()=>{
 const element=(tag,attrs,children=[])=>({tagName:tag,id:attrs.id||'',attributes:Object.entries(attrs),children,textContent:'',getAttribute:k=>attrs[k]??null,matches:()=>true,get firstElementChild(){return children[0]}});
 const fixture=()=>{
  const span=element('SPAN',{class:'app-skeleton-bar','aria-hidden':'true'});
  const heading=element('H1',{id:'user-profile-name',class:'app-page-title'},[span]);
  const status=element('P',{id:'user-profile-status',role:'status'});
  const root=element('SECTION',{id:'app-public-profile',class:'app-view app-user-profile','data-user-profile':'','aria-labelledby':'user-profile-name','aria-busy':'true'},[heading,status]);
  const refs=[{content:'no-referrer'}],robots=[{content:'noindex,nofollow'}];
  const doc={querySelectorAll:s=>s.includes('referrer')?refs:robots,querySelector:()=>null};
  return {root,refs,robots,doc,span,heading,status};
 };
 let f=fixture();assert.doesNotThrow(()=>validatePublicProfileDocument(f.doc,f.root));
 for(const mutate of [
  f=>f.refs.pop(),f=>f.refs[0].content='origin',f=>f.refs.push({content:'no-referrer'}),
  f=>f.robots[0].content='index,follow',f=>f.robots.push({content:'noindex,nofollow'}),
  f=>f.doc.querySelector=()=>({}),f=>f.span.attributes.push(['style','background:url(https://example.invalid)']),
  f=>f.heading.textContent='Injected identity',f=>f.status.children.push(element('SCRIPT',{})),
  f=>f.root.children.push(element('DIV',{})),f=>f.root.textContent='Unexpected text'
 ]){
  f=fixture();mutate(f);assert.throws(()=>validatePublicProfileDocument(f.doc,f.root));
 }
});

import {createTrainingDraft,editGroupDraft,groupDraftDirty,trainingGroupRows,normalizeGroupName} from '../assets/training-group-model.mjs';
test('D13 Group draft immutable edits, cap, read-only, occupied custom transitions and preserved individual settings',()=>{
 const snapshot={"authority":{"canRead":true,"canEdit":true},"configuration":{"status":"ready","groups":[{"id":"goalkeepers","name":"Goalkeepers","program":"Goalkeeping","permanent":true},{"id":"defenders","name":"Defenders","program":"Defending","permanent":true},{"id":"midfielders","name":"Midfielders","program":"Midfield Play","permanent":true},{"id":"forwards","name":"Forwards","program":"Attacking","permanent":true}],"assignments":[{"playerId":1,"groupId":"forwards","individual":{"mode":"Focus","attribute":"shooting"}},{"playerId":2,"groupId":"goalkeepers","individual":{"mode":"Position","position":"GK"}}]},"roster":[{"id":1,"primaryPosition":"ST","displayName":"A. Player"},{"id":2,"primaryPosition":"GK","displayName":"B. Player"}],"catalog":{"programs":[{"id":"General Training"},{"id":"Goalkeeping"},{"id":"Defending"},{"id":"Midfield Play"},{"id":"Attacking"},{"id":"Ball Control"},{"id":"Passing"},{"id":"Crossing"},{"id":"Finishing"},{"id":"Aerial Play"},{"id":"Defensive Duels"},{"id":"Tactical Awareness"},{"id":"Decision Making"},{"id":"Playing Under Pressure"},{"id":"Defensive Organisation"},{"id":"Speed Training"},{"id":"Strength Training"},{"id":"Endurance Training"},{"id":"Agility Training"},{"id":"Shot Stopping"},{"id":"Handling"},{"id":"Goalkeeping Positioning"},{"id":"Aerial Command"}]}};
 const base=createTrainingDraft(snapshot),programs=snapshot.catalog.programs,key='custom-00000000-0000-4000-8000-000000000001';
 const edit=(d,a)=>editGroupDraft(d,a,programs,true,snapshot.roster);
 const added=edit(base,{type:'create',groupId:key,name:' Cafe\\u0301 '.replace('\\u0301','\u0301')});
 assert.equal(added.groups.at(-1).name,'Café');assert.equal(added.groups.at(-1).program,'General Training');assert.equal(base.groups.length,4);assert.ok(groupDraftDirty(base,added));
 const moved=edit(edit(added,{type:'program',groupId:key,program:'Passing'}),{type:'move',playerId:1,groupId:key});
 assert.equal(moved.assignments.length,2);assert.equal(moved.assignments[0].individual.attribute,'shooting');assert.equal(base.assignments[0].groupId,'forwards');
 const renamed=edit(moved,{type:'rename',groupId:key,name:'Other'});
 assert.equal(renamed.groups.at(-1).name,'Other');assert.deepEqual(renamed.assignments,moved.assignments);
 const deleted=edit(moved,{type:'delete',groupId:key});assert.equal(deleted.groups.length,4);
 assert.equal(deleted.assignments[0].groupId,'forwards');assert.deepEqual(deleted.assignments[0].individual,moved.assignments[0].individual);
 assert.equal(moved.groups.at(-1).name,'Café');assert.equal(moved.assignments[0].groupId,key);
 assert.throws(()=>editGroupDraft(moved,{type:'delete',groupId:key},programs,true,[]));
 const emptied=edit(moved,{type:'move',playerId:1,groupId:'forwards'});assert.equal(edit(emptied,{type:'rename',groupId:key,name:'Other'}).groups.at(-1).name,'Other');assert.equal(edit(emptied,{type:'delete',groupId:key}).groups.length,4);
 assert.throws(()=>edit(base,{type:'delete',groupId:'defenders'}));assert.throws(()=>edit(base,{type:'create',groupId:key,name:'defenders'}));assert.throws(()=>edit(base,{type:'program',groupId:'forwards',program:'Passing'}));assert.throws(()=>edit(base,{type:'move',playerId:999,groupId:'forwards'}));assert.throws(()=>editGroupDraft(base,{type:'move',playerId:1,groupId:'defenders'},programs,false));
 assert.throws(()=>createTrainingDraft({...snapshot,authority:{canRead:false}}));assert.throws(()=>normalizeGroupName('a'.repeat(33)));assert.throws(()=>normalizeGroupName('bad\\nname'.replace('\\n','\n')));
 let max=base;for(let i=1;i<=4;i++)max=edit(max,{type:'create',groupId:'custom-00000000-0000-4000-8000-00000000000'+i,name:'Group '+i});assert.equal(max.groups.length,8);assert.throws(()=>edit(max,{type:'create',groupId:'custom-00000000-0000-4000-8000-000000000005',name:'Group 5'}));
 assert.equal(trainingGroupRows(base,snapshot.roster)[1].players.length,0);assert.equal(trainingGroupRows(base,snapshot.roster)[0].players[0].id,2);
});

test('D13 private Training route is separate from all public Club Detail views',()=>{
 for(const country of countries)for(const id of [1,40]){
  const path=buildRoute({kind:'club-training',country,id});
  assert.equal(path,'/clubs/'+country+'/'+id+'/training');
  assert.equal(parseRoute(path).kind,'club-training');
  assert.equal(canonicalizeRoute(path+'/'),path);
  assert.equal(clubRouteBase(path),null);
  assert.equal(persistentFamily(path),null);
 }
 assert.equal(clubViews.includes('training'),false);
 assert.equal(parseRoute('/clubs/it/41/training'),null);
 assert.throws(()=>buildRoute({kind:'club',country:'it',id:1,view:'training'}));
});

import {individualChoices,editIndividualDraft,individualKey,trainingIndividualRows,nextIndividualSort} from '../assets/training-group-model.mjs';
test('D13 Individual natural targets, canonical attributes, caps, atomic union and view sorting',()=>{
 const player={"id":42,"displayName":"Synthetic Player","nationality":"ITA","age":20,"primaryPosition":"ST","secondaryPositions":["RW"],"attributes":{"passing":99,"technique":50,"dribbling":50,"shooting":84,"crossing":50,"tackling":50,"marking":50,"heading":50,"vision":50,"positioning":50,"decisions":50,"composure":50,"speed":50,"strength":50,"stamina":50,"agility":50,"gk_reflexes":50,"gk_handling":50,"gk_positioning":50,"gk_aerial":50}},draft={"groups":[{"id":"forwards"}],"assignments":[{"playerId":42,"groupId":"forwards","individual":{"mode":"Position","position":"ST"}}]};
 const groups=individualChoices(player);assert.deepEqual(groups.map(g=>g.category),['position','technical','mental','physical','goalkeeping']);assert.deepEqual(groups[0].options.map(o=>o.key),['Position:ST','Position:RW']);assert.equal(groups.flatMap(g=>g.options).length,22);assert.equal(groups[1].options[0].disabled,true);assert.equal(groups[1].options[3].value,84);
 const focused=editIndividualDraft(draft,player,'Focus:shooting',true);assert.deepEqual(focused.assignments[0],{playerId:42,groupId:'forwards',individual:{mode:'Focus',attribute:'shooting'}});assert.equal(focused.groups,draft.groups);assert.equal(draft.assignments[0].individual.mode,'Position');
 const switched=editIndividualDraft(focused,player,'Position:RW',true);assert.deepEqual(switched.assignments[0].individual,{mode:'Position',position:'RW'});assert.equal(individualKey(switched.assignments[0].individual),'Position:RW');
 for(const key of ['Position:CB','Focus:passing','Focus:invented'])assert.throws(()=>editIndividualDraft(draft,player,key,true));assert.throws(()=>editIndividualDraft(draft,player,'Focus:shooting',false));assert.throws(()=>editIndividualDraft(draft,{...player,id:999},'Position:ST',true));assert.throws(()=>individualChoices({...player,attributes:{}}));
 assert.equal(trainingIndividualRows(focused,[player],'Focus').length,1);assert.equal(trainingIndividualRows(focused,[player],'Position').length,0);
 const keeper={...player,id:3,displayName:'A Keeper',primaryPosition:'GK',secondaryPositions:[],age:30},pair={...draft,assignments:[...draft.assignments,{playerId:3,groupId:'goalkeepers',individual:{mode:'Position',position:'GK'}}]};assert.equal(trainingIndividualRows(pair,[player,keeper])[0].player.id,3);assert.equal(trainingIndividualRows(pair,[player,keeper],'all','age','asc')[0].player.id,42);assert.deepEqual(nextIndividualSort(null,'desc','name'),{sort:'name',order:'desc'});assert.deepEqual(nextIndividualSort('name','desc','name'),{sort:'name',order:'asc'});assert.deepEqual(nextIndividualSort('name','asc','name'),{sort:null,order:'desc'});assert.throws(()=>individualChoices({...player,secondaryPositions:['BAD']}));
});

import {trainingSavePayload,reconcileTrainingDraft} from '../assets/training-group-model.mjs';
test('D13 three-way merge keeps independent edits and explicitly resolves competing fields',()=>{
 const ids=['goalkeepers','defenders','midfielders','forwards'],programs=['General Training','Goalkeeping','Defending','Midfield Play','Attacking','Ball Control','Passing','Crossing','Finishing','Aerial Play','Defensive Duels','Tactical Awareness','Decision Making','Playing Under Pressure','Defensive Organisation','Speed Training','Strength Training','Endurance Training','Agility Training','Shot Stopping','Handling','Goalkeeping Positioning','Aerial Command'].map(id=>({id}));
 const attrs=Object.fromEntries(['speed','strength','stamina','agility','passing','technique','dribbling','shooting','crossing','tackling','marking','heading','vision','positioning','decisions','composure','gk_reflexes','gk_handling','gk_positioning','gk_aerial'].map(k=>[k,50]));
 const original={clubKey:'IT-1',authority:{canRead:true,canEdit:true},version:{token:'a'.repeat(64),worldEpoch:'b'.repeat(64)},catalog:{programs},roster:[{id:1,displayName:'One',primaryPosition:'ST',secondaryPositions:['RW'],affiliationToken:'one',attributes:attrs}],configuration:{status:'ready',groups:ids.map((id,i)=>({id,name:id,permanent:true,program:programs[i+1].id})),assignments:[{playerId:1,groupId:'forwards',individual:{mode:'Position',position:'ST'}}]}};
 const local=createTrainingDraft(original);local.assignments[0].groupId='defenders';local.assignments[0].individual={mode:'Focus',attribute:'shooting'};
 const latest=structuredClone(original);latest.version.token='c'.repeat(64);latest.configuration.groups[0].program='Passing';
 let merged=reconcileTrainingDraft(original,local,latest);assert.equal(merged.conflicts.length,0);assert.equal(merged.draft.groups[0].program,'Passing');assert.equal(merged.draft.assignments[0].groupId,'defenders');assert.equal(merged.draft.assignments[0].individual.attribute,'shooting');
 latest.configuration.assignments[0].groupId='midfielders';merged=reconcileTrainingDraft(original,local,latest);assert.equal(merged.conflicts[0].id,'member:1');assert.equal(reconcileTrainingDraft(original,local,latest,{'member:1':'local'}).draft.assignments[0].groupId,'defenders');
 latest.roster[0].attributes.shooting=99;merged=reconcileTrainingDraft(original,local,latest,{'member:1':'server'});assert.deepEqual(merged.draft.assignments[0].individual,{mode:'Position',position:'ST'});
 latest.roster[0].affiliationToken='new';merged=reconcileTrainingDraft(original,local,latest);assert.deepEqual(merged.draft.assignments,latest.configuration.assignments);assert.equal(merged.notices.length,2);
 latest.version.worldEpoch='d'.repeat(64);assert.equal(reconcileTrainingDraft(original,local,latest).reset,true);
 const payload=trainingSavePayload(original,local);assert.equal(payload.expectedVersion,original.version.token);assert.equal(Object.hasOwn(payload.configuration.groups[0],'permanent'),false);assert.equal(Object.hasOwn(payload.configuration.assignments[0],'affiliationToken'),false);
});

test('D13 group removal, structural conflict and reset reconciliation cannot resurrect old affiliation',()=>{
 const ids=['goalkeepers','defenders','midfielders','forwards'],programs=['General Training','Goalkeeping','Defending','Midfield Play','Attacking','Ball Control','Passing','Crossing','Finishing','Aerial Play','Defensive Duels','Tactical Awareness','Decision Making','Playing Under Pressure','Defensive Organisation','Speed Training','Strength Training','Endurance Training','Agility Training','Shot Stopping','Handling','Goalkeeping Positioning','Aerial Command'].map(id=>({id}));
 const attributes=Object.fromEntries(['speed','strength','stamina','agility','passing','technique','dribbling','shooting','crossing','tackling','marking','heading','vision','positioning','decisions','composure','gk_reflexes','gk_handling','gk_positioning','gk_aerial'].map(k=>[k,50]));
 const extra={id:'custom-00000000-0000-4000-8000-000000000001',name:'Custom',permanent:false,program:'General Training'};
 const original={clubKey:'IT-1',authority:{canRead:true,canEdit:true},version:{token:'a'.repeat(64),worldEpoch:'b'.repeat(64)},catalog:{programs},roster:[{id:1,displayName:'One',primaryPosition:'ST',secondaryPositions:[],affiliationToken:'old',attributes}],configuration:{status:'ready',groups:[...ids.map((id,i)=>({id,name:id,permanent:true,program:programs[i+1].id})),extra],assignments:[{playerId:1,groupId:'forwards',individual:{mode:'Position',position:'ST'}}]}};
 const local=createTrainingDraft(original);local.assignments[0].groupId=extra.id;
 const latest=structuredClone(original);latest.configuration.groups.pop();latest.version.token='c'.repeat(64);
 let result=reconcileTrainingDraft(original,local,latest);assert.equal(result.conflicts[0].id,'missing:1');assert.equal(result.draft.assignments[0].groupId,'forwards');
 result=reconcileTrainingDraft(original,local,latest,{'missing:1':'defenders'});assert.equal(result.conflicts.length,0);assert.equal(result.draft.assignments[0].groupId,'defenders');
 latest.roster[0].affiliationToken='reentry';result=reconcileTrainingDraft(original,local,latest);assert.equal(result.conflicts.length,0);assert.equal(result.draft.assignments[0].groupId,'forwards');assert.equal(result.notices.length,2);
 const removed=structuredClone(latest);removed.roster=[];removed.configuration.assignments=[];result=reconcileTrainingDraft(original,local,removed);assert.equal(result.draft.assignments.length,0);assert.equal(result.notices.length,1);
 const local2=createTrainingDraft(original);for(let n=2;n<=4;n++)local2.groups.push({...extra,id:'local-'+n,name:'Local '+n});
 const server2=structuredClone(original);server2.configuration.groups.push({...extra,id:'remote-2',name:'Remote 2'});result=reconcileTrainingDraft(original,local2,server2);assert.equal(result.conflicts.some(x=>x.id==='layout'),true);
 result=reconcileTrainingDraft(original,local2,server2,{layout:'server'});assert.equal(result.conflicts.length,0);assert.equal(result.draft.groups.length,6);
});

import {trainingProgramLabel} from '../assets/training-group-model.mjs';
test('D13 catalog translations preserve canonical IDs in all five locales',()=>{
 const ids=["General Training","Goalkeeping","Defending","Midfield Play","Attacking","Ball Control","Passing","Crossing","Finishing","Aerial Play","Defensive Duels","Tactical Awareness","Decision Making","Playing Under Pressure","Defensive Organisation","Speed Training","Strength Training","Endurance Training","Agility Training","Shot Stopping","Handling","Goalkeeping Positioning","Aerial Command"];
 for(const locale of ['en','de','es','fr','it']){
  const labels=ids.map(id=>trainingProgramLabel(id,locale));
  assert.equal(labels.length,23);assert.equal(new Set(labels).size,23);assert.ok(labels.every(Boolean));
  if(locale==='en')assert.deepEqual(labels,ids);
 }
 assert.equal(trainingProgramLabel('General Training','it'),'Allenamento generale');
 assert.equal(trainingProgramLabel('Passing','fr'),'Passes');
 assert.equal(trainingProgramLabel('Passing','unknown'),'Passing');
});
test('D13 isolated browser model benchmark: 256 clubs, 6400 synthetic players',()=>{
 const ids=['goalkeepers','defenders','midfielders','forwards'],programs=["General Training","Goalkeeping","Defending","Midfield Play","Attacking","Ball Control","Passing","Crossing","Finishing","Aerial Play","Defensive Duels","Tactical Awareness","Decision Making","Playing Under Pressure","Defensive Organisation","Speed Training","Strength Training","Endurance Training","Agility Training","Shot Stopping","Handling","Goalkeeping Positioning","Aerial Command"].map(id=>({id}));
 const attributes=Object.fromEntries(['speed','strength','stamina','agility','passing','technique','dribbling','shooting','crossing','tackling','marking','heading','vision','positioning','decisions','composure','gk_reflexes','gk_handling','gk_positioning','gk_aerial'].map(k=>[k,50]));
 const start=Date.now();let players=0,bytes=0;
 for(let club=0;club<256;club++){
  const roster=Array.from({length:25},(_,i)=>({id:club*25+i+1,displayName:'Fixture '+i,nationality:'ITA',age:18+i%12,primaryPosition:['GK','CB','CM','ST'][i%4],secondaryPositions:[],attributes,affiliationToken:'fixture-'+club+'-'+i}));
  const snapshot={clubKey:'fixture-'+club,authority:{canRead:true,canEdit:true},version:{token:'a'.repeat(64),worldEpoch:'b'.repeat(64)},catalog:{programs},roster,configuration:{status:'ready',groups:ids.map((id,i)=>({id,name:id,permanent:true,program:programs[i+1].id})),assignments:roster.map((p,i)=>({playerId:p.id,groupId:ids[i%4],individual:{mode:'Position',position:p.primaryPosition}}))}};
  const base=createTrainingDraft(snapshot),moved=editGroupDraft(base,{type:'move',playerId:roster[0].id,groupId:'defenders'},programs,true);
  const local=editIndividualDraft(moved,roster[0],'Focus:shooting',true);
  const latest={...snapshot,version:{...snapshot.version,token:'c'.repeat(64)}};
  const merged=reconcileTrainingDraft(snapshot,local,latest);
  assert.equal(merged.conflicts.length,0);assert.equal(trainingGroupRows(merged.draft,roster).reduce((n,g)=>n+g.players.length,0),25);
  assert.equal(trainingIndividualRows(merged.draft,roster,'Focus').length,1);assert.equal(merged.draft.assignments[0].groupId,'defenders');
  const payload=JSON.stringify(trainingSavePayload(latest,merged.draft));assert.ok(payload.length<256*1024);bytes+=payload.length;players+=roster.length;
 }
 assert.equal(players,6400);console.log('D13 model synthetic benchmark: 256 clubs, '+players+' players, '+(Date.now()-start)+'ms, '+bytes+' ASCII payload bytes (aggregate, not per request)');
});
