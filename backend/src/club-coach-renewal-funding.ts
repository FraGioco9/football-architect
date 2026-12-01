/** Cash-only final-day renewal proof. Future unconfirmed rewards count as zero.
 * Existing ledger names follow current main; reconcile with #894 before merge. */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {clubTreasuryId,economicAssert,economicReconciliationGuard} from './economic-ledger.ts';
import {requireEconomicGenesisGuard} from './economic-genesis.ts';
import {CONTRACT_POLICY,payrollAnnualSalarySql} from './player-contract-policy.ts';
import {evaluateCoachFunding,type PlayerCommitment} from './club-coach-funding-policy.ts';
const fail=()=>new ApiError(409,'coach_renewal_funding_unproven');
export async function prepareRenewalFunding(db:Database,world:WorldV1,clubKey:string,contractId:string,version:number,wage:number,successor?:{id:string;annualSalaryBase:number;initialSeasons:number}):Promise<Statement[]>{
 if(world.phase!=='active'||world.day!==56||world.seasonNumber<1||world.seasonNumber>=1000000000)throw fail();
 const nextSeason=world.seasonNumber+1;
 if(successor&&(!Number.isInteger(successor.initialSeasons)||successor.initialSeasons<1||successor.initialSeasons>3))throw fail();
 const balanceSql="SELECT b.available_arc,b.reserved_arc,c.active_version FROM economic_available_balances b JOIN economic_control c ON c.id=1 AND c.posting_enabled=1 WHERE b.id=? AND b.kind='CLUB_TREASURY'";
 const treasury=clubTreasuryId(clubKey);
 // Conservatively cover either domestic division's minimum for surviving
 // contracts; no forecast sporting results or future player acquisitions.
 const playersSql=`SELECT COALESCE(json_group_array(json_array(id,start_tick,end_tick,rate)),'[]') AS snapshot FROM (
 SELECT id,start_tick,COALESCE(closed_tick,scheduled_end_tick) AS end_tick,
 MAX(${payrollAnnualSalarySql(world.seasonNumber)},${CONTRACT_POLICY.floors[1]},${CONTRACT_POLICY.floors[2]}) AS rate
 FROM player_signed_contracts WHERE world_generation=? AND club_key=?
 AND COALESCE(closed_tick,scheduled_end_tick)>? ORDER BY id)`;
 const args=[world.generation,clubKey,world.seasonNumber*56];
 const arrearsSql=`SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM payroll_claim_outstanding c JOIN payroll_runs r ON r.id=c.run_id
 WHERE r.generation=? AND r.club_key=? AND c.outstanding_arc<>0)`;
 const base=[requireEconomicGenesisGuard(db,world.generation),economicReconciliationGuard(db),
 economicAssert(db,arrearsSql,[world.generation,clubKey]),
 economicAssert(db,"SELECT 1 FROM club_coach_contracts WHERE id=? AND club_key=? AND generation=? AND version=? AND annual_salary_base=? AND closed_at IS NULL",[contractId,clubKey,world.generation,version,wage])];
 const read=await db.batch([...base,db.prepare(balanceSql).bind(treasury),db.prepare(playersSql).bind(...args)]);
 const balance=read[read.length-2].results[0],bytes=read[read.length-1].results[0]?.snapshot;
 if(!balance||typeof balance.available_arc!=='number'||balance.reserved_arc!==0||typeof balance.active_version!=='string'||typeof bytes!=='string')throw fail();
 const players:PlayerCommitment[]=(JSON.parse(bytes) as [number,number,number,number][]).map(([id,startTick,endTick,annualSalaryBase])=>({id,startTick,endTick,annualSalaryBase}));
 const report=evaluateCoachFunding({cashBase:balance.available_arc,immediateDebitBase:0,arrearsBase:0,next:{season:nextSeason,day:28},
 players,coaches:[{id:successor?.id??contractId,startSeason:nextSeason,startDay:1,endSeason:nextSeason+(successor?.initialSeasons??1)-1,annualSalaryBase:successor?.annualSalaryBase??wage}],guaranteed:[]});
 if(!report.affordable)throw fail();
 return [...base,economicAssert(db,'SELECT 1 FROM ('+balanceSql+') WHERE available_arc=? AND reserved_arc=0 AND active_version=?',[treasury,balance.available_arc,balance.active_version]),
 economicAssert(db,'SELECT 1 WHERE ('+playersSql.replace(' AS snapshot','')+')=?',[...args,bytes])];
}
