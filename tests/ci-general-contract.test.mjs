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
