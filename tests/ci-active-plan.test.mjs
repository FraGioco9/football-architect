import test from 'node:test';
import assert from 'node:assert/strict';
import {decideOngoing,trustedDecision} from '../tools/ci-active-plan.mjs';
import {planImpact} from '../tools/ci-impact-planner.mjs';
const base='a'.repeat(40),head='b'.repeat(40),ids={base,head};
const entry=(path,status='M')=>({path,status,oldMode:status==='A'?'000000':'100644',newMode:'100644'});
const player=()=>planImpact([entry('assets/player-detail.js')],{...ids,backendBoundaryVerified:true});
test('first activation allows only trusted Player UI and equivalent crest boundaries',()=>{
 assert.equal(decideOngoing(player(),ids).ongoing,'skip');
 const crest=planImpact([entry('assets/clubs/IT/5/crest.svg','A')],{...ids,crestVerified:true});
 assert.equal(decideOngoing(crest,ids).ongoing,'skip');
 for(const path of ['assets/app.css','assets/players-directory.js','backend/src/index.ts','backend/src/payroll-plan.mjs','backend/migrations/0046_player_lifecycle_season_two.sql','tools/ci-active-plan.mjs']){
  assert.equal(decideOngoing(planImpact([entry(path)],{...ids,backendBoundaryVerified:true}),ids).ongoing,'run',path);
 }
});
test('missing, stale, malformed or unproven evidence cannot authorize skipping',()=>{
 const p=player();
 for(const invalid of [null,{...p,head:base},{...p,version:2},{...p,areas:[]},{...p,changes:[]},{...p,excluded:[]},
  {...p,selected:[...p.selected,...p.excluded]},{...p,excluded:p.excluded.filter(x=>x.domain!=='ongoing-world')}]){
  assert.equal(decideOngoing(invalid,ids).ongoing,'run');
 }
 assert.equal(decideOngoing(planImpact([entry('assets/player-detail.js')],ids),ids).ongoing,'run');
 assert.equal(trustedDecision({base:'bad',head}).ongoing,'run');
});
