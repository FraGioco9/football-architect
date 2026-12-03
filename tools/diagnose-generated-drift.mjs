// Diagnostic only. Canonical generation in an isolated exact Git worktree.
// Output only tracked, allowlisted public generator diffs; never credentials or source files.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inventory} from './brand-namespace-audit.mjs';
const MAX=8*1024*1024;
const git=(cwd,args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8',maxBuffer:MAX,timeout:120000});
const generated=path=>path==='404.html'||/^(account|admin|calendar|clubs|competitions|dashboard|history|matches|players|profile|settings|transfers)\/(?:[a-z0-9_-]+\/)*index\.html$/.test(path)||/^competitions\/_shared\/(manifest|compact)\.json$/.test(path)||path==='assets/match-public-context.mjs';
const emit=(kind,value)=>console.log(kind+' '+JSON.stringify(value));
const root=process.cwd(),head=git(root,['rev-parse','HEAD']).trim();
if(!/^[a-f0-9]{40}$/.test(head)||git(root,['status','--porcelain','--untracked-files=no']).trim())throw Error('Diagnostic requires clean exact HEAD');
const audit=inventory(root,head);
emit('BRAND_AUDIT_SUMMARY',{head,trackedPaths:audit.trackedPaths,groups:audit.groups.map(({rule,count})=>({rule,count})),filenames:audit.filenames});
for(const group of audit.groups)for(const match of group.matches)emit('BRAND_AUDIT_PATH',{head,rule:group.rule,...match});
const parent=mkdtempSync(join(tmpdir(),'fc-generator-drift-')),worktree=join(parent,'checkout');
let added=false;
try{
 git(root,['-c','core.autocrlf=false','worktree','add','--detach','--quiet',worktree,head]);added=true;
 const run=args=>execFileSync(process.execPath,['tools/generate-app-pages.mjs',...args],{cwd:worktree,encoding:'utf8',timeout:120000,maxBuffer:MAX});
 run([]);const checked=run(['--check']);if(!checked.includes('Static HTML matches checked-in pages'))throw Error('Canonical generator did not certify its outputs');
 const paths=git(worktree,['diff','--name-only','-z','HEAD','--']).split('\0').filter(Boolean);
 if(git(worktree,['ls-files','--others','--exclude-standard','-z'])||paths.some(path=>!generated(path)))throw Error('Unexpected generated output; refuse export');
 const records=paths.map(path=>{
  const before=git(worktree,['rev-parse','HEAD:'+path]).trim(),after=git(worktree,['hash-object','--no-filters',path]).trim();
  const patch=git(worktree,['diff','--no-color','--no-ext-diff','--no-renames','--full-index','--text','--unified=0','HEAD','--',path]);
  if(!patch.includes('index '+before+'..'+after))throw Error('Generated blob identity mismatch: '+path);
  return {path,before,after,patch};
 });
 if(records.reduce((sum,r)=>sum+Buffer.byteLength(r.patch),0)>MAX/2)throw Error('Diagnostic patch limit exceeded');
 for(const {path,before,after,patch} of records){
  const chunks=[];for(let i=0;i<patch.length;i+=4000)chunks.push(patch.slice(i,i+4000));
  emit('GEN_DRIFT_FILE',{head,path,before,after,chunks:chunks.length});
  chunks.forEach((part,index)=>emit('GEN_DRIFT_CHUNK',{head,path,index,part}));
 }
 emit('GEN_DRIFT_END',{head,count:records.length,generatorCheck:'PASS in isolated worktree only'});
}finally{
 if(added)git(root,['worktree','remove','--force',worktree]);
 rmSync(parent,{recursive:true,force:true});
}
