import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveClubAuthority,capabilitiesFor,COACH_IDLE_SECONDS,type ClubRoleEvidence} from '../src/club-role-policy.ts';
import type {WorldV1} from '../src/types.ts';

const generation='00000000-0000-4000-8000-000000000001';
const world:WorldV1={schemaVersion:1,generation,revision:1,seasonNumber:1,day:1,phase:'active'};
const now=1000000;
const vacant:ClubRoleEvidence={license_account:null,license_version:null,president_eligible:0,
 coach_account:null,contract_id:null,contract_version:null,contract_generation:null,start_season:null,
 start_day:null,end_season:null,coach_eligible:0,coach_last_access:null};
const president={license_account:'p',license_version:1,president_eligible:1};
const coach={coach_account:'c',contract_id:'term',contract_version:1,contract_generation:generation,
 start_season:1,start_day:1,end_season:2,coach_eligible:1,coach_last_access:now};
const resolve=(patch:Partial<ClubRoleEvidence>={})=>resolveClubAuthority({...vacant,...patch},world,now);

test('AI, President fallback and distinct Coach preserve approved capability separation',()=>{
 const empty=resolve();
 assert.equal(empty.presidentAccount,null);assert.equal(empty.coachAccount,null);
 assert.deepEqual(capabilitiesFor(empty,'p'),[]);
 const sole=resolve(president);
 assert.equal(sole.formalCoach,null);assert.equal(sole.coachAccount,'p');
 assert.deepEqual(capabilitiesFor(sole,'p'),['license','finances','club-contracts','academy','coach-appointment','roster','lineup','tactics','training']);
 const both=resolve({...president,...coach});
 assert.equal(both.coachAccount,'c');assert.equal(both.formalCoach,'c');
 assert.deepEqual(capabilitiesFor(both,'p'),['license','finances','club-contracts','academy','coach-appointment','roster']);
 assert.deepEqual(capabilitiesFor(both,'c'),['lineup','tactics','training','roster']);
 assert.deepEqual(capabilitiesFor(both,'other'),[]);
 const coachOnly=resolve(coach);
 assert.equal(coachOnly.presidentAccount,null);assert.equal(coachOnly.coachAccount,'c');
});
test('inactivity exact cutoff reserves Coach job and gives AI sport, not President',()=>{
 const active=resolve({...president,...coach,coach_last_access:now-COACH_IDLE_SECONDS+1});
 assert.equal(active.coachStatus,'active');
 const inactive=resolve({...president,...coach,coach_last_access:now-COACH_IDLE_SECONDS});
 assert.equal(inactive.formalCoach,'c');assert.equal(inactive.coachStatus,'inactive');
 assert.equal(inactive.coachAccount,null);
 assert.deepEqual(capabilitiesFor(inactive,'c'),[]);
 assert.ok(!capabilitiesFor(inactive,'p').includes('tactics'));
});
test('disabled accounts cannot act and missing or impossible evidence fails closed',()=>{
 const disabled=resolve({...president,president_eligible:0});
 assert.equal(disabled.formalPresident,'p');assert.equal(disabled.coachAccount,null);
 const ineligible=resolve({...president,...coach,coach_eligible:0});
 assert.equal(ineligible.formalCoach,'c');assert.equal(ineligible.coachAccount,null);
 for(const patch of [{coach_last_access:null},{coach_last_access:now+1},{contract_generation:'stale'},
  {contract_version:0},{start_season:2},{start_day:2},{end_season:0},{coach_account:'p'}]){
  assert.throws(()=>resolve({...president,...coach,...patch}),{code:'club_role_authority_unavailable'});
 }
});

test('verified negotiated successor reserves the job but cannot act before next season',()=>{
 const next={...vacant,...president,...coach,start_season:2,end_season:3,successor_ready:1};
 const boundary={...world,day:56};
 assert.equal(resolveClubAuthority(next,boundary,now).formalCoach,'c');
 assert.equal(resolveClubAuthority(next,boundary,now).coachAccount,null);
 assert.throws(()=>resolveClubAuthority({...next,successor_ready:0},boundary,now));
 assert.equal(resolveClubAuthority(next,{...world,seasonNumber:2},now).coachAccount,'c');
});
