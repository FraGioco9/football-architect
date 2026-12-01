import test from 'node:test';
import assert from 'node:assert/strict';
import {coachTerminationEvidence} from '../src/club-coach-termination-policy.ts';
const empty={rawCount:0,verifiedCount:0,firstTick:null,lastTick:null,unpaidSeals:0};
const base={firstPaydayTick:28,endSeason:3,season:0,day:0,annualSalaryBase:101,summary:empty};
test('termination counts all remaining committed nominal installments, no hypothetical renewals',()=>{
 assert.deepEqual(coachTerminationEvidence(base),{nextUnsettledTick:28,resignationBase:50,dismissalBase:303});
 const paid={rawCount:1,verifiedCount:1,firstTick:28,lastTick:28,unpaidSeals:0};
 assert.deepEqual(coachTerminationEvidence({...base,season:1,day:30,summary:paid}),{nextUnsettledTick:56,resignationBase:50,dismissalBase:253});
});
test('reversed, missing or non-contiguous payday receipts block exit',()=>{
 for(const summary of [empty,{rawCount:1,verifiedCount:0,firstTick:null,lastTick:null,unpaidSeals:0},{rawCount:1,verifiedCount:1,firstTick:56,lastTick:56,unpaidSeals:0},{rawCount:1,verifiedCount:1,firstTick:28,lastTick:28,unpaidSeals:1}])
  assert.throws(()=>coachTerminationEvidence({...base,season:1,day:30,summary}),{code:'coach_termination_evidence_invalid'});
});
test('current unpaid due payday fails closed; post-settlement closure excludes it',()=>{
 assert.throws(()=>coachTerminationEvidence({...base,season:1,day:28}),{code:'coach_termination_evidence_invalid'});
 assert.equal(coachTerminationEvidence({...base,season:1,day:28,summary:{rawCount:1,verifiedCount:1,firstTick:28,lastTick:28,unpaidSeals:0}}).dismissalBase,253);
});
test('midseason appointment and fully settled final term are handled without proration',()=>{
 assert.equal(coachTerminationEvidence({...base,firstPaydayTick:56,season:1,day:30}).dismissalBase,253);
 assert.equal(coachTerminationEvidence({...base,endSeason:1,season:1,day:56,summary:{rawCount:2,verifiedCount:2,firstTick:28,lastTick:56,unpaidSeals:0}}).dismissalBase,0);
});

test('verified pre-seal exit counts the current nominal installment as future',()=>{
 assert.equal(coachTerminationEvidence({...base,season:1,day:28,cutoff:'before'}).dismissalBase,303);
 assert.equal(coachTerminationEvidence({...base,season:1,day:56,cutoff:'before',summary:{rawCount:1,verifiedCount:1,firstTick:28,lastTick:28,unpaidSeals:0}}).dismissalBase,253);
 assert.throws(()=>coachTerminationEvidence({...base,season:1,day:28,cutoff:'before',summary:{...empty,unpaidSeals:1}}));
 assert.throws(()=>coachTerminationEvidence({...base,season:1,day:30,cutoff:'before'}));
});
