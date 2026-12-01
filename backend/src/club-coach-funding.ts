/** #855: draft shared financial admission proof on the existing ledger.
 * Must be consumed inside the exact mutation batch, including independent
 * invitation/contract/payday guards. No command currently executes it.
 * #894 changes the storage denomination names; reconcile before merge. */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {economicAssert} from './economic-ledger.ts';
import {preparePayrollAffordability} from './payroll-affordability.ts';
import {payrollAnnualSalarySql} from './player-contract-policy.ts';
import {evaluateCoachFunding,type CoachCommitment,type PlayerCommitment} from './club-coach-funding-policy.ts';
const fail=()=>new ApiError(409,'coach_insufficient_funding_proof');
type Proposal={nextCoach:CoachCommitment;expectedIncumbentId:string|null;immediateDebitBase:number};
type ExistingCoach={id:string;generation:string;version:number;start_season:number;start_day:number;end_season:number;annual_salary_base:number};
export async function prepareCoachFunding(db:Database,world:WorldV1,clubKey:string,proposal:Proposal){
 // Existing payroll proof seals cash, arrears, active economic policy and
 // certified uncredited participation for the next payday only. Its scope
 // currently rejects payday/transition mutations; those need separate cutoff proof.
 const nextProof=await preparePayrollAffordability(db,world,clubKey,0);
 const season=Math.max(1,world.seasonNumber),day=world.day<28?28:56;
 const next={season,day} as const;
 const lo=(season-1)*56+day-28;
 const playerSql=`SELECT COALESCE(json_group_array(json_array(id,start_tick,end_tick,rate)),'[]') AS snapshot FROM (
 SELECT id,start_tick,COALESCE(closed_tick,scheduled_end_tick) AS end_tick,${payrollAnnualSalarySql(season)} AS rate
 FROM player_signed_contracts WHERE world_generation=? AND club_key=?
 AND COALESCE(closed_tick,scheduled_end_tick)>? ORDER BY id)`;
 const playerArgs=[world.generation,clubKey,lo];
 const coachSql="SELECT id,generation,version,start_season,start_day,end_season,annual_salary_base FROM club_coach_contracts WHERE club_key=? AND closed_at IS NULL";
 const read=await db.batch([...nextProof.guards,db.prepare(playerSql).bind(...playerArgs),db.prepare(coachSql).bind(clubKey)]);
 const playerBytes=read[read.length-2].results[0]?.snapshot,coachRows=read[read.length-1].results as unknown as ExistingCoach[];
 if(typeof playerBytes!=='string'||coachRows.length>1)throw fail();
 const incumbent=coachRows[0]??null;
 if((incumbent?.id??null)!==proposal.expectedIncumbentId||incumbent&&incumbent.generation!==world.generation)throw fail();
 // Replacement's full immediate settlement must be independently established
 // from canonical receipts; this module does not accept a client quote as proof.
 if(!incumbent&&proposal.immediateDebitBase!==0)throw fail();
 const playerRows=JSON.parse(playerBytes) as [number,number,number,number][];
 const players:PlayerCommitment[]=playerRows.map(([id,startTick,endTick,annualSalaryBase])=>({id,startTick,endTick,annualSalaryBase}));
 const coach=proposal.nextCoach;
 if(coach.startSeason!==season||coach.startDay!==Math.max(1,world.day)||coach.endSeason>season+2)throw fail();
 const report=evaluateCoachFunding({cashBase:nextProof.inputs.uncommittedCash,immediateDebitBase:proposal.immediateDebitBase,
  arrearsBase:nextProof.inputs.arrears,next,players,coaches:[coach],
  guaranteed:[{...next,guaranteedBase:nextProof.inputs.uncreditedGuaranteedParticipation}]});
 if(!report.affordable)throw fail();
 const guards:Statement[]=[...nextProof.guards,
  economicAssert(db,'SELECT 1 WHERE ('+playerSql.replace(' AS snapshot','')+')=?',[...playerArgs,playerBytes])];
 if(incumbent){
  const fields=['id','generation','version','start_season','start_day','end_season','annual_salary_base'] as const;
  guards.push(economicAssert(db,'SELECT 1 FROM ('+coachSql+') WHERE '+fields.map(k=>k+' IS ?').join(' AND '),
   [clubKey,...fields.map(k=>incumbent[k])]));
 }else guards.push(economicAssert(db,'SELECT 1 WHERE NOT EXISTS('+coachSql+')',[clubKey]));
 return {financeVersion:nextProof.financeVersion,guards,report};
}
