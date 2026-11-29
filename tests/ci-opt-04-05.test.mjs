import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('FULL gate waits for missing evidence rather than failing at the first observation',()=>{
 const source=readFileSync('tools/ci-full-evidence.cjs','utf8');
 assert.match(source,/while\s*\(/);
 assert.match(source,/PENDING/);
 assert.match(source,/BLOCKED/);
 assert.doesNotMatch(source,/core.setFailed\('Missing FULL workflow/);
});
test('test ownership inventory rejects additions before running suites',async()=>{
 const {auditDiscovery}=await import('../tools/ci-discovery.mjs');
 const result=auditDiscovery();assert.ok(result.total>150);
 assert.throws(()=>auditDiscovery({extra:['tests/unrecognized.test.mjs']}),/Unclassified/);
});
test('diagnostics retain assertion data and never infer a flaky pass',async()=>{
 const {diagnose}=await import('../tools/ci-diagnostics.mjs');
 const result=diagnose({text:'AssertionError [ERR_ASSERTION]: score\nactual: 1\nexpected: 24',command:['node','--test','tests/example.test.mjs'],exitCode:1});
 assert.equal(result.status,'FAIL');assert.match(result.reproduce,/node/);assert.match(result.actual,/1/);assert.match(result.expected,/24/);
 assert.equal(result.category,'Product regression');assert.equal(result.classification,'provisional');
});

const {evaluateRun,verify,requirements}=await import('../tools/ci-full-evidence.cjs');
const sha='a'.repeat(40);
function run(overrides={}){return {id:1,head_sha:sha,event:'pull_request',status:'completed',conclusion:'success',run_attempt:1,html_url:'https://example.invalid/1',...overrides};}
function jobs(workflow){return requirements[workflow].map(([name,step,execution])=>({name,conclusion:'success',steps:[...new Set([step,execution||step])].map(name=>({name,conclusion:'success'}))}));}
for(const workflow of Object.keys(requirements)){
 test(workflow+': FULL evidence excludes stale, skipped, pending, failed and cancelled runs',()=>{
  const good=jobs(workflow);
  assert.equal(evaluateRun(run(),good,sha,workflow).state,'PASS');
  assert.equal(evaluateRun(run({head_sha:'b'.repeat(40)}),good,sha,workflow).state,'STALE');
  assert.equal(evaluateRun(run({status:'in_progress',conclusion:null}),good,sha,workflow).state,'PENDING');
  assert.equal(evaluateRun(run({conclusion:'failure'}),good,sha,workflow).state,'FAIL');
  assert.equal(evaluateRun(run({conclusion:'cancelled'}),good,sha,workflow).state,'CANCELLED');
  assert.equal(evaluateRun(run(),[],sha,workflow).state,'MISSING');
  good[0].steps[0].conclusion='skipped';assert.equal(evaluateRun(run(),good,sha,workflow).state,'NARROW');
 });
}
function withPlan(workflow,proof){
 const name=workflow==='landing-checks.yml'?'head-exact':'scope';
 const job=proof.find(j=>j.name===name);
 const step={name:'Record exact-head dependency impact plan',conclusion:'success'};
 if(job)job.steps.push(step);
 else proof.push({name,conclusion:'success',steps:[step]});
 return proof;
}
test('current gate requires successful exact-head shadow planner execution in every workflow',()=>{
 for(const wf of Object.keys(requirements)){
  const proof=wf==='admin-world-checks.yml'?currentAdminProof():jobs(wf);
  const options={requirePlan:true,requireOngoing:wf==='admin-world-checks.yml'};
  assert.equal(evaluateRun(run(),proof,sha,wf,options).state,'MISSING');
  withPlan(wf,proof);
  assert.equal(evaluateRun(run(),proof,sha,wf,options).state,'PASS');
  const scope=proof.find(j=>j.name===(wf==='landing-checks.yml'?'head-exact':'scope'));
  scope.steps.find(s=>s.name==='Record exact-head dependency impact plan').conclusion='skipped';
  assert.equal(evaluateRun(run(),proof,sha,wf,options).state,'MISSING');
 }
});
function currentAdminProof(){
 const proof=jobs('admin-world-checks.yml');
 proof[0].steps.push(...['Test password and world contracts (no remote services)',
  'Verify D1-compatible SQLite migration locally','Typecheck backend with pinned TypeScript',
  'Audit backend imports and cycles (read-only BE-01)','Verify ongoing-world lifecycle without bootstrap'].map(name=>({name,conclusion:'success'})));
 proof.find(j=>j.name.startsWith('Final local operator')).steps.push(...['Verify DEV operator runtime and PowerShell regressions before full rehearsal',
  'Verify operator bootstrap, recovery and local persistence across restart'].map(name=>({name,conclusion:'success'})));
 return proof;
}
test('current Admin proof requires fresh ongoing-world execution and never accepts the retired rehearsal',()=>{
 const wf='admin-world-checks.yml',proof=currentAdminProof(),check=()=>evaluateRun(run(),proof,sha,wf,{requireOngoing:true}).state;
 assert.equal(check(),'PASS');
 const ongoing=proof[0].steps.find(s=>s.name==='Verify ongoing-world lifecycle without bootstrap');
 for(const conclusion of ['skipped','cancelled','failure']){ongoing.conclusion=conclusion;assert.equal(check(),'MISSING');}
 ongoing.conclusion='success';
 const operator=proof.find(j=>j.name.startsWith('Final local operator'));
 operator.steps.push({name:'Execute isolated economic rehearsal',conclusion:'success'});
 assert.equal(check(),'MISSING');operator.steps.pop();
 operator.steps.find(s=>s.name==='Verify operator bootstrap, recovery and local persistence across restart').conclusion='skipped';
 assert.equal(check(),'MISSING');
 assert.equal(evaluateRun(run(),jobs(wf),sha,wf,{requireOngoing:true}).state,'MISSING');
});
function fake({stale=false,missing=false,failed=false}={}){
 let tick=0,calls=0;
 const api={pulls:{get:async()=>({data:{state:'open',head:{sha:stale&&calls++>0?'b'.repeat(40):sha,repo:{full_name:'owner/repo'}},base:{ref:'main'}}})},actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs'}};
 const github={rest:api,paginate:async(method,opts)=>method==='runs'?(missing||tick===0?[]:[run({id:Object.keys(requirements).indexOf(opts.workflow_id)+1,conclusion:failed?'failure':'success'})]):withPlan(Object.keys(requirements)[opts.run_id-1],Object.keys(requirements)[opts.run_id-1]==='admin-world-checks.yml'?currentAdminProof():jobs(Object.keys(requirements)[opts.run_id-1]))};
 const core={info:()=>{},summary:{addHeading(){return this},addCodeBlock(){return this},async write(){}}};
 return {github,core,context:{repo:{owner:'owner',repo:'repo'}},prNumber:1,expected:sha,maxWaitMs:3,intervalMs:1,now:()=>tick,wait:async()=>{tick++}};
}
test('gate observes evidence completion without rerunning suites',async()=>{assert.equal((await verify(fake())).length,3)});
test('gate invalidates a changed PR HEAD while waiting',async()=>{await assert.rejects(verify(fake({stale:true})),/stale HEAD/)});
test('gate deadline stays BLOCKED rather than passing absent evidence',async()=>{await assert.rejects(verify(fake({missing:true})),/BLOCKED.*PENDING/)});
test('failed evidence never waits into a successful result',async()=>{await assert.rejects(verify(fake({failed:true})),/FAIL\/CANCELLED/)});
test('reuse accepts only earlier completed exact-head FULL runs and excludes current run',async()=>{
 const {findReusable}=await import('../tools/ci-full-evidence.cjs');
 const github={rest:{actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs'}},paginate:async(method)=>method==='runs'?[run({id:3}),run({id:2}),run({id:1,head_sha:'b'.repeat(40)})]:withPlan('landing-checks.yml',jobs('landing-checks.yml'))};
 assert.equal(await findReusable({github,owner:'owner',repo:'repo',sha,workflow:'landing-checks.yml',currentRun:3}),2);
 assert.equal(await findReusable({github,owner:'owner',repo:'repo',sha,workflow:'landing-checks.yml',currentRun:2}),null);
});
test('a failed FULL with skipped success marker cannot fall back to earlier green',()=>{
 const skipped=jobs('landing-checks.yml');skipped[0].steps[0].conclusion='skipped';
 assert.equal(evaluateRun(run({conclusion:'failure'}),skipped,sha,'landing-checks.yml').state,'FAIL');
 assert.equal(evaluateRun(run({conclusion:'cancelled'}),skipped,sha,'landing-checks.yml').state,'CANCELLED');
});
test('manual dispatch cannot replace PR-base-dependent FULL coverage',()=>{
 assert.equal(evaluateRun(run({event:'workflow_dispatch'}),jobs('int24-browser-qa.yml'),sha,'int24-browser-qa.yml').state,'IGNORED');
});
test('source execution is required even when a reuse-only run succeeds',()=>{
 const proof=jobs('landing-checks.yml');proof[0].steps.find(s=>s.name==='Site contracts (full)').conclusion='skipped';
 assert.equal(evaluateRun(run(),proof,sha,'landing-checks.yml').state,'REUSED');
});
test('discovery refuses unsupported test suffixes',async()=>{
 const {auditDiscovery}=await import('../tools/ci-discovery.mjs');
 for(const name of ['tests/new.test.js','tests/new.test.cjs','backend/tests/new.test.cts'])assert.throws(()=>auditDiscovery({extra:[name]}),/Unclassified/);
});
test('unknown paths fail closed and direct dependent contracts are selected',async()=>{
 const {classifyImpact}=await import('../tools/ci-opt-01-impact.mjs');
 for(const p of ['assets/competition-never-before-seen.js','calendar/unknown.R'])assert.equal(classifyImpact([p]).mode,'full');
 assert.ok(classifyImpact(['assets/competition-overview-teams.mjs']).tests.includes('tests/competition-overview-teams.test.mjs'));
});

test('stacked PRs skip FULL gate, but main-base verification remains strict on base edits',()=>{
 const source=readFileSync('.github/workflows/ci-opt-03-full-gate.yml','utf8');
 assert.match(source,/types: \[[^\]]*edited\]/);
 assert.match(source,/if: \$\{\{ github\.event_name == 'workflow_dispatch' \|\| github\.event\.pull_request\.base\.ref == 'main' \}\}/);
 assert.match(source,/pr\.base\.ref!=='main'/);
});

test('gate executes its tested observer inline, without evaluating candidate code',()=>{
 const source=readFileSync('.github/workflows/ci-opt-03-full-gate.yml','utf8');
 const observer=readFileSync('tools/ci-full-evidence.cjs','utf8').split('\n').filter(l=>!l.startsWith('module.exports=')).join('\n').trim();
 const embedded=source.split('      - name: Verify exact PR head and complete FULL workflow evidence')[1].split('          script: |\n')[1].split('\n').map(l=>l.startsWith('            ')?l.slice(12):l).join('\n');
 assert.ok(embedded.startsWith(observer));assert.doesNotMatch(embedded,/require\(/);
 assert.match(source,/Checkout trusted base policy/);assert.match(source,/node "\$POLICY_ROOT\/tools\/ci-active-plan\.mjs"/);
 assert.doesNotMatch(source,/node (?:\.\/|fa-candidate\/)tools\/ci-active-plan/);
});

test('ownership labels cannot hide executable tests in manual or helper lanes',async()=>{
 const {auditDiscovery}=await import('../tools/ci-discovery.mjs');
 const manifest=JSON.parse(readFileSync('tools/ci-test-ownership.json','utf8'));
 manifest.tests['tests/ci-opt-04-05.test.mjs']='manual';
 assert.throws(()=>auditDiscovery({manifest}),/Executable test/);
});

test('FULL proof for another PR base is stale even on identical source HEAD',()=>{
 const old=run({pull_requests:[{number:1,head:{sha},base:{sha:'b'.repeat(40)}}]});
 assert.equal(evaluateRun(old,jobs('landing-checks.yml'),sha,'landing-checks.yml',{prNumber:1,baseSha:'c'.repeat(40)}).state,'STALE');
});

test('FULL Admin proof requires independently completed Chromium and WebKit account jobs',()=>{
 const names=requirements['admin-world-checks.yml'].map(([name])=>name);
 for(const name of ['Account UI (chromium)','Account UI (webkit)'])assert.ok(names.includes(name));
 const incomplete=jobs('admin-world-checks.yml').filter(j=>j.name!=='Account UI (webkit)');
 assert.notEqual(evaluateRun(run(),incomplete,sha,'admin-world-checks.yml').state,'PASS');
});
test('account engine matrix is independent of Worker contracts and preserves both engines',()=>{
 const source=readFileSync('.github/workflows/admin-world-checks.yml','utf8');
 const matrix=source.split('\n  account-browser:')[1]?.split('\n  operator-final:')[0];
 assert.ok(matrix,'separate account job');assert.match(matrix,/needs: scope/);assert.doesNotMatch(matrix,/needs:.*password-policy/);
 assert.match(matrix,/fail-fast: false/);assert.match(matrix,/engine: \[chromium, webkit\]/);
 for(const suite of ['player-safe-return','account-pages','account-feedback','account-usability','control-focus','profile-navigation','account-interaction','account-layout','competition-season-zero-club-links'])assert.ok(matrix.includes('tests/'+suite+'-browser.mjs'),suite);
 assert.match(matrix,/tests\/admin-settings-browser\.mjs/);assert.match(matrix,/FA_AUTH_BROWSER: \$\{\{ matrix.engine \}\}/);
});
// TEST-SUITE-02 (#738): the real five-action Chrome journey is not optional on
// ordinary Match Engine PRs. This contract protects the workflow, not just the
// existence of a test file that could silently remain skipped forever.
function verifyMatchEngineActionLabGate(source){
 const job=source.split(/\r?\n  match-engine:\r?\n/)[1]?.split(/\r?\n  [a-z][a-z0-9-]*:\r?\n/)[0];
 assert.ok(job,'ME-01 must retain its match-engine job');
 assert.match(source,/^on:\r?\n  pull_request:\r?\n    paths:\r?\n      - 'match-engine\/\*\*'$/m,
  'Normal Match Engine file edits must trigger ME-01');
 assert.match(source,/^      - '\.github\/workflows\/match-engine-01\.yml'$/m,
  'Changes to the ME-01 workflow must trigger its own test');
 assert.match(job,/ref: \$\{\{ github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/,
  'Checkout must use exact PR HEAD');
 assert.match(job,/      - name: Verify exact PR HEAD\r?\n/);
 for(const command of [
  'npm --prefix match-engine test',
  'node --test tests/app-subdomain-preview.test.mjs tests/app-canonical-routes.test.mjs',
  'node --test match-engine/tests/lab-viewport-browser.test.mjs'
 ])assert.ok(job.includes('run: '+command),'ME-01 lost retained check: '+command);
 const marker='      - name: Five Action LABs clean-stack Chrome interaction';
 assert.equal(job.split(marker).length,2,'Exactly one Action LAB Chrome step is required');
 const stepStart=job.indexOf(marker),rest=job.slice(stepStart);
 const nextStep=rest.search(/\r?\n      - (?:name|uses):/);
 const actionStep=nextStep<0?rest:rest.slice(0,nextStep);
 assert.doesNotMatch(actionStep,/^\s*if:/m,'Action LAB must not be branch-gated or skipped');
 assert.doesNotMatch(actionStep,/^\s*continue-on-error:/m,'Action LAB failure must be fatal');
 assert.match(actionStep,/^\s*run: node --test match-engine\/tests\/action-labs-browser\.test\.mjs\s*$/m,
  'ME-01 must execute real Action LAB Chrome, not a placeholder');
 const viewport=job.indexOf('      - name: Browser viewport fit (Chrome, Advanced settings open and closed)');
 const benchmark=job.indexOf('      - name: Measured local CPU / memory sample');
 assert.ok(viewport>=0&&viewport<stepStart&&benchmark>stepStart,
  'Keep localhost:2000 browser steps sequential: viewport, actions, benchmark');
}

test('ME-01 requires the five Action LAB journeys on every matching PR HEAD',()=>{
 verifyMatchEngineActionLabGate(readFileSync('.github/workflows/match-engine-01.yml','utf8'));
});
test('ME-01 workflow contract detects historical branch skips and silent coverage loss',()=>{
 const source=readFileSync('.github/workflows/match-engine-01.yml','utf8');
 const command='        run: node --test match-engine/tests/action-labs-browser.test.mjs';
 const marker='      - name: Five Action LABs clean-stack Chrome interaction';
 const altered=[
  ['historic branch-name gate',source.replace(command,"        if: branch-only\n"+command)],
  ['continue-on-error',source.replace(command,'        continue-on-error: true\n'+command)],
  ['placeholder command',source.replace(command,'        run: echo skipped')],
  ['missing Action LAB step',source.replace(marker+'\n'+command,'')],
  ['no normal Match Engine path',source.replace("      - 'match-engine/**'","      - 'docs/**'")],
  ['lost viewport prerequisite',source.replace('      - name: Browser viewport fit (Chrome, Advanced settings open and closed)','      - name: Deprecated viewport')],
  ['lost exact PR HEAD',source.replace('ref: '+']
 ];
 for(const [reason,broken] of altered){
  assert.notEqual(broken,source,'Mutation fixture must change workflow: '+reason);
  assert.throws(()=>verifyMatchEngineActionLabGate(broken),{name:'AssertionError'},reason);
 }
});


test('isolated Browser FULL evidence cannot pass with missing or skipped required lanes',()=>{
 const workflow='int24-browser-qa.yml';
 const proof=jobs(workflow);
 proof[0].steps.push({name:'Verify browser lane results',conclusion:'success'});
 const scope={name:'scope',conclusion:'success',steps:[
  {name:'Select browser lanes',conclusion:'success'},
  {name:'CSS parity required',conclusion:'success'},
  {name:'Visual parity required',conclusion:'success'}
 ]};
 proof.push(scope);
 for(const lane of ['core','responsive','webkit','css','visual'])proof.push({name:'Browser lane ('+lane+')',conclusion:'success',steps:[{name:'Run loopback preview and browser checks',conclusion:'success'}]});
 assert.equal(evaluateRun(run(),proof,sha,workflow).state,'PASS');
 for(const name of ['scope','Browser lane (core)','Browser lane (responsive)','Browser lane (webkit)','Browser lane (css)','Browser lane (visual)']){
  assert.equal(evaluateRun(run(),proof.filter(j=>j.name!==name),sha,workflow).state,'MISSING',name);
 }
 const aggregate=proof.find(j=>j.name==='chromium');
 const marker=aggregate.steps.pop();
 assert.equal(evaluateRun(run(),proof,sha,workflow).state,'MISSING','isolated jobs must not downgrade to legacy proof');
 aggregate.steps.push(marker);
 const webkit=proof.find(j=>j.name==='Browser lane (webkit)');
 for(const conclusion of ['failure','cancelled','skipped']){
  webkit.conclusion=conclusion;
  assert.equal(evaluateRun(run(),proof,sha,workflow).state,'MISSING',conclusion);
 }
 webkit.conclusion='success';
 webkit.steps[0].conclusion='skipped';
 assert.equal(evaluateRun(run(),proof,sha,workflow).state,'MISSING');
 webkit.steps[0].conclusion='success';
 scope.steps[1].conclusion='skipped';scope.steps[2].conclusion='skipped';
 assert.equal(evaluateRun(run(),proof,sha,workflow).state,'MISSING','unexpected parity lanes contradict scope markers');
 assert.equal(evaluateRun(run(),proof.filter(j=>!['Browser lane (css)','Browser lane (visual)'].includes(j.name)),sha,workflow).state,'PASS');
});

test('Match Engine exceptions permit only appended test files and static LAB routes',async()=>{
 const {staticRoutes,newTestCommands}=await import('../tools/ci-match-engine.cjs');
 const manifest=(command,dependencies={})=>JSON.stringify({scripts:{test:command},dependencies});
 const original='node --test tests/core.test.mjs';
 assert.ok(newTestCommands(manifest(original),manifest(original+' tests/pass.test.mjs')));
 for(const next of [manifest('node --test tests/pass.test.mjs'),manifest(original+' && true'),
  manifest(original+' tests/pass.test.mjs',{rapier:'latest'})])assert.equal(newTestCommands(manifest(original),next),false);
 const old="const MATCH_ENGINE_LAB = Object.freeze({\n  '/existing': 'existing'\n});\nserve();";
 const route="  '/__fa_match_engine__/lab-shot-calibration.mjs': 'match-engine/src/lab-shot-calibration.mjs',\n";
 const next=old.replace("  '/existing'",route+"  '/existing'");
 const exists=p=>p==='match-engine/src/lab-shot-calibration.mjs';
 assert.ok(staticRoutes(old,next,exists));
 for(const invalid of [next.replace('serve();','proxy();'),next.replace(route,route+route),
  next.replace('match-engine/src','backend/src'),next.replace("'/existing': 'existing'","'/existing': 'other'")])
  assert.equal(staticRoutes(old,invalid,exists),false);
 assert.equal(staticRoutes(old,next,()=>false),false);
});

test('inherited Admin evidence requires exact PR, base, head and executed proof on the candidate',async()=>{
 const {inheritedAdmin}=await import('../tools/ci-full-evidence.cjs');
 const base='b'.repeat(40),current=run({pull_requests:[{number:1,head:{sha},base:{sha:base}}]});
 const proof=[{name:'scope',conclusion:'success',steps:[{name:'Verified unchanged economic scope against executed FULL source',conclusion:'success'}]},
  {name:'Admin foundation contracts (Node 22)',conclusion:'success',steps:[{name:'FULL coverage completed',conclusion:'skipped'}]}];
 assert.ok(inheritedAdmin(current,proof,sha,1,base));
 assert.equal(inheritedAdmin(current,proof,sha,2,base),false);
 assert.equal(inheritedAdmin(current,proof,sha,1,sha),false);
 assert.equal(inheritedAdmin(current,proof,base,1,base),false);
 for(const conclusion of ['failure','skipped','cancelled']){
  proof[0].steps[0].conclusion=conclusion;
  assert.equal(inheritedAdmin(current,proof,sha,1,base),false);
 }
});

test('economic inheritance walks merged main trees and rejects changed consumers or incomplete source jobs',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join,dirname}=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const {economicSource,isolatedConsumers,isolatedDiff}=await import('../tools/ci-match-engine.cjs');
 const previous=process.cwd(),temp=mkdtempSync(join(tmpdir(),'fa-economic-ci-'));
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
 const put=(p,data)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,data);};
 const commit=title=>{git('add','.');git('commit','-qm',title);return git('rev-parse','HEAD');};
 try{
  process.chdir(temp);git('init','-q');git('config','user.name','CI');git('config','user.email','ci@example.invalid');
  put('match-engine/src/sidebar-shell.mjs','export const value=1;');const parent=commit('initial');
  put('backend/src/economy.ts','export const balance=1;');const base=commit('certified policy (#7)');
  const tree=git('rev-parse',base+'^{tree}');put('match-engine/src/core.mjs','export const gravity=10;');const head=commit('lab');
  const sourceSha='e'.repeat(40),identity={full_name:'owner/repo'};
  const pr={base:{ref:'main',sha:base},head:{sha:head,repo:identity}};
  const receipt=run({head_sha:sourceSha,pull_requests:[{number:7,head:{sha:sourceSha},base:{ref:'main',sha:parent}}]});
  const proof=jobs('admin-world-checks.yml');
  const operator=proof.find(j=>j.name.startsWith('Final local operator'));
  operator.steps.push(...['Execute isolated economic rehearsal','Verify DEV operator runtime and PowerShell regressions before full rehearsal',
    'Verify operator bootstrap, recovery and local persistence across restart'].map(name=>({name,conclusion:'success'})));
  const source={number:7,merged:true,merge_commit_sha:base,base:{ref:'main'},head:{sha:sourceSha,repo:identity}};
  const commitData={tree:{sha:tree}};
  const github={rest:{pulls:{get:async()=>({data:source})},git:{getCommit:async()=>({data:commitData})},
   actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs'}},paginate:async method=>method==='runs'?[receipt]:proof};
  const check=()=>economicSource({github,owner:'owner',repo:'repo',pr});
  assert.equal((await check()).source,sourceSha);
  // An internal stacked PR must prove the entire main-to-head diff,
  // not just its immediate parent diff, using the same executed receipt.
  git('update-ref','refs/remotes/origin/main',base);
  github.rest.repos={getBranch:async()=>({data:{commit:{sha:base}}})};
  const stackParent=head;
  put('match-engine/src/player-movement.mjs','export const speed=7;');
  const stackHead=commit('stacked isolated lab');
  const stacked={base:{ref:'feat/parent',sha:stackParent,repo:identity},head:{sha:stackHead,repo:identity}};
  const stackedCheck=()=>economicSource({github,owner:'owner',repo:'repo',pr:stacked});
  const inherited=await stackedCheck();
  assert.equal(inherited.source,sourceSha);
  assert.equal(inherited.base,stackParent);
  assert.equal(inherited.mainBase,base);
  assert.equal(inherited.mode,'match-engine');
  operator.steps.at(-1).conclusion='skipped';assert.equal(await stackedCheck(),null);operator.steps.at(-1).conclusion='success';
  stacked.base.repo={full_name:'foreign/repo'};assert.equal(await stackedCheck(),null);stacked.base.repo=identity;
  github.rest.repos.getBranch=async()=>({data:{commit:{sha:parent}}});
  assert.equal(await stackedCheck(),null);
  github.rest.repos.getBranch=async()=>({data:{commit:{sha:base}}});
  // Parent contains an economic change; the child's isolated diff cannot
  // launder it. Main-to-candidate must deny the inherited rehearsal.
  git('checkout','--detach',base);
  put('backend/src/economy.ts','export const balance=2;');const unsafeParent=commit('economic parent');
  put('match-engine/src/core.mjs','export const gravity=11;');const unsafeHead=commit('isolated child');
  stacked.base.sha=unsafeParent;stacked.head.sha=unsafeHead;
  assert.equal(await stackedCheck(),null);
  git('checkout','--detach',head);
  // Continue the original direct-main negative cases at their exact HEAD.
  operator.steps.at(-1).conclusion='skipped';assert.equal(await check(),null);operator.steps.at(-1).conclusion='success';
  commitData.tree.sha=parent;assert.equal(await check(),null);commitData.tree.sha=tree;
  pr.head.sha=base;assert.equal(await check(),null);pr.head.sha=head;
  put('backend/src/adapter.ts',"export {gravity} from '../../match-engine/src/core.mjs';");
  const shared=commit('shared consumer');assert.equal(isolatedDiff(head,shared),false);assert.equal(isolatedConsumers(shared),false);
  git('mv','match-engine/src/core.mjs','match-engine/src/lab.mjs');
  assert.equal(isolatedDiff(shared,commit('rename')),false);
 }finally{process.chdir(previous);rmSync(temp,{recursive:true,force:true});}
});

test('ME-01 evidence rejects a skipped candidate check, cancellation and stale base',async()=>{
 const {engineEvidence}=await import('../tools/ci-full-evidence.cjs');
 const base='b'.repeat(40);
 const exact=run({pull_requests:[{number:1,head:{sha},base:{sha:base}}]});
 const steps=['Verify exact PR HEAD','Install pinned physics candidate','Focused core and route security tests',
  'Existing routing/preview regressions','Browser viewport fit (Chrome, Advanced settings open and closed)',
  'Five Action LABs clean-stack Chrome interaction','Measured local CPU / memory sample'].map(name=>({name,conclusion:'success'}));
 const github={rest:{actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs'}},
  paginate:async method=>method==='runs'?[exact]:[{name:'match-engine',conclusion:'success',steps}]};
 const check=async baseSha=>(await engineEvidence({github,owner:'owner',repo:'repo',sha,prNumber:1,baseSha})).state;
 assert.equal(await check(base),'PASS');
 steps[4].conclusion='skipped';assert.equal(await check(base),'MISSING');
 exact.conclusion='cancelled';assert.equal(await check(base),'FAIL');
 assert.equal(await check(sha),'MISSING');
});

test('economic receipt verifies the remaining operator executions and cannot become a new FULL source',()=>{
 const wf='admin-world-checks.yml',proof=jobs(wf);
 const operator=proof.find(j=>j.name.startsWith('Final local operator'));
 const rehearsal={name:'Execute isolated economic rehearsal',conclusion:'success'};
 const remaining={name:'Verify operator bootstrap, recovery and local persistence across restart',conclusion:'success'};
 operator.steps.push(rehearsal,remaining,{name:'Verify DEV operator runtime and PowerShell regressions before full rehearsal',conclusion:'success'});
 assert.equal(evaluateRun(run(),proof,sha,wf).state,'PASS');
 rehearsal.conclusion='skipped';assert.equal(evaluateRun(run(),proof,sha,wf).state,'MISSING');
 proof.push({name:'scope',conclusion:'success',steps:[{name:'Verified isolated economic inputs',conclusion:'success'}]});
 assert.equal(evaluateRun(run(),proof,sha,wf).state,'ECONOMY_INHERITED');
 remaining.conclusion='skipped';assert.equal(evaluateRun(run(),proof,sha,wf).state,'MISSING');
});

test('selected public evidence requires executed site checks and verifies browser scope',async()=>{
 const {selectedPublicEvidence}=await import('../tools/ci-full-evidence.cjs');
 const base='b'.repeat(40),receipt=run({pull_requests:[{number:1,head:{sha},base:{sha:base}}]});
 const step=(name,conclusion='success')=>({name,conclusion});
 const job=(name,...steps)=>({name,conclusion:'success',steps});
 const scope=job('scope',step('Certified impacted suites'));
 const aggregate=job('chromium',step('Verify browser lane results'),step('FULL coverage completed','skipped'),step('Run loopback preview and browser checks'));
 const lane=job('Browser lane (core)',step('Run loopback preview and browser checks'));
 const check=(jobs,b=base)=>selectedPublicEvidence('int24-browser-qa.yml',receipt,jobs,sha,1,b);
 assert.equal(check([scope,aggregate,lane]),true);assert.equal(check([scope,aggregate]),false);
 assert.equal(check([scope,aggregate,lane],sha),false);
 lane.steps[0].conclusion='skipped';assert.equal(check([scope,aggregate,lane]),false);
 aggregate.steps[2].conclusion='skipped';assert.equal(check([scope,aggregate]),true);
 const site=[job('head-exact',step('Certified impacted suites')),job('landing',step('Site essential contracts (FAST and TARGETED)'),step('FULL coverage completed','skipped'))];
 assert.equal(selectedPublicEvidence('landing-checks.yml',receipt,site,sha,1,base),true);
 site[1].steps[0].conclusion='skipped';assert.equal(selectedPublicEvidence('landing-checks.yml',receipt,site,sha,1,base),false);
});


test('merged Admin history requires original executed receipt and independent FULL gate',async()=>{
 const {certifiedHistoricalAdmin,economicRepairShape,economicRepairAnchor}=await import('../tools/ci-full-evidence.cjs');
 const base='b'.repeat(40),tree='c'.repeat(40),repo={full_name:'owner/repo'};
 const source={number:7,merged:true,merged_at:'2026-11-26T12:41:23Z',base:{ref:'main',sha:base},head:{sha,ref:'ci/repair',repo}};
 const identity={head_sha:sha,head_commit:{tree_id:tree},head_branch:'ci/repair',repository:repo,head_repository:repo,
  event:'pull_request',created_at:'2026-11-26T07:41:12Z',updated_at:'2026-11-26T09:26:44Z',
  status:'completed',conclusion:'success',run_attempt:1,pull_requests:[]};
 const receipt={...identity,id:11,path:'.github/workflows/admin-world-checks.yml'};
 const gate={...identity,id:12,path:'.github/workflows/ci-opt-03-full-gate.yml'};
 const proof=jobs('admin-world-checks.yml');
 proof.find(j=>j.name.startsWith('Final local operator')).steps.push(...['Execute isolated economic rehearsal',
  'Verify DEV operator runtime and PowerShell regressions before full rehearsal',
  'Verify operator bootstrap, recovery and local persistence across restart'].map(name=>({name,conclusion:'success'})));
 proof.push({id:21,run_id:11,name:'scope',conclusion:'success',steps:[{name:'Classify Admin impact on exact HEAD',conclusion:'success'}]});
 const gateJobs=[{id:22,run_id:12,name:'CI FULL exact-head evidence',conclusion:'success',steps:[
  {name:'Verify exact PR head and complete FULL workflow evidence',conclusion:'success'}]}];
 const stamp='2026-11-26T09:26:44.0000000Z ';
 const scopeLog=stamp+'  PR_BASE_SHA: '+base+'\n'+stamp+'test "$(git rev-parse HEAD)" = "'+sha+'"';
 const gateLog=stamp+'  PR_NUMBER: 7\n'+stamp+'  EXPECTED_HEAD: '+sha+'\n'+stamp+JSON.stringify({head:sha,rows:[
  {workflow:'landing-checks.yml',state:'PASS'},{workflow:'int24-browser-qa.yml',state:'PASS'},
  {workflow:'admin-world-checks.yml',state:'PASS',run:11,attempt:1}]});
 let logs={21:scopeLog,22:gateLog};
 const github={rest:{actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs',
  downloadJobLogsForWorkflowRun:async({job_id})=>({data:logs[job_id]})}},paginate:async method=>method==='runs'?[gate]:gateJobs};
 const check=(run=receipt)=>certifiedHistoricalAdmin({github,owner:'owner',repo:'repo',source,tree,baseSha:base,run,jobs:proof});
 assert.equal(await check(),true);
 assert.equal(await check({...receipt,head_repository:{full_name:'elsewhere/repo'}}),false);
 assert.equal(await check({...receipt,pull_requests:[{number:99,head:{sha},base:{ref:'main',sha:base}}]}),false);
 assert.equal(await check({...receipt,run_attempt:2}),false);
 logs[21]=scopeLog.replace(base,'d'.repeat(40));assert.equal(await check(),false);logs[21]=scopeLog;
 logs[22]=gateLog.replace('"run":11','"run":99');assert.equal(await check(),false);logs[22]=gateLog;
 logs[22]=undefined;assert.equal(await check(),false);logs[22]=gateLog;
 proof.find(j=>j.name.startsWith('Final local operator')).steps.find(s=>s.name==='Execute isolated economic rehearsal').conclusion='skipped';
 assert.equal(await check(),false);
 const files=['tools/ci-match-engine.cjs','tools/ci-full-evidence.cjs','tests/ci-opt-04-05.test.mjs',
  '.github/workflows/ci-opt-03-full-gate.yml','.github/workflows/admin-world-checks.yml'].map(filename=>({filename,status:'modified'}));
 assert.equal(economicRepairShape(economicRepairAnchor,files),true);
 assert.equal(economicRepairShape(base,files),false);
 assert.equal(economicRepairShape(economicRepairAnchor,[...files,{filename:'backend/src/economy.ts',status:'modified'}]),false);
 assert.equal(economicRepairShape(economicRepairAnchor,files.map((f,i)=>i?f:{...f,status:'renamed'})),false);
});


test('stacked policy transition is bounded to six reviewed files and exact workflow guard',async()=>{
 const {stackedRepairAnchor,stackedRepairShape,stackedRepairPatch}=await import('../tools/ci-full-evidence.cjs');
 const files=['tools/ci-match-engine.cjs','tools/ci-full-evidence.cjs','tests/ci-opt-04-05.test.mjs','tests/ci-opt-02-workflow-contract.test.mjs','.github/workflows/ci-opt-03-full-gate.yml','.github/workflows/admin-world-checks.yml'].map(filename=>({filename,status:'modified'}));
 assert.equal(stackedRepairShape(stackedRepairAnchor,files),true);
 assert.equal(stackedRepairShape('a'.repeat(40),files),false);
 assert.equal(stackedRepairShape(stackedRepairAnchor,[...files,{filename:'backend/src/economy.ts',status:'modified'}]),false);
 assert.equal(stackedRepairShape(stackedRepairAnchor,files.map((f,i)=>i?f:{...f,status:'renamed'})),false);
 const marker='$'+'{{';
 files.at(-1).patch=[
 '-        if: '+marker+" github.event.pull_request.base.ref == 'main' }}",
 '+        if: '+marker+' github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository }}',
 '+          if [ "$PR_HEAD_REF" = ci/stacked-economic-evidence ] && [ "'+marker+' steps.economic.outputs.mode }}" != economic-only ]; then',
 "+            echo 'BLOCKED: stacked policy transition lacks certified economic evidence.' >&2",'+            exit 1','+          fi'].join('\n');
 assert.equal(stackedRepairPatch(files),true);
 files.at(-1).patch+='\n+        run: echo unsafe';assert.equal(stackedRepairPatch(files),false);
});


test('crest-only inheritance proves canonical projections and rejects functional or mixed diffs',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join,dirname}=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const {crestOnly,crestContextEquivalent,economicSource}=await import('../tools/ci-match-engine.cjs');
 const previous=process.cwd(),temp=mkdtempSync(join(tmpdir(),'fa-crest-ci-'));
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
 const put=(p,data)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,data);};
 const commit=title=>{git('add','.');git('commit','-qm',title);return git('rev-parse','HEAD');};
 const files=['clubs/_shared/manifest.json','clubs/_shared/identity.json','competitions/_shared/manifest.json','competitions/_shared/compact.json'];
 const ctx='assets/match-public-context.mjs',shell='matches/_shared/index.html';
 const crest=id=>'assets/clubs/IT/'+id+'/crest.svg';
 const svg='<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L1 1Z"/></svg>';
 const registry=(ids,extra=1)=>{
  const keys=ids.map(id=>'IT-'+id).sort(),catalog=Object.fromEntries(keys.map(key=>[key,crest(key.slice(3))]));
  for(const file of files)put(file,JSON.stringify({clubCrests:catalog,unrelated:extra})+'\n');
  put(ctx,'const clubs={"IT-1":{"clubId":1}};\nconst publishedCrestIds='+JSON.stringify(keys)+';\nexport const value=1;\n');
  put(shell,'<script>window.faClubCrests='+JSON.stringify(keys)+';</script>\n');
 };
 try{
  process.chdir(temp);git('init','-q');git('config','user.name','CI');git('config','user.email','ci@example.invalid');
  put(crest(1),svg);registry([1]);put('backend/src/economy.ts','export const balance=1;');
  const parent=commit('initial');
  put('backend/src/economy.ts','export const balance=2;');
  const base=commit('certified policy (#7)'),tree=git('rev-parse',base+'^{tree}');
  put(crest(3),svg);registry([1,3]);const head=commit('crest addition');
  assert.equal(crestOnly(base,head),true);assert.equal(crestContextEquivalent(base,head),true);
  const sourceSha='e'.repeat(40),identity={full_name:'owner/repo'};
  const pr={base:{ref:'main',sha:base},head:{sha:head,repo:identity}};
  const receipt=run({head_sha:sourceSha,pull_requests:[{number:7,head:{sha:sourceSha},base:{ref:'main',sha:parent}}]});
  const proof=jobs('admin-world-checks.yml');
  const operator=proof.find(j=>j.name.startsWith('Final local operator'));
  operator.steps.push(...['Execute isolated economic rehearsal','Verify DEV operator runtime and PowerShell regressions before full rehearsal',
    'Verify operator bootstrap, recovery and local persistence across restart'].map(name=>({name,conclusion:'success'})));
  const source={number:7,merged:true,merge_commit_sha:base,base:{ref:'main'},head:{sha:sourceSha,repo:identity}};
  const github={rest:{pulls:{get:async()=>({data:source})},git:{getCommit:async()=>({data:{tree:{sha:tree}}})},
   actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs'}},paginate:async method=>method==='runs'?[receipt]:proof};
  const check=()=>economicSource({github,owner:'owner',repo:'repo',pr});
  assert.equal((await check()).mode,'economic-only');
  operator.steps.at(-3).conclusion='skipped';assert.equal(await check(),null);operator.steps.at(-3).conclusion='success';
  // Repeated crest additions can use the original executed receipt.
  const nextBase=head;
  put(crest(4),svg);registry([1,3,4]);const nextHead=commit('another crest');
  assert.equal(crestOnly(nextBase,nextHead),true);assert.equal(crestContextEquivalent(base,nextHead),true);
  // An actual replacement without registry edits is also crest-only.
  put(crest(4),svg.replace('L1 1','L2 2'));assert.equal(crestOnly(nextHead,commit('replace crest')),true);
  const reject=async(title,change)=>{
   git('checkout','--detach',head);change();pr.head.sha=commit(title);
   assert.equal(crestOnly(base,pr.head.sha),false,title);
   assert.equal(await check(),null,title);
  };
  await reject('economic change',()=>put('backend/src/economy.ts','export const balance=3;'));
  await reject('mixed unrelated file',()=>put('assets/unrelated.js','export const value=2;'));
  await reject('changed manifest fields',()=>registry([1,3],2));
  await reject('forged crest registry',()=>registry([1,3,9]));
  await reject('changed context logic',()=>put(ctx,'const publishedCrestIds=["IT-1","IT-3"];\nexport const value=2;\n'));
  await reject('changed match shell',()=>put(shell,'<script>window.faClubCrests=["IT-1","IT-3"];</script>\n<script>evil()</script>\n'));
  await reject('missing crest file',()=>rmSync(crest(3)));
 }finally{process.chdir(previous);rmSync(temp,{recursive:true,force:true});}
});

test('trusted gate allows only explicit independently approved lifecycle exclusion',()=>{
 const wf='admin-world-checks.yml',proof=withPlan(wf,currentAdminProof());
 const scope=proof.find(j=>j.name==='scope');
 scope.steps.push({name:'Derive ongoing-world decision from trusted base',conclusion:'success'},{name:'Ongoing-world excluded by trusted dependency plan',conclusion:'success'});
 const step=proof[0].steps.find(s=>s.name==='Verify ongoing-world lifecycle without bootstrap');
 step.conclusion='skipped';
 const check=ongoingExcluded=>evaluateRun(run(),proof,sha,wf,{requireOngoing:true,requirePlan:true,ongoingExcluded});
 assert.equal(check(false).state,'MISSING');
 assert.equal(check(true).state,'PASS');assert.equal(check(true).ongoingExcluded,true);
 step.conclusion='failure';assert.equal(check(true).state,'MISSING');step.conclusion='skipped';
 scope.steps.at(-1).conclusion='skipped';assert.equal(check(true).state,'MISSING');scope.steps.at(-1).conclusion='success';
 scope.steps.at(-2).conclusion='skipped';assert.equal(check(true).state,'MISSING');scope.steps.at(-2).conclusion='success';
 proof[0].steps.find(s=>s.name==='Verify D1-compatible SQLite migration locally').conclusion='skipped';assert.equal(check(true).state,'MISSING');
});
test('gate rejects an independently derived plan whose base/head no longer matches',async()=>{
 await assert.rejects(verify({...fake(),decision:{base:'c'.repeat(40),head:sha,ongoing:'skip'}}),/trusted plan identity changed/);
});

test('live observer and post-merge reuse cannot accept old selected or inherited receipts',()=>{
 const source=readFileSync('tools/ci-full-evidence.cjs','utf8');
 const observe=source.slice(source.indexOf('async function observe('),source.indexOf('async function verify('));
 const verifySource=source.slice(source.indexOf('async function verify('),source.indexOf('async function findReusable('));
 const merged=source.slice(source.indexOf('async function mergedPublicSource('),source.indexOf('module.exports='));
 assert.doesNotMatch(observe,/selectedPublicEvidence\(|certifyEconomicRepair\(|certifyStackedRepair\(|inheritedAdmin\(/);
 assert.match(verifySource,/rows\.every\(r=>r\.state==='PASS'\)/);
 assert.doesNotMatch(verifySource,/ECONOMY_INHERITED|INHERITED|SELECTED/);
 assert.doesNotMatch(merged,/selectedPublicEvidence\(/);
 assert.match(merged,/requirePlan:true/);
});

test('trusted backend omission verifies skipped foundation steps and retains both account engines and operator integration',()=>{
 const wf='admin-world-checks.yml',proof=withPlan(wf,currentAdminProof()),foundation=proof[0],scope=proof.find(j=>j.name==='scope');
 const add=(job,name,conclusion='success')=>job.steps.push({name,conclusion});
 for(const name of ['Derive ongoing-world decision from trusted base','Ongoing-world excluded by trusted dependency plan','Backend foundation excluded by trusted dependency plan'])add(scope,name);
 for(const name of ['Check current Admin and public JavaScript syntax before expensive tests','Verify CI optimization safety contracts before dependency installation'])add(foundation,name);
 add(foundation,'Install pinned Worker toolchain without remote credentials','skipped');
 for(const name of ['Test password and world contracts (no remote services)','Verify D1-compatible SQLite migration locally','Typecheck backend with pinned TypeScript','Audit backend imports and cycles (read-only BE-01)','Execute smoke tests in actual local Worker runtime','Verify ongoing-world lifecycle without bootstrap'])foundation.steps.find(s=>s.name===name).conclusion='skipped';
 const check=(backendExcluded=true,ongoingExcluded=true)=>evaluateRun(run(),proof,sha,wf,{requireOngoing:true,requirePlan:true,backendExcluded,ongoingExcluded});
 assert.equal(check().state,'PASS');assert.equal(check().backendExcluded,true);
 assert.notEqual(check(false).state,'PASS');assert.notEqual(check(true,false).state,'PASS');
 const step=foundation.steps.find(s=>s.name==='Verify D1-compatible SQLite migration locally');
 step.conclusion='failure';assert.notEqual(check().state,'PASS');step.conclusion='skipped';
 scope.steps.at(-1).conclusion='skipped';assert.notEqual(check().state,'PASS');scope.steps.at(-1).conclusion='success';
 for(const name of ['Final local operator persistence, restart and browser lifecycle','Account UI (chromium)','Account UI (webkit)']){
  const job=proof.find(j=>j.name===name);job.conclusion='skipped';assert.notEqual(check().state,'PASS');job.conclusion='success';
 }
});
+'{{ github.event.pull_request.head.sha || github.sha }}','ref: main')]
 ];
 for(const [reason,broken] of altered){
  assert.notEqual(broken,source,'Mutation fixture must change workflow: '+reason);
  assert.throws(()=>verifyMatchEngineActionLabGate(broken),{name:'AssertionError'},reason);
 }
});


test('isolated Browser FULL evidence cannot pass with missing or skipped required lanes',()=>{
 const workflow='int24-browser-qa.yml';
 const proof=jobs(workflow);
 proof[0].steps.push({name:'Verify browser lane results',conclusion:'success'});
 const scope={name:'scope',conclusion:'success',steps:[
  {name:'Select browser lanes',conclusion:'success'},
  {name:'CSS parity required',conclusion:'success'},
  {name:'Visual parity required',conclusion:'success'}
 ]};
 proof.push(scope);
 for(const lane of ['core','responsive','webkit','css','visual'])proof.push({name:'Browser lane ('+lane+')',conclusion:'success',steps:[{name:'Run loopback preview and browser checks',conclusion:'success'}]});
 assert.equal(evaluateRun(run(),proof,sha,workflow).state,'PASS');
 for(const name of ['scope','Browser lane (core)','Browser lane (responsive)','Browser lane (webkit)','Browser lane (css)','Browser lane (visual)']){
  assert.equal(evaluateRun(run(),proof.filter(j=>j.name!==name),sha,workflow).state,'MISSING',name);
 }
 const aggregate=proof.find(j=>j.name==='chromium');
 const marker=aggregate.steps.pop();
 assert.equal(evaluateRun(run(),proof,sha,workflow).state,'MISSING','isolated jobs must not downgrade to legacy proof');
 aggregate.steps.push(marker);
 const webkit=proof.find(j=>j.name==='Browser lane (webkit)');
 for(const conclusion of ['failure','cancelled','skipped']){
  webkit.conclusion=conclusion;
  assert.equal(evaluateRun(run(),proof,sha,workflow).state,'MISSING',conclusion);
 }
 webkit.conclusion='success';
 webkit.steps[0].conclusion='skipped';
 assert.equal(evaluateRun(run(),proof,sha,workflow).state,'MISSING');
 webkit.steps[0].conclusion='success';
 scope.steps[1].conclusion='skipped';scope.steps[2].conclusion='skipped';
 assert.equal(evaluateRun(run(),proof,sha,workflow).state,'MISSING','unexpected parity lanes contradict scope markers');
 assert.equal(evaluateRun(run(),proof.filter(j=>!['Browser lane (css)','Browser lane (visual)'].includes(j.name)),sha,workflow).state,'PASS');
});

test('Match Engine exceptions permit only appended test files and static LAB routes',async()=>{
 const {staticRoutes,newTestCommands}=await import('../tools/ci-match-engine.cjs');
 const manifest=(command,dependencies={})=>JSON.stringify({scripts:{test:command},dependencies});
 const original='node --test tests/core.test.mjs';
 assert.ok(newTestCommands(manifest(original),manifest(original+' tests/pass.test.mjs')));
 for(const next of [manifest('node --test tests/pass.test.mjs'),manifest(original+' && true'),
  manifest(original+' tests/pass.test.mjs',{rapier:'latest'})])assert.equal(newTestCommands(manifest(original),next),false);
 const old="const MATCH_ENGINE_LAB = Object.freeze({\n  '/existing': 'existing'\n});\nserve();";
 const route="  '/__fa_match_engine__/lab-shot-calibration.mjs': 'match-engine/src/lab-shot-calibration.mjs',\n";
 const next=old.replace("  '/existing'",route+"  '/existing'");
 const exists=p=>p==='match-engine/src/lab-shot-calibration.mjs';
 assert.ok(staticRoutes(old,next,exists));
 for(const invalid of [next.replace('serve();','proxy();'),next.replace(route,route+route),
  next.replace('match-engine/src','backend/src'),next.replace("'/existing': 'existing'","'/existing': 'other'")])
  assert.equal(staticRoutes(old,invalid,exists),false);
 assert.equal(staticRoutes(old,next,()=>false),false);
});

test('inherited Admin evidence requires exact PR, base, head and executed proof on the candidate',async()=>{
 const {inheritedAdmin}=await import('../tools/ci-full-evidence.cjs');
 const base='b'.repeat(40),current=run({pull_requests:[{number:1,head:{sha},base:{sha:base}}]});
 const proof=[{name:'scope',conclusion:'success',steps:[{name:'Verified unchanged economic scope against executed FULL source',conclusion:'success'}]},
  {name:'Admin foundation contracts (Node 22)',conclusion:'success',steps:[{name:'FULL coverage completed',conclusion:'skipped'}]}];
 assert.ok(inheritedAdmin(current,proof,sha,1,base));
 assert.equal(inheritedAdmin(current,proof,sha,2,base),false);
 assert.equal(inheritedAdmin(current,proof,sha,1,sha),false);
 assert.equal(inheritedAdmin(current,proof,base,1,base),false);
 for(const conclusion of ['failure','skipped','cancelled']){
  proof[0].steps[0].conclusion=conclusion;
  assert.equal(inheritedAdmin(current,proof,sha,1,base),false);
 }
});

test('economic inheritance walks merged main trees and rejects changed consumers or incomplete source jobs',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join,dirname}=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const {economicSource,isolatedConsumers,isolatedDiff}=await import('../tools/ci-match-engine.cjs');
 const previous=process.cwd(),temp=mkdtempSync(join(tmpdir(),'fa-economic-ci-'));
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
 const put=(p,data)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,data);};
 const commit=title=>{git('add','.');git('commit','-qm',title);return git('rev-parse','HEAD');};
 try{
  process.chdir(temp);git('init','-q');git('config','user.name','CI');git('config','user.email','ci@example.invalid');
  put('match-engine/src/sidebar-shell.mjs','export const value=1;');const parent=commit('initial');
  put('backend/src/economy.ts','export const balance=1;');const base=commit('certified policy (#7)');
  const tree=git('rev-parse',base+'^{tree}');put('match-engine/src/core.mjs','export const gravity=10;');const head=commit('lab');
  const sourceSha='e'.repeat(40),identity={full_name:'owner/repo'};
  const pr={base:{ref:'main',sha:base},head:{sha:head,repo:identity}};
  const receipt=run({head_sha:sourceSha,pull_requests:[{number:7,head:{sha:sourceSha},base:{ref:'main',sha:parent}}]});
  const proof=jobs('admin-world-checks.yml');
  const operator=proof.find(j=>j.name.startsWith('Final local operator'));
  operator.steps.push(...['Execute isolated economic rehearsal','Verify DEV operator runtime and PowerShell regressions before full rehearsal',
    'Verify operator bootstrap, recovery and local persistence across restart'].map(name=>({name,conclusion:'success'})));
  const source={number:7,merged:true,merge_commit_sha:base,base:{ref:'main'},head:{sha:sourceSha,repo:identity}};
  const commitData={tree:{sha:tree}};
  const github={rest:{pulls:{get:async()=>({data:source})},git:{getCommit:async()=>({data:commitData})},
   actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs'}},paginate:async method=>method==='runs'?[receipt]:proof};
  const check=()=>economicSource({github,owner:'owner',repo:'repo',pr});
  assert.equal((await check()).source,sourceSha);
  // An internal stacked PR must prove the entire main-to-head diff,
  // not just its immediate parent diff, using the same executed receipt.
  git('update-ref','refs/remotes/origin/main',base);
  github.rest.repos={getBranch:async()=>({data:{commit:{sha:base}}})};
  const stackParent=head;
  put('match-engine/src/player-movement.mjs','export const speed=7;');
  const stackHead=commit('stacked isolated lab');
  const stacked={base:{ref:'feat/parent',sha:stackParent,repo:identity},head:{sha:stackHead,repo:identity}};
  const stackedCheck=()=>economicSource({github,owner:'owner',repo:'repo',pr:stacked});
  const inherited=await stackedCheck();
  assert.equal(inherited.source,sourceSha);
  assert.equal(inherited.base,stackParent);
  assert.equal(inherited.mainBase,base);
  assert.equal(inherited.mode,'match-engine');
  operator.steps.at(-1).conclusion='skipped';assert.equal(await stackedCheck(),null);operator.steps.at(-1).conclusion='success';
  stacked.base.repo={full_name:'foreign/repo'};assert.equal(await stackedCheck(),null);stacked.base.repo=identity;
  github.rest.repos.getBranch=async()=>({data:{commit:{sha:parent}}});
  assert.equal(await stackedCheck(),null);
  github.rest.repos.getBranch=async()=>({data:{commit:{sha:base}}});
  // Parent contains an economic change; the child's isolated diff cannot
  // launder it. Main-to-candidate must deny the inherited rehearsal.
  git('checkout','--detach',base);
  put('backend/src/economy.ts','export const balance=2;');const unsafeParent=commit('economic parent');
  put('match-engine/src/core.mjs','export const gravity=11;');const unsafeHead=commit('isolated child');
  stacked.base.sha=unsafeParent;stacked.head.sha=unsafeHead;
  assert.equal(await stackedCheck(),null);
  git('checkout','--detach',head);
  // Continue the original direct-main negative cases at their exact HEAD.
  operator.steps.at(-1).conclusion='skipped';assert.equal(await check(),null);operator.steps.at(-1).conclusion='success';
  commitData.tree.sha=parent;assert.equal(await check(),null);commitData.tree.sha=tree;
  pr.head.sha=base;assert.equal(await check(),null);pr.head.sha=head;
  put('backend/src/adapter.ts',"export {gravity} from '../../match-engine/src/core.mjs';");
  const shared=commit('shared consumer');assert.equal(isolatedDiff(head,shared),false);assert.equal(isolatedConsumers(shared),false);
  git('mv','match-engine/src/core.mjs','match-engine/src/lab.mjs');
  assert.equal(isolatedDiff(shared,commit('rename')),false);
 }finally{process.chdir(previous);rmSync(temp,{recursive:true,force:true});}
});

test('ME-01 evidence rejects a skipped candidate check, cancellation and stale base',async()=>{
 const {engineEvidence}=await import('../tools/ci-full-evidence.cjs');
 const base='b'.repeat(40);
 const exact=run({pull_requests:[{number:1,head:{sha},base:{sha:base}}]});
 const steps=['Verify exact PR HEAD','Install pinned physics candidate','Focused core and route security tests',
  'Existing routing/preview regressions','Browser viewport fit (Chrome, Advanced settings open and closed)',
  'Five Action LABs clean-stack Chrome interaction','Measured local CPU / memory sample'].map(name=>({name,conclusion:'success'}));
 const github={rest:{actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs'}},
  paginate:async method=>method==='runs'?[exact]:[{name:'match-engine',conclusion:'success',steps}]};
 const check=async baseSha=>(await engineEvidence({github,owner:'owner',repo:'repo',sha,prNumber:1,baseSha})).state;
 assert.equal(await check(base),'PASS');
 steps[4].conclusion='skipped';assert.equal(await check(base),'MISSING');
 exact.conclusion='cancelled';assert.equal(await check(base),'FAIL');
 assert.equal(await check(sha),'MISSING');
});

test('economic receipt verifies the remaining operator executions and cannot become a new FULL source',()=>{
 const wf='admin-world-checks.yml',proof=jobs(wf);
 const operator=proof.find(j=>j.name.startsWith('Final local operator'));
 const rehearsal={name:'Execute isolated economic rehearsal',conclusion:'success'};
 const remaining={name:'Verify operator bootstrap, recovery and local persistence across restart',conclusion:'success'};
 operator.steps.push(rehearsal,remaining,{name:'Verify DEV operator runtime and PowerShell regressions before full rehearsal',conclusion:'success'});
 assert.equal(evaluateRun(run(),proof,sha,wf).state,'PASS');
 rehearsal.conclusion='skipped';assert.equal(evaluateRun(run(),proof,sha,wf).state,'MISSING');
 proof.push({name:'scope',conclusion:'success',steps:[{name:'Verified isolated economic inputs',conclusion:'success'}]});
 assert.equal(evaluateRun(run(),proof,sha,wf).state,'ECONOMY_INHERITED');
 remaining.conclusion='skipped';assert.equal(evaluateRun(run(),proof,sha,wf).state,'MISSING');
});

test('selected public evidence requires executed site checks and verifies browser scope',async()=>{
 const {selectedPublicEvidence}=await import('../tools/ci-full-evidence.cjs');
 const base='b'.repeat(40),receipt=run({pull_requests:[{number:1,head:{sha},base:{sha:base}}]});
 const step=(name,conclusion='success')=>({name,conclusion});
 const job=(name,...steps)=>({name,conclusion:'success',steps});
 const scope=job('scope',step('Certified impacted suites'));
 const aggregate=job('chromium',step('Verify browser lane results'),step('FULL coverage completed','skipped'),step('Run loopback preview and browser checks'));
 const lane=job('Browser lane (core)',step('Run loopback preview and browser checks'));
 const check=(jobs,b=base)=>selectedPublicEvidence('int24-browser-qa.yml',receipt,jobs,sha,1,b);
 assert.equal(check([scope,aggregate,lane]),true);assert.equal(check([scope,aggregate]),false);
 assert.equal(check([scope,aggregate,lane],sha),false);
 lane.steps[0].conclusion='skipped';assert.equal(check([scope,aggregate,lane]),false);
 aggregate.steps[2].conclusion='skipped';assert.equal(check([scope,aggregate]),true);
 const site=[job('head-exact',step('Certified impacted suites')),job('landing',step('Site essential contracts (FAST and TARGETED)'),step('FULL coverage completed','skipped'))];
 assert.equal(selectedPublicEvidence('landing-checks.yml',receipt,site,sha,1,base),true);
 site[1].steps[0].conclusion='skipped';assert.equal(selectedPublicEvidence('landing-checks.yml',receipt,site,sha,1,base),false);
});


test('merged Admin history requires original executed receipt and independent FULL gate',async()=>{
 const {certifiedHistoricalAdmin,economicRepairShape,economicRepairAnchor}=await import('../tools/ci-full-evidence.cjs');
 const base='b'.repeat(40),tree='c'.repeat(40),repo={full_name:'owner/repo'};
 const source={number:7,merged:true,merged_at:'2026-11-26T12:41:23Z',base:{ref:'main',sha:base},head:{sha,ref:'ci/repair',repo}};
 const identity={head_sha:sha,head_commit:{tree_id:tree},head_branch:'ci/repair',repository:repo,head_repository:repo,
  event:'pull_request',created_at:'2026-11-26T07:41:12Z',updated_at:'2026-11-26T09:26:44Z',
  status:'completed',conclusion:'success',run_attempt:1,pull_requests:[]};
 const receipt={...identity,id:11,path:'.github/workflows/admin-world-checks.yml'};
 const gate={...identity,id:12,path:'.github/workflows/ci-opt-03-full-gate.yml'};
 const proof=jobs('admin-world-checks.yml');
 proof.find(j=>j.name.startsWith('Final local operator')).steps.push(...['Execute isolated economic rehearsal',
  'Verify DEV operator runtime and PowerShell regressions before full rehearsal',
  'Verify operator bootstrap, recovery and local persistence across restart'].map(name=>({name,conclusion:'success'})));
 proof.push({id:21,run_id:11,name:'scope',conclusion:'success',steps:[{name:'Classify Admin impact on exact HEAD',conclusion:'success'}]});
 const gateJobs=[{id:22,run_id:12,name:'CI FULL exact-head evidence',conclusion:'success',steps:[
  {name:'Verify exact PR head and complete FULL workflow evidence',conclusion:'success'}]}];
 const stamp='2026-11-26T09:26:44.0000000Z ';
 const scopeLog=stamp+'  PR_BASE_SHA: '+base+'\n'+stamp+'test "$(git rev-parse HEAD)" = "'+sha+'"';
 const gateLog=stamp+'  PR_NUMBER: 7\n'+stamp+'  EXPECTED_HEAD: '+sha+'\n'+stamp+JSON.stringify({head:sha,rows:[
  {workflow:'landing-checks.yml',state:'PASS'},{workflow:'int24-browser-qa.yml',state:'PASS'},
  {workflow:'admin-world-checks.yml',state:'PASS',run:11,attempt:1}]});
 let logs={21:scopeLog,22:gateLog};
 const github={rest:{actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs',
  downloadJobLogsForWorkflowRun:async({job_id})=>({data:logs[job_id]})}},paginate:async method=>method==='runs'?[gate]:gateJobs};
 const check=(run=receipt)=>certifiedHistoricalAdmin({github,owner:'owner',repo:'repo',source,tree,baseSha:base,run,jobs:proof});
 assert.equal(await check(),true);
 assert.equal(await check({...receipt,head_repository:{full_name:'elsewhere/repo'}}),false);
 assert.equal(await check({...receipt,pull_requests:[{number:99,head:{sha},base:{ref:'main',sha:base}}]}),false);
 assert.equal(await check({...receipt,run_attempt:2}),false);
 logs[21]=scopeLog.replace(base,'d'.repeat(40));assert.equal(await check(),false);logs[21]=scopeLog;
 logs[22]=gateLog.replace('"run":11','"run":99');assert.equal(await check(),false);logs[22]=gateLog;
 logs[22]=undefined;assert.equal(await check(),false);logs[22]=gateLog;
 proof.find(j=>j.name.startsWith('Final local operator')).steps.find(s=>s.name==='Execute isolated economic rehearsal').conclusion='skipped';
 assert.equal(await check(),false);
 const files=['tools/ci-match-engine.cjs','tools/ci-full-evidence.cjs','tests/ci-opt-04-05.test.mjs',
  '.github/workflows/ci-opt-03-full-gate.yml','.github/workflows/admin-world-checks.yml'].map(filename=>({filename,status:'modified'}));
 assert.equal(economicRepairShape(economicRepairAnchor,files),true);
 assert.equal(economicRepairShape(base,files),false);
 assert.equal(economicRepairShape(economicRepairAnchor,[...files,{filename:'backend/src/economy.ts',status:'modified'}]),false);
 assert.equal(economicRepairShape(economicRepairAnchor,files.map((f,i)=>i?f:{...f,status:'renamed'})),false);
});


test('stacked policy transition is bounded to six reviewed files and exact workflow guard',async()=>{
 const {stackedRepairAnchor,stackedRepairShape,stackedRepairPatch}=await import('../tools/ci-full-evidence.cjs');
 const files=['tools/ci-match-engine.cjs','tools/ci-full-evidence.cjs','tests/ci-opt-04-05.test.mjs','tests/ci-opt-02-workflow-contract.test.mjs','.github/workflows/ci-opt-03-full-gate.yml','.github/workflows/admin-world-checks.yml'].map(filename=>({filename,status:'modified'}));
 assert.equal(stackedRepairShape(stackedRepairAnchor,files),true);
 assert.equal(stackedRepairShape('a'.repeat(40),files),false);
 assert.equal(stackedRepairShape(stackedRepairAnchor,[...files,{filename:'backend/src/economy.ts',status:'modified'}]),false);
 assert.equal(stackedRepairShape(stackedRepairAnchor,files.map((f,i)=>i?f:{...f,status:'renamed'})),false);
 const marker='$'+'{{';
 files.at(-1).patch=[
 '-        if: '+marker+" github.event.pull_request.base.ref == 'main' }}",
 '+        if: '+marker+' github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository }}',
 '+          if [ "$PR_HEAD_REF" = ci/stacked-economic-evidence ] && [ "'+marker+' steps.economic.outputs.mode }}" != economic-only ]; then',
 "+            echo 'BLOCKED: stacked policy transition lacks certified economic evidence.' >&2",'+            exit 1','+          fi'].join('\n');
 assert.equal(stackedRepairPatch(files),true);
 files.at(-1).patch+='\n+        run: echo unsafe';assert.equal(stackedRepairPatch(files),false);
});


test('crest-only inheritance proves canonical projections and rejects functional or mixed diffs',async()=>{
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join,dirname}=await import('node:path');
 const {execFileSync}=await import('node:child_process');
 const {crestOnly,crestContextEquivalent,economicSource}=await import('../tools/ci-match-engine.cjs');
 const previous=process.cwd(),temp=mkdtempSync(join(tmpdir(),'fa-crest-ci-'));
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
 const put=(p,data)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,data);};
 const commit=title=>{git('add','.');git('commit','-qm',title);return git('rev-parse','HEAD');};
 const files=['clubs/_shared/manifest.json','clubs/_shared/identity.json','competitions/_shared/manifest.json','competitions/_shared/compact.json'];
 const ctx='assets/match-public-context.mjs',shell='matches/_shared/index.html';
 const crest=id=>'assets/clubs/IT/'+id+'/crest.svg';
 const svg='<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L1 1Z"/></svg>';
 const registry=(ids,extra=1)=>{
  const keys=ids.map(id=>'IT-'+id).sort(),catalog=Object.fromEntries(keys.map(key=>[key,crest(key.slice(3))]));
  for(const file of files)put(file,JSON.stringify({clubCrests:catalog,unrelated:extra})+'\n');
  put(ctx,'const clubs={"IT-1":{"clubId":1}};\nconst publishedCrestIds='+JSON.stringify(keys)+';\nexport const value=1;\n');
  put(shell,'<script>window.faClubCrests='+JSON.stringify(keys)+';</script>\n');
 };
 try{
  process.chdir(temp);git('init','-q');git('config','user.name','CI');git('config','user.email','ci@example.invalid');
  put(crest(1),svg);registry([1]);put('backend/src/economy.ts','export const balance=1;');
  const parent=commit('initial');
  put('backend/src/economy.ts','export const balance=2;');
  const base=commit('certified policy (#7)'),tree=git('rev-parse',base+'^{tree}');
  put(crest(3),svg);registry([1,3]);const head=commit('crest addition');
  assert.equal(crestOnly(base,head),true);assert.equal(crestContextEquivalent(base,head),true);
  const sourceSha='e'.repeat(40),identity={full_name:'owner/repo'};
  const pr={base:{ref:'main',sha:base},head:{sha:head,repo:identity}};
  const receipt=run({head_sha:sourceSha,pull_requests:[{number:7,head:{sha:sourceSha},base:{ref:'main',sha:parent}}]});
  const proof=jobs('admin-world-checks.yml');
  const operator=proof.find(j=>j.name.startsWith('Final local operator'));
  operator.steps.push(...['Execute isolated economic rehearsal','Verify DEV operator runtime and PowerShell regressions before full rehearsal',
    'Verify operator bootstrap, recovery and local persistence across restart'].map(name=>({name,conclusion:'success'})));
  const source={number:7,merged:true,merge_commit_sha:base,base:{ref:'main'},head:{sha:sourceSha,repo:identity}};
  const github={rest:{pulls:{get:async()=>({data:source})},git:{getCommit:async()=>({data:{tree:{sha:tree}}})},
   actions:{listWorkflowRuns:'runs',listJobsForWorkflowRun:'jobs'}},paginate:async method=>method==='runs'?[receipt]:proof};
  const check=()=>economicSource({github,owner:'owner',repo:'repo',pr});
  assert.equal((await check()).mode,'economic-only');
  operator.steps.at(-3).conclusion='skipped';assert.equal(await check(),null);operator.steps.at(-3).conclusion='success';
  // Repeated crest additions can use the original executed receipt.
  const nextBase=head;
  put(crest(4),svg);registry([1,3,4]);const nextHead=commit('another crest');
  assert.equal(crestOnly(nextBase,nextHead),true);assert.equal(crestContextEquivalent(base,nextHead),true);
  // An actual replacement without registry edits is also crest-only.
  put(crest(4),svg.replace('L1 1','L2 2'));assert.equal(crestOnly(nextHead,commit('replace crest')),true);
  const reject=async(title,change)=>{
   git('checkout','--detach',head);change();pr.head.sha=commit(title);
   assert.equal(crestOnly(base,pr.head.sha),false,title);
   assert.equal(await check(),null,title);
  };
  await reject('economic change',()=>put('backend/src/economy.ts','export const balance=3;'));
  await reject('mixed unrelated file',()=>put('assets/unrelated.js','export const value=2;'));
  await reject('changed manifest fields',()=>registry([1,3],2));
  await reject('forged crest registry',()=>registry([1,3,9]));
  await reject('changed context logic',()=>put(ctx,'const publishedCrestIds=["IT-1","IT-3"];\nexport const value=2;\n'));
  await reject('changed match shell',()=>put(shell,'<script>window.faClubCrests=["IT-1","IT-3"];</script>\n<script>evil()</script>\n'));
  await reject('missing crest file',()=>rmSync(crest(3)));
 }finally{process.chdir(previous);rmSync(temp,{recursive:true,force:true});}
});

test('trusted gate allows only explicit independently approved lifecycle exclusion',()=>{
 const wf='admin-world-checks.yml',proof=withPlan(wf,currentAdminProof());
 const scope=proof.find(j=>j.name==='scope');
 scope.steps.push({name:'Derive ongoing-world decision from trusted base',conclusion:'success'},{name:'Ongoing-world excluded by trusted dependency plan',conclusion:'success'});
 const step=proof[0].steps.find(s=>s.name==='Verify ongoing-world lifecycle without bootstrap');
 step.conclusion='skipped';
 const check=ongoingExcluded=>evaluateRun(run(),proof,sha,wf,{requireOngoing:true,requirePlan:true,ongoingExcluded});
 assert.equal(check(false).state,'MISSING');
 assert.equal(check(true).state,'PASS');assert.equal(check(true).ongoingExcluded,true);
 step.conclusion='failure';assert.equal(check(true).state,'MISSING');step.conclusion='skipped';
 scope.steps.at(-1).conclusion='skipped';assert.equal(check(true).state,'MISSING');scope.steps.at(-1).conclusion='success';
 scope.steps.at(-2).conclusion='skipped';assert.equal(check(true).state,'MISSING');scope.steps.at(-2).conclusion='success';
 proof[0].steps.find(s=>s.name==='Verify D1-compatible SQLite migration locally').conclusion='skipped';assert.equal(check(true).state,'MISSING');
});
test('gate rejects an independently derived plan whose base/head no longer matches',async()=>{
 await assert.rejects(verify({...fake(),decision:{base:'c'.repeat(40),head:sha,ongoing:'skip'}}),/trusted plan identity changed/);
});

test('live observer and post-merge reuse cannot accept old selected or inherited receipts',()=>{
 const source=readFileSync('tools/ci-full-evidence.cjs','utf8');
 const observe=source.slice(source.indexOf('async function observe('),source.indexOf('async function verify('));
 const verifySource=source.slice(source.indexOf('async function verify('),source.indexOf('async function findReusable('));
 const merged=source.slice(source.indexOf('async function mergedPublicSource('),source.indexOf('module.exports='));
 assert.doesNotMatch(observe,/selectedPublicEvidence\(|certifyEconomicRepair\(|certifyStackedRepair\(|inheritedAdmin\(/);
 assert.match(verifySource,/rows\.every\(r=>r\.state==='PASS'\)/);
 assert.doesNotMatch(verifySource,/ECONOMY_INHERITED|INHERITED|SELECTED/);
 assert.doesNotMatch(merged,/selectedPublicEvidence\(/);
 assert.match(merged,/requirePlan:true/);
});

test('trusted backend omission verifies skipped foundation steps and retains both account engines and operator integration',()=>{
 const wf='admin-world-checks.yml',proof=withPlan(wf,currentAdminProof()),foundation=proof[0],scope=proof.find(j=>j.name==='scope');
 const add=(job,name,conclusion='success')=>job.steps.push({name,conclusion});
 for(const name of ['Derive ongoing-world decision from trusted base','Ongoing-world excluded by trusted dependency plan','Backend foundation excluded by trusted dependency plan'])add(scope,name);
 for(const name of ['Check current Admin and public JavaScript syntax before expensive tests','Verify CI optimization safety contracts before dependency installation'])add(foundation,name);
 add(foundation,'Install pinned Worker toolchain without remote credentials','skipped');
 for(const name of ['Test password and world contracts (no remote services)','Verify D1-compatible SQLite migration locally','Typecheck backend with pinned TypeScript','Audit backend imports and cycles (read-only BE-01)','Execute smoke tests in actual local Worker runtime','Verify ongoing-world lifecycle without bootstrap'])foundation.steps.find(s=>s.name===name).conclusion='skipped';
 const check=(backendExcluded=true,ongoingExcluded=true)=>evaluateRun(run(),proof,sha,wf,{requireOngoing:true,requirePlan:true,backendExcluded,ongoingExcluded});
 assert.equal(check().state,'PASS');assert.equal(check().backendExcluded,true);
 assert.notEqual(check(false).state,'PASS');assert.notEqual(check(true,false).state,'PASS');
 const step=foundation.steps.find(s=>s.name==='Verify D1-compatible SQLite migration locally');
 step.conclusion='failure';assert.notEqual(check().state,'PASS');step.conclusion='skipped';
 scope.steps.at(-1).conclusion='skipped';assert.notEqual(check().state,'PASS');scope.steps.at(-1).conclusion='success';
 for(const name of ['Final local operator persistence, restart and browser lifecycle','Account UI (chromium)','Account UI (webkit)']){
  const job=proof.find(j=>j.name===name);job.conclusion='skipped';assert.notEqual(check().state,'PASS');job.conclusion='success';
 }
});

test('weekly FULL regression uses same-commit canonical workflows and is never PR evidence',()=>{
 const source=readFileSync('.github/workflows/ci-periodic-full.yml','utf8');
 assert.match(source,/schedule:/);assert.match(source,/workflow_dispatch:/);
 for(const name of ['landing-checks.yml','int24-browser-qa.yml','admin-world-checks.yml','match-engine-01.yml']){
  const caller='uses: ./.github/workflows/'+name;
  assert.equal(source.split(caller).length,2);
  const workflow=readFileSync('.github/workflows/'+name,'utf8');
  assert.match(workflow,/^  workflow_call:/m);
 }
 assert.equal((source.match(/if: github\.ref == 'refs\/heads\/main'/g)||[]).length,4);
 assert.doesNotMatch(source,/secrets: inherit|wrangler deploy|--remote|ci-economic-inputs/);
 for(const event of ['schedule','workflow_dispatch','workflow_call'])
  assert.equal(evaluateRun(run({event}),jobs('landing-checks.yml'),sha,'landing-checks.yml').state,'IGNORED');
});

test('reusable FULL workflows never share caller workflow concurrency keys',()=>{
 const prefixes=new Set();
 for(const file of ['landing-checks.yml','int24-browser-qa.yml','admin-world-checks.yml']){
  const source=readFileSync('.github/workflows/'+file,'utf8');
  const group=source.split('\n').find(line=>/^  group: /.test(line));
  assert.ok(group,file);assert.doesNotMatch(group,/github\.workflow/);
  const prefix=group.split('group: ')[1].split('$')[0];
  assert.ok(prefix&&!prefixes.has(prefix),file);prefixes.add(prefix);
 }
});
