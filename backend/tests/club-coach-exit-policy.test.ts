import test from 'node:test';
import assert from 'node:assert/strict';
import {authorizeCoachExit} from '../src/club-coach-exit-policy.ts';
const base={coachId:'coach',presidentId:'president',confirmed:false};
test('formal Coach may resign and only effective President may dismiss',()=>{
 assert.deepEqual(authorizeCoachExit({...base,actorId:'coach',action:'resigned'}),{requiresSettlement:true,reason:'resigned'});
 assert.equal(authorizeCoachExit({...base,actorId:'president',action:'dismissed'}).requiresSettlement,true);
 assert.throws(()=>authorizeCoachExit({...base,actorId:'coach',action:'dismissed'}),{status:403});
 assert.throws(()=>authorizeCoachExit({...base,presidentId:null,actorId:'president',action:'dismissed'}),{status:403});
});
test('same-club acquisition requires explicit incumbent consent and no penalty',()=>{
 assert.throws(()=>authorizeCoachExit({...base,actorId:'coach',action:'license_acquired'}),{code:'coach_license_consent_required'});
 assert.throws(()=>authorizeCoachExit({...base,confirmed:true,actorId:'president',action:'license_acquired'}),{status:403});
 assert.deepEqual(authorizeCoachExit({...base,confirmed:true,actorId:'coach',action:'license_acquired'}),{requiresSettlement:false,reason:'license_acquired'});
});
