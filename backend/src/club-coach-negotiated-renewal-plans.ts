/** Explicitly accepted successor contract at the existing final-day boundary.
 * Internal composition only: caller commits invitation acceptance, expiry,
 * successor term, activity and source-bound notices together. */
import type {Database} from './database.ts';
import type {WorldV1} from './types.ts';
import {ApiError} from './errors.ts';
import {abortUnless} from './atomic-guard.ts';
import type {InvitationEvidence} from './club-coach-invitation-policy.ts';
import {negotiatedCoachSuccessor} from './club-coach-negotiated-renewal-policy.ts';
import {prepareCoachSeasonBoundary} from './club-coach-boundary-plans.ts';
import {prepareRenewalFunding} from './club-coach-renewal-funding.ts';
import {prepareClubCoachCutoff} from './club-coach-cutoff.ts';
type Term={id:string;club_key:string;coach_id:string;generation:string;version:number;annual_salary_base:number;end_season:number;first_payday_tick:number;auto_renew:number;renewal_disabled_at:number|null;last_access_at:number};
const stale=()=>new ApiError(409,'stale_coach_invitation');
export async function prepareNegotiatedCoachSuccessor(db:Database,world:WorldV1,invitation:InvitationEvidence,now:number){
 if(invitation.kind!=='renewal'||world.phase!=='active'||world.day!==56||world.generation!==invitation.generation)throw stale();
 const sql=`SELECT c.id,c.club_key,c.coach_id,c.generation,c.version,c.annual_salary_base,c.end_season,c.first_payday_tick,c.auto_renew,c.renewal_disabled_at,g.last_access_at
 FROM club_coach_contracts c JOIN account_game_activity g ON g.account_id=c.coach_id WHERE c.id=? AND c.closed_at IS NULL`;
 const term=await db.prepare(sql).bind(invitation.expected_contract_id).first<Term>();
 if(!term||term.club_key!==invitation.club_key||term.coach_id!==invitation.candidate_id||term.generation!==world.generation||
 term.version!==invitation.expected_contract_version||![0,1].includes(term.auto_renew)||![0,1].includes(invitation.auto_renew))throw stale();
 const terms=negotiatedCoachSuccessor({season:world.seasonNumber,day:world.day,endSeason:term.end_season,
 autoRenew:term.auto_renew===1,renewalDisabledAt:term.renewal_disabled_at,lastAccessAt:term.last_access_at,now,
 terms:{initialSeasons:invitation.initial_seasons,annualSalaryBase:invitation.annual_salary_base,autoRenew:invitation.auto_renew===1}});
 const cutoff=await prepareClubCoachCutoff(db,world,term.club_key,term.first_payday_tick<=world.seasonNumber*56?term.id:null);
 if(cutoff.cutoff!=='after')throw new ApiError(409,'coach_payday_pending');
 const boundary=await prepareCoachSeasonBoundary(db,term.id,now);
 if(boundary.kind!=='contract_expired'||boundary.world.generation!==world.generation||boundary.world.revision!==world.revision)throw stale();
 const contractId=crypto.randomUUID();
 const funding=await prepareRenewalFunding(db,world,term.club_key,term.id,term.version,term.annual_salary_base,
 {id:contractId,annualSalaryBase:terms.annualSalaryBase,initialSeasons:terms.initialSeasons});
 const guards=[...cutoff.guards,...boundary.guards,...funding,abortUnless(db,`SELECT 1 FROM player_accounts a WHERE a.id=? AND a.status='active' AND a.email_verified_at IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM club_license_state l WHERE l.account_id=a.id)`,[term.coach_id])];
 const effects=[...boundary.effects,
 db.prepare(`INSERT INTO club_coach_contracts
 (id,club_key,coach_id,invitation_id,generation,signed_at,start_season,start_day,first_payday_tick,initial_seasons,end_season,annual_salary_base,auto_renew)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(contractId,term.club_key,term.coach_id,invitation.id,world.generation,now,terms.startSeason,terms.startDay,terms.firstPaydayTick,
 terms.initialSeasons,terms.endSeason,terms.annualSalaryBase,Number(terms.autoRenew)),
 db.prepare("UPDATE account_game_activity SET last_access_at=MAX(last_access_at,?) WHERE account_id=?").bind(now,term.coach_id)];
 return {contractId,guards,effects,terms};
}
