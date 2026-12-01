import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {DEBUG_MODE_BOOTSTRAP,DEBUG_SEASON_BOOTSTRAP} from '../tools/dev-preview-artifact.mjs';
import {renderViewSkeleton,viewSkeletonScript} from '../tools/competition-view-skeletons.mjs';

// Regression: the loading manager re-mounts templates independently of the
// first-paint script. It must reconcile rows on every subsequent load.
const source=readFileSync(new URL('../assets/standings-loading.js',import.meta.url),'utf8');
const match=source.match(/        const archive=current\.querySelector\('\.app-history-dev-archive'\);[\s\S]*?        }\n      }/);
assert.ok(match,'archive rows are reconciled during the loading lifecycle');
const resize=match[0].slice(0,-8);
function fakeArchive(){
 const rows=Array.from({length:1},(_,i)=>({dataset:{skeletonArchiveRow:String(i)},hidden:false,
   cloneNode(){return {dataset:{...this.dataset},hidden:false,cloneNode:this.cloneNode}}}));
 return {rows,querySelector(){return rows[0]},querySelectorAll(){return [...rows]},append(row){rows.push(row)}};
}
for(const [season,completed,expected] of [[2,1,1],[3,2,2],[4,3,3],[6,5,5],[7,6,6]]){
 test('archive loading rows match '+completed+' completed seasons',()=>{
  const archive=fakeArchive(),current={querySelector(){return archive}};
  runInNewContext('const current=ctx.current,completed=ctx.completed,knownSeason=ctx.knownSeason,knownCompleted=ctx.knownCompleted;'+resize,{ctx:{current,completed,knownSeason:completed+1,knownCompleted:true}});
  assert.equal(archive.rows.filter(row=>!row.hidden).length,expected);
  assert.equal(archive.rows.length,Math.max(1,completed));
  assert.deepEqual(archive.rows.map(row=>Number(row.dataset.skeletonArchiveRow)),Array.from({length:archive.rows.length},(_,i)=>i));
 });
}
test('archive loading rows contract after a later season regression',()=>{
 const archive=fakeArchive(),current={querySelector(){return archive}};
 const reconcile=completed=>runInNewContext('const current=ctx.current,completed=ctx.completed,knownSeason=ctx.knownSeason,knownCompleted=ctx.knownCompleted;'+resize,{ctx:{current,completed,knownSeason:completed+1,knownCompleted:true}});
 reconcile(5);reconcile(2);
 assert.equal(archive.rows.length,5);
 assert.equal(archive.rows.filter(row=>!row.hidden).length,2);
});

test('unresolved public season preserves exactly one archive slot until count is known',()=>{
 const archive=fakeArchive(),current={querySelector(){return archive}};
 runInNewContext('const current=ctx.current,completed=ctx.completed,knownSeason=undefined,knownCompleted=false;'+resize,{ctx:{current,completed:0}});
 assert.equal(archive.rows.length,1);
 assert.equal(archive.rows.filter(row=>!row.hidden).length,1);
});

test('Loading History always reserves an archive skeleton until completed seasons are verified',()=>{
 const loading=readFileSync(new URL('../assets/standings-loading.js',import.meta.url),'utf8');
 const firstPaint=readFileSync(new URL('../assets/competition-first-paint.mjs',import.meta.url),'utf8');
 assert.match(loading,/knownSeason=\(preview\?/);
 assert.match(loading,/season=Number\(knownSeason\?\?1\)/);
 assert.doesNotMatch(loading,/if\(completed===0&&knownCompleted\)/);
 assert.match(loading,/const needed=knownCompleted\?Math\.max\(1,completed\):1/);
 assert.match(firstPaint,/const completed=Math\.max\(0,/);
 assert.doesNotMatch(firstPaint,/if\(completed===0&&knownCompleted\)/);
 assert.match(firstPaint,/const needed=knownCompleted\?Math\.max\(1,completed\):1/);
 assert.doesNotMatch(firstPaint,/competitionHistoryEmpty/);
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
 assert.doesNotMatch(css,/data-fa-history-static="true"\\] #competition-panel-history\\{margin-top:/);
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


test('Archive skeleton never guesses four rows and only adds separators between visible rows',()=>{
 const css=readFileSync(new URL('../assets/app.css',import.meta.url),'utf8');
 const generator=readFileSync(new URL('../tools/competition-view-skeletons.mjs',import.meta.url),'utf8');
 const loading=readFileSync(new URL('../assets/standings-loading.js',import.meta.url),'utf8');
 assert.match(generator,/Array\.from\(\{length:1\},\(_,i\)=>'<li data-skeleton-archive-row=/);
 const firstPaint=readFileSync(new URL('../assets/competition-first-paint.mjs',import.meta.url),'utf8');
 assert.match(firstPaint,/const needed=knownCompleted\?Math\.max\(1,completed\):1/);
 assert.match(loading,/const needed=knownCompleted\?Math\.max\(1,completed\):1/);
 assert.match(css,/\.app-view-skeleton-history-archive \.app-history-dev-archive li\{border-bottom:0\}/);
 assert.match(css,/\.app-view-skeleton-history-archive \.app-history-dev-archive li:not\(\[hidden\]\)~li:not\(\[hidden\]\)\{border-top:1px solid var\(--line\)\}/);
 const archive=fakeArchive(),current={querySelector(){return archive}};
 // A known season alone is insufficient when its day/matchday is unknown.
 runInNewContext('const current=ctx.current,completed=2,knownSeason=3,knownCompleted=false;'+resize,{ctx:{current}});
 assert.equal(archive.rows.length,1);
 assert.equal(archive.rows.filter(row=>!row.hidden).length,1);
});

test('History places Team and Player records before Season archive without a redundant heading',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../competitions/_shared/manifest.json',import.meta.url),'utf8'));
 for(const slug of [...manifest.competitions.map(c=>c.slug),'_shared']){
  const html=readFileSync(new URL('../competitions/'+slug+'/index.html',import.meta.url),'utf8');
  assert.equal(html.includes('data-app-i18n="historyHistoricalRecords"'),false,slug+' omits the redundant heading');
  const positions=[...html.matchAll(/data-competition-skeleton-root="history-preview"/g)].map(m=>m.index);
  assert.equal(positions.length,2,slug+' includes initial and template preview skeleton');
  for(const start of positions){
   const shell=html.slice(start,start+18000);
   const teams=shell.indexOf('data-app-i18n="historyTeamRecords"');
   const players=shell.indexOf('data-app-i18n="historyPlayerRecords"');
   const archive=shell.indexOf('data-app-i18n="historySeasonArchive"');
   assert.ok(teams>0&&players>teams&&archive>players,slug+' loading History puts records ahead of archive');
   assert.ok(!shell.slice(0,archive+2000).includes('data-skeleton-archive-row="1"'),
    slug+' unresolved skeleton initially contains a single archive row');
  }
  const empty=html.indexOf('<div class="app-history-empty" data-history-empty>');
  const area=html.slice(empty,empty+18000);
  const teams=area.indexOf('data-app-i18n="historyTeamRecords"');
  const players=area.indexOf('data-app-i18n="historyPlayerRecords"');
  assert.ok(empty>0&&teams>0&&players>teams&&area.indexOf('data-app-i18n="historySeasonArchive"')>players,
   slug+' static empty History puts records ahead of archive');
 }
});


test('A known zero-completed loading state never replaces the archive skeleton with a completed-seasons message',()=>{
 const archive=fakeArchive(),current={querySelector(){return archive}};
 runInNewContext('const current=ctx.current,completed=0,knownSeason=1,knownCompleted=true;'+resize,{ctx:{current}});
 assert.equal(archive.rows.length,1);
 assert.equal(archive.rows.filter(row=>!row.hidden).length,1);
 const loading=readFileSync(new URL('../assets/standings-loading.js',import.meta.url),'utf8');
 assert.doesNotMatch(loading,/shell\.innerHTML=['"]<p class=/,'a loading skeleton must never render the final empty message');
});
test('History first paint hides the static empty copy until its own historical provider settles',()=>{
 const css=readFileSync(new URL('../assets/app.css',import.meta.url),'utf8');
 const publicPage=readFileSync(new URL('../assets/competition-page.js',import.meta.url),'utf8');
 assert.match(css,/html:not\(\[data-fa-history-loading="false"\]\) #competition-panel-history>\.app-competition-view-skeleton\{display:block\}/);
 assert.match(css,/html:not\(\[data-fa-history-loading="false"\]\) #competition-panel-history>\.app-history-empty\{[^}]*visibility:hidden/);
 assert.match(publicPage,/const applySeasonReadState=state=>\{if\(!pageActive\(\)\)return;publishSeasonReadState\(state\);if\(state==='unavailable'&&![^;]*\)history\?\.settleUnavailable\(\);else history\?\.render\(\);window\.faStandingsLoading\?\.set\('api'/);
 assert.doesNotMatch(publicPage,/faHistorySetReady\?\.\(state!=='loading'\)/);
});


test('A cached verified historical archive restores History readiness after a new current-season provider refresh',()=>{
 const source=readFileSync(new URL('../assets/authoritative-history.mjs',import.meta.url),'utf8');
 const page=readFileSync(new URL('../assets/competition-page.js',import.meta.url),'utf8');
 assert.match(source,/if\(ready===key\)\{refreshRecords\(\);setReady\?\.\(true\);return;\}/);
 assert.match(page,/const applySeasonReadState=state=>\{if\(!pageActive\(\)\)return;publishSeasonReadState\(state\);if\(state==='unavailable'&&![^;]*\)history\?\.settleUnavailable\(\);else history\?\.render\(\);window\.faStandingsLoading\?\.set\('api'/);
});


test('All generated domestic/international pages embed the corrected first-paint History skeleton script',()=>{
 const slugs=['br','de','eng','es','fr','it','nl','pt'].flatMap(c=>[c+'-1',c+'-2']).concat(['int-1','int-2','_shared']);
 for(const slug of slugs){
  const page=readFileSync(new URL('../competitions/'+slug+'/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(page,/if\(completed===0&&knownCompleted\)/,slug+' must not retain the obsolete first-paint empty-state branch');
  assert.equal((page.match(/Unknown \/ zero completed-season count is still pending/g)||[]).length,3,slug+' updates all three embedded first-paint functions');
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
  assert.equal(dataset.faHistoryStatic,expected,'first paint');
  delete dataset.faHistoryStatic;
  runInNewContext(sync+'syncDebugControls();',{document,debugEnabled:()=>enabled,debugSeason:season,
   widgetRoot:null,matchdays:0,readWorldDay:()=>null,syncCompetitionLinks:()=>{}});
  assert.equal(dataset.faHistoryStatic,expected,'runtime');
 }
});

test('Season archive skeleton reserves one crest slot per podium club',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../competitions/_shared/manifest.json',import.meta.url),'utf8'));
 for(const [id,expected] of [['IT-1',3],['int-1',4],['int-2',4]]){
  const competition=manifest.competitions.find(item=>item.id===id);
  const markup=renderViewSkeleton(competition,'history');
  assert.equal((markup.match(/history-team-placeholder/g)||[]).length,6);
  assert.equal((markup.match(/history-player-placeholder/g)||[]).length,6);
  const archive=markup.slice(markup.indexOf('app-view-skeleton-history-archive'));
  assert.equal((archive.match(/class="app-view-skeleton-crest-slot"/g)||[]).length,expected,id);
 }
});


test('History club skeletons occupy the hydrated team and player text slots',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../competitions/_shared/manifest.json',import.meta.url),'utf8'));
 const competition=manifest.competitions.find(item=>item.id==='IT-1');
 const markup=renderViewSkeleton(competition,'history');
 const css=readFileSync(new URL('../assets/app.css',import.meta.url),'utf8');
 // Team records use the same identity wrapper and direct grid cells as real season records.
 assert.equal((markup.match(/class="app-history-record-holders"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-competition-stat-card app-history-dev-record"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-history-dev-record-entry app-view-skeleton-record-holder history-team-placeholder"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-history-tied-club"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-world-club-name app-world-standing-club-link app-view-skeleton-name-slot app-view-skeleton-team-name"/g)||[]).length,6);
 // Player records reuse both hydrated label rows; the second line is the club.
 assert.equal((markup.match(/class="app-competition-stat-card app-history-player-card" data-history-filled="true"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-history-player-footer app-view-skeleton-record-holder history-player-placeholder"/g)||[]).length,6);
 assert.equal((markup.match(/class="fc-dev-stats-player-portrait app-view-skeleton-crest-slot"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-history-player-labels"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-history-player-context"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-world-standing-club-link app-view-skeleton-name-slot app-view-skeleton-player-club"/g)||[]).length,6);
 assert.equal((markup.match(/class="app-history-dev-season-link history-placeholder-season"/g)||[]).length,12);
 assert.match(css,/\.app-competition-view-skeleton \.app-view-skeleton-name-slot\{[^}]*vertical-align:baseline/);
 assert.match(css,/\.app-competition-view-skeleton \.app-world-club-crest-placeholder\.app-view-skeleton-crest-slot::before\{content:none\}/);
 assert.match(css,/\.app-competition-view-skeleton \.app-view-skeleton-name-slot>\.app-skeleton-bar\{[^}]*top:50%;transform:translateY\(-50%\)/);
 assert.match(css,/#competition-panel-history \.app-history-player-name-row\{[^}]*height:calc\(1\.35 \* var\(--history-name-size, \.875rem\)\)/);
 assert.match(css,/#competition-panel-history \.app-history-player-labels\{row-gap:2px\}/);
 assert.match(css,/#competition-panel-history \.history-team-placeholder \.app-history-tied-club\{[^}]*grid-column:2;grid-row:1/);
 assert.match(css,/#competition-panel-history \.app-history-player-detail:hover\{[^}]*border-color:var\(--focus\);background:rgba\(100,203,169,\.075\)/);
 assert.match(css,/#competition-panel-history \.app-history-player-detail:hover\{[^}]*text-decoration:none/);
});
