import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {buildPlan,blobFingerprint,parseHeavyTrial} from '../tools/ci-opt-01-node-runner.mjs';

const approved=['tests/competition-model.test.mjs','tests/routes-registry.test.mjs','tests/world-calendar-model.test.mjs','tests/guide.test.mjs','tests/admin-permissions-cache.test.mjs','tests/world-clock-adapter.test.mjs'];
test('Node partition covers every discovered file exactly once and keeps resource suites serial',()=>{
 const plan=buildPlan();
 const all=[...plan.parallel,...plan.serial];
 assert.deepEqual([...all].sort(),readdirSync('tests').filter(x=>x.endsWith('.test.mjs')).map(x=>'tests/'+x).sort());
 assert.equal(all.length,plan.total);
 assert.equal(new Set(all).size,plan.total);
 assert.ok(plan.parallel.every(file=>approved.includes(file)));
 for(const name of ['club-pages-browser','publication-gate','dev-standings-preview','generator-windows'])
  assert.ok(plan.serial.includes('tests/'+name+'.test.mjs'),name);
});
const list=()=>['a.test.mjs','b.test.mjs','c.test.mjs','unreviewed.test.mjs'];
const files={'tests/a.test.mjs':'a','tests/b.test.mjs':'b','tests/c.test.mjs':'c','assets/shared.js':'shared','assets/other.js':'other'};
const pin=p=>blobFingerprint(Buffer.from(files[p]));
const policy={version:2,algorithm:'git-blob-sha1',suites:{
 'tests/a.test.mjs':{'tests/a.test.mjs':pin('tests/a.test.mjs'),'assets/shared.js':pin('assets/shared.js')},
 'tests/b.test.mjs':{'tests/b.test.mjs':pin('tests/b.test.mjs'),'assets/shared.js':pin('assets/shared.js')},
 'tests/c.test.mjs':{'tests/c.test.mjs':pin('tests/c.test.mjs'),'assets/other.js':pin('assets/other.js')}
}};
const make=(read=p=>Buffer.from(files[p]),p=policy)=>buildPlan({list,read,policy:p});
test('Git blob fingerprint includes the exact raw byte length and content',()=>{
 assert.equal(blobFingerprint(Buffer.from('hello\n')),'ce013625030ba8dba906f756967f9e9ca394464a');
 assert.notEqual(blobFingerprint(Buffer.from('hello\r\n')),blobFingerprint(Buffer.from('hello\n')));
});
test('only groups with unchanged complete fingerprints execute in the parallel lane',()=>{
 const valid=make();assert.equal(valid.reviewValid,true);
 assert.deepEqual(valid.parallel,['tests/a.test.mjs','tests/b.test.mjs','tests/c.test.mjs']);
 assert.deepEqual(valid.serial,['tests/unreviewed.test.mjs']);
 const changed=make(p=>Buffer.from(p==='assets/shared.js'?'changed':files[p]));
 assert.equal(changed.reviewValid,false);
 assert.deepEqual(changed.parallel,['tests/c.test.mjs']);
 assert.deepEqual(changed.serial,['tests/a.test.mjs','tests/b.test.mjs','tests/unreviewed.test.mjs']);
 assert.deepEqual(changed.invalidFingerprints.map(x=>x.test),['tests/a.test.mjs','tests/b.test.mjs']);
 assert.ok(changed.invalidFingerprints.every(x=>x.path==='assets/shared.js'&&x.reason==='content-changed'));
 const testChanged=make(p=>Buffer.from(p==='tests/a.test.mjs'?'changed':files[p]));
 assert.deepEqual(testChanged.parallel,['tests/b.test.mjs','tests/c.test.mjs']);
});
test('missing, malformed or incomplete review groups fail closed without losing files',()=>{
 const missing=make(p=>{if(p==='assets/other.js')throw Error('missing');return Buffer.from(files[p]);});
 assert.deepEqual(missing.parallel,['tests/a.test.mjs','tests/b.test.mjs']);
 assert.deepEqual(missing.invalidFingerprints,[{path:'assets/other.js',reason:'unavailable',test:'tests/c.test.mjs'}]);
 const invalid=make(undefined,{...policy,suites:{...policy.suites,'tests/c.test.mjs':{'assets/other.js':pin('assets/other.js')}}});
 assert.deepEqual(invalid.parallel,['tests/a.test.mjs','tests/b.test.mjs']);
 assert.equal(invalid.invalidFingerprints[0].reason,'invalid-review');
 const broken=make(undefined,{version:1});
 assert.equal(broken.reviewValid,false);assert.deepEqual(broken.parallel,[]);
 assert.equal(broken.serial.length,broken.total);
 const all=make(()=>Buffer.from('modified dependency'));
 assert.deepEqual(all.parallel,[]);assert.equal(all.serial.length,all.total);
});
test('FULL fails closed when no test files are discovered',()=>{
 assert.throws(()=>buildPlan({list:()=>[]}),/No Node test files/);
});

test('routine Site FULL executes the complete partition without a diagnostic benchmark prerequisite',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/landing-checks.yml',import.meta.url),'utf8');
 const full=workflow.split('      - name: Site contracts (full)\n')[1]?.split('\n      - name: ')[0];
 assert.ok(full,'required FULL step must exist');
 assert.match(full,/node tools\/ci-run\.mjs 2-landing-checks -- node tools\/ci-opt-01-node-runner\.mjs\s*$/);
 assert.doesNotMatch(workflow,/ci-opt-01-node-runner\.mjs\s+--benchmark/);
 const stale=make(p=>Buffer.from(p==='assets/shared.js'?'changed':files[p]));
 assert.deepEqual([...stale.parallel,...stale.serial].sort(),list().map(x=>'tests/'+x).sort());
 assert.equal(stale.reviewValid,false);
});

test('heavy Chrome diagnostic rejects omitted, skipped or ambiguous coverage and missing profiles',()=>{
 const tap=['# tests 4','# pass 4','# fail 0','# cancelled 0','# skipped 0','# todo 0',
  '# CHROME_PROFILE|'+JSON.stringify({suite:'site-club-chrome',wallMs:100}),
  '# CHROME_PROFILE|'+JSON.stringify({suite:'site-theme-chrome',wallMs:110})].join('\n');
 assert.equal(parseHeavyTrial(tap).tests,4);
 assert.deepEqual(parseHeavyTrial(tap).profiles.map(p=>p.suite),['site-club-chrome','site-theme-chrome']);
 for(const bad of [tap.replace('# pass 4','# pass 3'),tap.replace('# skipped 0','# skipped 1'),
  tap.replace('# cancelled 0','# cancelled 1'),tap.replace('# todo 0','# todo 1'),
  tap.replace('# tests 4','# tests 3'),tap+'\n# tests 4',
  tap.replace('site-theme-chrome','site-club-chrome'),tap.replace('"wallMs":110','"wallMs":0'),
  tap.split('\n').slice(0,-1).join('\n')])
  assert.throws(()=>parseHeavyTrial(bad));
});
