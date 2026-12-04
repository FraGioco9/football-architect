// Stable general CI inventory: no changed-file or PR-metadata classification.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
export function validateGeneral(policy=read('tools/ci-general-tests.json'),inventory=read('tools/ci-test-ownership.json')){
 assert.equal(policy.version,1);
 for(const [lane,owner] of [['site','site-node'],['runtime','backend-runtime']]){
  const files=policy[lane];
  assert.ok(Array.isArray(files)&&files.length>0,lane);
  assert.equal(new Set(files).size,files.length,lane+' duplicate');
  for(const file of files){
   assert.equal(inventory.tests[file],owner,'Invalid ownership: '+file);
   assert.ok(existsSync(new URL('../'+file,import.meta.url)),'Missing '+file);
  }
 }
 return policy;
}
function run(command,args){
 const result=spawnSync(command,args,{stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)throw Error(command+' failed: '+(result.signal||result.status));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const lane=process.argv[2],policy=validateGeneral();
 if(lane==='site')run(process.execPath,['--test','--test-concurrency=1',...policy.site]);
 else if(lane==='runtime')run('npm',['--prefix','backend','test','--',...policy.runtime.map(p=>p.slice('backend/'.length))]);
 else if(lane==='syntax'){
  const paths=execFileSync('git',['ls-files','-z','--','assets','tools'],{encoding:'utf8'}).split('\0').filter(p=>/\.(?:mjs|cjs|js)$/.test(p));
  assert.ok(paths.length>0,'Missing frontend sources');
  for(const file of paths)run(process.execPath,['--check',file]);
  console.log('Syntax checked: '+paths.length+' tracked files');
 }else throw Error('Unknown general CI lane: '+lane);
}
