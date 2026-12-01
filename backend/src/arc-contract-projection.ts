/** #830: denomination boundary for contractual display, never signed evidence.
 * The original quote hash and all nonmonetary fields remain byte-for-byte
 * identical. Signing still consumes only the canonical quote hash and IDs. */
import {ARC_DENOMINATION,baseToArc,nullableBaseToArc} from '../../assets/arc-denomination.mjs';
import {ApiError} from './errors.ts';
import type {readPlayerContracts,previewAdminContract} from './player-club-contracts.ts';

export function contractListArc2(data:Awaited<ReturnType<typeof readPlayerContracts>>){
 return {...data,arcDenomination:ARC_DENOMINATION.version,players:data.players.map(player=>({
  ...player,contract:player.contract===null?null:{...player.contract,annualSalaryArc:nullableBaseToArc(player.contract.annualSalaryArc)}
 }))};
}
export function contractQuoteArc2(data:Awaited<ReturnType<typeof previewAdminContract>>){
 return {...data,arcDenomination:ARC_DENOMINATION.version,minimumArc:baseToArc(data.minimumArc),
  annualSalaryArc:nullableBaseToArc(data.annualSalaryArc),
  ...('referenceArc' in data&&data.referenceArc!==undefined?{referenceArc:baseToArc(data.referenceArc)}:{}),
  ...('maximumArc' in data&&data.maximumArc!==undefined?{maximumArc:baseToArc(data.maximumArc)}:{})};
}
export function splitContractQuoteDenomination(input:unknown){
 if(input===null||typeof input!=='object'||Array.isArray(input)||!Object.hasOwn(input,'denomination'))return {arc2:false,cc2:false,input};
 const {denomination,...terms}=input as Record<string,unknown>;
 if(denomination!=='arc2'&&denomination!=='cc2')throw new ApiError(422,'invalid_player_contract');
 return {arc2:denomination==='arc2',cc2:denomination==='cc2',input:terms};
}
