/** #830: explicit transport projection, AFTER canonical reads and guards. */
import {ARC_DENOMINATION,nullableBaseToArc} from '../../assets/arc-denomination.mjs';

type ValuedPlayer={market_value_arc:number|null};
function publicArcPlayer<T extends ValuedPlayer>(player:T):T{
 return {...player,market_value_arc:nullableBaseToArc(player.market_value_arc)};
}
export function publicArcPlayers<T extends ValuedPlayer,R extends {players:T[]}>(data:R){
 return {...data,players:data.players.map(publicArcPlayer),arcDenomination:ARC_DENOMINATION.version};
}
export function publicArcDetail<T extends ValuedPlayer,R extends {player:T}>(data:R){
 return {...data,player:publicArcPlayer(data.player),arcDenomination:ARC_DENOMINATION.version};
}
