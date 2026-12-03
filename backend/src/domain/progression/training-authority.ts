/** Private #855 bridge for a prospective whole-config Save. No writer/HTTP.
 * The caller must pass the authenticated session after Origin/CSRF validation.
 * Future configuration persistence must include ALL returned guards in batch.
 * Affiliation episode history and frozen event cutoff are still F3/F4 gates. */
import type {Database} from '../../database.ts';
import {prepareClubCapabilityGuard,type ClubSessionIdentity} from '../../club-role-authority.ts';
import {CURRENT_PLAYER_CONTRACTS_SQL} from '../../effective-player-contracts.mjs';
import {abortUnless} from '../../atomic-guard.ts';
type RosterFact={player_id:number;contract_id:number;payload_json:string;entry_season:number};
const rosterSql=`SELECT a.player_id,a.contract_id,p.payload_json,p.entry_season FROM ${CURRENT_PLAYER_CONTRACTS_SQL} a
 JOIN generated_players p ON p.id=a.player_id JOIN world_state w ON w.id=1
 WHERE a.club_key=? AND p.entry_season<=w.season_number ORDER BY a.player_id`;
export async function prepareTrainingSaveEvidence(db:Database,session:ClubSessionIdentity,clubKey:string,now:number){
 const proof=await prepareClubCapabilityGuard(db,session,clubKey,'training',now);
 const results=await db.batch([...proof.guards,db.prepare(rosterSql).bind(clubKey)]);
 const rows=results.at(-1)!.results as unknown as RosterFact[];
 if(rows.some((row,i)=>!Number.isSafeInteger(row.player_id)||row.player_id<1||!Number.isSafeInteger(row.contract_id)||row.contract_id<1||(i>0&&rows[i-1].player_id>=row.player_id)))throw Error('invalid effective training roster');
 // Compare exact canonical payload/contract identity, including attributes and
 // eligibility facts, not just row count. The JSON is server-private.
 const guards=[...proof.guards,abortUnless(db,`SELECT 1 WHERE (SELECT COUNT(*) FROM (${rosterSql}))=?
 AND NOT EXISTS(SELECT 1 FROM (${rosterSql}) actual
 LEFT JOIN json_each(?) j ON json_extract(j.value,'$.player_id')=actual.player_id
 WHERE j.value IS NULL OR actual.contract_id IS NOT json_extract(j.value,'$.contract_id')
 OR actual.payload_json IS NOT json_extract(j.value,'$.payload_json')
 OR actual.entry_season IS NOT json_extract(j.value,'$.entry_season'))`,[clubKey,rows.length,clubKey,JSON.stringify(rows)])];
 return {world:proof.world,rosterFacts:rows,guards};
}
