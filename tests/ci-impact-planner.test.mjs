import test from 'node:test';
import assert from 'node:assert/strict';
import {domains,planImpact,parseRawDiff,planExact} from '../tools/ci-impact-planner.mjs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';

const entry=(path,status='M',oldMode=status==='A'?'000000':'100644',newMode='100644')=>({path,status,oldMode,newMode});
const checked={backendBoundaryVerified:true};
const pick=p=>p.selected.map(x=>x.domain);
const excluded=p=>p.excluded.map(x=>x.domain);
function complete(p){
 assert.deepEqual([...pick(p),...excluded(p)].sort(),[...domains].sort());
 assert.equal(new Set([...pick(p),...excluded(p)]).size,domains.length);
 assert.ok([...p.selected,...p.excluded].every(x=>x.reason.length));
}
test('#838 player view changes include generator and protected preview consumers',()=>{
 const files=['assets/player-detail.js','players/_shared/index.html','tests/player-detail.test.mjs','tools/render-player-detail.mjs'].map(p=>entry(p));
 const p=planImpact(files,checked);
 complete(p);
 assert.equal(p.mode,'scoped');
 assert.deepEqual(p.areas,['player-detail']);
 for(const d of ['integrity','site','browser','visual','admin-browser'])assert.ok(pick(p).includes(d));
 for(const d of ['backend-runtime','migration','ongoing-world','engine'])assert.ok(excluded(p).includes(d));
 assert.equal(planImpact(files).mode,'full');
});
test('CSS keeps visual and browser consumers; shared backend sources fail closed',()=>{
 for(const path of ['assets/player-detail.css','assets/app.css','assets/account.css']){
  const p=planImpact([entry(path)],checked);
  complete(p);assert.ok(pick(p).includes('visual'));assert.ok(pick(p).includes('browser'));
 }
 for(const path of ['assets/competition-model.js','assets/match-public-context.mjs','assets/routes-registry.mjs','assets/not-reviewed.css','data/clubs.json']){
  assert.equal(planImpact([entry(path)],checked).mode,'full',path);
 }
});
test('crest projections only narrow after independent semantic verification',()=>{
 const entries=[entry('assets/clubs/IT/5/crest.svg','A'),entry('assets/match-public-context.mjs'),entry('clubs/_shared/identity.json'),entry('clubs/_shared/manifest.json'),entry('competitions/_shared/compact.json'),entry('competitions/_shared/manifest.json'),entry('matches/_shared/index.html')];
 assert.equal(planImpact(entries).mode,'full');
 const p=planImpact(entries,{crestVerified:true});
 complete(p);assert.equal(p.mode,'scoped');assert.ok(pick(p).includes('branding'));assert.ok(excluded(p).includes('ongoing-world'));
 assert.equal(planImpact([...entries,entry('data/clubs.json')],{crestVerified:true}).mode,'full');
});
test('read APIs, economy, migrations and match engine retain ongoing validation until proven isolated',()=>{
 for(const path of ['backend/src/public-player-contract-read.ts','backend/src/index.ts','backend/src/payroll-settlement-command.ts','backend/migrations/0046_player_lifecycle_season_two.sql','match-engine/src/core.mjs']){
  const p=planImpact([entry(path)],checked);complete(p);
  for(const d of ['backend-runtime','migration','ongoing-world'])assert.ok(pick(p).includes(d),path+' '+d);
 }
 const mixed=planImpact(['assets/player-detail.js','backend/src/public-player-contract-read.ts'].map(p=>entry(p)),checked);
 assert.equal(mixed.mode,'full');assert.equal(mixed.excluded.length,0);
});
test('unknown, mixed, malformed, deleted, symlink and CI changes never narrow',()=>{
 for(const entries of [[],[entry('../escape')],[entry('assets/player-detail.js','D','100644','000000')],
 [entry('assets/player-detail.js','M','100644','120000')],[entry('assets/player-detail.js','M','100644','100755')],
 [entry('assets/player-detail.js'),entry('assets/player-detail.js')],[entry('guide/index.html'),entry('assets/player-detail.js')],
 [entry('.github/workflows/admin-world-checks.yml')],[entry('tools/ci-impact-planner.mjs')],[entry('docs/ci/README.md')]]){
  const p=planImpact(entries,checked);complete(p);assert.equal(p.mode,'full');assert.deepEqual(p.excluded,[]);
 }
});
test('raw Git evidence retains modes and rejects truncated and rename-shaped input',()=>{
 const zero='0'.repeat(40),a='a'.repeat(40),b='b'.repeat(40);
 const raw=':100644 100644 '+a+' '+b+' M\0assets/player-detail.js\0:000000 100644 '+zero+' '+b+' A\0assets/clubs/IT/5/crest.svg\0';
 assert.deepEqual(parseRawDiff(raw),[entry('assets/clubs/IT/5/crest.svg','A'),entry('assets/player-detail.js')]);
 assert.throws(()=>parseRawDiff(raw.slice(0,-1)));
 assert.throws(()=>parseRawDiff(':100644 100644 '+a+' '+b+' R100\0old\0new\0'));
 const p=planExact({base:'bad',head:a});complete(p);assert.equal(p.mode,'full');
});

test('exact planner uses actual Git history, checks both consumer boundaries and refuses stale checkout',()=>{
 const old=process.cwd(),dir=mkdtempSync(join(tmpdir(),'fa-impact-planner-'));
 const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const put=(path,content)=>{const file=join(dir,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,content);};
 const commit=message=>{git('add','-A');git('commit','-m',message);return git('rev-parse','HEAD');};
 try{
  git('init');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
  git('config','commit.gpgsign','false');git('config','core.autocrlf','false');
  put('assets/player-detail.js','const a=1;\n');put('backend/src/index.ts','export const backend=1;\n');
  const base=commit('base');
  put('assets/player-detail.js','const a=2;\n');
  const head=commit('frontend');
  process.chdir(dir);
  const plan=planExact({base,head});
  complete(plan);assert.equal(plan.mode,'scoped');assert.ok(excluded(plan).includes('ongoing-world'));
  put('backend/src/index.ts',"import '../../assets/player-detail.js';\n");
  const shared=commit('backend consumer');
  assert.equal(planExact({base,head}).mode,'full','stale checkout');
  assert.equal(planExact({base,head,requireCheckout:false}).mode,'scoped','historical only');
  put('assets/player-detail.js','const a=3;\n');
  const changed=commit('shared frontend');
  const unsafe=planExact({base:shared,head:changed});
  assert.equal(unsafe.mode,'full');assert.equal(unsafe.selected[0].reason,'backend-consumer-boundary-unverified');
  git('rm','assets/player-detail.js');const deleted=commit('delete');
  assert.equal(planExact({base:changed,head:deleted}).mode,'full');
 }finally{process.chdir(old);rmSync(dir,{recursive:true,force:true});}
});

test('public inventory screen retains all actual tests and covers shared and direct consumers',async()=>{
 const {candidateInventory}=await import('../tools/ci-public-inventory.mjs');
 const entries=[entry('assets/player-detail.js')];
 const plan=planImpact(entries,checked);
 const anchors=['tests/player-detail.test.mjs','tests/player-history-view.test.mjs','tests/player-matches-view.test.mjs','tests/player-stats-view.test.mjs','tests/player-tables-parity-532.test.mjs'];
 const inventory=[...anchors,'tests/club-roster.test.mjs','tests/competition-stats-view.test.mjs','tests/match-detail.test.mjs','tests/clean-ui-03-page-dependencies.test.mjs','tests/unexpected-consumer.test.mjs','tests/unreviewed.test.mjs'];
 const result=candidateInventory(plan,{inventory,essentialTests:[],inventoryVerified:true,literalConsumers:['tests/unexpected-consumer.test.mjs']});
 assert.equal(result.status,'candidate');assert.equal(result.authority,'shadow-only');
 assert.deepEqual(result.required,[...inventory].sort());
 assert.deepEqual(result.pendingReview.map(x=>x.test),['tests/unreviewed.test.mjs']);
 assert.ok(result.candidate.find(x=>x.test==='tests/unexpected-consumer.test.mjs').reason.includes('literal-consumer'));
 assert.equal(candidateInventory(plan,{inventory,essentialTests:[],inventoryVerified:false}).status,'full');
 assert.equal(candidateInventory(plan,{inventory,essentialTests:[],inventoryVerified:true,literalConsumers:['tests/missing.test.mjs']}).status,'full');
 assert.equal(candidateInventory(plan,{inventory:inventory.slice(1),essentialTests:[],inventoryVerified:true}).status,'full');
});
test('public inventory exact Git scan checks both revisions, including previously referenced paths',async()=>{
 const {exactCandidateInventory}=await import('../tools/ci-public-inventory.mjs');
 const {essential}=await import('../tools/ci-selected.mjs');
 const previous=process.cwd(),dir=mkdtempSync(join(tmpdir(),'fa-public-inventory-'));
 const git=(...args)=>execFileSync('git',args,{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const put=(path,content)=>{const file=join(dir,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,content);};
 const commit=message=>{git('add','-A');git('commit','-m',message);return git('rev-parse','HEAD');};
 try{
  git('init');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');git('config','commit.gpgsign','false');
  const inventory=[...new Set([...essential,'tests/player-detail.test.mjs','tests/player-history-view.test.mjs','tests/player-matches-view.test.mjs','tests/player-stats-view.test.mjs','tests/player-tables-parity-532.test.mjs','tests/old-consumer.test.mjs','tests/new-consumer.test.mjs','tests/unreviewed.test.mjs'])];
  for(const path of inventory)put(path,'// fixture');
  put('tests/old-consumer.test.mjs','// assets/player-detail.js');
  put('tools/ci-test-ownership.json',JSON.stringify({tests:Object.fromEntries(inventory.map(p=>[p,'site-node']))}));
  put('assets/player-detail.js','const a=1;');put('backend/src/index.ts','export const backend=1;');
  const base=commit('base');
  put('assets/player-detail.js','const a=2;');put('tests/old-consumer.test.mjs','// no longer references asset');
  put('tests/new-consumer.test.mjs','// player-detail.js');
  const head=commit('head');
  process.chdir(dir);
  // Isolate the inventory scanner from impact classification: the mixed
  // synthetic test changes above are deliberately not an activation proof.
  const plan=planImpact([entry('assets/player-detail.js')],{...checked,base,head});
  const result=exactCandidateInventory(plan);
  assert.equal(result.status,'candidate',result.reason);
  for(const t of ['tests/old-consumer.test.mjs','tests/new-consumer.test.mjs'])assert.ok(result.candidate.find(x=>x.test===t)?.reason.includes('literal-consumer'));
  assert.ok(result.required.includes('tests/unreviewed.test.mjs'));
  put('tests/unowned.test.mjs','// unowned');const mismatch=commit('unowned');
  assert.equal(exactCandidateInventory({...plan,head:mismatch}).status,'unavailable');
 }finally{process.chdir(previous);rmSync(dir,{recursive:true,force:true});}
});
