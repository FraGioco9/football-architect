import test from 'node:test';
import assert from 'node:assert/strict';
import {coachPaydayEligible,coachPaydayIdentity,createCoachPaydaySeal,readCoachPaydaySeal} from '../src/club-coach-payday-policy.ts';
const last=1000000,cutoff=last+604800;
test('payday eligibility follows immutable first eligible coordinate, not tenure proration',()=>{
 assert.equal(coachPaydayEligible(56,2,{season:1,day:28}),false);
 assert.equal(coachPaydayEligible(56,2,{season:1,day:56}),true);
 assert.equal(coachPaydayEligible(56,2,{season:2,day:56}),true);
 assert.equal(coachPaydayEligible(56,2,{season:3,day:28}),false);
});
test('sealed installment is frozen at exact 168h boundary and validated on retry',()=>{
 const input={version:3,lastAccessAt:last,cutoffAt:cutoff,annualSalaryBase:101,day:56} as const;
 assert.deepEqual(createCoachPaydaySeal({...input,cutoffAt:cutoff-1}),{contractVersion:3,lastAccessAt:last,inactive:0,amountBase:51});
 const seal=createCoachPaydaySeal(input);
 assert.deepEqual(seal,{contractVersion:3,lastAccessAt:last,inactive:1,amountBase:12});
 assert.deepEqual(readCoachPaydaySeal(JSON.stringify(seal),cutoff,101,56),seal);
 assert.throws(()=>readCoachPaydaySeal(JSON.stringify({...seal,amountBase:51}),cutoff,101,56),{code:'coach_payday_evidence_invalid'});
 assert.throws(()=>readCoachPaydaySeal(JSON.stringify({...seal,inactive:0}),cutoff,101,56),{code:'coach_payday_evidence_invalid'});
});
test('stable separate seal/receipt/journal identities are scoped to one contract and payday',()=>{
 const id='00000000-0000-4000-8000-000000000001',gen='00000000-0000-4000-8000-000000000002';
 const a=coachPaydayIdentity(id,gen,{season:1,day:28});
 assert.deepEqual(a,coachPaydayIdentity(id,gen,{season:1,day:28}));
 assert.notEqual(a.receiptId,coachPaydayIdentity(id,gen,{season:1,day:56}).receiptId);
 assert.notEqual(a.sealId,a.businessKey);
 assert.ok(a.sealId.length<=160);
});
