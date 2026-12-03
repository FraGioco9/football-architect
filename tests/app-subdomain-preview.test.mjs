import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createPreviewServer } from '../tools/dev-standings-preview.mjs';
test('opt-in subdomain preview separates site/app roots, links and Host gates',async()=>{
 const server=createPreviewServer({subdomains:true});server.listen(0,'127.0.0.1');await once(server,'listening');
 const get=(path,host)=>new Promise((resolve,reject)=>{
  const req=request({host:'127.0.0.1',port:server.address().port,path,headers:{host}},res=>{
   let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,body}));
  });req.on('error',reject);req.end();
 });
 try {
  const site=await get('/','localhost:2000');assert.equal(site.status,200);
  assert.match(site.body,/href="http:\/\/app\.localhost:2000\/dashboard"/);
  const app=await get('/','app.localhost:2000');assert.equal(app.status,200);
  assert.match(app.body,/id="app-dashboard"/);assert.match(app.body,/href="http:\/\/localhost:2000"/);
  for(const path of ['/guide','/assets/landing.js','/dashboard','/calendar','/settings','/competitions','/competitions/it-1/fixtures?season=2','/competitions/_shared/manifest.json'])
   assert.equal((await get(path,'app.localhost:2000')).status,200,path);
  for(const host of ['app.localhost.evil:2000','other.localhost:2000','localhost:3000','app.example.com:2000'])
   assert.equal((await get('/',host)).status,403,host);
  assert.equal((await get('/data/clubs.json','app.localhost:2000')).status,404);
 } finally {await new Promise(resolve=>server.close(resolve));}
});
test('subdomain runtime helpers preserve port, query and fragment',()=>{
 const source=readFileSync(new URL('../assets/app.js',import.meta.url),'utf8');
 const code=source.slice(source.indexOf('  function appHref('),source.indexOf('  window.faAppHref'));
 const context={window:{location:{hostname:'app.localhost',protocol:'http:'}},document:{documentElement:{dataset:{fcDevAppOrigin:'http://app.localhost:2000',fcDevSiteOrigin:'http://localhost:2000'}}}};
 runInNewContext(code,context);
 assert.equal(context.appHref('/competitions/it-1/fixtures?season=2#x/'),'/competitions/it-1/fixtures?season=2#x/');
 assert.equal(context.siteHref('/'),'http://localhost:2000');
 assert.equal(context.siteHref('/guide#clubs'),'http://localhost:2000/guide#clubs');
 context.window.location.hostname='localhost';
 assert.equal(context.appHref('/dashboard'),'http://app.localhost:2000/dashboard');
});

test('landing runtime keeps the opt-in app destination after HTML link rewriting',()=>{
 const source=readFileSync(new URL('../assets/landing.js',import.meta.url),'utf8');
 const code=source.slice(source.indexOf('  const previewHost ='),source.indexOf('  // The preview is'));
 const link={href:'http://app.localhost:2000/dashboard'};
 const document={documentElement:{dataset:{fcDevAppOrigin:'http://app.localhost:2000'}},querySelectorAll:()=>[link]};
 runInNewContext(code,{document,window:{location:{hostname:'localhost',protocol:'http:'}}});
 assert.equal(link.href,'http://app.localhost:2000/dashboard');
});

test('DEV link decoration and sidebar insertion use canonical FC shell identifiers',()=>{
 const source=readFileSync(new URL('../tools/dev-standings-preview.mjs',import.meta.url),'utf8');
 const block=source.slice(source.indexOf('function rewriteLocalAppShellLinks('),source.indexOf('async function respondMissingDocument('));
 let count=0;
 const {rewriteLocalAppShellLinks,insertLocalDevelopmentSidebar,insertNavigationPreview}=new Function('Buffer','addDevelopmentToAppHtml',block+';return {rewriteLocalAppShellLinks,insertLocalDevelopmentSidebar,insertNavigationPreview};')(Buffer,html=>{count++;return html+'DEV'});
 const body=Buffer.from('<head></head><nav class="fc-shell-nav"></nav><a href="/dashboard">D</a>');
 assert.match(rewriteLocalAppShellLinks(body,true).toString(),/dataset\.fcDevAppOrigin="http:\/\/app\.localhost:2000"/);
 assert.match(rewriteLocalAppShellLinks(body,true).toString(),/dataset\.fcDevSiteOrigin="http:\/\/localhost:2000"/);
 assert.equal(rewriteLocalAppShellLinks(body,false),body);
 assert.ok(insertLocalDevelopmentSidebar(body,true).toString().endsWith('DEV'));
 assert.equal(count,1);
 assert.equal(insertLocalDevelopmentSidebar(body,false),body);
 assert.ok(insertNavigationPreview(body,true).toString().includes('/__fc_dev__/navigation-preview.js'));
 assert.equal(insertNavigationPreview(body,false),body);
 const legacy=Buffer.from('<head></head><nav class="fa-shell-nav"></nav>');
 assert.equal(insertLocalDevelopmentSidebar(legacy,true),legacy);
 assert.equal(insertNavigationPreview(legacy,true),legacy);
});

test('canonical local launcher advertises one consistent site/app URL split',()=>{
 const launcher=readFileSync(new URL('../tools/dev-app-preview.mjs',import.meta.url),'utf8');
 const readme=readFileSync(new URL('../README.md',import.meta.url),'utf8');
 assert.ok(launcher.includes('Site: http://localhost:2000/'));
 assert.ok(launcher.includes('App: http://app.localhost:2000/dashboard'));
 assert.ok(launcher.includes('Competitions: http://app.localhost:2000/competitions'));
 assert.ok(launcher.includes('History DEV preview: http://app.localhost:2000/competitions/it-1/history?season=4'));
 assert.ok(readme.includes('node tools/dev.mjs'));
 assert.ok(readme.includes('node tools/dev-app-preview.mjs'));
 assert.ok(readme.includes('http://localhost:2000/'));
 assert.ok(readme.includes('http://app.localhost:2000/competitions'));
 assert.equal(readme.includes('Use `node tools/dev-standings-preview.mjs` for canonical local routing on `http://127.0.0.1:2000`'),false);
});

test('local Match Detail returns its skeleton before a blocked official match lookup',async()=>{
 const calls=[];
 const server=createPreviewServer({subdomains:true,readInitialMatch:async id=>{
  calls.push(id);return new Promise(()=>{});
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const get=path=>new Promise((resolve,reject)=>{
  const req=request({host:'127.0.0.1',port:server.address().port,path,
   headers:{host:'app.localhost:2000'}},res=>{
   let body='';res.on('data',p=>body+=p);res.on('end',()=>resolve({status:res.statusCode,body}));
  });req.on('error',reject);req.end();
 });
 try{
  for(const path of ['/matches/123','/matches/124']){
   const response=await get(path);
   assert.equal(response.status,200);
   assert.match(response.body,/data-match-detail data-match-load="loading"/);
   assert.match(response.body,/data-scoreboard-theme="neutral"/);
   assert.doesNotMatch(response.body,/data-(?:fa|fc)-match-first-paint|(?:fa|fc)-match-initial-data/);
  }
  assert.deepEqual(calls,[],'No match read may delay the HTML response');
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
});
