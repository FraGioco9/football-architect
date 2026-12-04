import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {renderViewSkeleton,viewSkeletonFirstPaint,viewSkeletonScript} from '../tools/competition-view-skeletons.mjs';

const require=createRequire(import.meta.url);
const rulesView=require('../assets/competition-rules-view.js');
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const manifest=JSON.parse(read('competitions/_shared/manifest.json'));

test('PAGE-LOAD-03C: all 18 routes publish canonical Rules and view-specific reserved shells',()=>{
 assert.equal(manifest.competitions.length,18);
 for(const definition of manifest.competitions){
  const slug=definition.slug,html=read('competitions/'+slug+'/index.html');
  assert.ok(html.includes('<section id="competition-panel-rules"'),slug+' first-paint Rules panel');
  assert.ok(html.includes(rulesView.renderRules(definition,'en')),slug+' exact canonical static Rules content');
  assert.equal((html.match(/id="competition-tab-(?:standings|postseason|fixtures|stats|history|rules|awards)"/g)||[]).length,7,slug+' permanent tabs');
  for(const view of ['stats','history','awards']){
   assert.ok(html.includes('id="competition-panel-'+view+'"'),slug+' permanent '+view+' panel');
   assert.ok(html.includes(renderViewSkeleton(definition,view)),slug+' '+view+' first-paint reserved layout');
   assert.ok(html.includes(viewSkeletonScript(view)),slug+' '+view+' canonical parser-time bootstrap');
  }
  assert.equal((html.match(/data-view-skeleton-first-paint=/g)||[]).length,3,slug+' three parser-time view bootstraps');
  assert.equal((html.match(/data-fc-competition-selected-panel-first-paint/g)||[]).length,1,slug+' parser-time selected panel correction');
  for(const marker of ['competition-tabs-scroll-first-paint','competition-preboot','postseason-first-paint-ready','rewards-first-paint-ready']){
   assert.equal(html.split('data-fc-'+marker).length-1,1,slug+' one canonical '+marker);
  }
  assert.doesNotMatch(html,/data-fa-(?:competition-(?:selected-panel-first-paint|tabs-scroll-first-paint|preboot)|postseason-first-paint-ready|rewards-first-paint-ready)/,slug+' no retired bootstrap markers');
 }
});

test('PAGE-LOAD-03C: neutral fallback and all competition routes restore canonical tab scroll before hydration',()=>{
 const script=html=>html.match(/<script data-fc-competition-tabs-scroll-first-paint>([\s\S]*?)<\/script>/)?.[1];
 const neutral=script(read('competitions/_shared/index.html'));
 assert.ok(neutral);
 for(const definition of manifest.competitions)
  assert.equal(script(read('competitions/'+definition.slug+'/index.html')),neutral,definition.slug+' identical scroll bootstrap');
 const key='football-conductor:competition-tabs-scroll:/competitions/it-1',legacyKey=key.replace('football-conductor:','football-architect:');
 const run=({saved,legacy,denyRead=false,denyWrite=false,pathname='/competitions/it-1/rewards'}={})=>{
  const stored=new Map(),writes=[],tabs={scrollLeft:0,scrollWidth:300,clientWidth:100,dataset:{}};
  if(saved!==undefined)stored.set(key,saved);
  if(legacy!==undefined)stored.set(legacyKey,legacy);
  const sessionStorage={
   getItem(name){if(denyRead)throw Error('storage denied');return stored.get(name)??null;},
   setItem(name,value){if(denyWrite)throw Error('storage denied');writes.push(name);stored.set(name,value);},
   removeItem(name){stored.delete(name);}
  };
  runInNewContext(neutral,{document:{querySelector:selector=>selector==='.app-competition-tabs'?tabs:null},location:{pathname},sessionStorage});
  assert.ok(writes.every(name=>name===key));
  return {tabs,stored,writes};
 };
 const canonical=run({saved:'40',legacy:'70'});
 assert.equal(canonical.tabs.scrollLeft,40);
 assert.deepEqual(canonical.tabs.dataset,{canScrollLeft:'true',canScrollRight:'true'});
 assert.deepEqual(canonical.writes,[]);
 const migrated=run({saved:' ',legacy:'300'});
 assert.equal(migrated.tabs.scrollLeft,200);
 assert.equal(migrated.tabs.dataset.canScrollRight,'false');
 assert.equal(migrated.stored.get(key),'300');
 assert.equal(migrated.stored.has(legacyKey),false);
 assert.equal(run({saved:'-1',legacy:'NaN'}).tabs.scrollLeft,0);
 assert.equal(run({saved:'0',legacy:'70'}).tabs.scrollLeft,0);
 const denied=run({legacy:'70',denyWrite:true});
 assert.equal(denied.tabs.scrollLeft,70);
 assert.equal(denied.stored.get(legacyKey),'70');
 assert.equal(run({denyRead:true}).tabs.scrollLeft,0);
 assert.equal(run({saved:'35',pathname:'/competitions/it-1/standings'}).tabs.scrollLeft,35);
});

test('QA-11: all generated competition templates expose accessible loading Stats controls',()=>{
 for(const definition of manifest.competitions){
  const html=read('competitions/'+definition.slug+'/index.html');
  for(const mode of ['overview','teams','players']){
   const marker='<template data-competition-skeleton="stats-'+mode+'">';
   const start=html.indexOf(marker),end=html.indexOf('</template>',start);
   assert.ok(start>=0&&end>start,definition.slug+' '+mode+' exists');
   const section=html.slice(start,end);
   assert.ok(!section.includes('data-competition-skeleton-root="stats-'+mode+'" aria-hidden="true"'),definition.slug+' nav accessible');
   assert.equal((section.match(/data-stats-view=/g)||[]).length,3,definition.slug+' nav buttons');
   assert.ok(!section.includes('disabled aria-pressed='),definition.slug+' buttons enabled');
   assert.ok(section.includes('aria-hidden="true"'),definition.slug+' placeholder values decorative');
  }
 }
});
test('PAGE-LOAD-03C: parser-time selected view exclusively unhides its panel',()=>{
 const html=read('competitions/it-1/index.html');
 const startTag='<script data-fc-competition-selected-panel-first-paint>';
 const start=html.indexOf(startTag);
 const code=start<0?'':html.slice(start+startTag.length,html.indexOf('</script>',start));
 assert.ok(code,'the static parser-time view selector must exist');
 for(const view of ['standings','postseason','fixtures','stats','history','rules','awards']){
  const panels=['standings','postseason','fixtures','stats','history','rules','awards'].map(id=>({id:'competition-panel-'+id,hidden:id!=='standings'}));
  const document={documentElement:{dataset:{competitionView:view}},querySelectorAll:()=>panels};
  runInNewContext(code,{document});
  assert.deepEqual(panels.filter(p=>!p.hidden).map(p=>p.id),['competition-panel-'+view],view+' only its view visible');
 }
});

test('QA-11: parser-time Stats shell switches via click and keyboard before hydration',()=>{
 const handlers={},events=[];let current='overview',focused=null;
 const button=id=>({dataset:{statsView:id},closest(sel){
  if(sel==='[data-stats-view]')return this;
  if(sel==='[data-competition-skeleton-root]')return {dataset:{competitionSkeletonRoot:'stats-'+current}};
  return null;
 }});
 const panel={dataset:{},hidden:true,addEventListener(name,fn){handlers[name]=fn},
  dispatchEvent(event){events.push(event.detail)},
  querySelector(sel){
   if(sel==='[data-competition-skeleton-root]')return {dataset:{competitionSkeletonRoot:'stats-'+current},replaceWith(node){current=node.mode}};
   const found=sel.match(/data-stats-view="(overview|teams|players)"/);
   return found?{focus(){focused=found[1]}}:null;
  }};
 const document={getElementById:()=>panel,querySelector(sel){
  const found=sel.match(/stats-(overview|teams|players)/);
  return found?{content:{cloneNode:()=>({mode:found[1]})}}:null;
 },documentElement:{dataset:{competitionView:'stats'},removeAttribute(){}}};
 class CustomEvent{constructor(type,opts){this.type=type;this.detail=opts.detail}}
 runInNewContext('('+viewSkeletonFirstPaint.toString()+')("stats")',{document,window:{},CustomEvent});
 handlers.click({target:button('teams')});assert.equal(current,'teams');
 assert.equal(panel.dataset.fcStatsSelectedView,'teams');
 assert.equal(Object.hasOwn(panel.dataset,'faStatsSelectedView'),false);
 handlers.keydown({target:button('teams'),key:'ArrowRight',preventDefault(){}});
 assert.equal(current,'players');assert.equal(focused,'players');
 handlers.keydown({target:button('players'),key:'Home',preventDefault(){}});
 assert.equal(current,'overview');assert.deepEqual(events,['teams','players','overview']);
});
function inspectHistoryPrepaint({debugEnabled,devSeason,progress}){
 let removed=0,emptyShown=0;
 const rows=Array.from({length:1},(_,i)=>({dataset:{skeletonArchiveRow:String(i)},hidden:false,cloneNode(){return {dataset:{...this.dataset},hidden:false,cloneNode:this.cloneNode}}}));
 const archive={children:rows,querySelector:()=>rows[0],querySelectorAll:()=>[...rows],append:row=>rows.push(row)};
 const skeleton={dataset:{skeletonLastLeagueDay:'56',skeletonLeagueRounds:'30'},remove:()=>{removed++},replaceWith:()=>{},querySelector:sel=>sel==='.app-history-dev-archive'?archive:null};
 const empty={removeAttribute:()=>{emptyShown++}};
 const panel={hidden:true,querySelector:sel=>sel==='[data-competition-skeleton-root]'?skeleton:sel==='[data-history-empty]'?empty:null};
 const document={documentElement:{dataset:{fcDevSeasons:'1,2,3,4',fcDevCurrentSeason:String(devSeason),competitionView:'history'},removeAttribute:()=>{}},getElementById:()=>panel,querySelector:()=>({content:{cloneNode:()=>({})}})};
 const window={fcDebugEnabled:debugEnabled,...(progress?{fcFixturesInitialProgress:progress}:{})};
 runInNewContext('('+viewSkeletonFirstPaint.toString()+')("history")',{document,window});
 return {removed,emptyShown,rows:rows.map(row=>row.hidden)};
}

test('PAGE-LOAD-03C: Debug OFF uses the global world, never stale local Season 0',()=>{
 const actual=inspectHistoryPrepaint({debugEnabled:false,devSeason:0,progress:{currentSeason:2,day:1}});
 assert.equal(actual.removed,0,'pending global History remains in its reserved structure');
 assert.equal(actual.emptyShown,0,'local Season 0 never leaks into public History');
 assert.deepEqual(actual.rows,[false],'global Season 2 reserves one completed season');
});

test('PAGE-LOAD-03C: unknown public clock remains pending; isolated Season 0 may be empty',()=>{
 const unknown=inspectHistoryPrepaint({debugEnabled:false,devSeason:0});
 assert.equal(unknown.removed,0);
 assert.equal(unknown.emptyShown,0,'unknown public season is not confirmed empty');
 assert.deepEqual(unknown.rows,[false],'unknown clock keeps exactly one archive row until completed-season count is known');
 const isolated=inspectHistoryPrepaint({debugEnabled:true,devSeason:0});
 assert.equal(isolated.removed,1,'explicit isolated Season 0 has a confirmed static-empty state');
 assert.equal(isolated.emptyShown,1);
});

test('PAGE-LOAD-03C: loading lifecycle shares the same isolated/public History rule',()=>{
 const source=read('assets/standings-loading.js');
 assert.match(source,/if\(view==='history'&&preview&&season===0\)/);
 assert.match(source,/knownSeason=\(preview\?/);
 assert.doesNotMatch(source,/season===0\|\|root\.fcDebugEnabled===false/);
});

test('QA-05: the real History panel and its skeleton paint before other competition panels',()=>{
 for(const competition of manifest.competitions){
  const html=read('competitions/'+competition.slug+'/index.html');
  const history=html.indexOf('id="competition-panel-history"');
  const standings=html.indexOf('id="competition-panel-standings"');
  const skeleton=html.indexOf('data-competition-skeleton-root="history-preview"',history);
  const ready=html.indexOf('data-fc-history-first-paint-ready',history);
  assert.equal((html.match(/data-fc-history-first-paint-ready/g)||[]).length,1,competition.slug+' exactly one canonical History first-paint marker');
  assert.doesNotMatch(html,/data-fa-history-first-paint-ready/,competition.slug+' no retired History first-paint marker');
  assert.ok(history>0&&history<skeleton&&skeleton<ready&&ready<standings,
   competition.slug+' true History skeleton is revealed before Standings HTML');
  const preview=renderViewSkeleton(competition,'history');
  assert.ok(html.slice(history,standings).includes(preview),competition.slug+' sole History skeleton reserves the actual panel geometry');
  assert.ok(html.slice(history,standings).includes('document.getElementById("competition-panel-history").hidden=false'),
   competition.slug+' parser-time History panel is unhidden before the other tabs');
  assert.equal((html.match(/id="competition-panel-history"/g)||[]).length,1,competition.slug+' exactly one real History panel');
  assert.doesNotMatch(html,/app-history-first-paint|data-fa-history-early-ready|data-fa-history-early-handoff/,
   competition.slug+' never uses a temporary History shell and a synchronous handoff');
  assert.doesNotMatch(html,/historyFinalLeagueTable|app-view-skeleton-history-table/,
   competition.slug+' no History final table skeleton');
  assert.doesNotMatch(html,/data-fa-competition-(?:prepaint|shell)/,competition.slug+' no retired prepaint/shell contract');
  const css=html.match(/<style data-fc-competition-shell>([^<]+)<\/style>/)?.[1]||'';
  const visibilityGuard='html[data-fc-competition-prepaint]:not([data-competition-view="history"]) .fc-shell-content-scroll{opacity:0}';
  assert.ok(css.includes(visibilityGuard),competition.slug+' History must not be blocked by the opacity prepaint gate');
  assert.ok(css.includes('html[data-competition-view]:not([data-fc-competition-prepaint]):not([data-nav01-fragment="pending"]) .fc-shell-content-scroll{opacity:1;visibility:visible}'),
   competition.slug+' must reveal the scroll pane after prepaint, except while fragment alignment is pending');
  assert.ok(!css.includes(' body{visibility:hidden}'),competition.slug+' never hides the entire body during prepaint');
  assert.ok(!css.includes('html[data-fc-competition-prepaint] body{visibility:hidden}'),
   competition.slug+' no blanket body hiding');
  assert.ok(html.indexOf('id="competition-tab-history"')<history,competition.slug+' static tabs precede History content');
 }
 assert.doesNotMatch(read('competitions/_shared/index.html'),/historyFinalLeagueTable|app-view-skeleton-history-table/);
 assert.doesNotMatch(read('assets/authoritative-history.mjs'),/section\.append\(table\)|make\('table'\)|Final league table/);
});

test('QA-05: standings runtime remains scoped when History is parsed first',()=>{
 const runtime=read('assets/competition-page.js');
 assert.match(runtime,/document\.querySelector\("#competition-panel-standings > \.app-world-standings"\)/);
 assert.match(runtime,/document\.querySelector\('#competition-panel-standings > \.app-world-standings'\)/);
 assert.doesNotMatch(runtime,/document\.querySelector\(["']\.app-world-standings["']\)/,
  'History archive must never be mistaken for the standings host');
});

// QA-05 V02/V08: remove even dormant Hall markup; shrink History cards locally.
test('QA-05: no generated History panel contains Hall of Champions, mobile cards can shrink',()=>{
 const css=read('assets/app.css');
 assert.match(css,/@media\(max-width:620px\)\{[\s\S]*?#competition-panel-history \.app-competition-stat-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
 assert.match(css,/#competition-panel-history #app-history-records\{/);
 for(const competition of manifest.competitions){
  const html=read('competitions/'+competition.slug+'/index.html');
  assert.doesNotMatch(html,/historyHallOfChampions|app-view-skeleton-champion/,competition.slug+' no Hall skeleton');
 }
});

 test('#983 Dashboard and player append pending paths preserve stable controls without visible loading text',()=>{
 const dashboard=read('assets/dashboard-overview.mjs'),css=read('assets/dashboard-overview.css'),players=read('assets/players-directory.js');
 assert.ok(dashboard.includes("else pendingClock();"));
 assert.ok(dashboard.includes("world=null;verified=null;pendingClock()"));
 assert.ok(dashboard.includes("for(const el of Object.values(lists)){el.replaceChildren();el.setAttribute('aria-busy','true')}"));
 assert.ok(!dashboard.includes("write('note','world',t('loading'))"));
 assert.ok(css.includes('.fc-dashboard-list[aria-busy="true"]>.fc-dashboard-placeholder{display:none!important}'));
 assert.ok(players.includes('loadMore.hidden=false;loadMore.disabled=true;loadMore.textContent=t.loadMore;return;'));
 assert.ok(players.includes('announceAppend(locale().appendLoading)'));
 });
