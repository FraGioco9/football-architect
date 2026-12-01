import test from 'node:test';
import assert from 'node:assert/strict';
import {coachPaydayCutoff,firstCoachPaydayTick,coachAdmissionPeriod} from '../src/club-coach-cutoff-policy.ts';
const before={runCount:0,sealedCount:0,completedCount:0,unpaidAllocations:0,coachSeals:0,coachReceipts:0,coachVerified:0,dueCoachVerified:false};
const after={runCount:1,sealedCount:1,completedCount:1,unpaidAllocations:0,coachSeals:1,coachReceipts:1,coachVerified:1,dueCoachVerified:true};
test('club cutoff distinguishes absent seal from complete verified payroll',()=>{
 assert.equal(coachPaydayCutoff(before),'before');
 assert.equal(coachPaydayCutoff(after),'after');
 assert.equal(coachPaydayCutoff({...after,coachSeals:0,coachReceipts:0,coachVerified:0}),'after');
});
test('incomplete or inconsistent payroll never authorizes a term mutation',()=>{
 for(const evidence of [{...before,coachSeals:1},{...after,completedCount:0},{...after,unpaidAllocations:1},{...after,coachVerified:0},{...after,dueCoachVerified:false},{...after,coachReceipts:2}])
  assert.throws(()=>coachPaydayCutoff(evidence),{code:'coach_payday_pending'});
});
test('same-day first installment follows club cutoff, not wall time',()=>{
 assert.equal(firstCoachPaydayTick(1,27,null),28);
 assert.equal(firstCoachPaydayTick(1,28,'before'),28);
 assert.equal(firstCoachPaydayTick(1,28,'after'),56);
 assert.equal(firstCoachPaydayTick(1,56,'after'),84);
 assert.equal(firstCoachPaydayTick(2,1,null),84);
 assert.throws(()=>firstCoachPaydayTick(1,28,null));
});

test('admission horizon preserves contractual season and follows verified cutoff',()=>{
 assert.deepEqual(coachAdmissionPeriod(1,28,'before'),{firstPaydayTick:28,next:{season:1,day:28}});
 assert.deepEqual(coachAdmissionPeriod(1,28,'after'),{firstPaydayTick:56,next:{season:1,day:56}});
 assert.deepEqual(coachAdmissionPeriod(1,56,'before'),{firstPaydayTick:56,next:{season:1,day:56}});
 assert.deepEqual(coachAdmissionPeriod(1,56,'after'),{firstPaydayTick:84,next:{season:2,day:28}});
 assert.throws(()=>coachAdmissionPeriod(1,56,null),{code:'coach_payday_pending'});
});
