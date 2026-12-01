import test from 'node:test';
import assert from 'node:assert/strict';
import {roleAccountControls,recordClubBootstrap} from '../assets/club-role-account.mjs';
test('Account controls never infer rights from role labels or unverified offers',()=>{
 const full={authority:{effectivePresident:true,formalCoach:false,capabilities:['coach-appointment']},canInvite:true,outgoingInvitation:{canCancel:true},contract:{canDisableRenewal:true}};
 assert.deepEqual(roleAccountControls(full),{invite:true,cancel:true,optOut:true});
 assert.deepEqual(roleAccountControls({...full,authority:{effectivePresident:false,formalCoach:true,capabilities:[]}}),{invite:false,cancel:false,optOut:true});
 assert.deepEqual(roleAccountControls({...full,authority:{effectivePresident:false,formalCoach:false,capabilities:[]}}),{invite:false,cancel:false,optOut:false});
 assert.deepEqual(roleAccountControls(null),{invite:false,cancel:false,optOut:false});
});
test('interactive bootstrap posts only for a verified formal Coach, never a heartbeat',async()=>{
 const calls=[];const fetcher=async(path,options)=>{calls.push([path,options]);return {ok:true,json:async()=>({clubAuthority:{status:'available',formalCoach:true,effectiveCoach:true}})}};
 assert.deepEqual(await recordClubBootstrap({clubAuthority:{status:'unavailable'}},fetcher),{status:'unavailable'});
 await recordClubBootstrap({clubAuthority:{status:'available',formalCoach:false}},fetcher);
 assert.equal(calls.length,0);
 const updated=await recordClubBootstrap({csrfToken:'fixture',clubAuthority:{status:'available',formalCoach:true}},fetcher);
 assert.equal(updated.effectiveCoach,true);
 assert.equal(calls.length,1);assert.equal(calls[0][0],'/api/player/club-roles/activity');
 assert.equal(calls[0][1].headers['X-CSRF-Token'],'fixture');
 assert.equal(calls[0][1].method,'POST');assert.equal(calls[0][1].body,'{}');
 await assert.rejects(recordClubBootstrap({clubAuthority:{status:'available',formalCoach:true}},async()=>({ok:false})));
});
