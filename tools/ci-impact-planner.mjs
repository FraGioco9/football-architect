// CI-ARCH-01: deterministic shadow planner. This is not yet merge authority.
// Explicit consumer edges cover non-import relationships (generated HTML,
// shared preview, browser harness). Unknown sources and unverified boundaries
// are deliberately broader than the optimum; no historical CI receipts.
import {execFileSync,spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {posix} from 'node:path';

const require=createRequire(import.meta.url);
export const domains=Object.freeze(['integrity','site','browser','visual','branding',
 'admin-browser','backend-contract','backend-runtime','backend-operator','migration','ongoing-world','engine']);
const graph=Object.freeze({
 'documentation':['site'],
 'player-detail':['site','browser','admin-browser','visual'],
 'player-directory':['site','browser','admin-browser','visual'],
 'club-pages':['site','browser','admin-browser','visual'],
 'competition-pages':['site','browser','admin-browser','visual'],
 'calendar':['site','browser','admin-browser','visual'],
 'guide':['site','browser','admin-browser','visual'],
 'shared-style':['site','browser','admin-browser','visual'],
 'crest-projection':['branding','site','browser','visual','admin-browser'],
 'portrait-asset':['branding','site','browser','visual','admin-browser'],
 'backend-read':['site','browser','admin-browser','backend-contract','backend-runtime','backend-operator','migration','ongoing-world'],
 'backend-write':['site','browser','admin-browser','backend-contract','backend-runtime','backend-operator','migration','ongoing-world'],
 'economy':['backend-write'],
 'database':['backend-write'],
 'engine-lab':['engine','site','browser','visual','admin-browser','backend-contract','backend-runtime','backend-operator','migration','ongoing-world'],
 'site':['integrity'],'browser':['site'],'visual':['browser'],'branding':['site'],
 'admin-browser':['browser'],'backend-contract':['integrity'],
 'backend-runtime':['backend-contract'],'backend-operator':['backend-runtime'],
 'migration':['backend-contract'],'ongoing-world':['backend-runtime','migration'],'engine':['integrity'],
 'integrity':[]
});
const reviewed={
 'player-detail':['assets/player-detail.js','assets/player-detail.css','assets/player-history.mjs','assets/player-matches.mjs','assets/player-stats.mjs',
  'players/_shared/index.html','tools/render-player-detail.mjs','tests/player-detail.test.mjs','tests/player-history-view.test.mjs','tests/player-matches-view.test.mjs','tests/player-stats-view.test.mjs'],
 'player-directory':['assets/players-directory.js','assets/players-mobile.js','assets/players-nationality-tooltip.js','players/index.html','tests/players-directory.test.mjs'],
 'club-pages':['assets/club-page.css','assets/clubs-directory.css','clubs/index.html','tests/club-pages.test.mjs','tests/club-roster.test.mjs'],
 'competition-pages':['assets/competition-awards.css','assets/competition-rewards.css','competitions/index.html','tests/competition-stats-view.test.mjs'],
 'calendar':['calendar/index.html','tests/calendar-season-link.test.mjs'],
 'guide':['guide/index.html','assets/guide.css','tests/guide.test.mjs'],
 'shared-style':['assets/app.css','assets/sidebar-evolution.css','assets/account.css','assets/admin-settings.css','assets/admin-inspection.css','assets/admin-licenses.css']
};
const reviewedDocs=new Set(['README.md','match-engine/research/data-access-request.md','match-engine/research/trajectory-holdout-protocol.md']);
const ownership=new Map(Object.entries(reviewed).flatMap(([area,paths])=>paths.map(path=>[path,area])));
const crest=/^assets\/clubs\/(?:IT|ENG|ES|DE|FR|PT|NL|BR)\/(?:[1-9]|[1-3]\d|40)\/crest\.svg$/;
const crestProjections=new Set(['clubs/_shared/identity.json','clubs/_shared/manifest.json','competitions/_shared/compact.json','competitions/_shared/manifest.json','assets/match-public-context.mjs','matches/_shared/index.html']);
const portrait=/^assets\/players\/portraits\/[1-9]\d*\.webp$/;
const policy=/^(?:\.github\/|tools\/ci-|tests\/ci-|docs\/ci\/|(?:backend\/)?(?:package(?:-lock)?\.json|\.npmrc|\.nvmrc|\.node-version|tsconfig\.json|wrangler[^/]*\.toml)|\.gitattributes$)/;
const validPath=p=>typeof p==='string'&&p.length>0&&!p.startsWith('/')&&!p.includes('\\')&&!p.includes('\0')&&!p.split('/').some(v=>!v||v==='.'||v==='..')&&!/[\r\n\t]/.test(p);
const identity=s=>typeof s==='string'&&/^[0-9a-f]{40}$/.test(s);

function close(nodes){
 const paths=new Map();
 function visit(node,chain){
  if(paths.has(node))return;
  if(!Object.hasOwn(graph,node))throw Error('Unclassified dependency: '+node);
  paths.set(node,[...chain,node]);
  for(const dep of graph[node])visit(dep,[...chain,node]);
 }
 visit('integrity',[]);
 for(const n of nodes)visit(n,[]);
 return paths;
}
function full(reason,entries,base,head){
 return {version:1,base,head,mode:'full',changes:entries,areas:[],
  selected:domains.map(domain=>({domain,reason})),excluded:[]};
}
export function planImpact(entries,{base=null,head=null,crestVerified=false,backendBoundaryVerified=false}={}){
 if(!Array.isArray(entries)||!entries.length)return full('empty-or-unavailable-diff',[],base,head);
 if(entries.some(e=>!e||!validPath(e.path)||!['A','M'].includes(e.status)||!['100644','100755'].includes(e.newMode)||
   (e.status==='A'?e.oldMode!=='000000':e.oldMode!==e.newMode))||
   new Set(entries.map(e=>e.path)).size!==entries.length)
  return full('unsupported-diff-operation',entries,base,head);
 if(entries.some(e=>policy.test(e.path)))return full('verification-or-build-policy-changed',entries,base,head);
 const paths=entries.map(e=>e.path);
 const crestCandidate=paths.some(p=>crest.test(p))&&paths.every(p=>crest.test(p)||crestProjections.has(p));
 if(crestCandidate&&!crestVerified)return full('crest-projection-not-proven-equivalent',entries,base,head);
 const roots=new Set();
 const needsBoundary=[];
 for(const p of paths){
  let area;
  if(crestCandidate)area='crest-projection';
  else if(reviewedDocs.has(p))area='documentation';
  else if(ownership.has(p)){area=ownership.get(p);needsBoundary.push(p);}
  else if(portrait.test(p)){area='portrait-asset';needsBoundary.push(p);}
  else if(/^backend\/migrations\//.test(p))area='database';
  else if(/^backend\/src\/(?:economic-|payroll-|reward-)/.test(p))area='economy';
  else if(/^backend\/src\/public-[^/]+\.(?:ts|mjs)$/.test(p))area='backend-read';
  else if(/^backend\/(?:src|tests|tools)\//.test(p))area='backend-write';
  else if(/^match-engine\//.test(p))area='engine-lab';
  else return full('unknown-or-shared-path:'+p,entries,base,head);
  roots.add(area);
 }
 // Multi-area changes conservatively exercise all domain suites until the
 // combined dependency boundary has been demonstrated.
 if(roots.size!==1)return full('mixed-impact-areas',entries,base,head);
 if(needsBoundary.length&&!backendBoundaryVerified)return full('backend-consumer-boundary-unverified',entries,base,head);
 const affected=close(roots);
 // Engine changes remain broad; backend reads still run the economic
 // lifecycle because write-free transitive isolation has not been proven.
 const selected=domains.filter(d=>affected.has(d)).map(domain=>({domain,reason:affected.get(domain).join(' -> ')}));
 const excluded=domains.filter(d=>!affected.has(d)).map(domain=>({domain,reason:'outside-reviewed-consumer-closure:'+Array.from(roots).join(',')}));
 return {version:1,base,head,mode:excluded.length?'scoped':'full',changes:entries,areas:[...roots],selected,excluded};
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});
export function parseRawDiff(raw){
 if(typeof raw!=='string'||(raw&&!raw.endsWith('\0')))throw Error('incomplete raw diff');
 if(!raw)return [];
 const parts=raw.slice(0,-1).split('\0'),entries=[];
 if(parts.length%2)throw Error('malformed raw diff');
 for(let i=0;i<parts.length;i+=2){
  const m=/^:([0-7]{6}) ([0-7]{6}) [a-f0-9]{40} [a-f0-9]{40} ([A-Z])$/.exec(parts[i]);
  if(!m||!validPath(parts[i+1]))throw Error('unsupported raw diff entry');
  entries.push({path:parts[i+1],status:m[3],oldMode:m[1],newMode:m[2]});
 }
 return entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
function backendBoundary(paths,base,head){
 // Reviewed ownership is mandatory. Literal consumers are an extra veto,
 // not an inference that an arbitrary file is safe. Check both revisions.
 for(const p of paths){
  if(!ownership.has(p)&&!portrait.test(p))continue;
  const needles=[p];
  const basename=posix.basename(p);
  if(basename!=='index.html'&&basename!=='crest.svg')needles.push(basename);
  for(const ref of [base,head])for(const needle of new Set(needles)){
   const result=spawnSync('git',['grep','-I','-l','-F','-e',needle,ref,'--',
    'backend',':(exclude)backend/tests/**',':(exclude)backend/**/README.md'],{encoding:'utf8',maxBuffer:8*1024*1024});
   if(result.status!==1)return false; // match or Git failure both veto narrowing
  }
 }
 return true;
}
export function planExact({base,head,requireCheckout=true}){
 try{
  if(!identity(base)||!identity(head)||git('rev-parse',base+'^{commit}').trim()!==base||
   git('rev-parse',head+'^{commit}').trim()!==head||
   git('merge-base',base,head).trim()!==base||
   (requireCheckout&&git('rev-parse','HEAD').trim()!==head))throw Error('unverified exact candidate/base');
  const entries=parseRawDiff(git('diff','--raw','--no-abbrev','--no-renames','-z',base,head));
  let crestVerified=false;
  if(entries.some(e=>crest.test(e.path))&&entries.every(e=>crest.test(e.path)||crestProjections.has(e.path))){
   // Existing semantic comparator verifies generated catalogue changes, not
   // a prior CI run or an economic receipt.
   crestVerified=require('./ci-match-engine.cjs').crestOnly(base,head);
  }
  return planImpact(entries,{base,head,crestVerified,backendBoundaryVerified:backendBoundary(entries.map(e=>e.path),base,head)});
 }catch(error){return full('exact-input-verification-failed:'+String(error.message),[],base,head);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const args=process.argv.slice(2);
 const get=name=>{const i=args.indexOf(name);return i<0?undefined:args[i+1]};
 const historical=args.includes('--historical-shadow');
 const plan=planExact({base:get('--base')??process.env.PR_BASE_SHA,head:get('--head')??process.env.PR_HEAD_SHA,requireCheckout:!historical});
 console.log(JSON.stringify({...plan,authority:'shadow-only'},null,2));
}
