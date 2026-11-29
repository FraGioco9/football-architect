// CI-ARCH-01: public Site inventory exploration, never an execution permit.
import {execFileSync,spawnSync} from 'node:child_process';
import {posix} from 'node:path';
import {pathToFileURL} from 'node:url';
import {planExact} from './ci-impact-planner.mjs';
import {essential} from './ci-selected.mjs';

const supported=new Set(['player-detail','player-directory','crest-projection']);
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const siteTest=/^tests\/[^/]+\.test\.mjs$/;
const shared=/^tests\/(?:a0[3-6]-|arch-|app-|admin-public-|admin-players-|clean-ui-|ci-|dev-|fe-|flags-|g10-|generator-|history-|hosted-|nav-|page-|perf-|profile-|provider-|public-|published-|routes-|seasonless-|shared-|sh-|sh03-|static-|subpage-|theme|verified-|v2-|world-catalog|world-history-page)/;
const publicFamilies=/^tests\/(?:player|club-|competition-|match-|awards-|fixtures-|international-|postseason-|standings-|transfers-|division-assets|branding)/;
const anchors={
 'player-detail':['tests/player-detail.test.mjs','tests/player-history-view.test.mjs','tests/player-matches-view.test.mjs','tests/player-stats-view.test.mjs','tests/player-tables-parity-532.test.mjs'],
 'player-directory':['tests/players-directory.test.mjs','tests/players-mobile-574.test.mjs','tests/players-responsive-layout-532.test.mjs'],
 'crest-projection':['tests/club-crests.test.mjs','tests/club-colors-integration.test.mjs','tests/club-competition-catalogue.test.mjs','tests/dev-preview-crest-host-reuse.test.mjs','tests/fixtures-crest-skeleton-alignment.test.mjs','tests/match-detail.test.mjs','tests/player-detail.test.mjs','tests/competition-manifest-v2.test.mjs']
};
const sorted=xs=>[...new Set(xs)].sort();
const reason=(test,why)=>({test,reason:why});
export function candidateInventory(plan,{inventory=[],essentialTests=essential,literalConsumers=[],inventoryVerified=false}={}){
 const all=sorted(inventory);
 const area=plan?.areas?.length===1?plan.areas[0]:null;
 const full=why=>({authority:'shadow-only',area,status:'full',reason:why,required:all,candidate:all.map(t=>reason(t,why)),pendingReview:[]});
 if(!inventoryVerified||!all.length||all.length!==inventory.length||all.some(t=>!siteTest.test(t)))return full('unverified-site-inventory');
 if(plan?.mode!=='scoped'||!supported.has(area)||!Array.isArray(plan.changes)||!plan.changes.length||
   !plan.selected?.some(d=>d.domain==='site')||!plan.selected?.some(d=>d.domain==='browser'))return full('no-reviewed-public-candidate');
 const changed=plan.changes.map(c=>c.path).filter(p=>siteTest.test(p));
 const mandatory=sorted([...essentialTests,...anchors[area],...changed,...literalConsumers]);
 if(mandatory.some(t=>!all.includes(t)))return full('missing-required-test-owner');
 const candidate=[],pendingReview=[];
 for(const t of all){
  const why=[];
  if(essentialTests.includes(t))why.push('essential');
  if(anchors[area].includes(t))why.push('reviewed-anchor');
  if(changed.includes(t))why.push('changed-test');
  if(literalConsumers.includes(t))why.push('literal-consumer-base-or-head');
  if(shared.test(t))why.push('shared-public-integration-family');
  if(publicFamilies.test(t))why.push('public-player-club-competition-match-family');
  if(why.length)candidate.push(reason(t,why.join(', ')));
  else pendingReview.push(reason(t,'not-yet-proven-independent; retained in actual execution'));
 }
 return {authority:'shadow-only',area,status:'candidate',reason:'family-and-literal-screen-not-transitive-proof',required:all,candidate,pendingReview};
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});
function inventoryAt(ref){
 const manifest=JSON.parse(git('show',ref+':tools/ci-test-ownership.json'));
 const owned=Object.entries(manifest.tests).filter(([,owner])=>owner==='site-node').map(([name])=>name).sort();
 const actual=git('ls-tree','-r','--name-only','-z',ref,'--','tests').split('\0').filter(p=>siteTest.test(p)).sort();
 if(JSON.stringify(owned)!==JSON.stringify(actual))throw Error('Site test ownership differs from Git tree');
 return owned;
}
export function exactCandidateInventory(plan){
 try{
  const {base,head}=plan;
  if(!sha(base)||!sha(head))throw Error('invalid exact identity');
  const before=inventoryAt(base),after=inventoryAt(head);
  if(JSON.stringify(before)!==JSON.stringify(after))return candidateInventory(plan,{inventory:after});
  if(plan.mode!=='scoped'||!supported.has(plan.areas?.[0]))return candidateInventory(plan,{inventory:after,inventoryVerified:true});
  const needles=new Set();
  for(const {path} of plan.changes){
   if(path.startsWith('tests/'))continue;
   needles.add(path);
   // The basename catches relative imports; generic index.html intentionally
   // remains broad, because generated and dynamic consumers need review.
   needles.add(posix.basename(path));
  }
  const hits=new Set();
  for(const ref of [base,head]){
   if(!needles.size)continue;
   const result=spawnSync('git',['grep','-I','-l','-z','-F',...Array.from(needles,n=>['-e',n]).flat(),ref,'--','tests'],{encoding:'utf8',maxBuffer:32*1024*1024});
   if(result.error||![0,1].includes(result.status))throw Error('literal consumer scan failed');
   for(const entry of (result.stdout??'').split('\0').filter(Boolean)){
    if(!entry.startsWith(ref+':'))throw Error('unverified Git grep identity');
    const path=entry.slice(ref.length+1);
    if(siteTest.test(path))hits.add(path);
   }
  }
  return candidateInventory(plan,{inventory:after,inventoryVerified:true,literalConsumers:[...hits]});
 }catch(error){return {authority:'shadow-only',status:'unavailable',reason:String(error.message),required:'FULL',candidate:[],pendingReview:[]};}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2),get=name=>{const i=args.indexOf(name);return i<0?undefined:args[i+1]};
 const plan=planExact({base:get('--base')??process.env.PR_BASE_SHA,head:get('--head')??process.env.PR_HEAD_SHA,requireCheckout:!args.includes('--historical-shadow')});
 console.log(JSON.stringify({base:plan.base,head:plan.head,...exactCandidateInventory(plan)},null,2));
}
