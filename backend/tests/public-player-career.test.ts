import assert from 'node:assert/strict';
import {test} from 'node:test';
import {projectCareerMilestones} from '../src/public-player-career.ts';
import type {WorldV1} from '../src/types.ts';
const generation='550e8400-e29b-41d4-a716-446655440000';
const world:WorldV1={schemaVersion:1,generation,revision:12,seasonNumber:3,day:1,phase:'active'};
test('#952 exact observed facts and existing retirement authority',()=>{
 const f={pro_season:1,pro_age:38,pro_time:1700000000,pro_generation:generation,
 retired_season:2,retired_age:40,retired_time:1700000100,retired_generation:generation,legacy_retirement:2,legacy_tick_min:112,legacy_tick_max:112};
 assert.deepEqual(projectCareerMilestones(f,{age:40,career_status:'retired'},world),{
 turnedPro:{season:1,age:38,occurredAt:1700000000},retired:{season:2,age:40,occurredAt:1700000100}});
 assert.equal(projectCareerMilestones(f,{age:40,career_status:'active'},world).retired,null);
 assert.deepEqual(projectCareerMilestones({...f,legacy_tick_max:168},{age:40,career_status:'retired'},world).retired,{season:null,age:null,occurredAt:null});
});
test('#952 legacy unknown and opening evidence, no invented exact time',()=>{
 const p={age:40,career_status:'retired'};
 assert.deepEqual(projectCareerMilestones({legacy_opening:1,legacy_initial_age:38,legacy_retirement:2},p,world),
 {turnedPro:{season:1,age:38,occurredAt:null},retired:{season:2,age:40,occurredAt:null}});
 assert.deepEqual(projectCareerMilestones({},p,world),{turnedPro:null,retired:{season:null,age:null,occurredAt:null}});
 assert.equal(projectCareerMilestones({legacy_opening:1,legacy_initial_age:18},{age:18,career_status:'active'},{...world,seasonNumber:1,day:0,phase:'preparing'}).turnedPro,null);
});
