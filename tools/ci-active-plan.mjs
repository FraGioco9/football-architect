// Initial active policy. Run only from an independently checked out trusted
// base revision, with cwd at the exact PR candidate. No candidate code import.
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {planExact,domains} from './ci-impact-planner.mjs';
import {classifyImpact} from './ci-opt-01-impact.mjs';

const reviewed=new Set(['player-detail','crest-projection','shared-style','player-directory','club-pages','competition-pages','calendar','guide']);
const sha=s=>typeof s==='string'&&/^[0-9a-f]{40}$/.test(s);
const full=(base,head,reason)=>({base,head,ongoing:'run',backend:'run',reason});
export function decideOngoing(plan,{base,head}){
 if(!sha(base)||!sha(head)||plan?.base!==base||plan?.head!==head||plan.version!==1)
  return full(base,head,'invalid-plan-identity');
 if(plan.mode!=='scoped'||plan.areas?.length!==1||!reviewed.has(plan.areas[0]))
  return full(base,head,'not-in-initial-activation-boundary');
 if(!Array.isArray(plan.selected)||!Array.isArray(plan.excluded)||!Array.isArray(plan.changes)||!plan.changes.length)
  return full(base,head,'incomplete-plan');
 const combined=[...plan.selected,...plan.excluded];
 if(combined.length!==domains.length||new Set(combined.map(x=>x?.domain)).size!==domains.length||
  !combined.every(x=>x&&domains.includes(x.domain)&&typeof x.reason==='string'&&x.reason.length))
  return full(base,head,'invalid-domain-partition');
 if(!['integrity','site','browser','admin-browser'].every(d=>plan.selected.some(x=>x.domain===d))||
  !['backend-contract','backend-runtime','backend-operator','migration','ongoing-world'].every(d=>plan.excluded.some(x=>x.domain===d)))
  return full(base,head,'ongoing-world-dependency-not-excluded');
 return {base,head,ongoing:'skip',backend:'skip',reason:'trusted-reviewed-boundary:'+plan.areas[0]};
}
// Shared plan authorizes advisory Draft routing; the old inventory can only veto.
export function decidePublic(plan,{base,head}){
 const fallback={mode:'full',area:null,tests:[]};
 if(!sha(base)||!sha(head)||plan?.base!==base||plan?.head!==head||plan.version!==1||
    plan.mode!=='scoped'||plan.areas?.length!==1||!Array.isArray(plan.changes)||!plan.changes.length||
    !Array.isArray(plan.selected)||!Array.isArray(plan.excluded))return fallback;
 const all=[...plan.selected,...plan.excluded];
 if(all.length!==domains.length||new Set(all.map(x=>x?.domain)).size!==domains.length||
    !all.every(x=>x&&domains.includes(x.domain)&&typeof x.reason==='string'&&x.reason.length))return fallback;
 const area=plan.areas[0],paths=plan.changes.map(x=>x?.path);
 if(paths.some(p=>typeof p!=='string'))return fallback;
 const legacy=classifyImpact(paths);
 if(area==='documentation'&&legacy.mode==='fast'&&plan.excluded.some(x=>x.domain==='browser')&&
    plan.selected.some(x=>x.domain==='site'))return legacy;
 const mapping={'club-pages':'clubs','competition-pages':'competitions',calendar:'calendar',guide:'guide'};
 if(!Object.hasOwn(mapping,area)||decideOngoing(plan,{base,head}).backend!=='skip'||
    legacy.mode!=='targeted'||legacy.area!==mapping[area])return fallback;
 return legacy;
}
// First final Site activation: only the independently reviewed Guide area.
export function decideFinalSite(plan,ids){
 const advisory=decidePublic(plan,ids);
 return advisory.mode==='targeted'&&advisory.area==='guide'&&
  advisory.tests.includes('tests/guide.test.mjs')?advisory:{mode:'full',area:null,tests:[]};
}
// Final browser narrowing is even stricter: generated Guide HTML or its
// contract only, with the existing dual-engine Guide/shared-shell journeys.
export function decideFinalBrowser(plan,ids){
 const site=decideFinalSite(plan,ids);
 return site.mode==='targeted'&&plan.changes.every(c=>['guide/index.html','tests/guide.test.mjs'].includes(c.path))?site:{mode:'full',area:null,tests:[]};
}
export function trustedDecision({base,head,policyRoot=fileURLToPath(new URL('../',import.meta.url)),publicOnly=false}){
 try{
  if(!sha(base)||!sha(head))return full(base,head,'invalid-sha');
  const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  if(git(policyRoot,'rev-parse','HEAD')!==base||git(process.cwd(),'rev-parse','HEAD')!==head||
    git(policyRoot,'status','--porcelain','--untracked-files=all')!=='')
   return full(base,head,'untrusted-or-dirty-policy-checkout');
  const plan=planExact({base,head});
  const finalSite=decideFinalSite(plan,{base,head}),finalBrowser=decideFinalBrowser(plan,{base,head});
  return publicOnly?{base,head,public:decidePublic(plan,{base,head}),finalSite,finalBrowser}:{...decideOngoing(plan,{base,head}),finalSite:finalSite.mode==='targeted'?'guide':'full',finalBrowser:finalBrowser.mode==='targeted'?'guide':'full'};
 }catch{return full(base,head,'trusted-policy-unavailable');}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 console.log(JSON.stringify(trustedDecision({base:process.env.PR_BASE_SHA,head:process.env.PR_HEAD_SHA,publicOnly:process.argv.includes('--public')})));
}
