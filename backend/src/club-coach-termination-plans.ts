/** Trusted internal termination settlement plan. The caller must commit the
 * event, journal (if positive), receipt, close and notices atomically.
 * No LedgerIntent conversion until #894-compatible purpose support exists. */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';
import {CC_LIMIT,clubTreasuryId,userWalletId,economicAssert,economicReconciliationGuard} from './economic-ledger.ts';
import {requireEconomicGenesisGuard} from './economic-genesis.ts';
import {coachTerminationEvidence} from './club-coach-termination-policy.ts';
import {prepareClubCoachCutoff} from './club-coach-cutoff.ts';
import {coachJournalDraft,coachPostingPlan} from './club-coach-posting-policy.ts';
type Term={id:string;club_key:string;coach_id:string;generation:string;version:number;annual_salary_base:number;first_payday_tick:number;end_season:number};
type Summary={rawCount:number;verifiedCount:number;firstTick:number|null;lastTick:number|null;unpaidSeals:number};
const fail=()=>new ApiError(409,'coach_termination_evidence_invalid');
export async function prepareTerminationEvidence(db:Database,world:WorldV1,term:Term){
 if(term.generation!==world.generation||!['unstarted','active','closed'].includes(world.phase))throw fail();
 const args=[term.id,term.generation];
 const evidenceSql=`WITH scope AS (SELECT ? AS term,? AS generation), evidence AS (
 SELECT (SELECT COUNT(*) FROM club_coach_settlements r WHERE r.contract_id=s.term AND r.kind='payday') AS rawCount,
 (SELECT COUNT(*) FROM club_coach_verified_paydays p WHERE p.contract_id=s.term AND p.generation=s.generation) AS verifiedCount,
 (SELECT MIN((p.season-1)*56+p.day) FROM club_coach_verified_paydays p WHERE p.contract_id=s.term AND p.generation=s.generation) AS firstTick,
 (SELECT MAX((p.season-1)*56+p.day) FROM club_coach_verified_paydays p WHERE p.contract_id=s.term AND p.generation=s.generation) AS lastTick,
 (SELECT COUNT(*) FROM club_coach_events e WHERE e.contract_id=s.term AND e.kind='payday_sealed'
 AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays v WHERE v.event_id=e.id)) AS unpaidSeals FROM scope s)
 SELECT * FROM evidence`;
 const summary=await db.prepare(evidenceSql).bind(...args).first<Summary>();
 if(!summary)throw fail();
 const currentTick=(world.seasonNumber-1)*56+world.day;
 const due=term.first_payday_tick<=currentTick&&world.seasonNumber<=term.end_season;
 const cutoff=world.phase==='active'&&[28,56].includes(world.day)?await prepareClubCoachCutoff(db,world,term.club_key,due?term.id:null):null;
 const amounts=coachTerminationEvidence({firstPaydayTick:term.first_payday_tick,endSeason:term.end_season,season:world.seasonNumber,day:world.day,annualSalaryBase:term.annual_salary_base,summary,cutoff:cutoff?.cutoff});
 return {amounts,cutoff:cutoff?.cutoff??null,guards:[...(cutoff?.guards??[]),abortUnless(db,'SELECT 1 FROM ('+evidenceSql+') WHERE rawCount=? AND verifiedCount=? AND firstTick IS ? AND lastTick IS ? AND unpaidSeals=?',[...args,summary.rawCount,summary.verifiedCount,summary.firstTick,summary.lastTick,summary.unpaidSeals])]};
}
export async function prepareTerminationPosting(db:Database,world:WorldV1,term:Term,eventId:string,kind:'resignation'|'dismissal',amountBase:number,now:number){
 if(!Number.isSafeInteger(amountBase)||amountBase<0||amountBase>CC_LIMIT)throw new ApiError(409,'coach_insufficient_settlement_funds');
 const receiptId='coach-termination:'+term.id,businessKey=receiptId+':post';
 const guards:Statement[]=[requireEconomicGenesisGuard(db,world.generation),economicReconciliationGuard(db),
  abortUnless(db,"SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_settlements WHERE contract_id=? AND kind IN ('resignation','dismissal'))",[term.id])];
 const control=await db.prepare('SELECT active_version FROM economic_control WHERE id=1 AND posting_enabled=1').first<{active_version:string}>();
 if(!control||typeof control.active_version!=='string')throw fail();
 guards.push(economicAssert(db,'SELECT 1 FROM economic_control WHERE id=1 AND posting_enabled=1 AND active_version=?',[control.active_version]));
 const club=clubTreasuryId(term.club_key),wallet=userWalletId(term.coach_id),debit=kind==='resignation'?wallet:club,credit=kind==='resignation'?club:wallet;
 let posting=null;
 if(amountBase>0){
  const balanceSql="SELECT id,kind,owner_id,balance_cc,available_cc FROM economic_available_balances WHERE id=?";
  const result=await db.batch([...guards,db.prepare(balanceSql).bind(debit),db.prepare(balanceSql).bind(credit)]);
  const d=result.at(-2)!.results[0],c=result.at(-1)!.results[0];
  const matches=(b:Record<string,unknown>|undefined,id:string)=>b&&b.id===id&&b.kind===(id===club?'CLUB_TREASURY':'USER_WALLET')&&b.owner_id===(id===club?term.club_key:term.coach_id);
  if(!matches(d,debit)||!matches(c,credit)||typeof d.available_cc!=='number'||typeof c.balance_cc!=='number')throw fail();
  const route=coachPostingPlan({kind,amountBase,clubKey:term.club_key,coachId:term.coach_id,availableDebitBase:d.available_cc,creditBalanceBase:c.balance_cc,ledgerLimitBase:CC_LIMIT});
  guards.push(economicAssert(db,'SELECT 1 FROM ('+balanceSql+') WHERE kind=? AND owner_id=? AND available_cc=?',[debit,d.kind,d.owner_id,d.available_cc]),
   economicAssert(db,'SELECT 1 FROM ('+balanceSql+') WHERE kind=? AND owner_id=? AND balance_cc=?',[credit,c.kind,c.owner_id,c.balance_cc]));
  const draft=coachJournalDraft({kind,contractId:term.id,eventId,clubKey:term.club_key,coachId:term.coach_id,amountBase,
   generation:world.generation,season:world.seasonNumber,day:world.day});
  if(draft.businessKey!==businessKey||draft.sourceId!==receiptId||draft.debit!==route.debit||draft.credit!==route.credit)throw fail();
  posting={...draft,configVersion:control.active_version};
 }
 const recipient=kind==='resignation'?club:term.coach_id;
 const receipt=db.prepare(`INSERT INTO club_coach_settlements
 (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,transaction_id,occurred_at)
 VALUES(?,?,?,?,?,?,?,?,?,${amountBase===0?'NULL':'(SELECT id FROM economic_transactions WHERE business_key=?)'},?)`)
 .bind(receiptId,term.id,eventId,kind,world.generation,world.seasonNumber,world.day,recipient,amountBase,...(amountBase===0?[]:[businessKey]),now);
 return {guards,posting,receiptEffects:[receipt,abortUnless(db,'SELECT 1 FROM club_coach_verified_terminations WHERE id=? AND event_id=?',[receiptId,eventId])]};
}
