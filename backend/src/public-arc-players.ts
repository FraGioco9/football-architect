/** #830: explicit projections AFTER canonical reads and publication guards. */
import {ARC_DENOMINATION,baseToArc,nullableBaseToArc} from '../../assets/arc-denomination.mjs';
import type {readPublicPlayer} from './public-players-read.ts';
import type {readPublicClubRosterContracts} from './public-club-roster-read.ts';
type ValuedPlayer={market_value_arc:number|null};
function publicArcPlayer<T extends ValuedPlayer>(player:T):T{
 return {...player,market_value_arc:nullableBaseToArc(player.market_value_arc)};
}
export function publicArcPlayers<T extends ValuedPlayer,R extends {players:T[]}>(data:R){
 return {...data,players:data.players.map(publicArcPlayer),arcDenomination:ARC_DENOMINATION.version};
}
export const ARC_DETAIL_HEADERS={'X-FA-ARC-Denomination':ARC_DENOMINATION.version};
export function publicArcDetail(data:Awaited<ReturnType<typeof readPublicPlayer>>){
 const term=data.contract;
 const contract=typeof term.salaryPerSeasonArc==='number'&&typeof term.paidThisSeasonArc==='number'
  ?{...term,salaryPerSeasonArc:baseToArc(term.salaryPerSeasonArc),paidThisSeasonArc:baseToArc(term.paidThisSeasonArc)}:term;
 return {...data,player:publicArcPlayer(data.player),contract};
}
export function publicArcRosterContracts(data:Awaited<ReturnType<typeof readPublicClubRosterContracts>>){
 return {...data,arcDenomination:ARC_DENOMINATION.version,players:data.players.map(player=>({
  ...publicArcPlayer(player),contract:{...player.contract,currentSeasonalSalaryArc:baseToArc(player.contract.currentSeasonalSalaryArc)}
 }))};
}
