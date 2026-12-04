// Read-only evidence observer. Never dispatches, cancels or mutates checks.
const requirements={
 'landing-checks.yml':[['landing','FULL coverage completed','Site contracts (full)']],
 'int24-browser-qa.yml':[['chromium','FULL coverage completed','Run loopback preview and browser checks']],
 'admin-world-checks.yml':[['Admin foundation contracts (Node 22)','FULL coverage completed','Execute smoke tests in actual local Worker runtime'],['Final local operator persistence, restart and browser lifecycle','Verify unified Admin two-season lifecycle with real local Worker and D1'],['Account UI (chromium)','FULL account coverage completed','Verify account matrix'],['Account UI (webkit)','FULL account coverage completed','Verify account matrix']]
};
function planStepSuccessful(workflow,jobs){
 const scope=workflow==='landing-checks.yml'?'head-exact':'scope';
 return jobs.some(j=>j.name===scope&&j.conclusion==='success'&&j.steps?.some(s=>s.name==='Record exact-head dependency impact plan'&&s.conclusion==='success'));
}
function evaluateRun(run,jobs,sha,workflow,{prNumber,baseSha,requireOngoing=false,requirePlan=false,ongoingExcluded=false,backendExcluded=false,finalSite='full',finalBrowser='full'}={}){
 if(run.head_sha!==sha)return {state:'STALE'};
 if(run.event!=='pull_request')return {state:'IGNORED'};
 if(baseSha&&!run.pull_requests?.some(pr=>pr.number===prNumber&&pr.base.sha===baseSha&&pr.head.sha===sha))return {state:'STALE'};
 // A trusted exclusion is permission to omit work, not a requirement to do so.
 // A fully executed exact-head Admin run is stronger evidence than that scope.
 // Revalidate it through the ordinary strict path; never accept omission markers
 // or reuse-only receipts as if they were actual execution.
 if(workflow==='admin-world-checks.yml'&&requireOngoing&&ongoingExcluded){
  const complete=evaluateRun(run,jobs,sha,workflow,{prNumber,baseSha,requireOngoing,requirePlan,ongoingExcluded:false,backendExcluded:false,finalSite,finalBrowser});
  if(complete.state==='PASS')return complete;
 }
 // A completed narrowed run is not FULL evidence, even if its workflow is green.
 const scopedBackend=workflow==='admin-world-checks.yml'&&requireOngoing&&backendExcluded&&ongoingExcluded;
 const required=scopedBackend?requirements[workflow].map(([job,marker,execution])=>job==='Admin foundation contracts (Node 22)'?[job,marker,'Verify CI optimization safety contracts before dependency installation']:[job,marker,execution]):requirements[workflow];
 const find=name=>jobs.find(j=>j.name===name||j.name.endsWith(' / '+name));
 const markers=required.map(([name,step])=>find(name)?.steps?.find(s=>s.name===step));
 if(run.status!=='completed')return {state:'PENDING',url:run.html_url};
 if(run.conclusion!=='success')return {state:run.conclusion==='cancelled'?'CANCELLED':'FAIL',url:run.html_url};
 if(requirePlan&&!planStepSuccessful(workflow,jobs))return {state:'MISSING',url:run.html_url};
 if(workflow==='landing-checks.yml'&&requirePlan&&finalSite==='guide'&&baseSha&&Number.isSafeInteger(prNumber)){
  const scope=find('head-exact'),site=find('landing');
  const step=(job,name)=>job?.steps?.find(s=>s.name===name)?.conclusion;
  if(step(scope,'Trusted final Site Guide selection')==='success'){
   if(scope.conclusion!=='success'||site?.conclusion!=='success'||
      step(scope,'Checkout trusted public policy')!=='success'||
      step(scope,'Classify fast-safe changes')!=='success'||
      step(site,'Site final Guide contracts')!=='success'||
      step(site,'Site essential contracts (FAST and TARGETED)')!=='skipped'||
      step(site,'Site contracts (full)')!=='skipped'||step(site,'FULL coverage completed')!=='skipped')
    return {state:'MISSING',url:run.html_url};
   return {state:'PASS',url:run.html_url,finalSite:'guide'};
  }
 }
 if(workflow==='int24-browser-qa.yml'&&requirePlan&&finalBrowser==='guide'&&baseSha&&Number.isSafeInteger(prNumber)){
  const scope=find('scope'),aggregate=find('chromium'),core=find('Browser lane (core)');
  const step=(job,name)=>job?.steps?.find(s=>s.name===name)?.conclusion;
  if(step(scope,'Trusted final Browser Guide selection')==='success'){
   const lanes=jobs.filter(j=>/(?:^| \/ )Browser lane \(/.test(j.name));
   const ok=(job,name)=>job?.conclusion==='success'&&step(job,name)==='success';
   if(!ok(scope,'Checkout trusted public policy')||!ok(scope,'Classify fast-safe changes')||
      !ok(scope,'Assert exact classification checkout')||!ok(scope,'Select browser lanes')||
      step(scope,'CSS parity required')!=='skipped'||step(scope,'Visual parity required')!=='skipped'||
      lanes.length!==1||lanes[0]!==core||
      !ok(core,'Assert exact PR checkout')||!ok(core,'Run loopback preview and browser checks')||
      !ok(core,'Final Guide dual-engine execution completed')||
      !ok(aggregate,'Verify browser lane results')||!ok(aggregate,'Run loopback preview and browser checks')||
      step(aggregate,'FULL coverage completed')!=='skipped')
    return {state:'MISSING',url:run.html_url};
   return {state:'PASS',url:run.html_url,finalBrowser:'guide'};
  }
 }
 if(markers.some(s=>s?.conclusion==='skipped'))return {state:'NARROW',url:run.html_url};
 const source=required.map(([name,step,execution])=>find(name)?.steps?.find(s=>s.name===(execution||step)));
 if(markers.every(s=>s?.conclusion==='success')&&source.some(s=>s?.conclusion==='skipped'))return {state:'REUSED',url:run.html_url};
 if(source.some(s=>s?.conclusion!=='success'))return {state:'MISSING',url:run.html_url};
 if(!required.every(([name],i)=>find(name)?.conclusion==='success'&&markers[i]?.conclusion==='success'))return {state:'MISSING',url:run.html_url};
 // CI-OPT-07: the stable aggregate identity is not sufficient by itself.
 // Legacy monolithic runs remain valid for exact-head PRs using that workflow.
 const isolatedBrowser=workflow==='int24-browser-qa.yml'&&(
  find('chromium')?.steps?.some(s=>s.name==='Verify browser lane results')||
  find('scope')?.steps?.some(s=>s.name==='Select browser lanes')||
  jobs.some(j=>/(?:^| \/ )Browser lane \(/.test(j.name)));
 if(isolatedBrowser){
  const ok=(job,step)=>job?.conclusion==='success'&&job.steps?.some(s=>s.name===step&&s.conclusion==='success');
  if(!ok(find('chromium'),'Verify browser lane results')||!ok(find('scope'),'Select browser lanes'))return {state:'MISSING',url:run.html_url};
  const lanes=['core','responsive','webkit'];
  for(const [marker,lane] of [['CSS parity required','css'],['Visual parity required','visual']]){
   const state=find('scope')?.steps?.find(s=>s.name===marker)?.conclusion;
   if(state==='success')lanes.push(lane);
   else if(state!=='skipped'||find('Browser lane ('+lane+')'))return {state:'MISSING',url:run.html_url};
  }
  if(lanes.some(lane=>!ok(find('Browser lane ('+lane+')'),'Run loopback preview and browser checks')))return {state:'MISSING',url:run.html_url};
 }
 const operator=find('Final local operator persistence, restart and browser lifecycle');
 const rehearsal=operator?.steps?.find(s=>s.name==='Execute isolated economic rehearsal');
 const lifecycleJobName='Isolated ongoing-world lifecycle (Node 22)';
 const lifecycleJobs=jobs.filter(j=>j.name===lifecycleJobName||j.name.endsWith(' / '+lifecycleJobName));
 const splitMarker=find('scope')?.steps?.find(s=>s.name==='Ongoing-world runs in isolated job');
 const splitLifecycle=Boolean(splitMarker||lifecycleJobs.length);
 if(workflow==='admin-world-checks.yml'&&(requireOngoing||splitLifecycle)){
  const foundation=find('Admin foundation contracts (Node 22)');
  const ok=(job,name)=>job?.conclusion==='success'&&job.steps?.some(s=>s.name===name&&s.conclusion==='success');
  // Both isolated Admin access lanes execute independently of the account
  // matrices. Their successful workflow alone is not evidence of execution.
  for(const engine of ['chromium','webkit']){
   const access=find('Admin access UI ('+engine+')'),account=find('Account UI ('+engine+')');
   const skipped=(job,name)=>job?.steps?.find(s=>s.name===name)?.conclusion==='skipped';
   if(!ok(access,'Verify dedicated Admin access and Settings isolation')||
      !ok(access,'FULL Admin access coverage completed')||
      !ok(access,'Verify exact head')||!ok(account,'Verify exact head')||
      !skipped(account,'Verify dedicated Admin access and Settings isolation')||
      !skipped(access,'Verify account matrix'))
    return {state:'MISSING',url:run.html_url};
  }
  const backendSteps=['Test password and world contracts (no remote services)',
   'Verify D1-compatible SQLite migration locally','Typecheck backend with pinned TypeScript',
   'Audit backend imports and cycles (read-only BE-01)'];
  const backendMarker=ok(find('scope'),'Backend foundation excluded by trusted dependency plan');
  if(rehearsal||!['Verify DEV operator runtime and PowerShell regressions before full rehearsal',
   'Verify operator bootstrap, recovery and local persistence across restart'].every(name=>ok(operator,name)))
   return {state:'MISSING',url:run.html_url};
  if(scopedBackend){
   const omitted=[...backendSteps,'Install pinned Worker toolchain without remote credentials','Execute smoke tests in actual local Worker runtime'];
   if(!backendMarker||!ok(find('scope'),'Derive ongoing-world decision from trusted base')||
      !ok(foundation,'Check current Admin and public JavaScript syntax before expensive tests')||
      omitted.some(name=>foundation.steps?.find(s=>s.name===name)?.conclusion!=='skipped'))
    return {state:'MISSING',url:run.html_url};
  }else if(backendMarker||!backendSteps.every(name=>ok(foundation,name)))return {state:'MISSING',url:run.html_url};
  const lifecycleName='Verify ongoing-world lifecycle without bootstrap';
  const legacyLifecycle=foundation.steps?.filter(s=>s.name===lifecycleName)??[];
  let lifecycle=legacyLifecycle[0]?.conclusion;
  if(splitLifecycle){
   const lane=lifecycleJobs[0];
   const executions=lane?.steps?.filter(s=>s.name===lifecycleName)??[];
   if(lifecycleJobs.length!==1||legacyLifecycle.length!==0||executions.length!==1||
      !ok(find('scope'),'Ongoing-world runs in isolated job')||
      !ok(lane,'Verify exact head')||!ok(lane,'Discover test ownership before expensive checks')||
      !ok(lane,'Ongoing-world lane completed'))
    return {state:'MISSING',url:run.html_url};
   lifecycle=executions[0].conclusion;
   const install=lane.steps.find(s=>s.name==='Install isolated pinned lifecycle Worker toolchain')?.conclusion;
   if((lifecycle==='success'&&install!=='success')||(lifecycle==='skipped'&&install!=='skipped'))
    return {state:'MISSING',url:run.html_url};
  }else if(legacyLifecycle.length!==1)return {state:'MISSING',url:run.html_url};
  const excluded=ok(find('scope'),'Ongoing-world excluded by trusted dependency plan');
  if(lifecycle!=='success'){
   if(!ongoingExcluded||!excluded||lifecycle!=='skipped'||!ok(find('scope'),'Derive ongoing-world decision from trusted base'))
    return {state:'MISSING',url:run.html_url};
   return {state:'PASS',url:run.html_url,ongoingExcluded:true,...(scopedBackend?{backendExcluded:true}:{})};
  }
  if(scopedBackend||excluded&&!ongoingExcluded)return {state:'MISSING',url:run.html_url};
 }else if(workflow==='admin-world-checks.yml'&&rehearsal){
  const steps=['Verify DEV operator runtime and PowerShell regressions before full rehearsal',
   'Verify operator bootstrap, recovery and local persistence across restart'];
  if(!steps.every(name=>operator.steps.some(s=>s.name===name&&s.conclusion==='success')))return {state:'MISSING',url:run.html_url};
  if(rehearsal.conclusion!=='success'){
   const recorded=find('scope')?.steps?.some(s=>s.name==='Verified isolated economic inputs'&&s.conclusion==='success');
   return {state:recorded&&rehearsal.conclusion==='skipped'?'ECONOMY_INHERITED':'MISSING',url:run.html_url};
  }
 }
 return {state:'PASS',url:run.html_url};
}

// Recover only executed historical Admin evidence, corroborated by the original FULL gate.
const economicRepairAnchor='2e4596492665401200b16ef45615a4c0e1434d34';
const economicRepairBranch='ci/785-historical-economic-source';
const economicRepairPaths=new Set(['tools/ci-match-engine.cjs','tools/ci-full-evidence.cjs',
 'tests/ci-opt-04-05.test.mjs','.github/workflows/ci-opt-03-full-gate.yml','.github/workflows/admin-world-checks.yml']);
function economicRepairShape(baseSha,files){
 return baseSha===economicRepairAnchor&&files.length===economicRepairPaths.size&&
  new Set(files.map(f=>f.filename)).size===economicRepairPaths.size&&
  files.every(f=>economicRepairPaths.has(f.filename)&&f.status==='modified'&&!f.previous_filename);
}
// A second narrowly bounded transition, only from this reviewed main tree.
const stackedRepairAnchor='1a00b26cd83953eac14853e12a4c1f2b150c000a';
const stackedRepairBranch='ci/stacked-economic-evidence';
const stackedRepairPaths=new Set([...economicRepairPaths,'tests/ci-opt-02-workflow-contract.test.mjs']);
function stackedRepairShape(baseSha,files){
 return baseSha===stackedRepairAnchor&&files.length===stackedRepairPaths.size&&
  new Set(files.map(f=>f.filename)).size===stackedRepairPaths.size&&
  files.every(f=>stackedRepairPaths.has(f.filename)&&f.status==='modified'&&!f.previous_filename);
}
function historicIdentity(run,source,tree,workflow,owner,repo){
 const end=Date.parse(source.merged_at),start=Date.parse(run.created_at),updated=Date.parse(run.updated_at);
 return run.event==='pull_request'&&run.head_sha===source.head.sha&&run.head_commit?.tree_id===tree&&
  run.head_branch===source.head.ref&&run.repository?.full_name===owner+'/'+repo&&
  run.head_repository?.full_name===owner+'/'+repo&&run.path==='.github/workflows/'+workflow&&
  Number.isSafeInteger(run.run_attempt)&&run.run_attempt>0&&start<end&&start<=updated&&updated<=end;
}
function historicalAssociation(run,source,baseSha){
 return Array.isArray(run.pull_requests)&&(run.pull_requests.length===0||
  run.pull_requests.some(p=>p.number===source.number&&p.head.sha===source.head.sha&&
   p.base.ref==='main'&&p.base.sha===baseSha));
}
async function historicJobLog(github,owner,repo,job){
 try{
  const {data}=await github.rest.actions.downloadJobLogsForWorkflowRun({owner,repo,job_id:job.id});
  if(typeof data==='string')return data;
  if(data instanceof ArrayBuffer||ArrayBuffer.isView(data))return Buffer.from(data instanceof ArrayBuffer?data:new Uint8Array(data.buffer,data.byteOffset,data.byteLength)).toString('utf8');
 }catch{}
 return '';
}
function loggedEnv(log,key,value){
 const matches=[...log.matchAll(new RegExp('^\\S+Z   '+key+': (.*)\\r?$','gm'))];
 return matches.length===1&&matches[0][1].trim()===String(value);
}
function gateRecordedRun(log,source,run){
 if(!loggedEnv(log,'PR_NUMBER',source.number)||!loggedEnv(log,'EXPECTED_HEAD',source.head.sha))return false;
 const reports=[];
 for(const line of log.split(/\r?\n/)){
  const match=/^\S+Z (\{"head":.*\})$/.exec(line);
  if(match){try{reports.push(JSON.parse(match[1]));}catch{return false;}}
 }
 const last=reports.at(-1);
 return last?.head===source.head.sha&&Array.isArray(last.rows)&&last.rows.length>=3&&
  last.rows.every(row=>row.state==='PASS')&&last.rows.some(row=>row.workflow==='admin-world-checks.yml'&&
   row.run===run.id&&row.attempt===run.run_attempt);
}
async function certifiedHistoricalAdmin({github,owner,repo,source,tree,baseSha,run,jobs}){
 const workflow='admin-world-checks.yml';
 if(!source.merged||source.base.ref!=='main'||source.base.sha!==baseSha||
    source.head.repo?.full_name!==owner+'/'+repo||!historicIdentity(run,source,tree,workflow,owner,repo)||
    !historicalAssociation(run,source,baseSha)||evaluateRun(run,jobs,source.head.sha,workflow).state!=='PASS')return false;
 const operator=jobs.find(j=>j.name==='Final local operator persistence, restart and browser lifecycle');
 if(!['Verify DEV operator runtime and PowerShell regressions before full rehearsal',
  'Verify operator bootstrap, recovery and local persistence across restart',
  'Execute isolated economic rehearsal'].every(name=>operator?.steps?.some(s=>s.name===name&&s.conclusion==='success')))return false;
 const scope=jobs.find(j=>j.name==='scope'&&j.run_id===run.id&&j.conclusion==='success'&&
  j.steps?.some(s=>s.name==='Classify Admin impact on exact HEAD'&&s.conclusion==='success'));
 if(!scope)return false;
 const log=await historicJobLog(github,owner,repo,scope);
 if(!loggedEnv(log,'PR_BASE_SHA',baseSha)||!log.includes('test "$(git rev-parse HEAD)" = "'+source.head.sha+'"'))return false;
 const gateWorkflow='ci-opt-03-full-gate.yml';
 const gates=await github.paginate(github.rest.actions.listWorkflowRuns,{owner,repo,workflow_id:gateWorkflow,
  head_sha:source.head.sha,event:'pull_request',per_page:100});
 for(const gate of gates){
  if(!historicIdentity(gate,source,tree,gateWorkflow,owner,repo)||!historicalAssociation(gate,source,baseSha)||
     gate.status!=='completed'||gate.conclusion!=='success')continue;
  const gateJobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{owner,repo,run_id:gate.id,filter:'latest',per_page:100});
  const job=gateJobs.find(j=>j.name==='CI FULL exact-head evidence'&&j.run_id===gate.id&&j.conclusion==='success'&&
   j.steps?.some(s=>s.name==='Verify exact PR head and complete FULL workflow evidence'&&s.conclusion==='success'));
  if(job&&gateRecordedRun(await historicJobLog(github,owner,repo,job),source,run))return true;
 }
 return false;
}
// One bounded policy transition, independently checking the executed source.
async function certifyEconomicRepair({github,owner,repo,baseSha,headRef,files}){
 if(headRef!==economicRepairBranch||!economicRepairShape(baseSha,files))return false;
 return validateEconomicRepairPatch(files)&&await originalEconomicReceipt({github,owner,repo});
}
async function originalEconomicReceipt({github,owner,repo}){
 const {data:source}=await github.rest.pulls.get({owner,repo,pull_number:814});
 if(!source.merged||source.merge_commit_sha!==economicRepairAnchor||
    source.head.sha!=='52b9cf8b9b7f1467c9a22bc5c1277106273c16df')return false;
 const {data:merge}=await github.rest.git.getCommit({owner,repo,commit_sha:economicRepairAnchor});
 const {data:commit}=await github.rest.git.getCommit({owner,repo,commit_sha:source.head.sha});
 if(merge.tree.sha!==commit.tree.sha||merge.parents[0]?.sha!==source.base.sha||
    merge.tree.sha!=='fceabfb6437d8daf662fca7aa577c239db1b784c')return false;
 const {data:run}=await github.rest.actions.getWorkflowRun({owner,repo,run_id:45777171064});
 if(run.id!==45777171064||run.run_attempt!==1)return false;
 const jobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{owner,repo,run_id:run.id,filter:'latest',per_page:100});
 return certifiedHistoricalAdmin({github,owner,repo,source,tree:commit.tree.sha,baseSha:source.base.sha,run,jobs});
}

function validateEconomicRepairPatch(files){
 // The actual Admin workflow can only gain the fail-closed preflight lines.
 const patch=files.find(f=>f.filename==='.github/workflows/admin-world-checks.yml')?.patch;
 if(typeof patch!=='string')return false;
 const additions=patch.split('\n').filter(l=>l.startsWith('+')&&!l.startsWith('+++')).map(l=>l.slice(1));
 const deletions=patch.split('\n').filter(l=>l.startsWith('-')&&!l.startsWith('---'));
 return !deletions.length&&JSON.stringify(additions)===JSON.stringify(economicRepairGuardLines);
}
function stackedRepairPatch(files){
 const patch=files.find(f=>f.filename==='.github/workflows/admin-world-checks.yml')?.patch;
 if(typeof patch!=='string')return false;
 const added=patch.split('\n').filter(l=>l.startsWith('+')&&!l.startsWith('+++')).map(l=>l.slice(1));
 const removed=patch.split('\n').filter(l=>l.startsWith('-')&&!l.startsWith('---')).map(l=>l.slice(1));
 const old="        if: $"+ "{{ github.event.pull_request.base.ref == 'main' }}";
 const next="        if: $"+ "{{ github.event.pull_request.head.repo.full_name == github.repository && github.event.pull_request.base.repo.full_name == github.repository }}";
 const guard=["          if [ \"$PR_HEAD_REF\" = ci/stacked-economic-evidence ] && [ \"$"+"{{ steps.economic.outputs.mode }}\" != economic-only ]; then",
  "            echo 'BLOCKED: stacked policy transition lacks certified economic evidence.' >&2","            exit 1","          fi"];
 return JSON.stringify(removed)===JSON.stringify([old])&&JSON.stringify(added)===JSON.stringify([next,...guard]);
}
async function certifyStackedRepair({github,owner,repo,baseSha,headRef,files}){
 if(headRef!==stackedRepairBranch||!stackedRepairShape(baseSha,files)||!stackedRepairPatch(files))return false;
 // The economic inputs changed in #818, so use its newly executed
 // full receipt, not the older #814 execution or an inherited rerun.
 const {data:source}=await github.rest.pulls.get({owner,repo,pull_number:818});
 if(!source.merged||source.merge_commit_sha!==stackedRepairAnchor||
    source.head.sha!=='50cb5cac49eaf969d909e22debdecf32b0aff191')return false;
 const {data:anchor}=await github.rest.git.getCommit({owner,repo,commit_sha:stackedRepairAnchor});
 const {data:commit}=await github.rest.git.getCommit({owner,repo,commit_sha:source.head.sha});
 if(anchor.tree.sha!=='b5a75b36106296a4129a9e747ee809cd8adbb20c'||anchor.tree.sha!==commit.tree.sha||
    anchor.parents[0]?.sha!==source.base.sha)return false;
 const {data:run}=await github.rest.actions.getWorkflowRun({owner,repo,run_id:46087723530});
 if(run.id!==46087723530||run.run_attempt!==1)return false;
 const jobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{owner,repo,run_id:run.id,filter:'latest',per_page:100});
 return certifiedHistoricalAdmin({github,owner,repo,source,tree:commit.tree.sha,baseSha:source.base.sha,run,jobs});
}
const economicRepairGuardLines=["          PR_HEAD_REF: $"+"{{ github.event.pull_request.head.ref }}","          if [ \"$PR_HEAD_REF\" = ci/785-historical-economic-source ] && [ \"$"+"{{ steps.economic.outputs.mode }}\" != economic-only ]; then","            echo 'BLOCKED: certified historical economic source unavailable; do not start the rehearsal.' >&2","            exit 1","          fi"];
const inheritedMarker='Verified unchanged economic scope against executed FULL source';
const engineSteps=['Verify exact PR HEAD','Install pinned physics candidate','Focused core and route security tests',
 'Existing routing/preview regressions','Browser viewport fit (Chrome, Advanced settings open and closed)',
 'Five Action LABs clean-stack Chrome interaction','Measured local CPU / memory sample'];

function inheritedAdmin(run,jobs,sha,prNumber,baseSha){
 if(!baseSha||run.event!=='pull_request'||run.head_sha!==sha||run.conclusion!=='success'||run.status!=='completed')return false;
 if(!run.pull_requests?.some(p=>p.number===prNumber&&p.base.sha===baseSha&&p.head.sha===sha))return false;
 const scope=jobs.find(j=>j.name==='scope');
 const contracts=jobs.find(j=>j.name==='Admin foundation contracts (Node 22)');
 return scope?.conclusion==='success'&&contracts?.conclusion==='success'&&
  scope.steps?.some(s=>s.name===inheritedMarker&&s.conclusion==='success')&&
  contracts.steps?.some(s=>s.name==='FULL coverage completed'&&s.conclusion==='skipped');
}
// Some exact HEAD runs exist in the repository listing before GitHub's SHA
// index exposes them. Only discover candidates here; never infer execution.
function liveAssociation(run,{sha,prNumber,baseSha}){
 return run.head_sha===sha&&run.event==='pull_request'&&
  (!baseSha||run.pull_requests?.some(p=>p.number===prNumber&&p.base.sha===baseSha&&p.head.sha===sha));
}
function exactLiveRun(run,{owner,repo,sha,prNumber,baseSha,headRef,workflow}){
 return Number.isSafeInteger(run.id)&&run.id>0&&Number.isSafeInteger(run.run_attempt)&&run.run_attempt>0&&
  run.repository?.full_name===owner+'/'+repo&&run.head_repository?.full_name===owner+'/'+repo&&
  run.head_branch===headRef&&liveAssociation(run,{sha,prNumber,baseSha})&&
  run.pull_requests.some(p=>p.number===prNumber&&p.base.ref==='main'&&p.base.sha===baseSha&&
   p.head.ref===headRef&&p.head.sha===sha)&&(!workflow||run.path==='.github/workflows/'+workflow);
}
function recentLiveRuns({github,owner,repo,sha,prNumber,baseSha,headRef}){
 let cached;
 return async function(workflow){
  if(!/^[a-f0-9]{40}$/.test(baseSha??'')||!Number.isSafeInteger(prNumber)||prNumber<1||!headRef)return null;
  if(typeof github.rest.actions.listWorkflowRunsForRepo!=='function')throw Error('BLOCKED: repository run listing unavailable');
  cached??=(async()=>{
   const runs=[];let exhausted=false;
   // No SHA, branch or event filters: those indexes may lag. Bounded to three
   // recent pages per observation; absence is still MISSING, never PASS.
   for(let page=1;page<=3;page++){
    const {data}=await github.rest.actions.listWorkflowRunsForRepo({owner,repo,per_page:100,page});
    if(!Array.isArray(data?.workflow_runs))throw Error('BLOCKED: malformed repository run listing');
    runs.push(...data.workflow_runs.filter(run=>exactLiveRun(run,{owner,repo,sha,prNumber,baseSha,headRef})));
    if(data.workflow_runs.length<100){exhausted=true;break;}
   }
   return {runs,exhausted};
  })();
  const {runs,exhausted}=await cached;
  return {runs:runs.filter(run=>run.path==='.github/workflows/'+workflow),exhausted};
 };
}
async function discoverLiveRuns({github,owner,repo,sha,prNumber,baseSha,headRef,workflow,recent,event}){
 const indexed=await github.paginate(github.rest.actions.listWorkflowRuns,{owner,repo,workflow_id:workflow,head_sha:sha,...(event?{event}:{}),per_page:100});
 const listing=recent?await recent(workflow):null;
 if(!listing)return {runs:indexed,discovery:'sha-index'};
 const primary=indexed.filter(run=>exactLiveRun(run,{owner,repo,sha,prNumber,baseSha,headRef,workflow}));
 const candidates=[...primary,...listing.runs];
 const rank=(a,b)=>a.id-b.id||a.run_attempt-b.run_attempt;
 const latest=[...candidates].sort(rank).at(-1);
 const discovery=primary.length?'sha-index+recent-repository':'recent-repository';
 if(!latest)return {runs:[],discovery};
 // An indexed green outside a truncated window cannot disprove a hidden newer run.
 if(!listing.exhausted&&!listing.runs.some(run=>rank(run,latest)===0))return {runs:[],discovery:'recent-bound-reached'};
 const byId=new Map();
 for(const run of candidates){
  const prior=byId.get(run.id);
  if(!prior||rank(run,prior)>0)byId.set(run.id,run);
  else if(rank(run,prior)===0&&(run.status!==prior.status||run.conclusion!==prior.conclusion))
   return {runs:[],discovery:'conflicting-run-listings'};
 }
 // Re-fetch discovered candidates when evaluated, so stale attempt metadata
 // cannot certify a newer pending or failed attempt with older job evidence.
 return {runs:[...byId.values()],discovery,confirm:async run=>{
  const {data:direct}=await github.rest.actions.getWorkflowRun({owner,repo,run_id:run.id});
  if(!exactLiveRun(direct,{owner,repo,sha,prNumber,baseSha,headRef,workflow})||
     rank(direct,run)!==0||direct.status!==run.status||direct.conclusion!==run.conclusion)return null;
  return direct;
 }};
}
async function engineEvidence({github,owner,repo,sha,prNumber,baseSha,headRef,recent=recentLiveRuns({github,owner,repo,sha,prNumber,baseSha,headRef})}){
 const workflow='match-engine-01.yml';
 const {runs,discovery,confirm}=await discoverLiveRuns({github,owner,repo,sha,prNumber,baseSha,headRef,workflow,recent,event:'pull_request'});
 let run=runs.filter(r=>r.head_sha===sha&&r.event==='pull_request'&&
  r.pull_requests?.some(p=>p.number===prNumber&&p.base.sha===baseSha&&p.head.sha===sha)).sort((a,b)=>b.id-a.id)[0];
 if(run&&confirm){const direct=await confirm(run);if(!direct)return {workflow,run:run.id,state:'MISSING',discovery:'direct-run-mismatch'};run=direct;}
 if(!run||run.status!=='completed')return {workflow,state:run?'PENDING':'MISSING',...(run?{run:run.id}:{}),discovery};
 if(run.conclusion!=='success')return {workflow,run:run.id,state:'FAIL',discovery};
 const jobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{owner,repo,run_id:run.id,filter:'latest',per_page:100});
 const job=jobs.find(j=>j.name==='match-engine');
 const step=name=>job?.steps?.find(s=>s.name===name)?.conclusion;
 // Historical scoped-only runs cannot certify the unified full suite.
 const legacyScopedStep='Locomotion core tests (integrated goal deferred #900)';
 const executed=job?.conclusion==='success'&&engineSteps.every(name=>step(name)==='success')&&
  (step(legacyScopedStep)===undefined||step(legacyScopedStep)==='skipped');
 return {workflow,run:run.id,attempt:run.run_attempt,state:executed?'PASS':'MISSING',discovery,...(!executed?{completedEvidenceMissing:true}:{})};
}
function selectedPublicEvidence(workflow,run,jobs,sha,prNumber,baseSha){
 if(!baseSha||run.head_sha!==sha||run.event!=='pull_request'||run.status!=='completed'||run.conclusion!=='success'||
    !run.pull_requests?.some(p=>p.number===prNumber&&p.head.sha===sha&&p.base.sha===baseSha))return false;
 const job=name=>jobs.find(j=>j.name===name&&j.conclusion==='success');
 const step=(j,name)=>j?.steps?.find(s=>s.name===name)?.conclusion;
 const site=workflow==='landing-checks.yml';
 if(!site&&workflow!=='int24-browser-qa.yml')return false;
 if(step(job(site?'head-exact':'scope'),'Certified impacted suites')!=='success')return false;
 if(site)return step(job('landing'),'Site essential contracts (FAST and TARGETED)')==='success'&&step(job('landing'),'FULL coverage completed')==='skipped';
 const aggregate=job('chromium');
 if(step(aggregate,'Verify browser lane results')!=='success'||step(aggregate,'FULL coverage completed')!=='skipped')return false;
 const lanes=jobs.filter(j=>j.name.startsWith('Browser lane ('));
 if(step(aggregate,'Run loopback preview and browser checks')==='skipped')return lanes.every(j=>j.conclusion==='skipped');
 return lanes.length===1&&step(job('Browser lane (core)'),'Run loopback preview and browser checks')==='success'&&
  step(aggregate,'Run loopback preview and browser checks')==='success';
}
// Repair only incomplete Browser lane step metadata, never failed/skipped
// evidence. Re-read the same job, with exact run/attempt/HEAD identity and
// all previously observed terminal step conclusions intact. Do not infer a
// PASS from logs, a green aggregate, or a different attempt.
async function refreshIncompleteBrowserCore({github,owner,repo,run,jobs}){
 const name='Browser lane (core)',execution='Run loopback preview and browser checks';
 const matching=jobs.filter(j=>j.name===name||j.name.endsWith(' / '+name));
 if(matching.length!==1||typeof github.rest.actions.getJobForWorkflowRun!=='function')return jobs;
 const j=matching[0],step=j.steps?.find(s=>s.name===execution);
 if(!Number.isSafeInteger(j.id)||j.id<1||j.run_id!==run.id||j.run_attempt!==run.run_attempt||j.head_sha!==run.head_sha||
  j.status!=='completed'||j.conclusion!=='success'||!Array.isArray(j.steps)||step?.conclusion!=null)return jobs;
 const {data:fresh}=await github.rest.actions.getJobForWorkflowRun({owner,repo,job_id:j.id});
 if(!fresh||fresh.id!==j.id||fresh.name!==j.name||fresh.run_id!==run.id||fresh.run_attempt!==run.run_attempt||
  fresh.head_sha!==run.head_sha||fresh.status!=='completed'||fresh.conclusion!=='success'||!Array.isArray(fresh.steps))return jobs;
 const byNumber=new Map(fresh.steps.map(s=>[s.number,s]));
 if(byNumber.size!==fresh.steps.length||fresh.steps.some(s=>!Number.isSafeInteger(s.number)||s.number<1)||
  new Set(j.steps.map(s=>s.number)).size!==j.steps.length)return jobs;
 for(const old of j.steps){
  const next=byNumber.get(old.number);
  if(!next||next.name!==old.name||(old.conclusion!=null&&next.conclusion!==old.conclusion))return jobs;
 }
 const executionSteps=fresh.steps.filter(s=>s.name===execution);
 if(executionSteps.length!==1||executionSteps[0].status!=='completed'||executionSteps[0].conclusion!=='success')return jobs;
 return jobs.map(x=>x===j?fresh:x);
}
async function observe({github,owner,repo,sha,prNumber,baseSha,headRef,files=[],ongoingExcluded=false,backendExcluded=false,finalSite='full',finalBrowser='full'}){
 const rows=[];
 const recent=recentLiveRuns({github,owner,repo,sha,prNumber,baseSha,headRef});
 for(const workflow_id of Object.keys(requirements)){
  const {runs,discovery,confirm}=await discoverLiveRuns({github,owner,repo,sha,prNumber,baseSha,headRef,workflow:workflow_id,recent});
  let row={workflow:workflow_id,state:'MISSING',discovery};
  for(let run of runs.filter(r=>r.head_sha===sha&&r.event==='pull_request').sort((a,b)=>b.id-a.id)){
   if(confirm){const direct=await confirm(run);if(!direct){row={workflow:workflow_id,run:run.id,state:'MISSING',discovery:'direct-run-mismatch'};break;}run=direct;}
   const jobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{owner,repo,run_id:run.id,filter:'latest',per_page:100});
   const options={prNumber,baseSha,requireOngoing:workflow_id==='admin-world-checks.yml',requirePlan:true,ongoingExcluded,backendExcluded,finalSite,finalBrowser};
   let value=evaluateRun(run,jobs,sha,workflow_id,options);
   if(value.state==='MISSING'&&workflow_id==='int24-browser-qa.yml'&&run.status==='completed'&&run.conclusion==='success'){
    const refreshed=await refreshIncompleteBrowserCore({github,owner,repo,run,jobs});
    if(refreshed!==jobs)value=evaluateRun(run,refreshed,sha,workflow_id,options);
   }
   if(['NARROW','IGNORED','STALE','REUSED'].includes(value.state))continue;
   row={workflow:workflow_id,run:run.id,attempt:run.run_attempt,discovery,...value,...(value.state==='MISSING'&&run.status==='completed'&&run.conclusion==='success'?{completedEvidenceMissing:true}:{})};break;
  }
  rows.push(row);
 }
 if(files.some(f=>f.filename.startsWith('match-engine/')||f.filename==='.github/workflows/match-engine-01.yml'))
  rows.push(await engineEvidence({github,owner,repo,sha,prNumber,baseSha,headRef,recent}));
 return rows;
}
// Only transient read failures are retried. Authentication, authorization,
// invalid requests and evidence/identity violations must still fail immediately.
function transientEvidenceRead(error){
 const status=error?.status??error?.response?.status;
 if(status!==undefined)return [500,502,503,504].includes(status);
 return ['ECONNRESET','ETIMEDOUT','EAI_AGAIN','ECONNREFUSED','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET'].includes(error?.code??error?.cause?.code)||
  error?.message==='Server Error';
}
async function verify({github,core,context,prNumber,expected,decision=null,maxWaitMs=45*60*1000,discoveryWaitMs=10*60*1000,completedEvidenceWaitMs=3*60*1000,intervalMs=30000,now=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms))}){
 const {owner,repo}=context.repo;
 if(!Number.isSafeInteger(prNumber)||prNumber<1||!/^[0-9a-f]{40}$/.test(expected))throw Error('Invalid PR number or expected SHA');
 const start=now();let last='',fileBase,undiscoveredSince,unavailable=0;let files=[];const incompleteSince=new Map();
 async function current(){
  const {data:pr}=await github.rest.pulls.get({owner,repo,pull_number:prNumber});
  if(pr.state!=='open'||pr.head.repo?.full_name!==owner+'/'+repo||pr.head.sha!==expected||pr.base.ref!=='main')throw Error('BLOCKED: closed/foreign PR, stale HEAD or unexpected base');
  return pr;
 }
 while(true){
  try{
  const live=await current();
  if(decision&&(!['run','skip'].includes(decision.ongoing)||(decision.backend!==undefined&&!['run','skip'].includes(decision.backend))||(decision.backend==='skip'&&decision.ongoing!=='skip')||(decision.finalSite!==undefined&&!['full','guide'].includes(decision.finalSite))||(decision.finalBrowser!==undefined&&!['full','guide'].includes(decision.finalBrowser))||(decision.engineScope!==undefined&&decision.engineScope!=='full')||decision.head!==expected||decision.base!==live.base.sha))
   throw Error('BLOCKED: trusted plan identity changed');
  if(live.base.sha!==fileBase){
   files=await github.paginate(github.rest.pulls.listFiles,{owner,repo,pull_number:prNumber,per_page:100});
   if(files.length!==live.changed_files)throw Error('BLOCKED: incomplete candidate diff');
   fileBase=live.base.sha;
  }
  const finalAllowed=(pr,field)=>decision?.[field]==='guide'&&pr.draft===false&&!String(pr.body??'').includes('<!-- admin-world-final-verification -->');
  const rows=await observe({github,owner,repo,sha:expected,prNumber,baseSha:live.base.sha,headRef:live.head.ref,files,ongoingExcluded:decision?.ongoing==='skip',backendExcluded:decision?.backend==='skip',finalSite:finalAllowed(live,'finalSite')?'guide':'full',finalBrowser:finalAllowed(live,'finalBrowser')?'guide':'full'});
  const summary=JSON.stringify({head:expected,rows});
  if(summary!==last){core.info(summary);last=summary;await core.summary.addHeading('Exact-head workflow evidence').addCodeBlock(summary,'json').write();}
  if(rows.every(r=>r.state==='PASS')){const fresh=await current();if(fresh.base.sha!==live.base.sha)throw Error('BLOCKED: PR base changed during verification');for(const field of ['finalSite','finalBrowser'])if(rows.some(r=>r[field]==='guide')&&!finalAllowed(fresh,field))throw Error('BLOCKED: final public authorization changed: '+field);if(rows.some(r=>r.ongoingExcluded||r.finalSite==='guide'||r.finalBrowser==='guide')&&fresh.mergeable!==true)throw Error('BLOCKED: main compatibility unconfirmed');return rows;}
  if(rows.some(r=>['FAIL','CANCELLED'].includes(r.state)))throw Error('CI evidence FAIL/CANCELLED (not an inferred product regression): '+summary);
  // A completed successful run with missing mandatory execution metadata is
  // not a pending workload. Give the same attempt a short bounded grace
  // period; never exhaust the API quota waiting for a terminal record.
  const incomplete=new Set(rows.filter(r=>r.state==='MISSING'&&r.completedEvidenceMissing).map(r=>JSON.stringify([r.workflow,r.run,r.attempt])));
  for(const key of incompleteSince.keys())if(!incomplete.has(key))incompleteSince.delete(key);
  for(const key of incomplete){
   if(!incompleteSince.has(key))incompleteSince.set(key,now());
   if(now()-incompleteSince.get(key)>=completedEvidenceWaitMs)
    throw Error('BLOCKED: completed workflow missing mandatory execution metadata; inspect exact run/attempt. '+summary);
  }
  if(rows.every(r=>r.state==='MISSING'&&!r.run)){
   undiscoveredSince??=now();
   if(now()-undiscoveredSince>=discoveryWaitMs)throw Error('BLOCKED: no exact workflow runs discovered after bounded observation; inspect GitHub run discovery and retry only this gate. '+summary);
  }else undiscoveredSince=undefined;
  if(now()-start>=maxWaitMs)throw Error('BLOCKED: missing or PENDING CI evidence after observation deadline; rerun only this gate when FULL evidence is available. '+summary);
  unavailable=0;
  }catch(error){
   if(!transientEvidenceRead(error))throw error;
   // Discard the incomplete observation; never reuse partial green rows.
   fileBase=undefined;files=[];undiscoveredSince=undefined;
   unavailable++;
   core.info(JSON.stringify({head:expected,state:'UNAVAILABLE',reason:'transient GitHub evidence read',consecutive:unavailable}));
   if(unavailable>=4||now()-start>=maxWaitMs)
    throw Error('BLOCKED: GitHub evidence API unavailable after bounded observation retries');
  }
  // Missing, PENDING and transient unavailability never provide PASS.
  await wait(intervalMs);
 }
}
async function findReusable({github,owner,repo,sha,workflow,currentRun,prNumber,baseSha,decision=null}){
 // Scoped reuse requires the current independently derived, exact-identity plan.
 // Without that authorization, only ordinary FULL execution can be reused.
 const trusted=workflow==='admin-world-checks.yml'&&Number.isSafeInteger(prNumber)&&prNumber>0&&
  /^[0-9a-f]{40}$/.test(baseSha??'')&&decision?.base===baseSha&&decision.head===sha&&
  ['run','skip'].includes(decision.ongoing)&&['run','skip'].includes(decision.backend)&&
  (decision.backend!=='skip'||decision.ongoing==='skip');
 const ongoingExcluded=trusted&&decision.ongoing==='skip',backendExcluded=trusted&&decision.backend==='skip';
 const runs=await github.paginate(github.rest.actions.listWorkflowRuns,{owner,repo,workflow_id:workflow,head_sha:sha,per_page:100});
 for(const run of runs.filter(r=>r.id<Number(currentRun)&&r.head_sha===sha&&r.event==='pull_request').sort((a,b)=>b.id-a.id)){
  const jobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{owner,repo,run_id:run.id,filter:'latest',per_page:100});
  const state=evaluateRun(run,jobs,sha,workflow,{prNumber,baseSha,requireOngoing:workflow==='admin-world-checks.yml',requirePlan:true,ongoingExcluded,backendExcluded}).state;
  if(state==='PASS')return run.id;
  if(!['NARROW','IGNORED','STALE','REUSED'].includes(state))return null;
 }
 return null;
}
async function mergedPublicSource({github,owner,repo,workflow,sha,before}){
 const {data:merge}=await github.rest.git.getCommit({owner,repo,commit_sha:sha});
 if(merge.parents[0]?.sha!==before)return null;
 const prs=await github.paginate(github.rest.repos.listPullRequestsAssociatedWithCommit,{owner,repo,commit_sha:sha,per_page:100});
 const pr=prs.find(p=>p.merged_at&&p.merge_commit_sha===sha&&p.base.ref==='main'&&p.head.repo?.full_name===owner+'/'+repo);
 if(!pr)return null;
 const {data:source}=await github.rest.git.getCommit({owner,repo,commit_sha:pr.head.sha});
 if(source.tree.sha!==merge.tree.sha)return null;
 const runs=await github.paginate(github.rest.actions.listWorkflowRuns,{owner,repo,workflow_id:workflow,event:'pull_request',head_sha:pr.head.sha,per_page:100});
 for(const run of runs.sort((a,b)=>b.id-a.id)){
  const jobs=await github.paginate(github.rest.actions.listJobsForWorkflowRun,{owner,repo,run_id:run.id,filter:'latest',per_page:100});
  const value=evaluateRun(run,jobs,pr.head.sha,workflow,{prNumber:pr.number,baseSha:before,requirePlan:true});
  if(value.state==='PASS')return run.id;
  if(['FAIL','CANCELLED','PENDING'].includes(value.state))return null;
 }
 return null;
}
module.exports={certifiedHistoricalAdmin,certifyEconomicRepair,certifyStackedRepair,stackedRepairShape,stackedRepairPatch,stackedRepairAnchor,stackedRepairBranch,economicRepairAnchor,economicRepairBranch,economicRepairShape,mergedPublicSource,selectedPublicEvidence,inheritedAdmin,engineEvidence,requirements,evaluateRun,observe,verify,findReusable};
