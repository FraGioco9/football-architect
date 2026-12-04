import test from 'node:test';
import assert from 'node:assert/strict';
import {decideOngoing,decidePublic,decideFinalSite,decideFinalBrowser,trustedDecision} from '../tools/ci-active-plan.mjs';
import {planImpact} from '../tools/ci-impact-planner.mjs';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
const base='a'.repeat(40),head='b'.repeat(40),ids={base,head};
const entry=(path,status='M')=>({path,status,oldMode:status==='A'?'000000':'100644',newMode:'100644'});
const player=()=>planImpact([entry('assets/player-detail.js')],{...ids,backendBoundaryVerified:true});
test('reviewed frontend and equivalent crest boundaries exclude pure backend foundation',()=>{
 assert.equal(decideOngoing(player(),ids).ongoing,'skip');
 const crest=planImpact([entry('assets/clubs/IT/5/crest.svg','A')],{...ids,crestVerified:true});
 assert.equal(decideOngoing(crest,ids).ongoing,'skip');
 for(const path of ['assets/app.css','assets/players-directory.js','guide/index.html','assets/club-page.css','assets/competition-awards.css','calendar/index.html']){
  const decision=decideOngoing(planImpact([entry(path)],{...ids,backendBoundaryVerified:true}),ids);
  assert.equal(decision.ongoing,'skip',path);assert.equal(decision.backend,'skip',path);
 }
 for(const path of ['assets/unknown.css','assets/routes-registry.mjs','backend/src/index.ts','backend/src/payroll-plan.mjs','backend/migrations/0046_player_lifecycle_season_two.sql','tools/ci-active-plan.mjs']){
  assert.equal(decideOngoing(planImpact([entry(path)],{...ids,backendBoundaryVerified:true}),ids).ongoing,'run',path);
 }
});
test('missing, stale, malformed or unproven evidence cannot authorize skipping',()=>{
 const p=player();
 for(const invalid of [null,{...p,head:base},{...p,version:2},{...p,areas:[]},{...p,changes:[]},{...p,excluded:[]},{...p,selected:[null,...p.selected.slice(1)]},
  {...p,selected:[...p.selected,...p.excluded]},{...p,excluded:p.excluded.filter(x=>x.domain!=='ongoing-world')}]){
  assert.equal(decideOngoing(invalid,ids).ongoing,'run');
 }
 assert.equal(decideOngoing(planImpact([entry('assets/player-detail.js')],ids),ids).ongoing,'run');
 assert.equal(trustedDecision({base:'bad',head}).ongoing,'run');
});

test('trusted base CLI uses separate clean checkout and actual candidate Git history',()=>{
 const root=mkdtempSync(join(tmpdir(),'fc-trusted-policy-')),candidate=join(root,'candidate'),policy=join(root,'policy');
 mkdirSync(candidate);
 const git=(cwd,...args)=>execFileSync('git',['-c','user.name=CI fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','-c','core.autocrlf=false',...args],{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const put=(cwd,path,value)=>{const file=join(cwd,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,value);};
 const commit=(cwd,message)=>{git(cwd,'add','-A');git(cwd,'commit','-qm',message);return git(cwd,'rev-parse','HEAD');};
 try{
  git(candidate,'init','-q');
  for(const file of ['ci-active-plan.mjs','ci-impact-planner.mjs','ci-opt-01-impact.mjs']){
   put(candidate,'tools/'+file,readFileSync(new URL('../tools/'+file,import.meta.url)));
  }
  put(candidate,'assets/player-detail.js','const a=1;\n');
  put(candidate,'backend/src/index.ts','export const api=1;\n');
  // The real registry is a byte-pinned CRLF blob. Use the production attribute
  // with a synthetic CSV so a new trusted checkout cannot appear dirty.
  put(candidate,'.gitattributes',readFileSync(new URL('../.gitattributes',import.meta.url)));
  put(candidate,'data/clubs-registry.csv','clubId,name\r\n1,Fixture\r\n');
  const expectedRegistryBlob=git(candidate,'hash-object','--no-filters','data/clubs-registry.csv');
  const base=commit(candidate,'trusted policy');
  const registryBlob=git(candidate,'rev-parse',base+':data/clubs-registry.csv');
  assert.equal(registryBlob,expectedRegistryBlob,'git add must not normalize the approved bytes');
  git(root,'clone','-q','--no-hardlinks',candidate,policy);git(policy,'checkout','--detach',base);
  assert.equal(git(policy,'status','--porcelain','--untracked-files=all'),'');
  assert.equal(git(policy,'hash-object','--no-filters','data/clubs-registry.csv'),registryBlob);
  const decide=(head,claimedBase=base)=>{
   const result=spawnSync(process.execPath,[join(policy,'tools/ci-active-plan.mjs')],{cwd:candidate,env:{...process.env,PR_BASE_SHA:claimedBase,PR_HEAD_SHA:head},encoding:'utf8'});
   assert.equal(result.status,0,result.stderr);
   const p=JSON.parse(result.stdout);assert.equal(p.base,claimedBase);assert.equal(p.head,head);return p;
  };
  put(candidate,'assets/player-detail.js','const a=2;\n');
  const scoped=commit(candidate,'reviewed UI');
  assert.equal(decide(scoped).ongoing,'skip');assert.equal(decide(scoped).backend,'skip');
  assert.equal(decide(base).ongoing,'run','stale checkout');
  put(candidate,'tools/ci-active-plan.mjs','throw Error("candidate policy must not execute");\n');
  const changedPolicy=commit(candidate,'candidate policy tampering');
  assert.equal(decide(changedPolicy).ongoing,'run','candidate policy is not executed');
  git(candidate,'reset','--hard',scoped);
  put(candidate,'backend/src/index.ts',"import '../../assets/player-detail.js';\n");
  const shared=commit(candidate,'backend consumer');
  assert.equal(decide(shared).ongoing,'run');
  put(policy,'data/clubs-registry.csv','clubId,name\r\n1,Modified\r\n');
  assert.equal(decide(shared).reason,'untrusted-or-dirty-policy-checkout');
  git(policy,'checkout','--','data/clubs-registry.csv');
  assert.equal(git(policy,'hash-object','--no-filters','data/clubs-registry.csv'),registryBlob);
  put(policy,'untracked.txt','dirty policy');
  assert.equal(decide(shared).reason,'untrusted-or-dirty-policy-checkout');
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('public advisory selection requires shared proof and preserves visual and unknown-path fallback',()=>{
 const select=(path,options={backendBoundaryVerified:true})=>decidePublic(planImpact([entry(path)],{...ids,...options}),ids);
 assert.equal(select('README.md').mode,'fast');
 assert.equal(select('guide/index.html').mode,'targeted');
 assert.equal(select('guide/index.html',{}).mode,'full');
 for(const path of ['docs/unknown.md','docs/ci/README.md','assets/app.css','assets/club-page.css','assets/player-detail.js','backend/src/index.ts'])assert.equal(select(path).mode,'full',path);
 assert.equal(decidePublic(null,ids).mode,'full');
});

test('final Site selection is limited to the verified Guide area',()=>{
 const select=path=>decideFinalSite(planImpact([entry(path)],{...ids,backendBoundaryVerified:true}),ids);
 assert.equal(select('guide/index.html').area,'guide');
 for(const path of ['README.md','calendar/index.html','clubs/index.html','competitions/index.html','assets/app.css','assets/player-detail.js','backend/src/index.ts'])assert.equal(select(path).mode,'full',path);
 assert.equal(decideFinalSite(null,ids).mode,'full');
});

test('final Browser policy selects only verified non-CSS Guide inputs',()=>{
 const select=path=>decideFinalBrowser(planImpact([entry(path)],{...ids,backendBoundaryVerified:true}),ids);
 assert.equal(select('guide/index.html').area,'guide');assert.equal(select('tests/guide.test.mjs').area,'guide');
 for(const path of ['README.md','assets/guide.css','calendar/index.html','clubs/index.html','assets/player-detail.js','backend/src/index.ts'])assert.equal(select(path).mode,'full',path);
 assert.equal(decideFinalBrowser(null,ids).mode,'full');
});
