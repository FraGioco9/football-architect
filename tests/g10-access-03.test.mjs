import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {spawnSync} from "node:child_process";
import {repositoryRoot} from "../tools/publication-guard.mjs";

const workflow=readFileSync(join(repositoryRoot,".github/workflows/manual-cloudflare-dev-preview.yml"),"utf8");
test("G10-ACCESS-03: real Cloudflare source gate rejects unauthorized or stale releases",()=>{
 const start=workflow.indexOf("      - name: Validate owner, current main and latest exact-head CI");
 const run=workflow.indexOf("        run: |\n",start);
 const end=workflow.indexOf("      - uses: actions/checkout@v4",run);
 assert.ok(start>=0&&run>start&&end>run,"Extract checked-in release gate, not a test duplicate");
 const code=workflow.slice(run+"        run: |\n".length,end).replace(/^          /gm,"");
 assert.match(code,/GITHUB_ACTOR/);
 assert.match(code,/GITHUB_TRIGGERING_ACTOR/);
 assert.match(code,/GITHUB_SHA/);
 assert.match(code,/landing-checks\.yml/);
 assert.match(code,/int24-browser-qa\.yml/);
 const root=mkdtempSync(join(tmpdir(),"fc-cloudflare-source-gate-"));
 try{
  writeFileSync(join(root,"gh"),'#!/usr/bin/env node\n'+
   'const u=process.argv[3]||"";const sha="a".repeat(40),other="c".repeat(40);\n'+
   'if(u.includes("/commits/main")){console.log(process.env.MOVED?other:sha);process.exit(0)}\n'+
   "const identity={id:1405554413,full_name:\"FraGioco9/football-conductor\"};\n"+
   "const workflows=[\"landing-checks.yml\",\"int24-browser-qa.yml\"];\n"+
   "const runs=process.env.NO_CI?[]:workflows.flatMap((wf,i)=>{\n"+
   " const row={id:i+1,run_number:1,run_attempt:1,head_sha:sha,event:\"push\",head_branch:\"main\",path:\".github/workflows/\"+wf,repository:identity,head_repository:identity,status:\"completed\",conclusion:\"success\"};\n"+
   " return process.env.BAD_CI?[row,{...row,id:i+3,run_number:2,status:process.env.BAD_CI===\"pending\"?\"in_progress\":\"completed\",conclusion:process.env.BAD_CI===\"pending\"?null:\"failure\"}]:[row];\n"+
   "});\n"+
   "const wf=u.match(/workflows\\/([^/]+)\\/runs\\?/);\n"+
   "const direct=u.match(/\\/actions\\/runs\\/(\\d+)$/);\n"+
   "if(wf)console.log(JSON.stringify({workflow_runs:process.env.INDEX_MISSING?[]:runs.filter(row=>row.path===\".github/workflows/\"+wf[1])}));\n"+
   "else if(u.endsWith(\"/actions/runs?per_page=100&page=1\")){\n"+
   " const rows=process.env.LARGE_CI?Array.from({length:100-runs.length},(_,i)=>({...runs[0],id:1000+i,head_sha:other,metadata:\"x\".repeat(24000)})).concat(runs):runs;\n"+
   " const json=JSON.stringify({workflow_runs:rows});\n"+
   " if(process.env.LARGE_CI&&Buffer.byteLength(json)<=1024*1024)throw Error(\"Fixture must exceed the default execFileSync buffer\");\n"+
   " console.log(json);\n"+
   "}\n"+
   "else if(u.endsWith(\"/actions/runs?per_page=100&page=2\")&&process.env.LARGE_CI)console.log(JSON.stringify({workflow_runs:[]}));\n"+
   "else if(direct){const row=runs.find(row=>row.id===Number(direct[1]));if(!row)throw Error(\"Unknown run\");console.log(JSON.stringify(process.env.DIRECT_BAD?{...row,status:\"in_progress\",conclusion:null}:row));}\n"+
   "else throw Error(\"Unexpected endpoint \"+u);\n",{mode:0o755});
  function check(overrides={}){
   return spawnSync("bash",["-c",code],{encoding:"utf8",env:{...process.env,
    PATH:root+":"+process.env.PATH,GITHUB_EVENT_NAME:"workflow_dispatch",
    GITHUB_REPOSITORY:"FraGioco9/football-conductor",GITHUB_REPOSITORY_ID:"1405554413",GITHUB_REF:"refs/heads/main",
    GITHUB_ACTOR:"FraGioco9",GITHUB_TRIGGERING_ACTOR:"FraGioco9",
    GITHUB_SHA:"a".repeat(40),EXPECTED_SHA:"a".repeat(40),...overrides}});
  }
  const good=check();assert.equal(good.status,0,good.stderr+good.stdout);
  const recovered=check({INDEX_MISSING:'1'});assert.equal(recovered.status,0,recovered.stderr+recovered.stdout);
  assert.match(recovered.stdout,/source=unfiltered/);
  // Exercise the real gh child-process transport, not only the in-memory verifier.
  const large=check({INDEX_MISSING:'1',LARGE_CI:'1'});
  assert.equal(large.status,0,large.stderr.slice(0,2000)+large.stdout);
  assert.match(large.stdout,/Exact-head CI PASS: landing-checks\.yml run=1 attempt=1 source=unfiltered/);
  assert.match(large.stdout,/Exact-head CI PASS: int24-browser-qa\.yml run=2 attempt=1 source=unfiltered/);
  const largeFailure=check({INDEX_MISSING:'1',LARGE_CI:'1',BAD_CI:'failure'});
  assert.notEqual(largeFailure.status,0);
  assert.match(largeFailure.stderr,/Exact-head CI unavailable: landing-checks\.yml \(latest run not successful\)/);
  for(const bad of [{GITHUB_ACTOR:"intruder"},{GITHUB_TRIGGERING_ACTOR:"intruder"},{GITHUB_TRIGGERING_ACTOR:""},
   {GITHUB_EVENT_NAME:"push"},{GITHUB_EVENT_NAME:"pull_request"},{GITHUB_REF:"refs/heads/feature"},
   {GITHUB_REPOSITORY:"other/repository"},{GITHUB_REPOSITORY:"FraGioco9/football-architect"},{GITHUB_REPOSITORY_ID:"999999999"},{GITHUB_REPOSITORY_ID:""},{EXPECTED_SHA:"main"},{EXPECTED_SHA:"b".repeat(40)},
   {GITHUB_SHA:"b".repeat(40)},{MOVED:"1"},{NO_CI:"1"},{BAD_CI:"failure"},{BAD_CI:"pending"},{INDEX_MISSING:"1",BAD_CI:"failure"},{INDEX_MISSING:"1",NO_CI:"1"},{DIRECT_BAD:"1"}]){
   const result=check(bad);assert.notEqual(result.status,0,JSON.stringify(bad));
  }
 }finally{rmSync(root,{recursive:true,force:true});}
});
test("G10-ACCESS-03: offline safety checks do not claim live hosted access",()=>{
 for(const name of ["g10-public-02-exposure-audit.md","g10-public-02-runtime-review.md"]){
  const doc=readFileSync(join(repositoryRoot,"docs",name),"utf8");
  assert.match(doc,/PUBLIC-04/);
 }
 assert.doesNotMatch(workflow,/^  (?:push|pull_request|schedule|workflow_run|repository_dispatch):/m);
 assert.match(workflow,/^  workflow_dispatch:$/m);
});
