import test from 'node:test';
import assert from 'node:assert/strict';
import {coachInstallment,coachResignationPenalty,coachDismissalSettlement} from '../src/club-coach-settlement-policy.ts';
test('fixed installments use cumulative rounding, inactive receives a quarter of the installment',()=>{
 assert.equal(coachInstallment(101,28,false),50);
 assert.equal(coachInstallment(101,56,false),51);
 assert.equal(coachInstallment(101,28,true),12);
 assert.equal(coachInstallment(101,56,true),12);
 assert.equal(coachInstallment(0,28,false),0);
 assert.equal(coachResignationPenalty(101),50);
 assert.throws(()=>coachInstallment(-1,28,false),{code:'coach_settlement_unavailable'});
});
test('dismissal covers only remaining committed nominal installments, no daily proration',()=>{
 const firstEligible={season:1,day:56} as const;
 assert.equal(coachDismissalSettlement({annualSalaryBase:101,firstEligible,nextUnsettled:{season:1,day:28},endSeason:3}),253);
 assert.equal(coachDismissalSettlement({annualSalaryBase:101,firstEligible,nextUnsettled:{season:2,day:28},endSeason:3}),202);
 assert.equal(coachDismissalSettlement({annualSalaryBase:101,firstEligible,nextUnsettled:{season:3,day:56},endSeason:3}),51);
 assert.equal(coachDismissalSettlement({annualSalaryBase:101,firstEligible,nextUnsettled:{season:4,day:28},endSeason:3}),0);
});
test('large multi-season settlement is not clipped to one ledger posting limit',()=>{
 assert.equal(coachDismissalSettlement({annualSalaryBase:1000000000000,firstEligible:{season:1,day:28},nextUnsettled:{season:1,day:28},endSeason:3}),3000000000000);
 assert.throws(()=>coachDismissalSettlement({annualSalaryBase:100,firstEligible:{season:1,day:28},nextUnsettled:{season:5,day:28},endSeason:3}),{code:'coach_settlement_unavailable'});
});
