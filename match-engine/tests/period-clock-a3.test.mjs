import test from 'node:test';
import assert from 'node:assert/strict';
import {createClockState,roundedRecoveryMinutes,advanceClock,recordPeriodEnd,evaluateDiagnosticTerminal,createDiagnosticEndReceipt,requireDiagnosticEndReceipt,projectDiagnosticSportingClock} from '../src/period-clock-a3.mjs';

function registerTests(test,assert){
 const state=(nominal=[10,10],allowances={'throw-in':2,corner:1,'goal-kick':0,kickoff:3,'free-kick':2,penalty:2})=>createClockState({policyVersion:'explicit-test-only',nominalPeriodTicks:nominal,ordinaryAllowanceTicks:allowances});
 const step=(s,kind,fields={})=>advanceClock(s,{tick:s.physicalTick+1,kind,...fields});
 const start=(s,id='first')=>step(s,'period-start',{startSource:id});
 const live=(s,n)=>{for(let i=0;i<n;i++)s=step(s,'live');return s;};
 const extra=(s,n,sources=['fixture-delay'])=>{for(let i=0;i<n;i++)s=step(s,'dead-ball',{extraordinarySources:sources});return s;};
 const dead=(s,fields={})=>step(s,'dead-ball',{episodeTick:s.episode.eventTick,...fields});
 const finish=(s,id='first-end')=>recordPeriodEnd(s,{tick:s.physicalTick,decisionSource:id});
 test('A3-P2 excludes preparation, starts at authenticated take, counts live and sporting clocks independently',()=>{
  let s=state();s=step(s,'outside');s=step(s,'outside');s=start(s);assert.equal(s.physicalTick,3);assert.equal(s.totalSportingTicks,0);
  s=step(s,'live',{boundaryKind:'throw-in'});const event=s.physicalTick;assert.equal(s.totalLiveTicks,1);assert.equal(s.episode.eventTick,event);
  s=dead(s);s=dead(s,{take:true});assert.equal(s.totalSportingTicks,3);assert.equal(s.totalLiveTicks,1);assert.equal(s.qualifyingLossTicks,0);assert.equal(s.lastClosedEpisode.closeTick,event+2);
 });
 test('ordinary allowance below, equal, above and independent per kind',()=>{
  let s=start(state([100]));s=step(s,'live',{boundaryKind:'throw-in'});s=dead(s);assert.equal(s.qualifyingLossTicks,0);s=dead(s);assert.equal(s.qualifyingLossTicks,0);s=dead(s,{take:true});assert.equal(s.qualifyingLossTicks,1);
  s=step(s,'live',{boundaryKind:'corner'});s=dead(s);assert.equal(s.qualifyingLossTicks,1);s=dead(s,{take:true});assert.equal(s.qualifyingLossTicks,2);assert.equal(s.ordinaryExcessTicks,2);
  s=step(s,'live',{boundaryKind:'goal-kick'});s=dead(s,{take:true});assert.equal(s.qualifyingLossTicks,3);
 });
 test('overlapping extraordinary reasons count once without consuming ordinary allowance',()=>{
  let s=start(state([100]));s=step(s,'live',{boundaryKind:'throw-in'});s=dead(s,{extraordinarySources:['substitution-fixture','discipline-fixture']});assert.equal(s.episode.ordinaryTicks,0);assert.equal(s.qualifyingLossTicks,1);
  s=dead(s);s=dead(s,{extraordinarySources:['discipline-fixture']});s=dead(s);assert.equal(s.episode.ordinaryTicks,2);assert.equal(s.qualifyingLossTicks,2);
  s=dead(s,{take:true});assert.equal(s.qualifyingLossTicks,3);assert.equal(s.extraordinaryLossTicks,2);assert.equal(s.ordinaryExcessTicks,1);
 });
 test('nearest-minute half-up rounding is aggregate, with exact edge coverage',()=>{
  for(const [ticks,minutes] of [[0,0],[1799,0],[1800,1],[209*60,3],[210*60,4],[Number.MAX_SAFE_INTEGER,Math.floor(Number.MAX_SAFE_INTEGER/3600)+(Number.MAX_SAFE_INTEGER%3600>=1800?1:0)]])assert.equal(roundedRecoveryMinutes(ticks),minutes);
  assert.throws(()=>roundedRecoveryMinutes(-1));assert.throws(()=>roundedRecoveryMinutes(0.5));
  let s=start(state([1800]));s=extra(s,900,['a']);s=extra(s,900,['b']);assert.equal(s.initialAnnouncedMinutes,1);assert.equal(s.initialRecoveryTicks,3600);assert.equal(s.minimumTargetTicks,5400);
 });
 test('open ordinary episode crosses nominal; recovery losses extend exact target without changing announcement',()=>{
  let s=start(state([1803],{'throw-in':2}));s=step(s,'live',{boundaryKind:'throw-in'});
  for(let i=0;i<1802;i++)s=dead(s);
  assert.equal(s.periodSportingTicks,1803);assert.equal(s.qualifyingLossTicks,1800);assert.equal(s.initialAnnouncedMinutes,1);assert.equal(s.minimumTargetTicks,5403);
  s=dead(s,{extraordinarySources:['a','b']});s=dead(s,{take:true});assert.equal(s.additionalRecoveryLossTicks,2);assert.equal(s.minimumTargetTicks,5405);assert.equal(s.initialAnnouncedMinutes,1);
  assert.equal(s.qualifyingLossTicks,1802);s=live(s,3600);assert.equal(s.periodSportingTicks,5405);assert.equal(finish(s).phase,'complete');
 });
 test('zero initial recovery, exact additional loss only if authorized observation continues',()=>{
  let s=start(state([3]));s=extra(s,2);s=step(s,'live',{boundaryKind:'corner'});assert.equal(s.initialAnnouncedMinutes,0);assert.equal(s.minimumTargetTicks,3);
  const ended=finish(s);assert.equal(ended.periodEnd.cancelledEpisode.eventTick,s.physicalTick);assert.equal(ended.periodEnd.cancelledEpisode.closure,'period-ended-without-take');
  s=dead(s,{extraordinarySources:['fixture-delay'],take:true});assert.equal(s.initialAnnouncedMinutes,0);assert.equal(s.minimumTargetTicks,4);assert.equal(s.additionalRecoveryLossTicks,1);
 });
 test('identity and clock guards reject duplicate, stale, gap, unknown allowance and bypass without mutation',()=>{
  const s=start(state([10],{'throw-in':2}));const a=step(s,'live',{boundaryKind:'throw-in'});const before=JSON.stringify(a);
  for(const input of [{tick:a.physicalTick,kind:'live'},{tick:a.physicalTick+2,kind:'live'},{tick:a.physicalTick+1,kind:'live'},{tick:a.physicalTick+1,kind:'dead-ball',episodeTick:999,take:true},{tick:a.physicalTick+1,kind:'outside'},{tick:a.physicalTick+1,kind:'dead-ball',episodeTick:a.episode.eventTick,extraordinarySources:['a','a']}])assert.throws(()=>advanceClock(a,input));
  assert.equal(JSON.stringify(a),before);assert.throws(()=>step(s,'live',{boundaryKind:'corner'}));assert.throws(()=>step(s,'dead-ball'));assert.throws(()=>finish(a));assert.deepEqual(step(s,'live',{boundaryKind:'throw-in'}),a);
 });
 test('policy is copied and frozen; explicit fixtures only, no fallback allowances',()=>{
  const lengths=[10],allowances={'throw-in':2};const s=createClockState({policyVersion:'fixture',nominalPeriodTicks:lengths,ordinaryAllowanceTicks:allowances});lengths[0]=1;allowances['throw-in']=0;
  assert.equal(s.policy.nominalPeriodTicks[0],10);assert.equal(s.policy.ordinaryAllowanceTicks['throw-in'],2);assert.ok(Object.isFrozen(s.policy));assert.ok(Object.isFrozen(s.policy.ordinaryAllowanceTicks));
  for(const config of [{},{policyVersion:'x',nominalPeriodTicks:[0],ordinaryAllowanceTicks:{}},{policyVersion:'x',nominalPeriodTicks:[1],ordinaryAllowanceTicks:{corner:-1}},{policyVersion:'x',nominalPeriodTicks:[1],ordinaryAllowanceTicks:{unknown:2}}])assert.throws(()=>createClockState(config));
 });
 test('period receipt preserves boundary, excludes break, resets only local counters and seals final state',()=>{
  let s=start(state([2,3,2,2]));s=live(s,1);s=step(s,'live',{boundaryKind:'corner'});s=finish(s);assert.equal(s.periodReceipts[0].cancelledEpisode.kind,'corner');assert.equal(s.totalSportingTicks,2);assert.throws(()=>finish(s));
  s=step(s,'outside');s=step(s,'outside');assert.throws(()=>start(s,'first'));s=start(s,'second');assert.equal(s.periodSportingTicks,0);assert.equal(s.totalSportingTicks,2);assert.equal(s.initialAnnouncedMinutes,null);
  s=finish(live(s,3),'second-end');s=start(s,'extra-first');s=finish(live(s,2),'extra-first-end');s=start(s,'extra-second');s=finish(live(s,2),'extra-second-end');assert.equal(s.phase,'complete');assert.equal(s.periodReceipts.length,4);assert.equal(s.totalSportingTicks,9);
  assert.throws(()=>step(s,'outside'));assert.throws(()=>step(s,'live'));assert.throws(()=>finish(s));assert.equal(s.officialMatchAuthority,false);
 });
 test('pending penalty cannot be cancelled by diagnostic end; no whistle or penalty law claimed',()=>{
  let s=start(state([1]));s=step(s,'live',{boundaryKind:'penalty'});assert.equal(s.minimumTargetTicks,1);assert.throws(()=>finish(s));assert.equal(s.episode.kind,'penalty');
 });
 test('deterministic replay and immutable snapshots under mirrored-equivalent interval streams',()=>{
  const replay=()=>{let s=start(state([5]));s=step(s,'live',{boundaryKind:'corner'});s=dead(s,{extraordinarySources:['b','a']});s=dead(s,{take:true});s=live(s,2);return finish(s);};
  const a=replay(),b=replay();assert.deepEqual(a,b);assert.ok(Object.isFrozen(a));assert.ok(Object.isFrozen(a.periodReceipts));assert.ok(Object.isFrozen(a.periodEnd));assert.ok(Object.isFrozen(a.lastInterval.extraordinarySources));
 });
 test('clock rejects invalid interval classifications and mismatched source references',()=>{
  let s=state();assert.throws(()=>step(s,'live'));assert.throws(()=>start(s,''));s=start(s);assert.throws(()=>step(s,'period-start',{startSource:'second'}));assert.throws(()=>step(s,'dead-ball',{take:true,extraordinarySources:['a']}));assert.throws(()=>step(s,'live',{extraordinarySources:['a']}));assert.throws(()=>step(s,'dead-ball',{boundaryKind:'corner',extraordinarySources:['a']}));assert.throws(()=>step(s,'outside'));assert.throws(()=>step(s,'live',{take:true}));assert.throws(()=>step(s,'live',{startSource:'duplicate'}));
 });
}

registerTests(test,assert);

test('A3-P3b terminal precedence, explicit threat bound and missing penalty source',()=>{
 let s=createClockState({policyVersion:'terminal-fixture',nominalPeriodTicks:[2,2],ordinaryAllowanceTicks:{'throw-in':2,penalty:2}});
 s=advanceClock(s,{tick:1,kind:'period-start',startSource:'opening'});
 s=advanceClock(s,{tick:2,kind:'live'});
 const choose=(state,fields={})=>evaluateDiagnosticTerminal(state,{maxContinuationTicks:2,...fields});
 assert.equal(choose(s,{classification:'boundary'}).reason,'below-minimum');
 s=advanceClock(s,{tick:3,kind:'live'});
 assert.equal(choose(s,{classification:'unknown'}).decision,'blocked');
 assert.equal(choose(s,{classification:'boundary',pendingPenalty:true}).decision,'blocked');
 assert.equal(choose(s,{classification:'neutral'}).decision,'end');
 const threat={id:'fixture-shot',startedAtTick:2};
 const first=choose(s,{classification:'threat',threat});
 assert.equal(first.decision,'continue');
 s=advanceClock(s,{tick:4,kind:'live'});
 assert.equal(choose(s,{classification:'threat',threat,continuation:first.continuation}).decision,'continue');
 assert.equal(choose(s,{classification:'threat',threat:{id:'new',startedAtTick:4},continuation:first.continuation}).decision,'end');
 s=advanceClock(s,{tick:5,kind:'live'});
 assert.equal(choose(s,{classification:'threat',threat,continuation:first.continuation}).reason,'diagnostic-continuation-bound');
 assert.equal(choose(s,{classification:'boundary',threat,continuation:first.continuation}).decision,'end');
});
test('A3-P3b shared receipt preserves authentic cancellation identity and rejects stale or substituted receipt',()=>{
 let s=createClockState({policyVersion:'terminal-fixture',nominalPeriodTicks:[1,1],ordinaryAllowanceTicks:{'throw-in':2}});
 s=advanceClock(s,{tick:1,kind:'period-start',startSource:'opening'});
 s=advanceClock(s,{tick:2,kind:'live',boundaryKind:'throw-in'});
 const decision=evaluateDiagnosticTerminal(s,{classification:'boundary',maxContinuationTicks:0});
 const event=Object.freeze({tick:2,restart:Object.freeze({type:'throw-in'})});
 assert.throws(()=>createDiagnosticEndReceipt(s,decision,null));
 const end=createDiagnosticEndReceipt(s,decision,event),r=end.endReceipt;
 assert.equal(r.boundaryEvent,event);assert.equal(r.clockReceipt.cancelledEpisode.closure,'period-ended-without-take');
 assert.equal(end.state.phase,'awaiting-period');
 const read=()=>end;
 assert.equal(requireDiagnosticEndReceipt(read,r,2,1,0,event),r);
 assert.throws(()=>requireDiagnosticEndReceipt(read,{...r},2,1,0,event));
 assert.throws(()=>requireDiagnosticEndReceipt(read,r,3,1,0,event));
 assert.throws(()=>requireDiagnosticEndReceipt(read,r,2,1,0,{...event}));
 assert.throws(()=>requireDiagnosticEndReceipt(read,r,2,2,0,event));
});

test('A3-P4 projection preserves exact nominal offsets after initial and additional recovery, including ET fixtures',()=>{
 const create=()=>createClockState({policyVersion:'projection-fixture',nominalPeriodTicks:[1800,120,60,60],ordinaryAllowanceTicks:{}});
 const next=(s,kind,fields={})=>advanceClock(s,{tick:s.physicalTick+1,kind,...fields});
 let s=create();const zero=projectDiagnosticSportingClock(s);assert.equal(zero.periodId,null);assert.equal(zero.display,'00:00');
 s=next(s,'period-start',{startSource:'one'});for(let i=0;i<1800;i++)s=next(s,'dead-ball',{extraordinarySources:['a','b']});
 s=next(s,'dead-ball',{extraordinarySources:['a']});
 for(let i=0;i<3600;i++)s=next(s,'live');
 const p=projectDiagnosticSportingClock(s);assert.equal(p.nominalDisplayTicks,1800);assert.equal(p.addedDisplayTicks,3601);
 assert.equal(p.initialAnnouncedMinutes,1);assert.equal(p.additionalRecoveryLossTicks,1);assert.equal(p.minimumTargetTicks,5401);
 assert.equal(p.display,'00:30 + 01:00');assert.ok(Object.isFrozen(p));
 s=recordPeriodEnd(s,{tick:s.physicalTick,decisionSource:'first-end'});s=next(s,'outside');
 assert.equal(projectDiagnosticSportingClock(s).display,p.display);
 s=next(s,'period-start',{startSource:'two'});const second=projectDiagnosticSportingClock(s);
 assert.equal(second.periodId,'regulation-2');assert.equal(second.nominalOffsetTicks,1800);assert.equal(second.totalSportingTicks,5401);
 assert.equal(second.periodSportingTicks,0);assert.equal(second.display,'00:30');assert.equal(second.initialAnnouncedMinutes,null);
 for(let i=0;i<120;i++)s=next(s,'live');
 s=recordPeriodEnd(s,{tick:s.physicalTick,decisionSource:'second-end'});s=next(s,'period-start',{startSource:'three'});
 assert.equal(projectDiagnosticSportingClock(s).periodId,'extra-time-1');assert.equal(projectDiagnosticSportingClock(s).nominalOffsetTicks,1920);
 for(let i=0;i<60;i++)s=next(s,'live');s=recordPeriodEnd(s,{tick:s.physicalTick,decisionSource:'third-end'});s=next(s,'period-start',{startSource:'four'});
 assert.equal(projectDiagnosticSportingClock(s).periodId,'extra-time-2');assert.equal(projectDiagnosticSportingClock(s).nominalOffsetTicks,1980);
 assert.equal(projectDiagnosticSportingClock(s).officialMatchAuthority,false);
});
test('A3-P4 rejects sparse policy/reasons, forged checkpoint/decision and blocked receipt without mutation',()=>{
 const make=(nominal=[2],allowance={'throw-in':2})=>createClockState({policyVersion:'hardening',nominalPeriodTicks:nominal,ordinaryAllowanceTicks:allowance});
 assert.throws(()=>make(Array(2)));assert.throws(()=>make([2,,2]));assert.throws(()=>make([2],new Date()));
 assert.throws(()=>make([2],Object.defineProperty({},'throw-in',{get:()=>2,enumerable:true})));
 let s=make();assert.throws(()=>projectDiagnosticSportingClock({...s}));assert.throws(()=>advanceClock({...s},{tick:1,kind:'period-start',startSource:'one'}));
 s=advanceClock(s,{tick:1,kind:'period-start',startSource:'one'});const before=s;
 assert.throws(()=>advanceClock(s,{tick:2,kind:'dead-ball',extraordinarySources:Array(1)}));
 assert.throws(()=>advanceClock(s,{tick:2,kind:'live',unexpected:true}));assert.equal(s,before);
 s=advanceClock(s,{tick:2,kind:'live',boundaryKind:'throw-in'});s=advanceClock(s,{tick:3,kind:'dead-ball',episodeTick:2,take:true});
 const decision=evaluateDiagnosticTerminal(s,{classification:'dead-ball',maxContinuationTicks:0});
 assert.equal(decision.decision,'end');assert.equal(s.lastClosedEpisode.closure,'authenticated-take');
 assert.throws(()=>createDiagnosticEndReceipt(s,{...decision}));
 const other=advanceClock(s,{tick:4,kind:'live'});assert.throws(()=>createDiagnosticEndReceipt(other,decision));
 const end=createDiagnosticEndReceipt(s,decision);assert.equal(end.endReceipt.boundaryEvent,null);assert.equal(end.state.periodEnd.cancelledEpisode,null);
 assert.equal(requireDiagnosticEndReceipt(()=>end,end.endReceipt,3,1,0,null),end.endReceipt);
 assert.throws(()=>requireDiagnosticEndReceipt(()=>({...end,blocked:{reason:'fixture'}}),end.endReceipt,3,1,0,null));
 assert.throws(()=>requireDiagnosticEndReceipt(()=>({state:{...end.state},endReceipt:end.endReceipt}),end.endReceipt,3,1,0,null));
});
