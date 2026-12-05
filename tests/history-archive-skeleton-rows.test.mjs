import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {DEBUG_MODE_BOOTSTRAP,DEBUG_SEASON_BOOTSTRAP} from '../tools/dev-preview-artifact.mjs';
import {renderViewSkeleton,viewSkeletonScript} from '../tools/competition-view-skeletons.mjs';

// #983: archive rows are never built before an authoritative result.
test('History pending controls are neutral and no archive is guessed',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../competitions/_shared/manifest.json',import.meta.url),'utf8'));
 for(const definition of manifest.competitions)for(const variant of ['history-preview','history-authoritative']){
  const markup=renderViewSkeleton(definition,'history',variant);
  assert.equal((markup.match(/disabled tabindex="-1" aria-pressed="false"/g)||[]).length,2);
  assert.doesNotMatch(markup,/app-skeleton-bar|app-history-record-group|app-history-dev-archive|data-skeleton-archive-row|aria-hidden="true"/);
 }
 const loading=readFileSync(new URL('../assets/standings-loading.js',import.meta.url),'utf8');
 const firstPaint=readFileSync(new URL('../assets/competition-first-paint.mjs',import.meta.url),'utf8');
 for(const src of [loading,firstPaint])assert.doesNotMatch(src,/skeletonArchiveRow|skeletonLastLeagueDay|const needed=knownCompleted/);
});

test('Season 0 uses the DEV archive shell rather than published Hall of Champions',()=>{
 const loading=readFileSync(new URL('../assets/standings-loading.js',import.meta.url),'utf8');
 const firstPaint=readFileSync(new URL('../assets/competition-first-paint.mjs',import.meta.url),'utf8');
 assert.match(loading,/history-preview/);
 assert.doesNotMatch(loading,/view==='history'&&preview&&season===0\)\{current\?\.remove\(\)/);
 assert.match(firstPaint,/if\(template&&skeleton\)skeleton\.replaceWith\(template\.content\.cloneNode\(true\)\)/);
 assert.doesNotMatch(firstPaint,/if\(completed===0&&knownCompleted\)/);
});

test('Static Season 0 History uses the same archive wrapper and panel spacing as other seasons',()=>{
 const css=readFileSync(new URL('../assets/app.css',import.meta.url),'utf8');
 const renderer=readFileSync(new URL('../tools/render-competition-page.mjs',import.meta.url),'utf8');
 const loading=readFileSync(new URL('../assets/standings-loading.js',import.meta.url),'utf8');
 assert.ok(css.includes('.app-competition-panel{margin-top:14px;min-width:0'));
 assert.doesNotMatch(css,/data-fc-history-static="true"\\] #competition-panel-history\\{margin-top:/);
 assert.match(renderer,/app-world-standings app-view-skeleton-history-archive"><p class="app-competition-empty-row"/);
 assert.match(css,/\.app-history-empty\[hidden\]/);
});

test('Static Season 0 History retains the final archive geometry and record labels on every route',()=>{
 const slugs=['br','de','eng','es','fr','it','nl','pt'].flatMap(country=>[country+'-1',country+'-2']).concat(['int-1','int-2']);
 for(const slug of slugs){
  const html=readFileSync(new URL('../competitions/'+slug+'/index.html',import.meta.url),'utf8');
  const start=html.indexOf('<div class="app-history-empty" data-history-empty>');
  assert.ok(start>=0,slug+' includes the static empty-state structure');
  const record=html.slice(start,start+16000);
  assert.match(record,/<div class="app-world-standings app-view-skeleton-history-archive"><p class="app-competition-empty-row"/,slug+' archive matches loaded History spacing');
  assert.match(record,/data-history-record-scope="season" aria-pressed="true" data-app-i18n="historySeasonRecords">Season<\/button>/,slug+' final Season label');
  assert.match(record,/data-history-record-scope="all-time" aria-pressed="false" data-app-i18n="historyAllTimeRecords">All-time<\/button>/,slug+' final All-time label');
  assert.ok(record.includes('data-history-team-empty')&&record.includes('data-history-player-empty'),slug+' static empty records');
 }
});

// The generated initial markup must use the current renderer, not an outdated
// authoritative-only History shell with a separately updated template.
test('History initial skeleton and all view bootstrap scripts match the shared renderer',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../competitions/_shared/manifest.json',import.meta.url),'utf8'));
 for(const competition of manifest.competitions){
  const html=readFileSync(new URL('../competitions/'+competition.slug+'/index.html',import.meta.url),'utf8');
  const sectionStart=html.indexOf('id="competition-panel-history"');
  const emptyStart=html.indexOf('<div class="app-history-empty" data-history-empty>',sectionStart);
  assert.ok(sectionStart>=0&&emptyStart>sectionStart,competition.id+' History panel boundaries');
  assert.ok(html.slice(sectionStart,emptyStart).includes(renderViewSkeleton(competition,'history')),
   competition.id+' History initial shell is generated from current preview renderer');
  for(const view of ['stats','history','awards'])
   assert.ok(html.includes(viewSkeletonScript(view)),competition.id+' '+view+' uses current first-paint bootstrap');
 }
});


test('History places Team and Player records before Season archive without a redundant heading',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../competitions/_shared/manifest.json',import.meta.url),'utf8'));
 for(const slug of [...manifest.competitions.map(c=>c.slug),'_shared']){
  const html=readFileSync(new URL('../competitions/'+slug+'/index.html',import.meta.url),'utf8');
  assert.equal(html.includes('data-app-i18n="historyHistoricalRecords"'),false,slug+' omits the redundant heading');
  const positions=[...html.matchAll(/data-competition-skeleton-root="history-preview"/g)].map(m=>m.index);
  assert.equal(positions.length,2,slug+' includes initial and reusable pending controls');
  for(const start of positions){
   const shell=html.slice(start,start+1500).split('</div></section></div></div>')[0];
   assert.match(shell,/historySeasonLabel/);assert.match(shell,/historyAllTimeRecords/);
   assert.doesNotMatch(shell,/historyTeamRecords|historyPlayerRecords|historySeasonArchive|data-skeleton-archive-row/);
  }
  const empty=html.indexOf('<div class="app-history-empty" data-history-empty>');
  const area=html.slice(empty,empty+18000);
  const teams=area.indexOf('data-app-i18n="historyTeamRecords"');
  const players=area.indexOf('data-app-i18n="historyPlayerRecords"');
  assert.ok(empty>0&&teams>0&&players>teams&&area.indexOf('data-app-i18n="historySeasonArchive"')>players,
   slug+' static empty History puts records ahead of archive');
 }
});


test('History first paint hides the static empty copy until its own historical provider settles',()=>{
 const css=readFileSync(new URL('../assets/app.css',import.meta.url),'utf8');
 const publicPage=readFileSync(new URL('../assets/competition-page.js',import.meta.url),'utf8');
 assert.match(css,/html:not\(\[data-fc-history-loading="false"\]\) #competition-panel-history>\.app-competition-view-skeleton\{display:block\}/);
 assert.match(css,/html:not\(\[data-fc-history-loading="false"\]\) #competition-panel-history>\.app-history-empty\{[^}]*visibility:hidden/);
 assert.match(publicPage,/const applySeasonReadState=state=>\{if\(!pageActive\(\)\)return;publishSeasonReadState\(state\);if\(state==='unavailable'&&![^;]*\)history\?\.settleUnavailable\(\);else history\?\.render\(\);window\.fcStandingsLoading\?\.set\('api'/);
 assert.doesNotMatch(publicPage,/fcHistorySetReady\?\.\(state!=='loading'\)/);
});


test('A cached verified historical archive restores History readiness after a new current-season provider refresh',()=>{
 const source=readFileSync(new URL('../assets/authoritative-history.mjs',import.meta.url),'utf8');
 const page=readFileSync(new URL('../assets/competition-page.js',import.meta.url),'utf8');
 assert.match(source,/if\(ready===key\)\{refreshRecords\(\);setReady\?\.\(true\);return;\}/);
 assert.match(page,/const applySeasonReadState=state=>\{if\(!pageActive\(\)\)return;publishSeasonReadState\(state\);if\(state==='unavailable'&&![^;]*\)history\?\.settleUnavailable\(\);else history\?\.render\(\);window\.fcStandingsLoading\?\.set\('api'/);
});


test('All generated domestic/international pages embed the corrected first-paint History skeleton script',()=>{
 const slugs=['br','de','eng','es','fr','it','nl','pt'].flatMap(c=>[c+'-1',c+'-2']).concat(['int-1','int-2','_shared']);
 for(const slug of slugs){
  const page=readFileSync(new URL('../competitions/'+slug+'/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(page,/if\(completed===0&&knownCompleted\)/,slug+' must not retain the obsolete first-paint empty-state branch');
  assert.doesNotMatch(page,/skeletonArchiveRow|data-skeleton-archive-row/,slug+' no archive speculation in markup or bootstrap');
 }
});

test('All generated first-paint History pages hide the empty-archive copy until the public clock verifies zero seasons',()=>{
 const slugs=['br','de','eng','es','fr','it','nl','pt'].flatMap(c=>[c+'-1',c+'-2']).concat(['int-1','int-2','_shared']);
 const source=readFileSync(new URL('../tools/render-competition-page.mjs',import.meta.url),'utf8');
 assert.match(source,/data-history-archive-empty hidden>No completed seasons available yet/);
 for(const slug of slugs){
  const html=readFileSync(new URL('../competitions/'+slug+'/index.html',import.meta.url),'utf8');
  assert.equal((html.match(/data-history-archive-empty hidden>No completed seasons available yet/g)||[]).length,1,slug+' initial empty copy is hidden in HTML');
  assert.equal((html.match(/panel\.querySelector\('\[data-history-archive-empty\]'\)\?\.removeAttribute\('hidden'\)/g)||[]).length,3,slug+' DEV Season0 still reveals verified static empty archive');
 }
 const loading=readFileSync(new URL('../assets/standings-loading.js',import.meta.url),'utf8');
 assert.match(loading,/historyBusy=loading\|\|Boolean\(local\.history\)\|\|historyPending/);
 assert.match(loading,/const busy=view==='history'\?historyBusy:loading\|\|Boolean\(local\[view\]\)/);
});

test('Only enabled Debug Season 0 uses the static History layout at first paint and on Debug changes',()=>{
 const bootstrap=(DEBUG_SEASON_BOOTSTRAP+DEBUG_MODE_BOOTSTRAP).match(/<script>[\s\S]*?<\/script>/g)
  .map(script=>script.slice(8,-9)).join(';\n');
 const client=readFileSync(new URL('../tools/dev-standings-preview-client.mjs',import.meta.url),'utf8');
 const sync=client.slice(client.indexOf('function syncDebugControls()'),client.indexOf('async function refreshProgress()'));
 for(const [enabled,season,expected] of [[false,2,'false'],[false,0,'false'],[true,0,'true'],[true,2,'false']]){
  const dataset={};
  const document={documentElement:{dataset},querySelectorAll:()=>[]};
  const window={};
  const sessionStorage={getItem(key){
   if(key.endsWith(':debug-enabled'))return enabled?'on':'off';
   if(key.endsWith(':standings-dev-season'))return String(season);
   return null;
  }};
  runInNewContext(bootstrap,{window,document,sessionStorage});
  assert.equal(dataset.fcHistoryStatic,expected,'first paint');
  delete dataset.fcHistoryStatic;
  runInNewContext(sync+'syncDebugControls();',{document,debugEnabled:()=>enabled,debugSeason:season,
   widgetRoot:null,matchdays:0,readWorldDay:()=>null,syncCompetitionLinks:()=>{}});
  assert.equal(dataset.fcHistoryStatic,expected,'runtime');
 }
});

test('History loaded player names and detail links retain stable style',()=>{
 const css=readFileSync(new URL('../assets/app.css',import.meta.url),'utf8');
 assert.match(css,/#competition-panel-history \.app-history-player-name-row\{[^}]*height:calc\(1\.35 \* var\(--history-name-size, \.875rem\)\)/);
 assert.match(css,/#competition-panel-history \.app-history-player-labels\{row-gap:2px\}/);
 assert.match(css,/#competition-panel-history \.app-history-player-detail:hover\{[^}]*border-color:var\(--focus\);background:rgba\(100,203,169,\.075\)/);
 assert.match(css,/#competition-panel-history \.app-history-player-detail:hover\{[^}]*text-decoration:none/);
});
