import {beforeAll,it,expect} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {readWorld} from '../src/world-repository.ts';
import {loadApprovedSnapshot} from '../src/approved-season-one.ts';
import {PROGRESSION_ATTRIBUTES} from '../src/domain/progression/attribute-xp.ts';
import {reconcileTrainingLifecyclePage} from '../src/domain/progression/training-configuration-repository.ts';
import {readPrivateTraining} from '../src/domain/progression/training-read-api.ts';
import {savePrivateTraining} from '../src/domain/progression/training-save-api.ts';
import {parseTrainingSaveRequest} from '../src/domain/progression/training-save-request.ts';

const bindings=env as any,db=bindings.DB as Database;
const now=Math.floor(Date.now()/1000);
// Dedicated runtime file: previous training tests deliberately share their
// file-level fixture state. Apply the real migration chain in this suite's
// disposable D1 binding; never reset or delete another test's state.
beforeAll(async()=>{await applyD1Migrations(db,bindings.TEST_MIGRATIONS);});

function saveInput(view:Awaited<ReturnType<typeof readPrivateTraining>>,key:string,program?:string){
 if(view.configuration.status!=='ready')throw Error('fixture not ready');
 const groups=view.configuration.groups!.map(({id,name,program})=>({id,name,program}));
 const customId='custom-finishing';
 const nextGroups=program?[...groups.filter(g=>g.id!==customId),{id:customId,name:'Extra',program}]:groups;
 return parseTrainingSaveRequest({expectedVersion:view.version.token,configuration:{
  groups:nextGroups,
  assignments:view.configuration.assignments!
 }},key);
}

/** D13-I08 native scale rehearsal: disposable Worker/D1 test only.
 * Seed canonical contract/roster rows with synthetic payloads, not an actual
 * opening-world operation or official event. Measure the bounded recovery
 * calls and a representative authorized read/Save separately from seeding.
 * No production latency SLA, no remote access or temporal F4 certification. */
it('D13 native scale: 256 clubs and 6400 effective members, bounded sweep/replay and authorized Save',async()=>{
 const initialWorld=await readWorld(db),snapshot=await loadApprovedSnapshot();
 const clubs=[...new Set(snapshot.bindings.filter(b=>!b.competitionId.startsWith('int-')).flatMap(b=>b.clubIds))].sort();
 expect(clubs).toHaveLength(256);
 const total=clubs.length*25,started=performance.now();
 const scalar=async(sql:string,...args:unknown[])=>{
  const row=await db.prepare(sql).bind(...args).first<{n:number}>();
  if(!row||!Number.isSafeInteger(row.n))throw Error('invalid scale count');
  return row.n;
 };
 // Require a clean, independently migrated file-level fixture. Do not count
 // unrelated pre-existing rows as benchmark evidence.
 expect(await scalar('SELECT COUNT(*) n FROM generated_players')).toBe(0);
 const actor='d13-scale-president',digest='c'.repeat(64),csrfDigest='d'.repeat(64);
 const session={actor:{id:actor},digest,csrfDigest};
 await db.prepare('INSERT INTO player_accounts(id,email_normalized,password_verifier,credential_version,email_verified_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
  .bind(actor,actor+'@example.invalid','fixture',1,now-100,'active',now-100,now-100).run();
 await db.prepare('INSERT INTO player_sessions(token_digest,account_id,credential_version,csrf_digest,created_at,last_seen_at,expires_at) VALUES(?,?,?,?,?,?,?)')
  .bind(digest,actor,1,csrfDigest,now-100,now-10,now+3600).run();
 await db.prepare('INSERT INTO club_license_state(club_key,account_id,version,updated_at,updated_by) VALUES(?,?,1,?,?)')
  .bind(clubs[0],actor,now,actor).run();
 const payload=JSON.stringify({first_name:'Scale',last_name:'Player',nationality:'ITA',primary_position:'ST',secondary_positions:['RW'],height_cm:180,preferred_foot:'right',age:18,initial_age:18,development_aptitude:60,retirement_age:38,career_status:'active',attributes:Object.fromEntries(PROGRESSION_ATTRIBUTES.map(a=>[a,60]))});
 // At most four clubs and twelve prepared statements per seed batch, with
 // 25 players and signed contracts per club. Seed time is not API time.
 for(let offset=0;offset<clubs.length;offset+=4){
  const statements=clubs.slice(offset,offset+4).flatMap((club,index)=>{
   const batch=crypto.randomUUID(),base=20000+(offset+index)*25;
   return [
    db.prepare(`INSERT INTO player_generation_drafts(id,world_generation,season_number,account_id,options_json,candidates_json,count,seed,status,created_at,expires_at,committed_at)
     VALUES(?,?,0,'d13-scale-fixture','{}','[]',25,'scale','committed',1,3,2)`).bind(batch,initialWorld.generation),
    db.prepare(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<25)
     INSERT INTO generated_players(id,batch_id,world_generation,entry_season,payload_json,created_at)
     SELECT ?+n,?,?,0,?,2 FROM seq`).bind(base,batch,initialWorld.generation,payload),
    db.prepare(`INSERT INTO player_signed_contracts(player_id,world_generation,club_key,signed_at_ms,start_tick,duration_seasons,scheduled_end_tick,annual_salary_cc,minimum_cc,reference_cc,maximum_cc,policy_version,ai_demand_cc,signing_key)
     SELECT id,world_generation,?,?,0,1,56,125,40,100,200,'contract-draft-v1',125,'d13-scale-'||id
     FROM generated_players WHERE batch_id=? ORDER BY id`).bind(club,now*1000,batch)
   ];
  });
  await db.batch(statements);
 }
 expect(await scalar('SELECT COUNT(*) n FROM generated_players')).toBe(total);
 expect(await scalar('SELECT COUNT(*) n FROM player_signed_contracts WHERE world_generation=?',initialWorld.generation)).toBe(total);
 await db.prepare('INSERT INTO seasons(season_number,generation,participants_hash,rules_hash,snapshot_json,created_at) VALUES(1,?,?,?,?,?)')
  .bind(initialWorld.generation,snapshot.participantsHash,snapshot.rulesHash,JSON.stringify(snapshot),now).run();
 await db.prepare("UPDATE world_state SET season_number=1,day=8,phase='active',revision=revision+1 WHERE id=1").run();
 const world=await readWorld(db),seedMs=Math.round(performance.now()-started);
 const revisions=()=>scalar('SELECT COUNT(*) n FROM club_training_revisions WHERE generation=?',world.generation);
 const receipts=()=>scalar('SELECT COUNT(*) n FROM club_training_save_receipts WHERE generation=?',world.generation);
 expect(await revisions()).toBe(0);
 async function sweep(changed:boolean){
  let cursor:string|null=null,pages=0,members=0,maxPageMs=0;
  const seen:string[]=[],start=performance.now();
  do{
   const begin=performance.now();
   const page:Awaited<ReturnType<typeof reconcileTrainingLifecyclePage>>=await reconcileTrainingLifecyclePage(db,world,cursor,4);
   maxPageMs=Math.max(maxPageMs,performance.now()-begin);
   expect(page.totalClubs).toBe(clubs.length);
   expect(page.clubs).toHaveLength(4);
   for(const club of page.clubs){
    expect(club.members).toBe(25);expect(club.revision).toBe(0);expect(club.changed).toBe(changed);
    seen.push(club.clubKey);members+=club.members;
   }
   expect(++pages).toBeLessThanOrEqual(64);
   cursor=page.nextClubKey;
  }while(cursor!==null);
  expect(seen).toEqual(clubs);expect(members).toBe(total);expect(pages).toBe(64);
  return {pages,ms:Math.round(performance.now()-start),maxPageMs:Math.round(maxPageMs)};
 }
 const initialization=await sweep(true);
 expect(await revisions()).toBe(clubs.length);
 expect(await scalar(`SELECT COUNT(DISTINCT json_extract(j.value,'$.playerId')) n FROM club_training_revisions r,json_each(r.config_json,'$.assignments') j WHERE r.generation=?`,world.generation)).toBe(total);
 const replay=await sweep(false);
 expect(await revisions()).toBe(clubs.length);
 expect(await receipts()).toBe(0);
 const readStart=performance.now(),view=await readPrivateTraining(db,session,clubs[0],now);
 const readMs=Math.round(performance.now()-readStart);
 expect(view.authority.canEdit).toBe(true);
 expect(view.roster).toHaveLength(25);
 expect(view.configuration.status).toBe('ready');
 expect(view.configuration.assignments).toHaveLength(25);
 expect(await revisions()).toBe(clubs.length);expect(await receipts()).toBe(0);
 const input=saveInput(view,crypto.randomUUID(),'Passing');
 const requestBytes=new TextEncoder().encode(JSON.stringify({expectedVersion:input.expectedVersion,configuration:input.configuration})).byteLength;
 const responseBytes=new TextEncoder().encode(JSON.stringify(view)).byteLength;
 expect(requestBytes).toBeLessThanOrEqual(256*1024);
 const saveStart=performance.now(),saved=await savePrivateTraining(db,session,clubs[0],now,input);
 const saveMs=Math.round(performance.now()-saveStart);
 expect(saved.save).toEqual({status:'saved',replayed:false});
 expect(saved.training.roster).toHaveLength(25);
 expect((await savePrivateTraining(db,session,clubs[0],now,input)).save).toEqual({status:'saved',replayed:true});
 expect(await revisions()).toBe(clubs.length+1);expect(await receipts()).toBe(1);
 expect(await readWorld(db)).toEqual(world);
 expect(await scalar('SELECT COUNT(*) n FROM club_training_frozen_sessions WHERE generation=?',world.generation)).toBe(0);
 console.info('D13 native scale rehearsal '+JSON.stringify({clubs:clubs.length,players:total,seedMs,initialization,replay,readMs,saveMs,requestBytes,responseBytes}));
},180000);
