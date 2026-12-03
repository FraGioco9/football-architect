import assert from 'node:assert/strict';
import test from 'node:test';
import {PROGRESSION_ATTRIBUTES,XP_UNITS_PER_XP,createProgressionRuleset,createPrivateDraw,initializeProgression,applyAttributeXP,type DrawWord,type PrivateProgression} from '../src/domain/progression/attribute-xp.ts';

const id={originGeneration:'isolated-progression-fixture',playerId:42};
// Explicit synthetic parameters; not calibrated or approved for official use.
const refs=Array.from({length:98},(_,i)=>(100+(i+1)**2)*XP_UNITS_PER_XP);
const rules=createProgressionRuleset('test-only-v1',refs,0);
const varied=createProgressionRuleset('test-only-varied-v1',refs,1200);
const attrs=(value=60)=>Object.fromEntries(PROGRESSION_ATTRIBUTES.map(a=>[a,value]));
const middle:DrawWord=async()=>0x80000000;
async function fixtureDraw(){
 const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(17),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return createPrivateDraw(key);
}
test('initialization is below threshold, private, immutable on input and deterministic',async()=>{
 const draw=await fixtureDraw(),a=attrs();
 a.shooting=99;
 const snapshot=JSON.stringify(a);
 const s=await initializeProgression(a,id,varied,draw);
 assert.deepEqual(s,await initializeProgression(a,id,varied,draw));
 assert.equal(Object.keys(s.byAttribute).length,19);
 assert.equal(s.byAttribute.shooting,undefined);
 assert.equal(JSON.stringify(a),snapshot);
 for(const x of Object.values(s.byAttribute)){
  assert.equal(x.sequence,0);
  assert.ok(x.residualUnits>=0&&x.residualUnits<x.thresholdUnits);
 }
 assert.equal(await initializeProgression(a,id,varied,async()=>{throw Error('must not draw');},s),s);
 await assert.rejects(initializeProgression(a,{...id,playerId:43},varied,draw,s),/conflict/);
 await assert.rejects(initializeProgression(a,id,rules,draw,s),/conflict/);
});
test('deterministic isolated Gaussian sample has mean 50%, sigma 10pp and nonidentical attributes',async()=>{
 const draw=await fixtureDraw();
 const samples:number[]=[];
 // 400 players x 20 independent attribute draws; no world/database fixture.
 for(let playerId=1;playerId<=400;playerId++){
  const s=await initializeProgression(attrs(),{...id,playerId},rules,draw);
  for(const x of Object.values(s.byAttribute))samples.push(x.residualUnits/x.thresholdUnits);
 }
 const mean=samples.reduce((a,b)=>a+b,0)/samples.length;
 const sd=Math.sqrt(samples.reduce((sum,x)=>sum+(x-mean)**2,0)/samples.length);
 assert.ok(Math.abs(mean-.5)<.004,'mean '+mean);
 assert.ok(Math.abs(sd-.1)<.004,'sigma '+sd);
 assert.ok(new Set(samples).size>7900);
 assert.ok(samples.every(x=>x>=0&&x<1));
});
test('XP-only accumulation does not draw and preserves threshold and sequence',async()=>{
 const a=attrs(),s=await initializeProgression(a,id,rules,middle);
 const prior=structuredClone(s);
 const amount=1;
 const result=await applyAttributeXP(a,s,{shooting:amount},rules,async()=>{throw Error('unexpected draw');});
 assert.deepEqual(result.changes,[]);
 assert.equal(result.state.byAttribute.shooting.residualUnits,s.byAttribute.shooting.residualUnits+amount);
 assert.equal(result.state.byAttribute.shooting.thresholdUnits,s.byAttribute.shooting.thresholdUnits);
 assert.deepEqual(s,prior);
});
test('exact threshold and multiple crossings carry residual, emit one change, replay identical input deterministically',async()=>{
 const a=attrs(),s=await initializeProgression(a,id,rules,middle);
 const x=s.byAttribute.shooting;
 const amount=x.thresholdUnits-x.residualUnits+refs[60]+7;
 const result=await applyAttributeXP(a,s,{shooting:amount},rules,middle);
 assert.deepEqual(result.changes,[{attribute:'shooting',before:60,after:62}]);
 assert.equal(result.state.byAttribute.shooting.residualUnits,7);
 assert.equal(result.state.byAttribute.shooting.sequence,2);
 assert.equal(result.state.byAttribute.shooting.thresholdUnits,refs[61]);
 assert.deepEqual(result,await applyAttributeXP(a,s,{shooting:amount},rules,middle));
 assert.equal(a.shooting,60);
 assert.deepEqual(s.byAttribute.shooting,x);
 const exact=await applyAttributeXP(a,s,{shooting:x.thresholdUnits-x.residualUnits},rules,middle);
 assert.equal(exact.attributes.shooting,61);
 assert.equal(exact.state.byAttribute.shooting.residualUnits,0);
});
test('99 discards excess without another threshold or redistribution',async()=>{
 const a=attrs(99);a.shooting=98;
 const s=await initializeProgression(a,id,rules,middle);
 const result=await applyAttributeXP(a,s,{shooting:Number.MAX_SAFE_INTEGER,passing:123},rules,async()=>{throw Error('99 must not draw');});
 assert.equal(result.attributes.shooting,99);
 assert.deepEqual(result.state.byAttribute,{});
 assert.deepEqual(result.changes,[{attribute:'shooting',before:98,after:99}]);
});
test('draw order and allocation key order do not affect results; reference variation is bounded',async()=>{
 const a=attrs(),draw=await fixtureDraw(),s=await initializeProgression(a,id,varied,draw);
 for(const x of Object.values(s.byAttribute)){
  assert.ok(x.thresholdUnits>=Math.floor(refs[59]*.88)&&x.thresholdUnits<=Math.floor(refs[59]*1.12));
 }
 const xp={passing:refs[59]*3,shooting:refs[59]*2};
 assert.deepEqual(await applyAttributeXP(a,s,xp,varied,draw),await applyAttributeXP(a,s,{shooting:xp.shooting,passing:xp.passing},varied,draw));
 const other=await initializeProgression(a,{...id,originGeneration:'other-fixture'},varied,draw);
 assert.notDeepEqual(other.byAttribute,s.byAttribute);
});
test('reject invalid attributes, rules, allocations, conflicting state and random words',async()=>{
 const a=attrs(),s=await initializeProgression(a,id,rules,middle);
 await assert.rejects(initializeProgression({...a,speed:0},id,rules,middle),/attributes/);
 assert.throws(()=>createProgressionRuleset('bad',refs.map(()=>100),0),/increasing/);
 assert.throws(()=>createProgressionRuleset('bad',refs,10000),/ruleset/);
 await assert.rejects(applyAttributeXP(a,s,{fake:1},rules,middle),/allocation/);
 await assert.rejects(applyAttributeXP(a,s,{speed:-1},rules,middle),/allocation/);
 await assert.rejects(applyAttributeXP(a,s,{speed:.5},rules,middle),/allocation/);
 await assert.rejects(applyAttributeXP(a,s,{speed:Number.MAX_SAFE_INTEGER+1},rules,middle),/allocation/);
 const broken:PrivateProgression={...s,byAttribute:{...s.byAttribute,speed:{...s.byAttribute.speed,residualUnits:s.byAttribute.speed.thresholdUnits}}};
 await assert.rejects(applyAttributeXP(a,broken,{},rules,middle),/state/);
 await assert.rejects(initializeProgression(a,id,rules,async()=>2**32),/random word/);
});
