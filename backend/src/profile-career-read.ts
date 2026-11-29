/** #582/#793: private read-only career projection. Account identity comes only from the authenticated session. */
import type {Database} from './database.ts';
import {ApiError} from './errors.ts';
import {readWorld} from './world-repository.ts';
import {assertOpeningPublished} from './opening-world-publication.ts';
import {CURRENT_PLAYER_CONTRACTS_SQL} from './effective-player-contracts.mjs';
import {PUBLIC_EFFECTIVE_SALARY_SQL,PUBLIC_EFFECTIVE_END_SQL,publicRosterContractFacts} from './public-signed-term-read.ts';
import {projectPublicFootballerCard,type InternalFootballer} from './footballer-public-projection.ts';
import {CONTRACT_POLICY} from './player-contract-policy.ts';
import {ARC_DENOMINATION,baseToArc} from '../../assets/arc-denomination.mjs';

type MandateRow={id:number;player_id:number;start_tick:number;end_tick:number|null;payload_json:string;portrait_approved:number;
 contract_id:number|null;club_key:string|null;contract_start:number|null;contract_end:number|null;salary_arc:number|null};
const valid=(n:unknown,min=0):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min;
const unavailable=()=>new ApiError(503,'profile_career_unavailable');

export async function readProfileCareer(db:Database,accountId:string){
 const before=await readWorld(db);await assertOpeningPublished(db);
 const tick=Math.max(0,(before.seasonNumber-1)*CONTRACT_POLICY.earningDays)+Math.max(before.day,1)-1;
 // A single statement takes a coherent snapshot of the mandate portfolio and history.
 // Historical mandates never join subsequent terms; no recipient or raw payload leaves this function.
 const rows=(await db.prepare(`SELECT m.id,m.player_id,m.start_tick,m.end_tick,p.payload_json,
 CASE WHEN portrait.status='approved' AND portrait.schema_version='player-portraits-v5'
 AND portrait.prompt_version='player-portrait-v4.2'
 AND portrait.asset_key=('assets/players/portraits/' || p.id || '.webp') THEN 1 ELSE 0 END AS portrait_approved,
 c.id AS contract_id,c.club_key,c.start_tick AS contract_start,
 ${PUBLIC_EFFECTIVE_END_SQL} AS contract_end,${PUBLIC_EFFECTIVE_SALARY_SQL} AS salary_arc
 FROM player_agent_mandates m JOIN generated_players p ON p.id=m.player_id AND p.world_generation=m.world_generation
 JOIN world_state w ON w.id=1 AND w.generation=m.world_generation
 LEFT JOIN player_portrait_profiles portrait ON portrait.player_id=p.id
 LEFT JOIN ${CURRENT_PLAYER_CONTRACTS_SQL} effective ON effective.player_id=p.id
 LEFT JOIN player_signed_contracts c ON m.start_tick<=? AND (m.end_tick IS NULL OR m.end_tick>?)
 AND c.id=COALESCE(effective.contract_id,(
 SELECT pending.id FROM player_signed_contracts pending WHERE pending.player_id=p.id
 AND pending.world_generation=w.generation AND pending.closed_tick IS NULL AND pending.start_tick>?
 AND json_extract(p.payload_json,'$.career_status')='active'))
 WHERE m.account_id=? AND m.start_tick<=? ORDER BY m.start_tick DESC,m.id DESC`)
 .bind(tick,tick,tick,accountId,tick).all<MandateRow>()).results;
 await assertOpeningPublished(db);const after=await readWorld(db);
 if(before.generation!==after.generation||before.revision!==after.revision)throw new ApiError(409,'stale_world');
 const players=[],mandates=[],seen=new Set<number>();
 for(const row of rows){
  if(!valid(row.id,1)||!valid(row.player_id,1)||!valid(row.start_tick)||row.start_tick>tick
   ||(row.end_tick!==null&&(!valid(row.end_tick)||row.end_tick<row.start_tick)))throw unavailable();
  const stored=JSON.parse(row.payload_json) as InternalFootballer & {age?:number};
  const card=projectPublicFootballerCard(stored,{publicId:row.player_id,currentAge:stored.age});
  const active=row.end_tick===null||row.end_tick>tick;
  const portraitApproved=row.portrait_approved===1;
  mandates.push({playerId:row.player_id,displayName:card.display_name,portraitApproved,startTick:row.start_tick,endTick:row.end_tick});
  if(!active||card.career_status==='retired')continue;
  if(card.career_status!=='active'||!valid(card.age)||seen.has(row.player_id))throw unavailable();
  seen.add(row.player_id);
  let contract=null,status='free_agent';
  if(row.contract_id!==null){
   if(!valid(row.contract_id,1)||typeof row.club_key!=='string'||!/^(?:IT|ENG|ES|DE|FR|PT|NL|BR)-(?:[1-9]|[1-3][0-9]|40)$/.test(row.club_key))throw unavailable();
   const facts=publicRosterContractFacts(row.contract_start,row.contract_end,row.salary_arc);
   status=before.seasonNumber===0||before.day===0||Number(row.contract_start)>tick?'signed_pending':'under_contract';
   contract={clubKey:row.club_key,salaryPerSeasonArc:baseToArc(facts.currentSeasonalSalaryArc),expiresSeason:facts.expiresSeason,endTick:row.contract_end};
  }
  players.push({playerId:row.player_id,displayName:card.display_name,portraitApproved,position:card.primary_position,age:card.age,status,contract});
 }
 players.sort((a,b)=>a.displayName.localeCompare(b.displayName,'en')||a.playerId-b.playerId);
 // Jobs cannot be inferred from license ownership. Explicit unavailable until role authority exists.
 // This new, not-yet-released endpoint has only the public ARC v2 wire contract.
 return {arcDenomination:ARC_DENOMINATION.version,jobs:{status:'unavailable' as const},players:{status:'available' as const,count:players.length,items:players},
  history:{jobsStatus:'unavailable' as const,mandates}};
}
