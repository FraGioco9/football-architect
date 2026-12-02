/** #855 focused local native-D1 boundary rehearsal. The actual genesis and
 * Coach journal writer are used. Synthetic Season 1 clock/cohort, deliberately
 * not an enrolled rewards season or full 56-day sporting archive rehearsal.
 * No remote D1, reset, trigger bypass or fabricated reward completion. */
import {expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {fundOpeningFixture} from './fixtures/opening-funding.ts';
import {seedUnifiedOperator} from './fixtures/unified-operator.ts';
import {createOpaqueToken,digestOpaqueToken} from '../src/session-tokens.ts';
import {loadApprovedSnapshot} from '../src/approved-season-one.ts';
import {readWorld} from '../src/world-repository.ts';
import {hashText} from '../src/auth.ts';
import {canonicalHash} from '../src/catalogue-snapshot.ts';
import {payrollCompletionV1} from '../src/economic-evidence-codec.mjs';
import {sendCoachInvitation} from '../src/club-coach-invitation-commands.ts';
import {executeCoachNewTermAcceptance} from '../src/club-coach-invitation-plans.ts';
import {readClubAuthority} from '../src/club-role-authority.ts';
import {economicAssert,provisionWallet,postFreshCoachSettlement,reconcileEconomy} from '../src/economic-ledger.ts';
import {coachPaydayIdentity,createCoachPaydaySeal} from '../src/club-coach-payday-policy.ts';
import {coachJournalDraft} from '../src/club-coach-posting-policy.ts';
import {executeCoachSeasonBoundary,prepareCoachBoundariesForArchive} from '../src/club-coach-boundary-plans.ts';
import {prepareCoachSeasonBoundaryGuards} from '../src/club-coach-calendar-guards.ts';
import {disableCoachRenewal} from '../src/club-coach-non-economic-commands.ts';

it('requires final Coach receipts, preserves fixed wages, resumes four-term boundary groups and holds unfunded renewal',async()=>{
 const bindings=env as any,db=bindings.DB as Database;
 await applyD1Migrations(db,bindings.TEST_MIGRATIONS);
 const q=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args);
 const now=1000000,opened=now-605000,signed=opened+10;
 const initial=await readWorld(db);
 expect(initial).toMatchObject({seasonNumber:0,day:0,revision:0,phase:'unstarted'});
 expect(await q('SELECT COUNT(*) AS n FROM economic_transactions').first()).toEqual({n:0});
 await fundOpeningFixture(db,opened);
 const {generation}=initial,approved=await loadApprovedSnapshot();
 const clubs=[...new Set(approved.bindings.filter(b=>!b.competitionId.startsWith('int-')).flatMap(b=>b.clubIds))].sort().slice(0,6);
 expect(clubs).toHaveLength(6);
 const admin=(await seedUnifiedOperator(db,'coach-boundary','coach-boundary@example.invalid',now-5,createOpaqueToken())).session;
 const access=()=>[economicAssert(db,'SELECT 1')]; // fixture-only setup, not command access
 const config=(await q('SELECT active_version FROM economic_control WHERE id=1').first<{active_version:string}>())!.active_version;
 const account=async(id:string)=>{
  await q("INSERT INTO player_accounts(id,email_normalized,password_verifier,credential_version,email_verified_at,status,created_at,updated_at) VALUES(?,?, 'synthetic',1,?,'active',?,?)",id,id+'@example.invalid',opened,opened,opened).run();
 };
 await account('boundary-alternate');
 type BoundaryTerm={id:string;clubKey:string;coachId:string;presidentId:string;salary:number;autoRenew:number;lastAccess:number;pending:string|null};
 const terms:BoundaryTerm[]=[];
 for(let index=0;index<clubs.length;index++){
  const clubKey=clubs[index],coachId='boundary-coach-'+index,presidentId='boundary-president-'+index;
  const id=crypto.randomUUID(),invitation=crypto.randomUUID(),salary=index===4?60000:2;
  const autoRenew=index!==2&&index!==5?1:0,lastAccess=index===3?now-604800:now-10;
  await account(coachId);await account(presidentId);
  await provisionWallet(db,coachId,opened,access());
  await db.batch([
   q("INSERT INTO club_license_state VALUES(?,?,1,?,'admin')",clubKey,presidentId,opened),
   q(`INSERT INTO club_coach_invitations
    (id,club_key,inviter_id,candidate_id,license_version,generation,kind,initial_seasons,annual_salary_base,auto_renew,created_at,expires_at)
    VALUES(?,?,?,?,1,?,'appointment',1,?,?,?,?)`,invitation,clubKey,presidentId,coachId,generation,salary,autoRenew,signed-1,signed-1+604800),
   q("UPDATE club_coach_invitations SET status='accepted',resolved_at=? WHERE id=?",signed,invitation),
   q(`INSERT INTO club_coach_contracts
    (id,club_key,coach_id,invitation_id,generation,signed_at,start_season,start_day,first_payday_tick,initial_seasons,end_season,annual_salary_base,auto_renew)
    VALUES(?,?,?,?,?,?,1,1,28,1,1,?,?)`,id,clubKey,coachId,invitation,generation,signed,salary,autoRenew),
   q('INSERT INTO account_game_activity VALUES(?,?)',coachId,lastAccess)
  ]);
  let pending:string|null=null;
  if(index<2){
   pending=crypto.randomUUID();const created=index===0?now-20:now-604801;
   await q(`INSERT INTO club_coach_invitations
    (id,club_key,inviter_id,candidate_id,license_version,generation,kind,expected_contract_id,expected_contract_version,
     initial_seasons,annual_salary_base,auto_renew,created_at,expires_at)
    VALUES(?,?,?,'boundary-alternate',1,?,'replacement',?,1,1,2,0,?,?)`,pending,clubKey,presidentId,generation,id,created,created+604800).run();
  }
  terms.push({id,clubKey,coachId,presidentId,salary,autoRenew,lastAccess,pending});
 }
 // Synthetic clock only; do not claim an enrolled sporting season or invent
 // its reward/payroll completion. The actual Coach source guards stay enabled.
 await db.batch([
  q('INSERT INTO seasons(season_number,generation,participants_hash,rules_hash,snapshot_json,created_at) VALUES(1,?,?,?,?,?)',generation,approved.participantsHash,approved.rulesHash,JSON.stringify(approved),signed),
  q("UPDATE world_state SET season_number=1,day=28,phase='active',revision=1 WHERE id=1")
 ]);
 const settle=async(term:BoundaryTerm,day:28|56,at:number)=>{
  const identity=coachPaydayIdentity(term.id,generation,{season:1,day});
  const seal=createCoachPaydaySeal({version:1,lastAccessAt:term.lastAccess,cutoffAt:at,annualSalaryBase:term.salary,day});
  const payload=JSON.stringify(seal);
  const event=q(`INSERT INTO club_coach_events
   (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
   VALUES(?,?,?,?,?,NULL,'system:coach-payroll','payday_sealed',?,1,?,?,?)`,
   identity.sealId,identity.sealId,await hashText(JSON.stringify([identity.sealId,at,payload])),term.clubKey,term.id,generation,day,at,payload);
  const receipt=q(`INSERT INTO club_coach_settlements
   (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,activity_cutoff_at,inactive,transaction_id,occurred_at)
   VALUES(?,?,?,'payday',?,1,?,?,?,?,?,${seal.amountBase===0?'NULL':'(SELECT id FROM economic_transactions WHERE business_key=?)'},?)`,
   identity.receiptId,term.id,identity.sealId,generation,day,term.coachId,seal.amountBase,at,seal.inactive,...(seal.amountBase===0?[]:[identity.businessKey]),at);
  const pre=economicAssert(db,"SELECT 1 FROM world_state WHERE id=1 AND generation=? AND season_number=1 AND day=? AND phase='active'",[generation,day]);
  const proof=economicAssert(db,'SELECT 1 FROM club_coach_verified_paydays WHERE id=? AND event_id=?',[identity.receiptId,identity.sealId]);
  if(seal.amountBase===0)await db.batch([...access(),pre,event,receipt,proof]);
  else await postFreshCoachSettlement(db,coachJournalDraft({kind:'payday',contractId:term.id,eventId:identity.sealId,clubKey:term.clubKey,coachId:term.coachId,amountBase:seal.amountBase,generation,season:1,day}),
   {actorId:'system:coach-payroll',configVersion:config},{access:access(),preconditions:[pre],beforePosting:[event],afterPosting:[receipt,proof]},at);
 };
 for(const term of terms)await settle(term,28,now-2);
 await q("UPDATE world_state SET day=56,revision=2 WHERE id=1").run();
 const world=await readWorld(db),input=(id:string)=>({contractId:id,generation,season:1,revision:world.revision});
 const state=async()=>Promise.all(['club_coach_contracts','club_coach_events','club_coach_invitations','club_coach_settlements','inbox_messages','economic_transactions','economic_available_balances','payroll_runs','payroll_run_milestones'].map(async name=>(await q('SELECT * FROM '+name+' ORDER BY 1').all()).results));
 for(const term of terms.slice(0,4))await settle(term,56,now);
 const incomplete=await state();
 await expect(prepareCoachBoundariesForArchive(db,admin,world,now)).rejects.toMatchObject({code:'coach_payday_pending'});
 expect(await state()).toEqual(incomplete);
 await settle(terms[4],56,now);
 await settle(terms[5],56,now);
 expect(await q('SELECT COUNT(*) AS n FROM club_coach_verified_paydays').first()).toEqual({n:12});
 // Separate sixth club: genuine natural expiry with a distinct signed
 // successor at the same compensation. The synthetic non-enrolled season
 // has no player contracts; construct the canonical empty player-run
 // digests for cutoff evidence, not a fictional reward completion.
 const renewal=terms[5];
 await q("UPDATE player_accounts SET username='boundary_successor' WHERE id=?",renewal.coachId).run();
 const makeSession=async(id:string)=>{
  const digest=await digestOpaqueToken(createOpaqueToken()),csrfDigest=await digestOpaqueToken(createOpaqueToken());
  await q('INSERT INTO player_sessions(token_digest,account_id,credential_version,csrf_digest,created_at,last_seen_at,expires_at) VALUES(?,?,1,?,?,?,?)',digest,id,csrfDigest,now,now,now+3600).run();
  return {actor:{id},digest,csrfDigest};
 };
 const president=await makeSession(renewal.presidentId),candidate=await makeSession(renewal.coachId);
 const offer=await sendCoachInvitation(db,president,renewal.clubKey,'boundary_successor',
  {initialSeasons:2,annualSalaryBase:renewal.salary,autoRenew:false},crypto.randomUUID(),now,'renewal');
 const key=crypto.randomUUID(),beforeCutoff=await state();
 await expect(executeCoachNewTermAcceptance(db,president,offer.invitationId,key,now)).rejects.toMatchObject({code:'coach_invitation_not_found'});
 await expect(executeCoachNewTermAcceptance(db,candidate,offer.invitationId,key,now)).rejects.toMatchObject({code:'coach_payday_pending'});
 expect(await state()).toEqual(beforeCutoff);
 const runId='coach-boundary-empty:'+renewal.clubKey;
 const sourceHash=await canonicalHash({contracts:[],mandates:[]}),seal=await canonicalHash({sourceHash,allocations:[]});
 expect(await q('SELECT COUNT(*) AS n FROM player_signed_contracts WHERE club_key=?',renewal.clubKey).first()).toEqual({n:0});
 await db.batch([q('INSERT INTO payroll_runs VALUES(?,?,?,?,?,?,?,?)',runId,generation,1,56,renewal.clubKey,world.revision,config,sourceHash),
  q("INSERT INTO payroll_run_milestones VALUES(?,'sealed',?)",runId,seal)]);
 const sealedOnly=await state();
 await expect(executeCoachNewTermAcceptance(db,candidate,offer.invitationId,key,now)).rejects.toMatchObject({code:'coach_payday_pending'});
 expect(await state()).toEqual(sealedOnly);
 const completed=await canonicalHash(payrollCompletionV1({runId,seal,plannedCc:0,paidCc:0,arrearsCc:0,receipts:[]}));
 await q("INSERT INTO payroll_run_milestones VALUES(?,'completed',?)",runId,completed).run();
 const funded=await state();
 const successor=await executeCoachNewTermAcceptance(db,candidate,offer.invitationId,key,now);
 expect(successor).toMatchObject({invitationId:offer.invitationId,kind:'accepted'});
 expect(successor.contractId).not.toBe(renewal.id);
 expect(await q('SELECT annual_salary_base,closed_at,close_reason,version FROM club_coach_contracts WHERE id=?',renewal.id).first())
  .toEqual({annual_salary_base:renewal.salary,closed_at:now,close_reason:'expired',version:2});
 expect(await q('SELECT annual_salary_base,coach_id,start_season,start_day,end_season,first_payday_tick,version,closed_at FROM club_coach_contracts WHERE id=?',successor.contractId).first())
  .toEqual({annual_salary_base:renewal.salary,coach_id:renewal.coachId,start_season:2,start_day:1,end_season:3,first_payday_tick:84,version:1,closed_at:null});
 expect(await q("SELECT COUNT(*) AS n FROM club_coach_settlements WHERE contract_id=? AND kind IN ('resignation','dismissal')",renewal.id).first()).toEqual({n:0});
 const authority=(await readClubAuthority(db,renewal.clubKey,now)).authority;
 expect(authority.formalCoach).toBe(renewal.coachId);expect(authority.coachAccount).toBeNull();
 const accepted=await state();
 expect(accepted[5]).toEqual(funded[5]);expect(accepted[6]).toEqual(funded[6]);
 expect(await executeCoachNewTermAcceptance(db,candidate,offer.invitationId,key,now+1)).toEqual(successor);
 expect(await state()).toEqual(accepted);
 const before=await state();
 await expect(executeCoachSeasonBoundary(db,admin,{...input(terms[0].id),revision:world.revision-1},now)).rejects.toThrow();
 expect(await state()).toEqual(before);
 const journal=before[5],balances=before[6];
 // First invocation completes four terms, but cannot certify the cohort.
 await expect(prepareCoachBoundariesForArchive(db,admin,world,now)).rejects.toMatchObject({code:'coach_season_boundary_pending'});
 const row=async(id:string)=>q('SELECT end_season,annual_salary_base,version,closed_at,close_reason,renewal_disabled_at FROM club_coach_contracts WHERE id=?',id).first();
 for(const term of terms.slice(0,2))expect(await row(term.id)).toEqual({end_season:2,annual_salary_base:2,version:2,closed_at:null,close_reason:null,renewal_disabled_at:null});
 expect(await row(terms[2].id)).toMatchObject({end_season:1,annual_salary_base:2,version:2,closed_at:now,close_reason:'expired'});
 expect(await row(terms[3].id)).toMatchObject({end_season:1,annual_salary_base:2,version:3,closed_at:now,close_reason:'expired',renewal_disabled_at:now});
 expect(await q('SELECT status FROM club_coach_invitations WHERE id=?',terms[0].pending).first()).toEqual({status:'cancelled'});
 expect(await q('SELECT status FROM club_coach_invitations WHERE id=?',terms[1].pending).first()).toEqual({status:'expired'});
 expect(await q("SELECT COUNT(*) AS n FROM inbox_messages WHERE template_key IN ('coach.invitation_cancelled','coach.invitation_expired')").first()).toEqual({n:4});
 const partial=await state();
 expect(await executeCoachSeasonBoundary(db,admin,input(terms[0].id),now+1)).toEqual({contractId:terms[0].id,kind:'renewed',endSeason:2});
 expect(await state()).toEqual(partial);
 // Full current-season compensation was affordable, but the next year's
 // nominal commitment is not: 100000 opening - 60000 payroll = 40000.
 expect(await q('SELECT available_cc FROM economic_available_balances WHERE id=?','club:'+terms[4].clubKey).first()).toEqual({available_cc:40000});
 await expect(prepareCoachBoundariesForArchive(db,admin,world,now+1)).rejects.toMatchObject({code:'coach_renewal_funding_unproven'});
 expect(await state()).toEqual(partial);
 expect(await row(terms[4].id)).toMatchObject({end_season:1,annual_salary_base:60000,version:1,closed_at:null,renewal_disabled_at:null});
 // Explicit authenticated opt-out (not an automatic reaction to funding)
 // permits natural expiry; the original agreed salary remains untouched.
 const digest=await digestOpaqueToken(createOpaqueToken()),csrfDigest=await digestOpaqueToken(createOpaqueToken());
 await q('INSERT INTO player_sessions(token_digest,account_id,credential_version,csrf_digest,created_at,last_seen_at,expires_at) VALUES(?,?,1,?,?,?,?)',digest,terms[4].coachId,csrfDigest,now,now,now+3600).run();
 await disableCoachRenewal(db,{actor:{id:terms[4].coachId},digest,csrfDigest},terms[4].id,1,now+2);
 await db.batch(await prepareCoachBoundariesForArchive(db,admin,world,now+3));
 await db.batch(await prepareCoachSeasonBoundaryGuards(db,world));
 expect(await row(terms[4].id)).toMatchObject({end_season:1,annual_salary_base:60000,version:3,closed_at:now+3,close_reason:'expired',renewal_disabled_at:now+2});
 const done=await state();
 expect(done[5]).toEqual(journal);expect(done[6]).toEqual(balances);
 await db.batch(await prepareCoachBoundariesForArchive(db,admin,world,now+4));
 expect(await state()).toEqual(done);
 expect(await readWorld(db)).toEqual(world);
 expect(await q('SELECT COUNT(*) AS n FROM season_archives').first()).toEqual({n:0});
 expect((await reconcileEconomy(db,access())).ok).toBe(true);
 expect((await q('PRAGMA foreign_key_check').all()).results).toEqual([]);
},120_000);
