/** The existing trusted Admin payroll runner supplies exact player claims,
 * access and reward guards. Freeze the Coach cutoff in the same initial
 * payroll seal batch, then preserve its outstanding liquidity on each retry.
 * Final completion consumes the same verified Coach plan and never creates holds or partial Coach pay. */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';
import {clubTreasuryId,economicAssert,economicReconciliationGuard,postFreshCoachSettlement,userWalletId} from './economic-ledger.ts';
import type {coachJournalDraft} from './club-coach-posting-policy.ts';
import {prepareCoachPaydaySettlement} from './club-coach-payday-plans.ts';
import {combinedPaydayFunding} from './club-coach-payday-funding-policy.ts';
const fail=()=>new ApiError(409,'coach_payday_funding_invalid');
export async function prepareCombinedPaydayFunding(db:Database,world:WorldV1,clubKey:string,now:number,
 cashBase:number,playerOutstanding:readonly number[],fresh:boolean){
 if(world.phase!=='active'||(world.day!==28&&world.day!==56)||world.seasonNumber<1)throw fail();
 const openSql="SELECT 1 FROM club_coach_contracts WHERE club_key=? AND closed_at IS NULL";
 // Closed terms may not leave an unpaid sealed obligation behind.
 const orphanSql=`SELECT 1 FROM club_coach_events e JOIN club_coach_contracts c ON c.id=e.contract_id
 WHERE e.club_key=? AND e.generation=? AND e.season=? AND e.day=? AND e.kind='payday_sealed' AND c.closed_at IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM club_coach_verified_paydays p WHERE p.event_id=e.id)`;
 const scope=[clubKey,world.generation,world.seasonNumber,world.day];
 if(await db.prepare(orphanSql).bind(...scope).first())throw fail();
 const guards:Statement[]=[abortUnless(db,'SELECT 1 WHERE NOT EXISTS('+orphanSql+')',scope)];
 if(!await db.prepare(openSql).bind(clubKey).first()){
  guards.push(abortUnless(db,'SELECT 1 WHERE NOT EXISTS('+openSql+')',[clubKey]));
  return {guards,sealEffects:[] as Statement[],requiresFull:false,settlement:null};
 }
 const plan=await prepareCoachPaydaySettlement(db,clubKey,now);
 guards.push(...plan.guards);
 if(plan.kind==='not_due')return {guards,sealEffects:[] as Statement[],requiresFull:false,settlement:null};
 // A resumed player run cannot create the Coach cutoff retroactively.
 if(plan.kind==='due'&&!fresh&&plan.sealEffects.length)throw fail();
 const due=plan.kind==='due'?plan.seal.amountBase:0;
 combinedPaydayFunding(cashBase,playerOutstanding,due);
 if(plan.kind==='due'&&due>0){
  // Admission will provision the wallet; a missing recipient must block before
  // the player run is sealed rather than leaving a partially payable club.
  const wallet=userWalletId(plan.coachId);
  const walletSql="SELECT 1 FROM economic_accounts WHERE id=? AND kind='USER_WALLET' AND owner_id=?";
  const args=[wallet,plan.coachId];
  if(!await db.prepare(walletSql).bind(...args).first())throw fail();
  guards.push(economicAssert(db,walletSql,args));
 }
 guards.push(economicAssert(db,"SELECT 1 FROM economic_available_balances WHERE id=? AND kind='CLUB_TREASURY' AND available_cc=? AND reserved_cc=0",[clubTreasuryId(clubKey),cashBase]));
 return {guards,sealEffects:plan.kind==='due'?plan.sealEffects:[],requiresFull:true,settlement:plan.kind==='due'?plan:null};
}

/** Trusted club completion only: callers supply the already sealed player
 * run's exact digest/preconditions. A positive or zero Coach receipt and the
 * player completion marker commit together. No new seal during completion. */
export async function commitCombinedPaydayCompletion(db:Database,input:{
 access:readonly Statement[];preconditions:readonly Statement[];configVersion:string;
 settlement:null|{sealEffects:readonly Statement[];receiptEffects:readonly Statement[];
  posting:ReturnType<typeof coachJournalDraft>|null};
 completion:Statement;
},now:number){
 if(!input.access.length||!input.preconditions.length)throw fail();
 const plan=input.settlement;
 if(plan&&(plan.sealEffects.length||!plan.receiptEffects.length))throw fail();
 const effects=[...(plan?.receiptEffects??[]),input.completion];
 if(plan?.posting){
  await postFreshCoachSettlement(db,plan.posting,{actorId:'system:coach-payroll',configVersion:input.configVersion},
   {access:input.access,preconditions:input.preconditions,beforePosting:[],
    afterPosting:[...effects,economicReconciliationGuard(db)]},now);
 }else{
  await db.batch([...input.access,...input.preconditions,...effects,
   ...(plan?[economicReconciliationGuard(db)]:[])]);
 }
}
