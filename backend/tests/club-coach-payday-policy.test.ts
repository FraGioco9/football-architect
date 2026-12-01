import test from 'node:test';
import assert from 'node:assert/strict';
import {coachJournalDraft} from '../src/club-coach-posting-policy.ts';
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

test('unwired journal draft binds positive amount, identity and direction to Coach evidence',()=>{
 const contractId='00000000-0000-4000-8000-000000000001',generation='00000000-0000-4000-8000-000000000002';
 const identity=coachPaydayIdentity(contractId,generation,{season:1,day:28});
 const base={contractId,generation,season:1,day:28,eventId:identity.sealId,clubKey:'IT-1',coachId:'coach',amountBase:50};
 const payroll=coachJournalDraft({...base,kind:'payday'});
 assert.equal(payroll.purpose,'COACH_PAYROLL');
 assert.equal(payroll.businessKey,identity.businessKey);
 assert.equal(payroll.requestKey,identity.businessKey);
 assert.equal(payroll.sourceId,identity.receiptId);
 assert.equal(payroll.eventId,identity.sealId);
 assert.deepEqual(payroll.lines,[{accountId:'club:IT-1',amountBase:-50},{accountId:'user:coach',amountBase:50}]);
 const dismissal=coachJournalDraft({...base,kind:'dismissal',eventId:'exit'});
 const resignation=coachJournalDraft({...base,kind:'resignation',eventId:'exit'});
 assert.equal(dismissal.purpose,'COACH_DISMISSAL');
 assert.equal(resignation.purpose,'COACH_RESIGNATION');
 assert.equal(dismissal.sourceId,'coach-termination:'+contractId);
 assert.equal(resignation.businessKey,dismissal.businessKey);
 assert.deepEqual(resignation.lines,[{accountId:'user:coach',amountBase:-50},{accountId:'club:IT-1',amountBase:50}]);
 assert.throws(()=>coachJournalDraft({...base,kind:'payday',eventId:'wrong'}));
 assert.throws(()=>coachJournalDraft({...base,kind:'payday',day:56}));
 assert.throws(()=>coachJournalDraft({...base,kind:'payday',amountBase:0}));
 assert.throws(()=>coachJournalDraft({...base,kind:'dismissal',amountBase:1000000000001}));
 assert.throws(()=>coachJournalDraft({...base,kind:'resignation',generation:'bad'}));
 assert.throws(()=>coachJournalDraft({...base,kind:'dismissal',season:0,day:28}));
});
