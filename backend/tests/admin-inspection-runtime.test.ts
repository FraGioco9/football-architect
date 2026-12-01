import {beforeAll,expect,it} from 'vitest';
import {env} from 'cloudflare:workers';
import {applyD1Migrations} from 'cloudflare:test';
import type {Database} from '../src/database.ts';
import {economicAssert,provisionClubAccounts} from '../src/economic-ledger.ts';
import {economyAmountArc2,economySummaryArc2,economyReconciliationArc2,economyClubsArc2,economyLedgerArc2,splitEconomyDenomination} from '../src/arc-economy-projection.ts';
import {parseResetScopes,previewAdminReset,readAdminEconomySummary,readAdminEconomyReconciliation,parseEconomyMonitoringSeason,parseEconomyPage,readAdminEconomyClubs,readAdminEconomyLedger} from '../src/admin-inspection.ts';
const binding=env as any,db=binding.DB as Database;
const access=()=>[economicAssert(db,'SELECT 1')]; // trusted isolated fixture only
beforeAll(async()=>{await applyD1Migrations(db,binding.TEST_MIGRATIONS)});
it('validates exact reset scope and never executes a reset',async()=>{
 expect(parseResetScopes({scopes:['economy','sporting']})).toEqual(['sporting','economy']);
 for(const input of [{scopes:[]},{scopes:['sporting','sporting']},{scopes:['unknown']},{scopes:['sporting'],execute:true}])expect(()=>parseResetScopes(input)).toThrow();
 const before=await db.prepare('SELECT * FROM world_state').first();
 const preview=await previewAdminReset(db,access(),['sporting','players','contracts','economy']);
 expect(preview.executable).toBe(false);
 // #777: this inventory is contract-only even before 0041 is applied.
 // The same test runs on the full migration set after synchronization with #800.
 expect(preview.counts).not.toHaveProperty('player_club_affiliations');
 expect(preview.counts).toMatchObject({generated_players:0,player_signed_contracts:0,player_agent_mandates:0});
 expect(preview.blockers).toContain('preview_only');
 expect(preview.blockers).toContain('economic_history_protected');
 expect(await db.prepare('SELECT * FROM world_state').first()).toEqual(before);
 await expect(previewAdminReset(db,[],['sporting'])).rejects.toMatchObject({status:403});
});
it('distinguishes missing accounts from provisioned zero and never activates finance',async()=>{
 const empty=await readAdminEconomySummary(db,access());
 expect(empty.status).toBe('uninitialized');
 expect(empty.genesis).toMatchObject({status:'uninitialized',fundedClubs:null,issuedArc:null});
 expect(empty.rewards.rows).toHaveLength(4);
 expect(empty.rewards.rows.every(x=>x.creditedArc===null&&x.status==='uninitialized')).toBe(true);
 expect(empty.rewards.rows.reduce((sum,x)=>sum+Number(x.forecastArc),0)).toBe(4800000);
 expect(empty.payroll.rows.every(x=>x.earnedArc===null&&x.paidArc===null&&x.arrearsArc===null)).toBe(true);
 expect(empty.accounts.find(a=>a.kind==='CLUB_TREASURY')?.balanceArc).toBeNull();
 await provisionClubAccounts(db,1770000000,access());
 const provisioned=await readAdminEconomySummary(db,access());
 expect(provisioned.accounts.find(a=>a.kind==='CLUB_TREASURY')).toMatchObject({count:320,balanceArc:'0'});
 expect(provisioned.status).toBe('uninitialized');
 expect((await readAdminEconomyReconciliation(db,access())).status).toBe('uninitialized');
 expect(await db.prepare('SELECT * FROM economic_control').first()).toBeNull();
 await expect(readAdminEconomySummary(db,[])).rejects.toMatchObject({status:403});
});
it('reports the real 0039 generation blocker even when posting is frozen',async()=>{
 await db.prepare('INSERT INTO economic_policy_versions VALUES(?,?,?,?,?,?,?)').bind('synthetic-inspection',1770000000,'fixture',2400000,3000000,'{}','{}').run();
 await db.prepare('INSERT INTO economic_control VALUES(1,?,0)').bind('synthetic-inspection').run();
 const before=await db.prepare('SELECT * FROM economic_control').first();
 expect((await previewAdminReset(db,access(),['sporting'])).blockers).toContain('economic_generation_guard');
 const summary=await readAdminEconomySummary(db,access());
 expect(summary.status).toBe('frozen');
 expect(summary.genesis.status).toBe('unavailable');
 expect(summary.rewards.rows.every(x=>x.creditedArc===null)).toBe(true);
 await readAdminEconomyReconciliation(db,access());
 expect(await db.prepare('SELECT * FROM economic_control').first()).toEqual(before);
});

it('paginates the canonical club catalogue and redacted ledger, rejects unsafe or stale pagination',async()=>{
 const first=await readAdminEconomyClubs(db,access(),parseEconomyPage(new URLSearchParams(),'clubs'));
 expect(first.rows).toHaveLength(50);expect(first.pages).toBe(7);
 const last=await readAdminEconomyClubs(db,access(),parseEconomyPage(new URLSearchParams({page:'7',checkpoint:first.checkpoint}),'clubs'));
 expect(last.rows).toHaveLength(20);
 expect(()=>parseEconomyPage(new URLSearchParams({page:'2'}),'clubs')).toThrow();
 await expect(readAdminEconomyClubs(db,access(),parseEconomyPage(new URLSearchParams({page:'2',checkpoint:'0'.repeat(64)}),'clubs'))).rejects.toMatchObject({status:409});
 const ledger=await readAdminEconomyLedger(db,access(),parseEconomyPage(new URLSearchParams(),'ledger'));
 expect(ledger.rows).toEqual([]);expect(ledger.nextCursor).toBeNull();
});


it('#830 scales explicit accounting projections after canonical reads, retaining proof and null semantics',async()=>{
 const original=await readAdminEconomySummary(db,access()),before=JSON.stringify(original);
 const modern=economySummaryArc2(original);
 expect(modern.arcDenomination).toBe('arc-denomination-v2');
 expect(modern.world).toEqual(original.world);
 expect(modern.transactionCount).toBe(original.transactionCount);
 expect(modern.policyVersion).toBe(original.policyVersion);
 expect(modern.rewards.version).toBe(original.rewards.version);
 expect(modern.rewards.rows.map(x=>x.forecastArc)).toEqual(['676800000','1723200000','676800000','1723200000']);
 expect(modern.rewards.rows.every(x=>x.creditedArc===null)).toBe(true);
 expect(modern.payroll.rows.every(x=>x.earnedArc===null&&x.paidArc===null&&x.arrearsArc===null)).toBe(true);
 expect(modern.accounts.find(a=>a.kind==='CLUB_TREASURY')).toMatchObject({count:320,balanceArc:'0'});
 expect(JSON.stringify(original)).toBe(before);
 const reconciliation=await readAdminEconomyReconciliation(db,access());
 expect(economyReconciliationArc2(reconciliation)).toEqual({...reconciliation,arcDenomination:'arc-denomination-v2',report:{...reconciliation.report,stockArc:economyAmountArc2(reconciliation.report.stockArc),netIssuedArc:economyAmountArc2(reconciliation.report.netIssuedArc)}});
 const clubs=await readAdminEconomyClubs(db,access(),parseEconomyPage(new URLSearchParams(),'clubs'));
 expect(economyClubsArc2(clubs)).toEqual({...clubs,arcDenomination:'arc-denomination-v2',rows:clubs.rows.map(x=>({...x,balanceArc:economyAmountArc2(x.balanceArc),heldArc:economyAmountArc2(x.heldArc),availableArc:economyAmountArc2(x.availableArc)}))});
 const ledger=await readAdminEconomyLedger(db,access(),parseEconomyPage(new URLSearchParams(),'ledger'));
 expect(economyLedgerArc2(ledger)).toEqual({...ledger,arcDenomination:'arc-denomination-v2'});
 // Synthetic nonzero projection: no writes or new journal entries.
 const projected=economySummaryArc2({...original,accounts:[{kind:'ISSUANCE_CONTROL',count:1,balanceArc:'-4320000',heldArc:'0',availableArc:'-4320000'}],
  genesis:{...original.genesis,plannedArc:'4320000',issuedArc:'2400000',clubCapitalArc:'1920000',plannedFreeReserveArc:'0'},
  payroll:{...original.payroll,rows:original.payroll.rows.map(x=>({...x,earnedArc:'374604',paidArc:'374604',outstandingArc:'0',pendingArc:'0',arrearsArc:'0'}))}});
 expect(projected.accounts[0].balanceArc).toBe('-4320000000');
 expect(projected.genesis).toMatchObject({plannedArc:'4320000000',issuedArc:'2400000000',clubCapitalArc:'1920000000',plannedFreeReserveArc:'0'});
 expect(projected.payroll.rows[0]).toMatchObject({earnedArc:'374604000',paidArc:'374604000',outstandingArc:'0'});
 expect(economyAmountArc2('1000000000000')).toBe('1000000000000000');
 for(const invalid of ['NaN','1.5','01','-0','9007199254740991','1e3','Infinity'])expect(()=>economyAmountArc2(invalid)).toThrow();
 expect(economyAmountArc2(null)).toBeNull();
 expect(splitEconomyDenomination('?denomination=arc2').arc2).toBe(true);
 expect(splitEconomyDenomination('?denomination=cc2').cc2).toBe(true);
 expect(splitEconomyDenomination('?denomination=cc2').arc2).toBe(false);
 for(const raw of ['?denomination=arc2&denomination=cc2','?denomination=%63c2','?denomination=cc2&page=2'])expect(()=>splitEconomyDenomination(raw)).toThrow();
 const query=splitEconomyDenomination('?page=2&checkpoint='+'a'.repeat(64)+'&denomination=arc2');
 expect(query.arc2).toBe(true);
 expect(parseEconomyPage(query.query,'clubs')).toEqual({page:2,cursor:null,checkpoint:'a'.repeat(64)});
 for(const raw of ['?denomination=arc1','?denomination=%61rc2','?denomination=arc2&denomination=arc2','?denomination=arc2&page=2'])expect(()=>splitEconomyDenomination(raw)).toThrow();
 expect(await readAdminEconomySummary(db,access())).toEqual(original);
});

it('future monitoring is a bounded window, with explicit historical navigation and no future reads',async()=>{
 const before=await db.prepare('SELECT * FROM world_state').first();
 // Synthetic read-only monitor fixture; no actual Season 50 activation.
 await db.prepare("UPDATE world_state SET season_number=50,day=28,phase='active' WHERE id=1").run();
 const latest=await readAdminEconomySummary(db,access());
 expect(latest.rewards.rows.map(r=>[r.season,r.day])).toEqual([[49,28],[49,56],[50,28],[50,56]]);
 expect(latest.payroll.rows.map(r=>r.season)).toEqual([49,49,50,50]);
 const earlier=await readAdminEconomySummary(db,access(),parseEconomyMonitoringSeason(new URLSearchParams('season=3')));
 expect(earlier.rewards.rows.map(r=>r.season)).toEqual([3,3,4,4]);
 expect(earlier.rewards.rows.every(r=>r.creditedArc===null)).toBe(true);
 await expect(readAdminEconomySummary(db,access(),50)).rejects.toMatchObject({code:'invalid_economy_query'});
 for(const q of ['season=0','season=1&season=2','season=1e2','other=1'])expect(()=>parseEconomyMonitoringSeason(new URLSearchParams(q))).toThrow();
 expect(await db.prepare('SELECT COUNT(*) AS n FROM economic_transactions').first()).toEqual({n:0});
 expect(before).not.toBeNull();
});
