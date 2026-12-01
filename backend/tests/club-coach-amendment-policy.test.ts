import test from 'node:test';
import assert from 'node:assert/strict';
import {coachAmendmentTerms} from '../src/club-coach-amendment-policy.ts';
const current={initialSeasons:2,annualSalaryBase:100,autoRenew:true};
test('bilateral salary amendment preserves original duration and clause',()=>{
 assert.deepEqual(coachAmendmentTerms({...current,annualSalaryBase:150},current),{...current,annualSalaryBase:150});
 assert.deepEqual(coachAmendmentTerms({...current,annualSalaryBase:0},current),{...current,annualSalaryBase:0});
 assert.throws(()=>coachAmendmentTerms({...current,initialSeasons:3,annualSalaryBase:150},current),{code:'invalid_coach_amendment'});
 assert.throws(()=>coachAmendmentTerms({...current,autoRenew:false,annualSalaryBase:150},current),{code:'invalid_coach_amendment'});
 assert.throws(()=>coachAmendmentTerms(current,current),{code:'invalid_coach_amendment'});
});
