import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

// The one-off PR integrations have already been merged (#496 and #263).
// Keep the verified builder and benchmark executable, but no dead PR workflow.
test('obsolete PR-specific workflows do not launch for unrelated changes',()=>{
 for(const name of ['cloudflare-preview-package.yml','render-01-perf.yml'])
   assert.equal(existsSync(new URL('../.github/workflows/'+name,import.meta.url)),false,name);
 assert.equal(existsSync(new URL('../tools/benchmark-standings-first-paint.mjs',import.meta.url)),true);
 assert.equal(existsSync(new URL('../backend/tools/prepare-preview.mts',import.meta.url)),true);
});

test('Cloudflare DEV Preview package remains behind an owner-only manual exact-head release',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/manual-cloudflare-dev-preview.yml',import.meta.url),'utf8');
 assert.match(workflow,/^  workflow_dispatch:$/m);
 assert.doesNotMatch(workflow,/^  (?:pull_request|push|schedule|workflow_run|repository_dispatch):/m);
 assert.match(workflow,/GITHUB_ACTOR.*FraGioco9/);
 assert.match(workflow,/GITHUB_TRIGGERING_ACTOR.*FraGioco9/);
 assert.match(workflow,/GITHUB_REF.*refs\/heads\/main/);
 assert.match(workflow,/EXPECTED_SHA.*GITHUB_SHA/);
 assert.match(workflow,/Verify main CI and build immutable public Worker package/);
 assert.match(workflow,/const workflows = \['landing-checks\.yml', 'int24-browser-qa\.yml'\]/);
 assert.match(workflow,/ref: \$\{\{ inputs\.expected_sha \}\}/);
 assert.match(workflow,/persist-credentials: false/);
 assert.match(workflow,/prepare-preview\.mts/);
 assert.match(workflow,/verifyPreviewPackage/);
 assert.match(workflow,/publicationAuthorized!==false/);
 assert.match(workflow,/app\.preview\.footballconductor\.com/);
 assert.match(workflow,/actions\/upload-artifact@v4/);
 assert.match(workflow,/Independently verify artifact hashes/);
 assert.match(workflow,/no Cloudflare credentials/);
 assert.match(workflow,/Deploy only to existing DEV\/Preview Worker/);
 assert.doesNotMatch(workflow,/--remote|d1 execute|wrangler d1|run migrations/i);
});

const repositoryWorkflows=['manual-cloudflare-dev-preview.yml','manual-debug-manifest-hash.yml'];
for(const name of repositoryWorkflows){
 test(name+' binds the canonical repository name to the immutable repository ID',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/'+name,import.meta.url),'utf8');
  assert.match(workflow,/^\s*\[\[ "\$GITHUB_REPOSITORY_ID" == "1405554413" \]\] \|\| exit 1$/m);
  assert.match(workflow,/^\s*\[\[ "\$GITHUB_REPOSITORY" == "FraGioco9\/football-conductor" \]\] \|\| exit 1$/m);
  assert.match(workflow,/GITHUB_EVENT_NAME.*workflow_dispatch/);
  assert.match(workflow,/GITHUB_REF.*refs\/heads\/main/);
  // Equality is symmetric, but the literal variables and fail-closed guard are mandatory.
  assert.match(workflow,/^\s*\[\[ (?:"\$EXPECTED_SHA" == "\$GITHUB_SHA"|"\$GITHUB_SHA" == "\$EXPECTED_SHA") \]\] \|\| \{[^\n]*exit 1; \}$/m);
  assert.doesNotMatch(workflow,/^  (?:pull_request|push|schedule|workflow_run|repository_dispatch):/m);
 });
 test(name+' rejects reused names and foreign repository identities in Bash',{skip:process.platform==='win32'?'Linux CI executes the Bash matrix; Windows runs static contracts':false},()=>{
  const workflow=readFileSync(new URL('../.github/workflows/'+name,import.meta.url),'utf8');
  const guards=workflow.split('\n').filter(line=>line.trimStart().startsWith('[[ "$GITHUB_REPOSITORY_ID"')||line.trimStart().startsWith('[[ "$GITHUB_REPOSITORY"'));
  assert.equal(guards.length,2);
  for(const [repository,id,expected] of [
   ['FraGioco9/football-architect','1405554413',1],
   ['FraGioco9/football-conductor','1405554413',0],
   ['FraGioco9/football-architect','999999999',1],
   ['FraGioco9/football-conductor','999999999',1],
   ['other/football-conductor','1405554413',1],
   ['FraGioco9/other','1405554413',1],
   ['FraGioco9/football-conductor','',1],
   ['','1405554413',1]
  ]){
   const run=spawnSync('bash',['-c','set -euo pipefail\n'+guards.join('\n')],{env:{...process.env,GITHUB_REPOSITORY:repository,GITHUB_REPOSITORY_ID:id},encoding:'utf8'});
   assert.ifError(run.error);
   assert.equal(run.status,expected,repository+' / '+id+' / '+run.stderr);
  }
 });
}

test('manual release fixes the app origin with no dispatch choice and independently validates it',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/manual-cloudflare-dev-preview.yml',import.meta.url),'utf8');
 assert.deepEqual([...workflow.split('\npermissions:')[0].matchAll(/^      ([a-z_]+):$/gm)].map(match=>match[1]),['expected_sha']);
 assert.doesNotMatch(workflow,/\bpreview_origin\b/);
 assert.ok(!workflow.includes('https://preview.football-architect.workers.dev'));
 assert.ok(workflow.includes('c.workers_dev!==false||c.preview_urls!==false'));
 assert.equal(workflow.split('PREVIEW_ORIGIN: https://app.preview.footballconductor.com').length-1,2);
 assert.ok(workflow.includes('--origin "$PREVIEW_ORIGIN"'));
 assert.ok(workflow.includes("if(process.env.PREVIEW_ORIGIN!=='https://app.preview.footballconductor.com')throw Error('Unapproved Preview origin')"));
 const guard=workflow.split('\n').find(line=>line.trimStart().startsWith('[[ "$PREVIEW_ORIGIN"'));
 assert.ok(guard);
 if(process.platform!=='win32')for(const [origin,status] of [['https://preview.football-architect.workers.dev',1],['https://app.preview.footballconductor.com',0],['https://preview.footballconductor.com',1],['https://app.preview.footballconductor.com/',1],['https://app.preview.footballconductor.com.evil.invalid',1],['https://app.footballconductor.com',1],['',1]]){
  const run=spawnSync('bash',['-c','set -euo pipefail\n'+guard],{env:{...process.env,PREVIEW_ORIGIN:origin}});
  assert.equal(run.status,status,origin);
 }
});


 // Execute the actual pre-checkout verifier from the workflow, using a local mock API.
const verifierWorkflow=readFileSync(new URL('../.github/workflows/manual-cloudflare-dev-preview.yml',import.meta.url),'utf8');
const embedded=verifierWorkflow.match(/node <<'EXACT_HEAD_CI_NODE'\n([\s\S]*?)\n\s*EXACT_HEAD_CI_NODE/)[1];
const boundary=embedded.indexOf("const {execFileSync} = require('node:child_process');");
assert.ok(boundary>0);
const verifyExactHead=new Function(embedded.slice(0,boundary)+'\nreturn verifyExactHead;')();
const sha='a'.repeat(40), repository='FraGioco9/football-conductor', repositoryId=1405554413;
const identity={id:repositoryId,full_name:repository};
const site='landing-checks.yml', browser='int24-browser-qa.yml';
const run=(wf,id,overrides={})=>({id,run_number:id,run_attempt:1,head_sha:sha,event:'push',head_branch:'main',
 path:'.github/workflows/'+wf,repository:identity,head_repository:identity,status:'completed',conclusion:'success',...overrides});
const s=run(site,11), b=run(browser,12);
function check({indexed={},pages=[[s,b]],direct=[s,b],errorAt=null}={}){
 const log=[], calls=[];
 const api=endpoint=>{
  calls.push(endpoint);
  if(endpoint===errorAt)throw Error('API error');
  const wf=endpoint.match(/workflows\/([^/]+)\/runs\?/);
  if(wf)return {workflow_runs:indexed[wf[1]]??[]};
  const page=endpoint.match(/runs\?per_page=100&page=(\d+)$/);
  if(page)return {workflow_runs:pages[Number(page[1])-1]??[]};
  const id=endpoint.match(/runs\/(\d+)$/);
  if(id)return direct.find(row=>row.id===Number(id[1]));
  throw Error('Unexpected API endpoint: '+endpoint);
 };
 verifyExactHead(api,sha,repository,repositoryId,message=>log.push(message));
 return {log,calls};
}
test('DEV Preview exact-head discovery recovers unfiltered runs with direct verification',()=>{
 const {log,calls}=check();
 assert.equal(log.length,2);
 assert.ok(log.every(line=>line.includes('source=unfiltered')));
 assert.ok(calls.some(url=>url.endsWith('/runs/11')));
 assert.ok(calls.some(url=>url.endsWith('/runs/12')));
 const indexed=check({indexed:{[site]:[s],[browser]:[b]}});
 assert.ok(indexed.log.every(line=>line.includes('source=indexed')));
});
test('DEV Preview discovery reaches later pages and fails closed at its bound',()=>{
 const noise=Array.from({length:100},(_,i)=>run(site,1000+i,{head_sha:'b'.repeat(40)}));
 assert.equal(check({pages:[noise,[s,b]]}).log.length,2);
 assert.throws(()=>check({indexed:{[site]:[s],[browser]:[b]},pages:[noise,noise,noise]}),/recent listing bound reached/);
});
test('DEV Preview discovery never substitutes foreign, stale, wrong event or wrong workflow runs',()=>{
 for(const bad of [
  {...s,head_sha:'b'.repeat(40)}, {...s,event:'workflow_dispatch'}, {...s,head_branch:'topic'},
  {...s,path:'.github/workflows/other.yml'}, {...s,repository:{...identity,id:1}},
  {...s,head_repository:{...identity,id:1}}, {...s,run_attempt:0}
 ])assert.throws(()=>check({indexed:{[site]:[bad]},pages:[[bad,b]]}),/no matching run/);
});
test('DEV Preview discovery blocks newer failures, pending runs and conflicting same-attempt evidence',()=>{
 for(const bad of [
  run(site,13,{conclusion:'failure'}), run(site,13,{status:'in_progress',conclusion:null}),
  {...s,run_attempt:2,conclusion:'failure'}, {...s,conclusion:'cancelled'}
 ])assert.throws(()=>check({indexed:{[site]:[s]},pages:[[bad,b]],direct:[s,b,bad]}),/latest run not successful/);
 const retry={...s,run_attempt:2};
 assert.equal(check({indexed:{[site]:[s]},pages:[[retry,b]],direct:[retry,b]}).log.length,2);
});
test('DEV Preview discovery rejects direct mismatch, newly pending attempt and API errors',()=>{
 for(const bad of [{...s,head_branch:'other'},{...s,run_attempt:2,status:'in_progress',conclusion:null},{...s,conclusion:'failure'}])
  assert.throws(()=>check({direct:[bad,b]}),/direct run mismatch/);
 assert.throws(()=>check({errorAt:'repos/'+repository+'/actions/runs?per_page=100&page=1'}),/API error/);
});
