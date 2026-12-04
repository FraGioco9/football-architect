import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {renderPlayerDetailPage} from '../tools/render-player-detail.mjs';
import {historyWords,projectPlayerSignedContracts,createPlayerHistoryView} from '../assets/player-history.mjs';
import {isAllowlistedPublicPath,planPublicFiles,publicRequestFile} from '../tools/publication-guard.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('#579 History is contracts-only in generated public page; preview disabled',()=>{
 const html=renderPlayerDetailPage(read('players/index.html'),'public');
 assert.equal(html,read('players/_shared/index.html'));
 assert.match(html,/data-detail-view="history"[^>]*aria-controls="player-detail-history-panel"/);
 assert.match(html,/get\("view"\)==="history"/);
 assert.match(html,/data-detail-panel="history" data-detail-history/);
 assert.equal((html.match(/class="app-player-history-row app-player-history-loading"/g)||[]).length,2);
 assert.match(html,/data-player-contract-rows/);
 assert.doesNotMatch(html,/data-player-contracts-title|>Signed contracts<\/h2>/);
 assert.match(html,/data-player-contract-heading="0">Club/);
 assert.match(html,/data-player-contract-heading="1">Seasons/);
 assert.match(html,/data-player-contract-heading="2">Duration/);
 assert.match(html,/data-player-contract-heading="3">Signed on/);
 assert.doesNotMatch(html,/app-player-contracts-col-event|data-player-contract-heading="4"/);
 const loading=[...html.matchAll(/<tr class="app-player-history-row app-player-history-loading"[^>]*>(.*?)<\/tr>/g)];
 for(const [,row] of loading){
  assert.equal((row.match(/<(?:th|td)(?:\s|>)/g)||[]).length,4);
  assert.equal((row.match(/class="app-player-contracts-season"/g)||[]).length,1);
  assert.equal((row.match(/width:64px;height:12px/g)||[]).length,1);
  assert.match(row,/<span class="app-player-history-identity"><span class="app-player-history-crest" aria-hidden="true"><\/span><span class="app-skeleton-bar" style="width:105px;height:12px"/);
  assert.doesNotMatch(row,/fc-crest-loading|app-world-club-crest-placeholder/);
 }
 assert.doesNotMatch(html,/data-player-history-(?:rows|title|heading|description|current)/);
 assert.doesNotMatch(html,/data-detail-view="history"[^>]*disabled/);
 const preview=renderPlayerDetailPage(read('admin/players/preview/index.html'),'preview');
 assert.equal(preview,read('admin/players/preview/player/index.html'));
 assert.match(preview,/data-detail-view="history"[^>]*disabled/);
 assert.doesNotMatch(preview,/data-detail-history/);
});

test('#579 History controller receives contract source, not Stats; failures clear contract skeleton',()=>{
 const js=read('assets/player-detail.js');
 const stats=js.slice(js.indexOf(' function ensurePlayerStats(){'),js.indexOf(' function ensurePlayerMatches(){'));
 const history=js.slice(js.indexOf(' function ensurePlayerHistory(){'),js.indexOf(' function render(){',js.indexOf(' function ensurePlayerHistory(){')));
 assert.match(stats,/fetchStats:readPlayerStatistics/);
 assert.doesNotMatch(stats,/fetchContracts/);
 assert.match(history,/fetchContracts:async number/);
 assert.ok(history.includes("fetch('/api/players/'+number+'/contracts'"));
 assert.doesNotMatch(history,/status:'not_supported'/);
 assert.doesNotMatch(history,/fetchStats|readPlayerStatistics|History unavailable/);
 assert.match(history,/\[data-player-contract-note\]/);
 assert.match(history,/\[data-player-contract-rows\]/);
 assert.match(js,/import\('\/assets\/player-history\.mjs'\)/);
 for(const locale of ['en','de','es','fr','it'])assert.equal(historyWords[locale].contractHead.length,4);
});

test('#579 History module ships in the published artifact',()=>{
 assert.equal(publicRequestFile('/assets/player-history.mjs'),'assets/player-history.mjs');
 assert.equal(isAllowlistedPublicPath('assets/player-history.mjs'),true);
 assert.ok(planPublicFiles().includes('assets/player-history.mjs'));
});

test('#579 signed events reject fabricated date, invalid duration and invalid club',()=>{
 const payload={schemaVersion:1,playerId:12,status:'available',contracts:[
  {id:2,clubKey:'IT-2',startSeason:10,expirySeason:12,durationSeasons:3,signedAt:'2026-11-23T19:24:00.000Z'},
  {id:1,clubKey:'IT-1',startSeason:1,expirySeason:1,durationSeasons:1,signedAt:'2026-11-22T16:00:00.000Z'}
 ]};
 assert.deepEqual(projectPlayerSignedContracts(payload).contracts.map(x=>x.id),[2,1]);
 assert.deepEqual(projectPlayerSignedContracts(payload).contracts.map(x=>[x.startSeason,x.expirySeason]),[[10,12],[1,1]]);
 for(const change of [{startSeason:0},{expirySeason:9},{expirySeason:13},{expirySeason:undefined}]){
  assert.throws(()=>projectPlayerSignedContracts({...payload,contracts:[{...payload.contracts[0],...change}]}));
 }
 const {startSeason,expirySeason,...legacy}=payload.contracts[0];
 assert.deepEqual(projectPlayerSignedContracts({...payload,contracts:[legacy]}).contracts.map(x=>[x.startSeason,x.expirySeason]),[[null,null]]);
 assert.deepEqual(projectPlayerSignedContracts({...payload,status:'empty',contracts:[]}),
  {status:'empty',contracts:[]});
 assert.deepEqual(projectPlayerSignedContracts({...payload,status:'not_supported',contracts:[]}),
  {status:'not_supported',contracts:[]});
 assert.throws(()=>projectPlayerSignedContracts({...payload,contracts:[{...payload.contracts[0],signedAt:'Season 1'}]}));
 assert.throws(()=>projectPlayerSignedContracts({...payload,contracts:[{...payload.contracts[0],signedAt:'2026-02-30T10:00:00.000Z'}]}));
 assert.throws(()=>projectPlayerSignedContracts({...payload,contracts:[{...payload.contracts[0],durationSeasons:0}]}));
 assert.throws(()=>projectPlayerSignedContracts({...payload,contracts:[{...payload.contracts[0],clubKey:'XX-1'}]}));
 assert.throws(()=>projectPlayerSignedContracts({...payload,contracts:[payload.contracts[0],payload.contracts[0]]}));
 assert.throws(()=>projectPlayerSignedContracts({...payload,status:'empty'}));
});

test('#915 S0-34 History distinguishes unsupported, empty and failed reads in all locales',async()=>{
 for(const locale of ['en','de','es','fr','it'])for(const status of ['not_supported','empty','error']){
 const node=()=>({textContent:'',hidden:true,children:[],replaceChildren(...children){this.children=children;},setAttribute(){}});
 const headings=Array.from({length:4},node),rows=node(),note=node(),attrs={};
 const host={
  querySelector(selector){return {'[data-player-contract-rows]':rows,'[data-player-contract-note]':note}[selector]??null;},
  querySelectorAll(selector){return selector==='[data-player-contract-heading]'?headings:[];},
  setAttribute(key,value){attrs[key]=value;}
 };
 const view=createPlayerHistoryView({host,id:12,locale:()=>locale,
  fetchContracts:()=>{if(status==='error')throw Error('offline');return {schemaVersion:1,playerId:12,status,contracts:[]};}});
 view.render();assert.equal(attrs['aria-busy'],'true');
 assert.equal(attrs['data-player-history-empty'],'false','loading preserves the table shell');
 await view.load();
 assert.equal(attrs['aria-busy'],'false');
 assert.equal(attrs['data-player-history-empty'],String(status==='empty'),'only a verified empty ledger hides the table');
 assert.equal(note.textContent,status==='empty'?historyWords[locale].contractEmpty:historyWords[locale].contractUnavailable);
 assert.notEqual(historyWords[locale].contractEmpty,historyWords[locale].contractUnavailable);
 assert.equal(note.hidden,false);
 assert.deepEqual(rows.children,[]);
 assert.equal(headings[3].textContent,historyWords[locale].contractHead[3]);
 }
});

test('#579 failed or missing profile settles History without a contracts request',()=>{
 const script=read('assets/player-detail.js');
 const start=script.indexOf(' function ensurePlayerHistory(){');
 const ensure=script.slice(start,script.indexOf(' function render(){',start));
 for(const state of ['error','not-found']){
  const rows={replaceChildren(){this.cleared=true;}},note={hidden:false};
  const host={
   querySelector(selector){return {'[data-player-contract-rows]':rows,'[data-player-contract-note]':note}[selector];},
   setAttribute(key,value){this[key]=value;}
  };
  runInNewContext(ensure+';ensurePlayerHistory()',{preview:false,historyHost:host,id:42,player:null,state,active:()=>true});
  assert.equal(rows.cleared,true);
  assert.equal(host['aria-busy'],'false');
  assert.equal(note.hidden,true);
 }
});

test('#579 History renders compact season ranges and matching club identity',async()=>{
 const node=()=>({textContent:'',hidden:true,children:[],append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children},setAttribute(){},addEventListener(){}});
 const headings=Array.from({length:4},node),rows=node(),note=node(),attrs={};
 const host={querySelector:s=>({'[data-player-contract-rows]':rows,'[data-player-contract-note]':note}[s]),querySelectorAll:()=>headings,setAttribute(k,v){attrs[k]=v}};
 const previous=globalThis.document;
 globalThis.document={createElement:()=>node()};
 try{
  const base={clubKey:'IT-1',signedAt:'2026-11-23T19:24:00.000Z'};
  const contracts=[{...base,id:3,startSeason:10,expirySeason:12,durationSeasons:3},{...base,id:2,startSeason:1,expirySeason:1,durationSeasons:1},{...base,id:1,durationSeasons:2}];
  const view=createPlayerHistoryView({host,id:12,locale:()=> 'en',clubName:()=> 'Example club',clubCrest:()=> 'assets/clubs/IT/1/crest.svg',fetchContracts:()=>({schemaVersion:1,playerId:12,status:'available',contracts})});
  await view.load();
  assert.equal(attrs['aria-busy'],'false');
  assert.equal(attrs['data-player-history-empty'],'false','signed events retain their table');
  assert.equal(note.hidden,true);
  assert.deepEqual(rows.children.map(r=>r.children.length),[4,4,4]);
  assert.deepEqual(rows.children.map(r=>r.children[1].textContent),['S10 → S12','S1','—']);
  const identity=rows.children[0].children[0].children[0];
  assert.equal(identity.className,'app-player-history-identity');
  assert.equal(identity.children[0].className,'app-player-history-crest app-world-club-crest-placeholder');
  assert.equal(identity.children[0].children[0].width,24);
  assert.equal(identity.children[1].textContent,'Example club');
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});

test('#579 History first paint sets fade only on scrollable edges and updates on scroll and resize',()=>{
 const html=read('players/_shared/index.html'),css=read('assets/player-detail.css');
 const bootstrap=html.match(/<script data-player-history-scroll-first-paint>([^<]+)<\/script>/)?.[1];
 assert.ok(bootstrap);
 const callbacks={},scroller={scrollWidth:530,clientWidth:320,scrollLeft:0,dataset:{},querySelector:()=>({}),addEventListener:(name,fn)=>{callbacks[name]=fn}};
 const window={addEventListener:(name,fn)=>{callbacks[name]=fn}};
 const observed=[];
 runInNewContext(bootstrap,{AbortController,document:{currentScript:{previousElementSibling:scroller}},window,ResizeObserver:class{constructor(fn){callbacks.observer=fn}observe(node){observed.push(node)}}});
 assert.deepEqual(scroller.dataset,{canScrollLeft:'false',canScrollRight:'true'});
 scroller.scrollLeft=100;callbacks.scroll();assert.deepEqual(scroller.dataset,{canScrollLeft:'true',canScrollRight:'true'});
 scroller.scrollLeft=210;callbacks.scroll();assert.deepEqual(scroller.dataset,{canScrollLeft:'true',canScrollRight:'false'});
 scroller.scrollLeft=0;scroller.clientWidth=620;callbacks.observer();assert.deepEqual(scroller.dataset,{canScrollLeft:'false',canScrollRight:'false'});
 assert.equal(observed.length,2);
 assert.match(css,/\.app-player-history-scroll\{[^}]*scrollbar-width:none/);
 assert.match(css,/\.app-player-history-scroll::\-webkit-scrollbar\{display:none\}/);
});

test('#579 owner refinement preserves desktop tab geometry and equal compact mobile tabs',()=>{
 const css=read('assets/player-detail.css');
 const rules=[...css.matchAll(/\.app-player-detail-tabs \.app-competition-tab\{([^}]+)\}/g)].map(x=>x[1]);
 assert.equal(rules.length,2);
 for(const property of ['flex:0 0','width:','min-width:','max-width:'])assert.ok(rules[0].includes(property+' var(--fc-tab-width-regular)')||rules[0].includes(property+'var(--fc-tab-width-regular)'));
 assert.match(rules[1],/flex:0 0 88px;width:88px;min-width:88px;max-width:88px;padding-inline:3px/);
 assert.match(css,/@media\(max-width:620px\)\{[\s\S]*?\/\* Equal compact mobile tabs reserve room for the longest localized label/);
});


test('NAV-PERSIST-01 disposed contract History cannot commit an obsolete response or start another read',async()=>{
 let resolve,reads=0,paints=0;
 const node=()=>({textContent:'',hidden:true,children:[],replaceChildren(...v){this.children=v;paints++;},setAttribute(){}});
 const rows=node(),note=node(),headings=Array.from({length:4},node);
 const host={querySelector:s=>s==='[data-player-contract-rows]'?rows:note,querySelectorAll:()=>headings,setAttribute(){paints++;}};
 const view=createPlayerHistoryView({host,id:12,locale:()=> 'en',fetchContracts:()=>{reads++;return new Promise(r=>resolve=r);}});
 const pending=view.load();await Promise.resolve();assert.equal(reads,1);
 view.dispose();view.dispose();const before=paints;
 resolve({schemaVersion:1,playerId:12,status:'empty',contracts:[]});await pending;
 view.render();await view.load();assert.equal(paints,before);assert.equal(reads,1);assert.equal(note.hidden,true);
});


test('NAV-PERSIST-01 History scroller has an idempotent disposable fade observer',()=>{
 const source=read('assets/player-view-tabs.mjs').replace(/^export /gm,'');
 const events=[],observers=[],scroller={scrollWidth:530,clientWidth:320,scrollLeft:0,dataset:{},querySelector:()=>({}),addEventListener:(name,fn,opts)=>events.push({name,fn,opts})};
 const mount=runInNewContext(source+'\nmountPlayerHistoryScroll',{AbortController,window:{addEventListener:(name,fn,opts)=>events.push({name,fn,opts})},
  ResizeObserver:class{constructor(fn){this.fn=fn;observers.push(this)}observe(){}disconnect(){this.disconnected=true}}});
 const dispose=mount(scroller);assert.equal(mount(scroller),dispose);assert.equal(observers.length,1);
 assert.equal(scroller.fcDisposePlayerHistoryScroll,dispose);assert.equal(scroller.faDisposePlayerHistoryScroll,undefined);
 scroller.scrollLeft=210;events.find(e=>e.name==='scroll').fn();assert.equal(scroller.dataset.canScrollRight,'false');
 dispose();dispose();assert.ok(events.every(e=>e.opts.signal.aborted));assert.equal(observers[0].disconnected,true);assert.equal(scroller.fcDisposePlayerHistoryScroll,undefined);
 scroller.scrollLeft=0;observers[0].fn();assert.equal(scroller.dataset.canScrollRight,'false');
});
