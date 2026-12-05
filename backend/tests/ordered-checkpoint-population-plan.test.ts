import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalHash} from '../src/catalogue-snapshot.ts';
import {buildOrderedCheckpointPopulationPlan as build,type PopulationPlanInput} from '../src/ordered-checkpoint-population-plan.ts';
const generation='00000000-0000-4000-8000-000000000001',h=(s:string)=>s.repeat(64);
const input=async(n:number):Promise<PopulationPlanInput>=>{
 const rows=Array.from({length:n},(_,i)=>[151+2*i,0,'opening-'+Math.floor(i/25),1000] as const),batches:unknown[][]=[];
 return {scope:{generation,revision:6403,seasonNumber:1,day:1,phase:'active',watermark:0},baselineDigest:h('a'),prefixDigest:h('b'),cutoffDigest:h('c'),populationDigest:await canonicalHash(['contract-current-identities-v1',generation,rows,batches]),rows,batches};
};
test('partition exact full population by positions, not contiguous IDs',async()=>{
 for(const n of [1,63,64,65,127,128,129,6400,6401,20000]){
  const i=await input(n),a=await build(i);
  assert.equal(a.plan.context.count,n);assert.equal(a.plan.pages.length,Math.ceil(n/64));
  assert.deepEqual(a.plan.pages.flatMap(p=>p.identities),i.rows);
  for(const [j,p] of a.plan.pages.entries()){
   assert.equal(p.ordinal,j);assert.equal(p.offset,j*64);assert.equal(p.count,Math.min(64,n-j*64));
   assert.equal(p.firstId,p.identities[0][0]);assert.equal(p.lastId,p.identities[p.count-1][0]);
  }
  assert.equal(new Set(a.plan.pages.map(p=>p.digest)).size,a.plan.pages.length);
  if(n===6400){assert.equal(a.plan.pages.length,100);assert.ok(a.plan.pages.every(p=>p.count===64));assert.deepEqual(await build(i),a);}
 }
});
test('reject invalid cohort shape even with self-consistent digest, and bind all coordinate fields',async()=>{
 const i=await input(65),a=await build(i);
 const withRows=async(rows:PopulationPlanInput['rows'])=>({...i,rows,populationDigest:await canonicalHash(['contract-current-identities-v1',generation,rows,i.batches])});
 await assert.rejects(build(await withRows([])));
 await assert.rejects(build(await withRows([i.rows[0],i.rows[0]])));
 await assert.rejects(build(await withRows([...i.rows].reverse())));
 await assert.rejects(build(await withRows([[0,0,'x',1000]])));
 await assert.rejects(build(await withRows([[1,2,'x',1000]])));
 await assert.rejects(build(await withRows([[1,0,'',1000]])));
 await assert.rejects(build(await withRows([[1,0,'x',0]])));
 await assert.rejects(build(await input(20001)));
 await assert.rejects(build({...i,rows:i.rows.slice(1)}));
 await assert.rejects(build({...i,populationDigest:h('f')}));
 await assert.rejects(build({...i,batches:[['changed']]}));
 await assert.rejects(build({...i,scope:{...i.scope,watermark:129}}));
 await assert.rejects(build({...i,scope:{...i.scope,day:57}}));
 for(const changed of [{...i,scope:{...i.scope,revision:6404}},{...i,scope:{...i.scope,watermark:1}},{...i,baselineDigest:h('f')},{...i,prefixDigest:h('f')},{...i,cutoffDigest:h('f')}]) {
  const b=await build(changed);assert.notEqual(b.digest,a.digest);assert.ok(b.plan.pages.every((p,j)=>p.digest!==a.plan.pages[j].digest));
 }
 const mutable=structuredClone(i),pending=build(mutable);
 (mutable.rows as unknown as number[][])[0][0]=999;
 assert.deepEqual(await pending,a);
});
