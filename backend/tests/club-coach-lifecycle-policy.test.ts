import test from 'node:test';
import assert from 'node:assert/strict';
import {coachActivityDecision,coachSeasonEndDecision} from '../src/club-coach-lifecycle-policy.ts';
const last=1000000,threshold=last+604800;
const activity={lastAccessAt:last,now:threshold,verifiedAccess:false,autoRenew:true,renewalDisabledAt:null};
test('inactivity threshold is exact and detected before first return',()=>{
 assert.equal(coachActivityDecision({...activity,now:threshold-1}).inactive,false);
 assert.deepEqual(coachActivityDecision(activity),{inactiveAt:threshold,reactivatedAt:null,lastAccessAt:last,inactive:true,disableRenewalAt:threshold});
 assert.deepEqual(coachActivityDecision({...activity,now:threshold+10,verifiedAccess:true}),{inactiveAt:threshold,reactivatedAt:threshold+10,lastAccessAt:threshold+10,inactive:false,disableRenewalAt:threshold});
});
test('return never restores a disabled clause; no fabricated past access',()=>{
 assert.equal(coachActivityDecision({...activity,verifiedAccess:true,renewalDisabledAt:threshold-5}).disableRenewalAt,null);
 assert.equal(coachActivityDecision({...activity,autoRenew:false}).disableRenewalAt,null);
 assert.throws(()=>coachActivityDecision({...activity,lastAccessAt:0}),{code:'coach_lifecycle_unavailable'});
});
const final={season:3,day:56,endSeason:3,finalPaydaySettled:true,autoRenew:true,renewalDisabledAt:null,inactivityGap:false,affordabilityProven:true};
test('renewal extends exactly one committed season and can repeat',()=>{
 assert.deepEqual(coachSeasonEndDecision(final),{kind:'renew',endSeason:4});
 assert.deepEqual(coachSeasonEndDecision({...final,season:4,endSeason:4}),{kind:'renew',endSeason:5});
 assert.deepEqual(coachSeasonEndDecision({...final,day:55}),{kind:'continue'});
 assert.deepEqual(coachSeasonEndDecision({...final,finalPaydaySettled:false}),{kind:'hold',reason:'payday_pending'});
 assert.deepEqual(coachSeasonEndDecision({...final,affordabilityProven:false}),{kind:'hold',reason:'renewal_funding_unproven'});
});
test('opt-out or an inactivity gap causes natural expiry, never renewal',()=>{
 assert.deepEqual(coachSeasonEndDecision({...final,inactivityGap:true}),{kind:'expire'});
 assert.deepEqual(coachSeasonEndDecision({...final,renewalDisabledAt:100}),{kind:'expire'});
 assert.deepEqual(coachSeasonEndDecision({...final,autoRenew:false}),{kind:'expire'});
});

test('terminal settlement or funding HOLD cannot silently expire a still-valid renewal clause',()=>{
 for(const season of [1,2,10]){
  const atEnd={...final,season,endSeason:season};
  assert.deepEqual(coachSeasonEndDecision({...atEnd,affordabilityProven:false}),{kind:'hold',reason:'renewal_funding_unproven'});
  assert.deepEqual(coachSeasonEndDecision({...atEnd,finalPaydaySettled:false,renewalDisabledAt:100}),{kind:'hold',reason:'payday_pending'});
  assert.deepEqual(coachSeasonEndDecision({...atEnd,renewalDisabledAt:100}),{kind:'expire'});
  assert.deepEqual(coachSeasonEndDecision(atEnd),{kind:'renew',endSeason:season+1});
 }
});
