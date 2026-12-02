import test from 'node:test';
import assert from 'node:assert/strict';
import {negotiatedCoachSuccessor} from '../src/club-coach-negotiated-renewal-policy.ts';
const now=1000000,base={season:2,day:56,endSeason:2,autoRenew:true,renewalDisabledAt:now-1,lastAccessAt:now,now,terms:{initialSeasons:3,annualSalaryBase:101,autoRenew:true}};
test('new term follows genuine expiry and may contain a separately agreed clause',()=>{
 assert.deepEqual(negotiatedCoachSuccessor(base),{...base.terms,startSeason:3,startDay:1,endSeason:5,firstPaydayTick:140});
 assert.equal(negotiatedCoachSuccessor({...base,autoRenew:false,renewalDisabledAt:null}).startSeason,3);
 assert.equal(negotiatedCoachSuccessor({...base,renewalDisabledAt:null,lastAccessAt:now-604800}).startSeason,3);
});
test('new agreement cannot bypass an unexpired or still active automatic renewal',()=>{
 assert.throws(()=>negotiatedCoachSuccessor({...base,renewalDisabledAt:null}),{code:'coach_renewal_clause_still_active'});
 assert.throws(()=>negotiatedCoachSuccessor({...base,day:55}),{code:'coach_season_boundary_pending'});
 assert.throws(()=>negotiatedCoachSuccessor({...base,endSeason:3}),{code:'coach_season_boundary_pending'});
});

test('successor acceptance preserves agreed new terms without mutating the prior term',()=>{
 const previous=Object.freeze({...base,terms:Object.freeze({...base.terms})});
 const successor=negotiatedCoachSuccessor(previous);
 assert.equal(successor.startSeason,previous.endSeason+1);
 assert.equal(successor.annualSalaryBase,previous.terms.annualSalaryBase);
 assert.equal(previous.endSeason,2);
 assert.equal(previous.renewalDisabledAt,now-1);
});
