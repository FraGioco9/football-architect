import test from 'node:test';
import assert from 'node:assert/strict';
import {combinedPaydayFunding} from '../src/club-coach-payday-funding-policy.ts';
test('both payrolls must fit the same actual balance before either is sealed',()=>{
 assert.deepEqual(combinedPaydayFunding(150,[40,60],50),{requiresFull:true,requiredBase:'150',remainingBase:'0'});
 assert.throws(()=>combinedPaydayFunding(149,[40,60],50),{code:'coach_payday_insufficient_combined_funds'});
 assert.throws(()=>combinedPaydayFunding(99,[100],0),{code:'coach_payday_insufficient_combined_funds'});
});
test('existing no-Coach partial payroll stays legal',()=>{
 assert.deepEqual(combinedPaydayFunding(40,[100],null),{requiresFull:false,requiredBase:'100',remainingBase:'-60'});
});
test('retries require only outstanding player and unpaid sealed Coach amount',()=>{
 assert.equal(combinedPaydayFunding(75,[25],50).remainingBase,'0');
 assert.equal(combinedPaydayFunding(25,[25],0).remainingBase,'0');
 assert.throws(()=>combinedPaydayFunding(74,[25],50),{code:'coach_payday_insufficient_combined_funds'});
});
test('invalid amounts and over-cap aggregate fail closed without integer loss',()=>{
 assert.throws(()=>combinedPaydayFunding(100,[0.5],0),{code:'coach_payday_funding_invalid'});
 assert.throws(()=>combinedPaydayFunding(100,[-1],0),{code:'coach_payday_funding_invalid'});
 assert.throws(()=>combinedPaydayFunding(1000000000000,[1000000000000,1],1),{code:'coach_payday_insufficient_combined_funds'});
});
