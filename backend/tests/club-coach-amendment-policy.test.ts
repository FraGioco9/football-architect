import test from 'node:test';
import assert from 'node:assert/strict';
import {assertCoachSalaryImmutable} from '../src/club-coach-amendment-policy.ts';
test('salary amendment is forbidden even with bilateral consent',()=>{
 assert.throws(()=>assertCoachSalaryImmutable('amendment'),{code:'coach_salary_immutable'});
 for(const kind of ['appointment','replacement','renewal'])assert.doesNotThrow(()=>assertCoachSalaryImmutable(kind));
});
