// #952 — disposable native D1, one scenario; never reset or disable immutable triggers.
import {beforeAll,it,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {seedUnifiedOperator} from './fixtures/unified-operator.ts';
import {readWorld} from '../src/world-repository.ts';
import {prepareSeason} from '../src/commands.ts';
import {loadApprovedSnapshot} from '../src/approved-season-one.ts';
import {initializeAdministrativeEvents} from '../src/admin-calendar-initialize.ts';
import {advanceAdministrativeClockLineupV1} from '../src/admin-calendar-clock-lineup-v1.ts';
import {previewPlayerGeneration,commitPlayerGeneration} from '../src/players-generation-command.ts';
import {readPublicPlayer} from '../src/public-players-read.ts';
import {prepareSportingReset} from '../src/sporting-reset-preview.ts';
const bindings=env as any,db=bindings.DB as Database;
beforeAll(async()=>{await applyD1Migrations(db,bindings.TEST_MIGRATIONS)});
it('records official activation, active generation and replay on the native D1 chain, fences reset',async()=>{
 const now=Math.floor(Date.now()/1000);
 const {session}=await seedUnifiedOperator(db,'career-milestones-operator','career-milestones@example.invalid',now,'9'.repeat(64));
 let world=await readWorld(db);
 const cmd=()=>({expectedGeneration:world.generation,expectedRevision:world.revision});
 const events=async()=>(await db.prepare('SELECT player_id,kind,generation,season_number,age,occurred_at FROM player_career_milestones ORDER BY player_id').all<{player_id:number;kind:string;generation:string;season_number:number;age:number;occurred_at:number}>()).results;
 const generate=async(seed:string)=>{
  const draft=await previewPlayerGeneration(db,session,{options:{count:1,seed,primaryNationality:'ITA',primaryPosition:'ST'}},now);
  const input={draftId:draft.draftId,confirmation:'GENERATE PLAYERS'};
  await commitPlayerGeneration(db,session,input,now);
  const row=await db.prepare('SELECT id,payload_json FROM generated_players WHERE batch_id=?').bind(draft.draftId).first<{id:number;payload_json:string}>();
  if(!row)throw Error('Missing committed footballer');
  return {id:row.id,age:JSON.parse(row.payload_json).age,input};
 };
 const opening=await generate('career-opening');
 expect(await events()).toEqual([]);
 expect((await readPublicPlayer(db,opening.id)).player.careerMilestones).toEqual({turnedPro:{season:0,age:opening.age,occurredAt:now,dateSource:'creation'},retired:null});
 world=(await prepareSeason(db,session,cmd(),'career-prepare-0001',await loadApprovedSnapshot(),now)).world;
 const preparing=await generate('career-preparing');
 expect(await events()).toEqual([]);
 expect((await readPublicPlayer(db,opening.id)).player.careerMilestones.turnedPro).toEqual({season:0,age:opening.age,occurredAt:now,dateSource:'creation'});
 expect((await readPublicPlayer(db,preparing.id)).player.careerMilestones.turnedPro).toBeNull();
 world=(await initializeAdministrativeEvents(db,session,cmd(),'career-init-0001',now)).world;
 const start=cmd(),before=Math.floor(Date.now()/1000);
 const result=await advanceAdministrativeClockLineupV1(db,session,'start',start,'career-start-0001',now);
 world=result.world;
 expect(world).toMatchObject({seasonNumber:1,day:1,phase:'active'});
 const first=await events();
 expect(first).toHaveLength(2);
 expect(first.map(e=>[e.player_id,e.kind,e.season_number,e.age,e.generation])).toEqual([opening,preparing].map(p=>[p.id,'turned_pro',1,p.age,world.generation]));
 expect(first[0].occurred_at).toBe(first[1].occurred_at);
 expect(first[0].occurred_at).toBeGreaterThanOrEqual(before);
 expect(first[0].occurred_at).toBeLessThanOrEqual(Math.floor(Date.now()/1000));
 expect(await advanceAdministrativeClockLineupV1(db,session,'start',start,'career-start-0001',now)).toEqual(result);
 expect(await events()).toEqual(first);
 const entrant=await generate('career-active');
 const all=await events();
 expect(all).toHaveLength(3);
 expect(all[2]).toMatchObject({player_id:entrant.id,kind:'turned_pro',generation:world.generation,season_number:1,age:entrant.age});
 expect((await commitPlayerGeneration(db,session,entrant.input,now)).alreadyCommitted).toBe(true);
 expect(await events()).toEqual(all);
 for(const event of all){
  const detail=await readPublicPlayer(db,event.player_id);
  expect(detail.player.careerMilestones).toEqual({turnedPro:{season:1,age:event.age,occurredAt:event.occurred_at},retired:null});
  expect(detail.player.clubKey).toBeNull();
  expect(detail.player).not.toHaveProperty('retirement_age');
 }
 await expect(prepareSportingReset(db,session,now)).rejects.toMatchObject({status:409});
 await expect(db.prepare("UPDATE world_state SET generation=?,revision=0,season_number=0,day=0,phase='unstarted' WHERE id=1").bind(crypto.randomUUID()).run()).rejects.toThrow();
 expect(await readWorld(db)).toEqual(world);
 expect(await events()).toEqual(all);
 const preview=()=>previewPlayerGeneration(db,session,{options:{count:1}},now);
 const approval=(draft:{draftId:string})=>({draftId:draft.draftId,confirmation:'GENERATE PLAYERS'});
 const pending=await preview();
 // Close the season after preflight, immediately before the real D1 write batch.
 const racingDb:Database={
  prepare:sql=>db.prepare(sql),
  async batch(statements){
   await db.prepare("UPDATE world_state SET day=56,phase='closed',revision=revision+1 WHERE id=1").run();
   return db.batch(statements);
  }
 };
 const conflict={status:409,code:'players_season_closed'};
 await expect(commitPlayerGeneration(racingDb,session,approval(pending),now)).rejects.toMatchObject(conflict);
 const closedPreview=await preview();
 await expect(commitPlayerGeneration(db,session,approval(closedPreview),now)).rejects.toMatchObject(conflict);
 for(const draft of [pending,closedPreview]){
  expect(await db.prepare('SELECT status FROM player_generation_drafts WHERE id=?').bind(draft.draftId).first()).toEqual({status:'preview'});
  expect(await db.prepare('SELECT COUNT(*) AS n FROM generated_players WHERE batch_id=?').bind(draft.draftId).first()).toEqual({n:0});
 }
 expect((await commitPlayerGeneration(db,session,entrant.input,now)).alreadyCommitted).toBe(true);
 expect(await events()).toEqual(all);
});
