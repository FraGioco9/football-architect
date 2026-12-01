/** The existing trusted Admin payroll runner supplies exact player claims,
 * access and reward guards. Freeze the Coach cutoff in the same initial
 * payroll seal batch, then preserve its outstanding liquidity on each retry.
 * Does not post Coach money, create holds or allocate partial Coach pay. */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';
import {clubTreasuryId,economicAssert} from './economic-ledger.ts';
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
  return {guards,sealEffects:[] as Statement[],requiresFull:false};
 }
 const plan=await prepareCoachPaydaySettlement(db,clubKey,now);
 guards.push(...plan.guards);
 if(plan.kind==='not_due')return {guards,sealEffects:[] as Statement[],requiresFull:false};
 // A resumed player run cannot create the Coach cutoff retroactively.
 if(plan.kind==='due'&&!fresh&&plan.sealEffects.length)throw fail();
 const due=plan.kind==='due'?plan.seal.amountBase:0;
 combinedPaydayFunding(cashBase,playerOutstanding,due);
 guards.push(economicAssert(db,"SELECT 1 FROM economic_available_balances WHERE id=? AND kind='CLUB_TREASURY' AND available_arc=? AND reserved_arc=0",[clubTreasuryId(clubKey),cashBase]));
 return {guards,sealEffects:plan.kind==='due'?plan.sealEffects:[],requiresFull:true};
}
