import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateCoachFunding} from '../src/club-coach-funding-policy.ts';
import {coachPostingPlan} from '../src/club-coach-posting-policy.ts';
const next={season:1,day:28} as const;
const coach={id:'coach',startSeason:1,startDay:1,endSeason:2,annualSalaryBase:100};
const player={id:1,startTick:0,endTick:112,annualSalaryBase:200};
const base={cashBase:600,immediateDebitBase:0,arrearsBase:0,next,players:[player],coaches:[coach],guaranteed:[]};
test('shared horizon includes all player and fixed Coach installments in committed seasons',()=>{
 const report=evaluateCoachFunding(base);
 assert.equal(report.affordable,true);
 assert.deepEqual(report.periods.map(p=>p.remainingBase),['450','300','150','0']);
 assert.equal(evaluateCoachFunding({...base,cashBase:599}).affordable,false);
 assert.equal(evaluateCoachFunding({...base,cashBase:600,immediateDebitBase:1}).affordable,false);
});
test('future receipts cannot cure an earlier shortage or finance an immediate settlement',()=>{
 assert.equal(evaluateCoachFunding({...base,cashBase:100,guaranteed:[{season:2,day:56,guaranteedBase:500}]}).affordable,false);
 assert.equal(evaluateCoachFunding({...base,cashBase:500,guaranteed:[{...next,guaranteedBase:100}]}).affordable,true);
 assert.equal(evaluateCoachFunding({...base,cashBase:0,immediateDebitBase:1,guaranteed:[{...next,guaranteedBase:1000}]}).affordable,false);
 assert.equal(evaluateCoachFunding({...base,arrearsBase:1}).affordable,false);
});
test('midseason Coach gets whole eligible installment, player uses existing accrual',()=>{
 const report=evaluateCoachFunding({...base,cashBase:150,next:{season:1,day:56},players:[{...player,startTick:28,endTick:56}],coaches:[{...coach,startDay:30,endSeason:1}]});
 assert.equal(report.affordable,true);
 assert.deepEqual(report.periods.map(p=>[p.playerBase,p.coachBase]),[['100','50']]);
});
const route={clubKey:'IT-1',coachId:'coach',amountBase:50,availableDebitBase:100,creditBalanceBase:100,ledgerLimitBase:1000};
test('Coach routes are distinct and balanced, zero does not create journal lines',()=>{
 assert.deepEqual(coachPostingPlan({...route,kind:'payday'}).lines,[{accountId:'club:IT-1',amountBase:-50},{accountId:'user:coach',amountBase:50}]);
 assert.equal(coachPostingPlan({...route,kind:'dismissal'}).purpose,'COACH_DISMISSAL');
 assert.equal(coachPostingPlan({...route,kind:'resignation'}).debit,'user:coach');
 assert.deepEqual(coachPostingPlan({...route,kind:'payday',amountBase:0}).lines,[]);
});
test('full settlement requires available debit and recipient capacity, never split to bypass the ledger limit',()=>{
 assert.throws(()=>coachPostingPlan({...route,kind:'dismissal',amountBase:101}),{code:'coach_insufficient_settlement_funds'});
 assert.throws(()=>coachPostingPlan({...route,kind:'dismissal',creditBalanceBase:980}),{code:'coach_insufficient_settlement_funds'});
 assert.throws(()=>coachPostingPlan({...route,kind:'dismissal',amountBase:1001,availableDebitBase:1000}),{code:'coach_insufficient_settlement_funds'});
});

test('post-cutoff admission excludes already settled installments and elapsed player claims',()=>{
 const after=evaluateCoachFunding({...base,cashBase:151,next:{season:1,day:56},players:[{...player,endTick:56}],coaches:[{...coach,startDay:28,endSeason:1,annualSalaryBase:101}]});
 assert.equal(after.affordable,true);
 assert.deepEqual(after.periods.map(p=>[p.playerBase,p.coachBase,p.remainingBase]),[['100','51','0']]);
 const final=evaluateCoachFunding({...base,cashBase:0,next:{season:2,day:28},players:[],coaches:[{...coach,startDay:56,endSeason:1,annualSalaryBase:101}]});
 assert.equal(final.affordable,true);
 assert.deepEqual(final.periods.map(p=>p.coachBase),['0']);
 assert.equal(evaluateCoachFunding({...base,cashBase:150,next:{season:1,day:56},players:[{...player,endTick:56}],coaches:[{...coach,startDay:28,endSeason:1,annualSalaryBase:101}]}).affordable,false);
});
