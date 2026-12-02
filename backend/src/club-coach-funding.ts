/** #855: draft shared financial admission proof on the existing ledger.
 * Must be consumed inside the exact mutation batch, including independent
 * invitation/contract/payday guards. No command currently executes it.
 * Uses the merged CC ledger storage names; positive Coach postings remain gated. */
import type {Database,Statement} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {economicAssert} from './economic-ledger.ts';
import {prepareCoachAdmissionPayrollAffordability} from './payroll-affordability.ts';
import {CONTRACT_POLICY,payrollAnnualSalarySql} from './player-contract-policy.ts';
import {coachPaydayEligible} from './club-coach-payday-policy.ts';
import {prepareTerminationEvidence} from './club-coach-termination-plans.ts';
import {readWorld} from './world-repository.ts';
import {evaluateCoachFunding,type CoachCommitment,type PlayerCommitment} from './club-coach-funding-policy.ts';
const fail=()=>new ApiError(409,'coach_insufficient_funding_proof');
type Proposal={nextCoach:CoachCommitment;expectedIncumbentId:string|null;immediateDebitBase:number};
type ExistingCoach={id:string;generation:string;version:number;start_season:number;start_day:number;first_payday_tick:number;end_season:number;annual_salary_base:number};
export async function prepareCoachFunding(db:Database,world:WorldV1,clubKey:string,proposal:Proposal){
 const coachSql="SELECT id,generation,version,start_season,start_day,first_payday_tick,end_season,annual_salary_base FROM club_coach_contracts WHERE club_key=? AND closed_at IS NULL";
 const expected=await db.prepare(coachSql).bind(clubKey).first<ExistingCoach>();
 if((expected?.id??null)!==proposal.expectedIncumbentId||expected&&expected.generation!==world.generation)throw fail();
 const due=expected&&world.phase==='active'&&(world.day===28||world.day===56)&&coachPaydayEligible(expected.first_payday_tick,expected.end_season,{season:world.seasonNumber,day:world.day})?expected.id:null;
 const nextProof=await prepareCoachAdmissionPayrollAffordability(db,world,clubKey,due);
 const season=Math.max(1,world.seasonNumber),next=nextProof.next;
 const lo=(next.season-1)*56+next.day-28;
 const playerSql=`SELECT COALESCE(json_group_array(json_array(id,start_tick,end_tick,rate)),'[]') AS snapshot FROM (
 SELECT id,start_tick,COALESCE(closed_tick,scheduled_end_tick) AS end_tick,${next.season>season?`MAX(${payrollAnnualSalarySql(season)},${CONTRACT_POLICY.floors[1]},${CONTRACT_POLICY.floors[2]})`:payrollAnnualSalarySql(season)} AS rate
 FROM player_signed_contracts WHERE world_generation=? AND club_key=?
 AND COALESCE(closed_tick,scheduled_end_tick)>? ORDER BY id)`;
 const playerArgs=[world.generation,clubKey,lo];
 const read=await db.batch([...nextProof.guards,db.prepare(playerSql).bind(...playerArgs),db.prepare(coachSql).bind(clubKey)]);
 const playerBytes=read[read.length-2].results[0]?.snapshot,coachRows=read[read.length-1].results as unknown as ExistingCoach[];
 if(typeof playerBytes!=='string'||coachRows.length>1)throw fail();
 const incumbent=coachRows[0]??null;
 const fields=['id','generation','version','start_season','start_day','first_payday_tick','end_season','annual_salary_base'] as const;
 if((incumbent?.id??null)!==proposal.expectedIncumbentId||incumbent&&(!expected||fields.some(k=>incumbent[k]!==expected[k])))throw fail();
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
  guards.push(economicAssert(db,'SELECT 1 FROM ('+coachSql+') WHERE '+fields.map(k=>k+' IS ?').join(' AND '),
   [clubKey,...fields.map(k=>incumbent[k])]));
 }else guards.push(economicAssert(db,'SELECT 1 WHERE NOT EXISTS('+coachSql+')',[clubKey]));
 return {financeVersion:nextProof.financeVersion,guards,report,firstPaydayTick:nextProof.firstPaydayTick,cutoff:nextProof.cutoff};
}

/** Forward commitment proof for outgoing treasury debits and reservations.
 * No new earmark; bind both presence and absence of an open Coach atomically.
 * The current player-only paths are unchanged where no Coach is appointed. */
export async function prepareExistingCoachCommitments(db:Database,clubKey:string,immediateDebitBase:number,additionalPlayer?:Omit<PlayerCommitment,'id'>,expectedWorld?:WorldV1):Promise<Statement[]>{
 if(!Number.isSafeInteger(immediateDebitBase)||immediateDebitBase<0||immediateDebitBase>1_000_000_000_000)throw fail();
 const sql="SELECT id,club_key,coach_id,generation,version,start_season,start_day,first_payday_tick,end_season,annual_salary_base FROM club_coach_contracts WHERE club_key=? AND closed_at IS NULL";
 const term=await db.prepare(sql).bind(clubKey).first<ExistingCoach&{club_key:string;coach_id:string}>();
 if(!term)return [economicAssert(db,'SELECT 1 WHERE NOT EXISTS('+sql+')',[clubKey])];
 const world=await readWorld(db);
 if(expectedWorld&&(world.generation!==expectedWorld.generation||world.revision!==expectedWorld.revision||world.seasonNumber!==expectedWorld.seasonNumber||world.day!==expectedWorld.day||world.phase!==expectedWorld.phase))throw fail();
 if(term.generation!==world.generation)throw fail();
 const evidence=await prepareTerminationEvidence(db,world,term);
 const due=world.phase==='active'&&(world.day===28||world.day===56)&&coachPaydayEligible(term.first_payday_tick,term.end_season,{season:world.seasonNumber,day:world.day})?term.id:null;
 const nextProof=await prepareCoachAdmissionPayrollAffordability(db,world,clubKey,due);
 if(nextProof.cutoff!==evidence.cutoff)throw fail();
 const {next}=nextProof,lo=(next.season-1)*56+next.day-28;
 const rate=payrollAnnualSalarySql(Math.max(1,world.seasonNumber));
 const playerSql=`SELECT COALESCE(json_group_array(json_array(id,start_tick,end_tick,rate)),'[]') AS snapshot FROM (
 SELECT id,start_tick,COALESCE(closed_tick,scheduled_end_tick) AS end_tick,MAX(${rate},${CONTRACT_POLICY.floors[1]},${CONTRACT_POLICY.floors[2]}) AS rate
 FROM player_signed_contracts WHERE world_generation=? AND club_key=?
 AND COALESCE(closed_tick,scheduled_end_tick)>? ORDER BY id)`;
 const args=[world.generation,clubKey,lo],fields=['id','club_key','coach_id','generation','version','start_season','start_day','first_payday_tick','end_season','annual_salary_base'] as const;
 const termGuard=economicAssert(db,'SELECT 1 FROM ('+sql+') WHERE '+fields.map(k=>k+' IS ?').join(' AND '),[clubKey,...fields.map(k=>term[k])]);
 const base=[...nextProof.guards,...evidence.guards,termGuard];
 const reads=await db.batch([...base,db.prepare(playerSql).bind(...args)]);
 const bytes=reads.at(-1)!.results[0]?.snapshot;
 if(typeof bytes!=='string')throw fail();
 const players:PlayerCommitment[]=(JSON.parse(bytes) as [number,number,number,number][]).map(([id,startTick,endTick,annualSalaryBase])=>({id,startTick,endTick,annualSalaryBase}));
 if(additionalPlayer){
  // The pending contract has no persisted ID yet. Use a distinct synthetic
  // identity for the pure horizon evaluator, never a player/account ID.
  const id=Math.max(0,...players.map(p=>p.id))+1;
  if(!Number.isSafeInteger(id))throw fail();
  players.push({...additionalPlayer,id,annualSalaryBase:Math.max(additionalPlayer.annualSalaryBase,CONTRACT_POLICY.floors[1],CONTRACT_POLICY.floors[2])});
 }
 const first=evidence.amounts.nextUnsettledTick;
 if(first<lo+28)throw fail();
 const startSeason=Math.floor((first-1)/56)+1,startDay=first-(startSeason-1)*56;
 const coaches:CoachCommitment[]=first>term.end_season*56?[]:[{id:term.id,startSeason,startDay,endSeason:term.end_season,annualSalaryBase:term.annual_salary_base}];
 const report=evaluateCoachFunding({cashBase:nextProof.inputs.uncommittedCash,immediateDebitBase,arrearsBase:nextProof.inputs.arrears,
  next,players,coaches,guaranteed:[{...next,guaranteedBase:nextProof.inputs.uncreditedGuaranteedParticipation}]});
 if(!report.affordable)throw fail();
 return [...base,economicAssert(db,'SELECT 1 WHERE ('+playerSql.replace(' AS snapshot','')+')=?',[...args,bytes])];
}

/** Opening publication already pins world revision and append-only financial
 * evidence. Also pin the complete open Coach cohort across bounded reads;
 * Coach appointments/opt-outs/exits do not necessarily bump world revision.
 * A racing insertion, closure or version change forces a fresh publication. */
export async function verifyOpeningCoachCommitments(db:Database,world:WorldV1,clubs:readonly string[]):Promise<Statement[]>{
 if(world.phase!=='unstarted'||world.seasonNumber!==0||world.day!==0||clubs.length!==256||new Set(clubs).size!==256)throw fail();
 const sql=`SELECT COALESCE(json_group_array(json_array(id,club_key,coach_id,generation,version,start_season,start_day,first_payday_tick,end_season,annual_salary_base)),'[]') AS snapshot
 FROM (SELECT * FROM club_coach_contracts WHERE closed_at IS NULL ORDER BY club_key,id)`;
 const bytes=(await db.prepare(sql).first<{snapshot:string}>())?.snapshot;
 if(typeof bytes!=='string')throw fail();
 const rows=JSON.parse(bytes) as [string,string,string,string,number,number,number,number,number,number][];
 const allowed=new Set(clubs);
 for(const row of rows){
  if(!allowed.has(row[1])||row[3]!==world.generation)throw fail();
  await db.batch(await prepareExistingCoachCommitments(db,row[1],0,undefined,world));
 }
 const cohortGuard=economicAssert(db,'SELECT 1 WHERE ('+sql.replace(' AS snapshot','')+')=?',[bytes]);
 await db.batch([cohortGuard]);
 return [cohortGuard];
}
