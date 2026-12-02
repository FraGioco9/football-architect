import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCoachTerms,normalizeCoachCandidate,invitationResolution,invitationContractMatches,COACH_INVITATION_SECONDS,type InvitationEvidence} from '../src/club-coach-invitation-policy.ts';
const now=1000000;
const row:InvitationEvidence={id:'invite',club_key:'IT-1',inviter_id:'p',candidate_id:'c',license_version:1,generation:'g',
 kind:'replacement',expected_contract_id:'term',expected_contract_version:2,initial_seasons:2,annual_salary_base:100,
 auto_renew:1,created_at:now,expires_at:now+COACH_INVITATION_SECONDS,status:'pending',resolved_at:null};
test('contract terms allow zero salary and only agreed initial durations',()=>{
 assert.deepEqual(parseCoachTerms({initialSeasons:1,annualSalaryBase:0,autoRenew:false}),{initialSeasons:1,annualSalaryBase:0,autoRenew:false});
 assert.equal(parseCoachTerms({initialSeasons:3,annualSalaryBase:1000000000000,autoRenew:true}).initialSeasons,3);
 for(const patch of [{initialSeasons:4},{initialSeasons:0},{annualSalaryBase:-1},{annualSalaryBase:1.5},{annualSalaryBase:1000000000001},{autoRenew:1},{bonus:1}]){
  assert.throws(()=>parseCoachTerms({initialSeasons:1,annualSalaryBase:0,autoRenew:false,...patch}),{code:'invalid_coach_invitation'});
 }
 assert.equal(normalizeCoachCandidate(' Coach_1 '),'coach_1');
 assert.throws(()=>normalizeCoachCandidate('coach@example.invalid'),{code:'invalid_coach_invitation'});
});
test('only recipient can accept/decline and only inviter can cancel',()=>{
 assert.equal(invitationResolution(row,'c','accept',now),'accepted');
 assert.equal(invitationResolution(row,'c','decline',now),'declined');
 assert.equal(invitationResolution(row,'p','cancel',now),'cancelled');
 assert.throws(()=>invitationResolution(row,'p','accept',now),{status:404});
 assert.throws(()=>invitationResolution(row,'other','decline',now),{status:404});
 assert.throws(()=>invitationResolution(row,'c','cancel',now),{status:404});
});
test('seven-day deadline is exclusive and terminal states cannot be reused',()=>{
 assert.equal(invitationResolution(row,'c','accept',row.expires_at-1),'accepted');
 assert.throws(()=>invitationResolution(row,'c','accept',row.expires_at),{status:409});
 assert.throws(()=>invitationResolution({...row,status:'accepted',resolved_at:now},'c','accept',now),{status:409});
});
test('replacement retains exact incumbent version and never silently switches target',()=>{
 assert.equal(invitationContractMatches(row,'term',2),true);
 assert.equal(invitationContractMatches(row,'term',3),false);
 assert.equal(invitationContractMatches(row,null,null),false);
 assert.equal(invitationContractMatches({...row,expected_contract_id:null,expected_contract_version:null},null,null),true);
});
