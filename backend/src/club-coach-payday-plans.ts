/** #855: settlement composition for one due Coach contract.
 * No HTTP route or direct execution: the coordinator must establish combined
 * player/Coach funding BEFORE sealing either payroll and add Admin access.
 * The positive posting intent remains denomination-neutral until the Coach
 * purpose guard and atomic coordinator are certified. */
import type {Database,Statement} from './database.ts';
import {ApiError} from './errors.ts';
import {hashText} from './auth.ts';
import {abortUnless} from './atomic-guard.ts';
import {readClubAuthority,exactEvidenceGuard} from './club-role-authority.ts';
import {prepareRewardPayrollGuards} from './reward-calendar-gate.ts';
import {requireEconomicGenesisGuard} from './economic-genesis.ts';
import {prepareCoachActivityObservation} from './club-coach-activity-plans.ts';
import {coachContractInboxStatements} from './inbox.ts';
import {coachPaydayEligible,coachPaydayIdentity,createCoachPaydaySeal,readCoachPaydaySeal} from './club-coach-payday-policy.ts';
type Term={id:string;club_key:string;coach_id:string;generation:string;version:number;signed_at:number;first_payday_tick:number;end_season:number;annual_salary_base:number;last_access_at:number};
type Event={id:string;occurred_at:number;payload_json:string;request_hash:string;contract_id:string;club_key:string;generation:string;season:number;day:number;kind:string};
const fail=()=>new ApiError(409,'coach_payday_evidence_invalid');
const termSql=`SELECT c.id,c.club_key,c.coach_id,c.generation,c.version,c.signed_at,c.first_payday_tick,c.end_season,c.annual_salary_base,g.last_access_at
 FROM club_coach_contracts c JOIN account_game_activity g ON g.account_id=c.coach_id WHERE c.club_key=? AND c.closed_at IS NULL`;
export async function prepareCoachPaydaySettlement(db:Database,clubKey:string,now:number){
 const {world,row,membership}=await readClubAuthority(db,clubKey,now);
 if(world.phase!=='active'||(world.day!==28&&world.day!==56)||world.seasonNumber<1)throw fail();
 const p={season:world.seasonNumber,day:world.day} as const;
 const guards:Statement[]=[...membership,exactEvidenceGuard(db,clubKey,row),
  requireEconomicGenesisGuard(db,world.generation),...await prepareRewardPayrollGuards(db,world,p.day,true)];
 const term=await db.prepare(termSql).bind(clubKey).first<Term>();
 if(!term){
  if(row.contract_id!==null)throw fail();
  return {kind:'not_due' as const,guards};
 }
 if(term.id!==row.contract_id||term.generation!==world.generation||term.version!==row.contract_version||
 term.last_access_at!==row.coach_last_access||term.last_access_at<term.signed_at)throw fail();
 if(!coachPaydayEligible(term.first_payday_tick,term.end_season,p))return {kind:'not_due' as const,guards};
 const identity=coachPaydayIdentity(term.id,term.generation,p);
 const keys=['id','club_key','coach_id','generation','version','signed_at','first_payday_tick','end_season','annual_salary_base','last_access_at'] as const;
 guards.push(abortUnless(db,'SELECT 1 FROM ('+termSql+') t WHERE '+keys.map(k=>'t.'+k+' IS ?').join(' AND '),[clubKey,...keys.map(k=>term[k])]));
 const sealSql="SELECT id,occurred_at,payload_json,request_hash,contract_id,club_key,generation,season,day,kind FROM club_coach_events WHERE contract_id=? AND generation=? AND season=? AND day=? AND kind='payday_sealed'";
 const args=[term.id,term.generation,p.season,p.day];
 const existing=await db.prepare(sealSql).bind(...args).first<Event>();
 const verifySql="SELECT 1 FROM club_coach_verified_paydays WHERE id=? AND event_id=? AND contract_id=? AND generation=? AND season=? AND day=?";
 const verifyArgs=[identity.receiptId,identity.sealId,...args];
 if(await db.prepare(verifySql).bind(...verifyArgs).first()){
  guards.push(abortUnless(db,verifySql,verifyArgs));
  return {kind:'settled' as const,guards,receiptId:identity.receiptId};
 }
 guards.push(abortUnless(db,"SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM club_coach_settlements WHERE contract_id=? AND generation=? AND season=? AND day=? AND kind='payday')",args));
 let seal,cutoffAt:number;
 const sealEffects:Statement[]=[];
 if(existing){
  if(existing.id!==identity.sealId||existing.club_key!==clubKey||existing.occurred_at>now)throw fail();
  cutoffAt=existing.occurred_at;
  seal=readCoachPaydaySeal(existing.payload_json,cutoffAt,term.annual_salary_base,p.day);
  if(seal.contractVersion>term.version||await hashText(JSON.stringify([identity.sealId,cutoffAt,existing.payload_json]))!==existing.request_hash)throw fail();
  guards.push(abortUnless(db,'SELECT 1 FROM ('+sealSql+') WHERE id=? AND occurred_at=? AND payload_json=? AND request_hash=?',[...args,existing.id,cutoffAt,existing.payload_json,existing.request_hash]));
 }else{
  cutoffAt=now;
  const activity=await prepareCoachActivityObservation(db,term.coach_id,now);
  if(activity.contractId!==term.id||!activity.decision)throw fail();
  guards.push(...activity.guards,abortUnless(db,'SELECT 1 WHERE NOT EXISTS('+sealSql+')',args));
  seal=createCoachPaydaySeal({version:term.version+(activity.decision.disableRenewalAt===null?0:1),lastAccessAt:term.last_access_at,cutoffAt,annualSalaryBase:term.annual_salary_base,day:p.day});
  const payload=JSON.stringify(seal);
  sealEffects.push(...activity.effects,db.prepare(`INSERT INTO club_coach_events
   (id,business_key,request_hash,club_key,contract_id,invitation_id,actor_id,kind,generation,season,day,occurred_at,payload_json)
   VALUES(?,?,?,?,?,NULL,'system:coach-payroll','payday_sealed',?,?,?,?,?)`).bind(identity.sealId,identity.sealId,await hashText(JSON.stringify([identity.sealId,cutoffAt,payload])),clubKey,term.id,term.generation,p.season,p.day,cutoffAt,payload),
   ...coachContractInboxStatements(db,term.id,clubKey,activity.events,now));
 }
 // Bind the receipt to the canonical ledger transaction via its business
 // key; the ledger allocates its own transaction UUID. A final same-batch
 // assertion rejects missing/mismatched/reversed journal evidence.
 const receiptSql=`INSERT INTO club_coach_settlements
 (id,contract_id,event_id,kind,generation,season,day,recipient_account_id,amount_base,activity_cutoff_at,inactive,transaction_id,occurred_at)
 VALUES(?,?,?,'payday',?,?,?,?,?,?,?,${seal.amountBase===0?'NULL':'(SELECT id FROM economic_transactions WHERE business_key=?)'},?)`;
 const receipt=db.prepare(receiptSql).bind(identity.receiptId,term.id,identity.sealId,term.generation,p.season,p.day,term.coach_id,seal.amountBase,cutoffAt,seal.inactive,...(seal.amountBase===0?[]:[identity.businessKey]),now);
 const receiptEffects=[receipt,abortUnless(db,verifySql,verifyArgs)];
 // When the seal is new, the coordinator can seal and settle in one batch;
 // if it commits only the seal, it must reread the plan before posting.
 const posting=seal.amountBase===0?null:{purpose:'COACH_PAYROLL' as const,businessKey:identity.businessKey,sourceId:identity.receiptId,
  generation:term.generation,season:p.season,day:p.day,lines:[{accountId:'club:'+clubKey,amountBase:-seal.amountBase},{accountId:'user:'+term.coach_id,amountBase:seal.amountBase}]};
 return {kind:'due' as const,guards,sealEffects,receiptEffects,posting,receiptId:identity.receiptId,seal,cutoffAt,coachId:term.coach_id};
}
