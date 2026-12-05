import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {validateGeneral} from '../tools/ci-general.mjs';
const workflow=readFileSync(new URL('../.github/workflows/ci-general.yml',import.meta.url),'utf8');
test('general lanes are stable, exact source and read-only',()=>{
 assert.match(workflow,/branches: \[main\]/);
 assert.match(workflow,/types: \[opened, synchronize, reopened\]/);
 assert.match(workflow,/cancel-in-progress: true/);
 assert.match(workflow,/permissions:\n  contents: read/);
 assert.equal(workflow.split('persist-credentials: false').length-1,5);
 assert.equal(workflow.split('test "$(git rev-parse HEAD)" = "$EXPECTED_SHA"').length-1,5);
 assert.doesNotMatch(workflow,/pull_request_target|continue-on-error|paths:|\.draft|\.body|wrangler deploy|--remote/);
 assert.match(workflow,/needs: \[source, backend, runtime, engine, browser\]/);
 assert.match(workflow,/if: \$\{\{ always\(\) \}\}/);
});
test('native final gate rejects failed, skipped, cancelled and missing lanes',()=>{
 const script=workflow.split("node --input-type=module <<'NODE'\n")[1]?.split('\n          NODE')[0].replace(/^          /gm,'');
 assert.ok(script);
 const green=Object.fromEntries(['source','backend','runtime','engine','browser'].map(k=>[k,{result:'success'}]));
 const run=needs=>spawnSync(process.execPath,['--input-type=module','-e',script],{env:{...process.env,RESULTS:JSON.stringify(needs)}});
 assert.equal(run(green).status,0);
 for(const lane of Object.keys(green)){
  for(const result of ['failure','skipped','cancelled','pending',null])assert.notEqual(run({...green,[lane]:{result}}).status,0,lane+' '+result);
  const missing={...green};delete missing[lane];assert.notEqual(run(missing).status,0,lane);
 }
});
test('general test inventory references canonical owners, not issue changes',()=>{
 const policy=validateGeneral();
 assert.throws(()=>validateGeneral({...policy,site:[]}));
 assert.throws(()=>validateGeneral({...policy,runtime:[...policy.runtime,policy.runtime[0]]}));
 assert.throws(()=>validateGeneral({...policy,site:[policy.runtime[0]]}));
 for(const required of ['auth-boundaries-runtime','http-contract-runtime','economic-ledger-runtime','d1-integration'])assert.ok(policy.runtime.includes('backend/tests/'+required+'.test.ts'));
 for(const required of ['publication-gate','routes-registry','dev-preview-02d-security'])assert.ok(policy.site.includes('tests/'+required+'.test.mjs'));
});

test('diagnostics are opt-in, fixed and exact-head; automatic specialist workflows are retired',()=>{
 const source=readFileSync(new URL('../.github/workflows/ci-diagnostics.yml',import.meta.url),'utf8');
 assert.match(source,/^  workflow_dispatch:$/m);
 assert.doesNotMatch(source,/^  (?:pull_request|pull_request_target|push|schedule|workflow_run):/m);
 assert.match(source,/\$EXPECTED_SHA.*\$GITHUB_SHA/);
 assert.match(source,/GITHUB_ACTOR.*FraGioco9/);
 assert.equal(source.split('needs: verify').length-1,7);
 assert.equal(source.split('persist-credentials: false').length-1,7);
 for(const command of ['players-generation-phase1-qa.mjs','players-generation-audit.mjs','players-suitability-extremes-qa.mjs','audit:regulation-90','audit:natural-concurrent-pairs','audit:expanded-native-pairs','audit:contact-dynamics','audit:secondary-press','audit:role-continuity','tests/daily-progression-full-rehearsal.mts'])assert.ok(source.includes(command),command);
 for(const name of ['players-generation-trial','match-engine-b06b-long','match-engine-m17','match-engine-m18','match-engine-m19','match-engine-m20','d12-f4-progression-scale'])assert.throws(()=>readFileSync(new URL('../.github/workflows/'+name+'.yml',import.meta.url)),{code:'ENOENT'});
 assert.doesNotMatch(source,/continue-on-error|wrangler deploy|--remote/);
});

test('standalone regression aggregate rejects missing or unsuccessful lanes and distinguishes absent parity',()=>{
 const source=readFileSync(new URL('../.github/workflows/ci-periodic-full.yml',import.meta.url),'utf8');
 assert.doesNotMatch(source,/needs\.(?:scope|head-exact)|github\.event\.pull_request|continue-on-error|uses: \.\/\.github\/workflows\//);
 assert.equal(source.split('persist-credentials: false').length-1,8);
 assert.match(source,/git merge-base --is-ancestor "\$PR_BASE_SHA" HEAD/);
 const script=source.split("node --input-type=module <<'NODE'\n")[1]?.split('\n          NODE')[0].replace(/^          /gm,'');
 assert.ok(script);
 const green=Object.fromEntries(['verify','site','backend','ongoing-world','account-browser','operator-final','match-engine','browser'].map(k=>[k,{result:'success'}]));
 const run=(results,base='')=>spawnSync(process.execPath,['--input-type=module','-e',script],{env:{...process.env,RESULTS:JSON.stringify(results),BASE_SHA:base}});
 assert.equal(run({...green,parity:{result:'skipped'}}).status,0);
 assert.equal(run({...green,parity:{result:'success'}},'a'.repeat(40)).status,0);
 assert.notEqual(run({...green,parity:{result:'skipped'}},'a'.repeat(40)).status,0);
 assert.notEqual(run({...green,parity:{result:'success'}}).status,0);
 for(const lane of Object.keys(green)){
  for(const result of ['failure','skipped','cancelled'])assert.notEqual(run({...green,[lane]:{result},parity:{result:'skipped'}}).status,0,lane+' '+result);
  const missing={...green};delete missing[lane];assert.notEqual(run({...missing,parity:{result:'skipped'}}).status,0,lane);
 }
});

test('standalone container regression uses Bash for Bash-only scripts',()=>{
 const source=readFileSync(new URL('../.github/workflows/ci-periodic-full.yml',import.meta.url),'utf8');
 for(const name of ['Execute full browser lane','Validate explicit ancestor and execute applicable parity']){
  const step=source.split('      - name: '+name+'\n')[1]?.split('\n      - ')[0];
  assert.ok(step,name);
  assert.match(step,/^        shell: bash$/m,name);
 }
});

test('network baseline waits for local requests and reports transport failures, not global networkidle',async()=>{
 const {createLocalNetworkTracker}=await import('../tools/ci-local-network-tracker.mjs');
 let now=0;
 const tracker=createLocalNetworkTracker('http://app.localhost:2000',()=>now);
 const request=(url,error)=>({url:()=>url,method:()=> 'GET',resourceType:()=> 'fetch',failure:()=>error?{errorText:error}:null});
 const local=request('http://app.localhost:2000/api/world');
 const external=request('https://example.invalid/asset');
 tracker.start(local);tracker.start(external);
 now=1000;assert.equal(tracker.settled(),false);
 tracker.ready();
 now=2000;assert.equal(tracker.settled(),false);
 assert.deepEqual(tracker.snapshot().pending,[{url:local.url(),type:'fetch'}]);
 tracker.finish(local);
 now=2499;assert.equal(tracker.settled(),false);
 now=2500;assert.equal(tracker.settled(),true);
 const failed=request('http://app.localhost:2000/api/account/permissions','net::ERR_CONNECTION_RESET');
 tracker.start(failed);assert.equal(tracker.settled(),false);
 tracker.finish(failed,true);
 now=3000;assert.equal(tracker.settled(),true);
 assert.deepEqual(tracker.snapshot().transportFailures,[{url:failed.url(),type:'fetch',error:'net::ERR_CONNECTION_RESET'}]);
 const baseline=readFileSync(new URL('./clean-ui-03-network-baseline.mjs',import.meta.url),'utf8');
 assert.match(baseline,/tracker\.settled\(\)/);
 assert.match(baseline,/assert\.deepEqual\(tracker\.snapshot\(\)\.transportFailures,\[\]/);
 assert.match(baseline,/assert\.deepEqual\(unexpected,\[\]/);
 assert.match(baseline,/assert\.equal\(response\?\.status\(\),200,route\)/);
 assert.doesNotMatch(baseline,/waitUntil:\s*["']networkidle["']/);
});

test('network tracker accepts only explicitly marked empty unavailable Worker responses',async()=>{
 const {createLocalNetworkTracker}=await import('../tools/ci-local-network-tracker.mjs');
 const origin='http://app.localhost:2000';let now=0;
 const t=createLocalNetworkTracker(origin,()=>now);
 const request=(path,error)=>({url:()=>origin+path,method:()=> 'GET',resourceType:()=> 'fetch',failure:()=>({errorText:error})});
 const headers={'content-length':'0','x-fc-dev-worker-unavailable':'1'};
 const world=request('/api/world','net::ERR_ABORTED');
 t.ready();t.start(world);t.response(world,404,headers);
 now=500;assert.equal(t.settled(),true);
 t.finish(world,true);
 assert.equal(t.snapshot().cancelledEmpty.length,1);assert.deepEqual(t.snapshot().transportFailures,[]);
 for(const [path,status,h] of [['/api/world',404,{'content-length':'0'}],['/api/world',500,headers],['/api/world?unexpected=1',404,headers],['/api/other',404,headers],['/api/world',404,{...headers,'content-length':'1'}]]){
  const r=request(path,'net::ERR_ABORTED');t.start(r);t.response(r,status,h);
  assert.equal(t.snapshot().pending.length,1);t.finish(r,true);
 }
 assert.equal(t.snapshot().transportFailures.length,5);
 const r=request('/api/account/permissions','net::ERR_CONNECTION_RESET');
 t.start(r);t.response(r,404,headers);t.finish(r,true);
 assert.equal(t.snapshot().transportFailures.length,6);
});

test('static app preview returns marked empty 404s only for absent Worker probes',async()=>{
 const {createPreviewServer}=await import('../tools/dev-standings-preview.mjs');
 const {request}=await import('node:http');
 const {once}=await import('node:events');
 assert.ok(!process.env.FC_ADMIN_API_TARGET,'test requires standalone preview');
 const server=createPreviewServer({subdomains:true});server.listen(0,'127.0.0.1');await once(server,'listening');
 const get=(path,host='app.localhost:2000',method='GET')=>new Promise((resolve,reject)=>{
  const req=request({host:'127.0.0.1',port:server.address().port,path,method,headers:{host}},res=>{
   let body='';res.on('data',chunk=>body+=chunk);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));
  });req.on('error',reject);req.end();
 });
 try{
  for(const path of ['/api/world','/api/account/permissions','/api/admin/session']){
   const res=await get(path);assert.equal(res.status,404);assert.equal(res.headers['content-length'],'0');
   assert.equal(res.headers['x-fc-dev-worker-unavailable'],'1');assert.equal(res.body,'');
  }
  for(const [path,host,method] of [['/api/unknown'],['/api/world?unexpected=1'],['/api/world','localhost:2000'],['/api/world','app.localhost:2000','POST']]){
   const res=await get(path,host,method);assert.equal(res.headers['x-fc-dev-worker-unavailable'],undefined);
   assert.equal(res.status,method==='POST'?405:404);
  }
 }finally{await new Promise(resolve=>server.close(resolve))}
});
