import {CC_DENOMINATION,baseToCc,nullableBaseToCc} from '../../assets/cc-denomination.mjs';
/** #891: explicit CC read projection from canonical base units.
 * Legacy projected amounts are accepted only by the separately named parity adapters. */
const version=CC_DENOMINATION.version;
export const CC_DETAIL_HEADERS=Object.freeze({'X-FA-CC-Denomination':version});
function rename(row,pairs,convert=value=>value){
 const result={...row};
 for(const [from,to] of pairs){
  if(Object.hasOwn(result,to))throw new TypeError('invalid_cc_projection');
  if(Object.hasOwn(result,from)){result[to]=result[from]===undefined?undefined:convert(result[from]);delete result[from];}
 }
 return result;
}
function marker(data){
 if(data.arcDenomination!=='arc-denomination-v2'||Object.hasOwn(data,'ccDenomination'))throw new TypeError('invalid_cc_projection');
 const {arcDenomination,...rest}=data;
 return {...rest,ccDenomination:version};
}
const player=row=>rename(row,[['market_value_arc','market_value_cc']]);
const balance=row=>rename(row,[['balanceArc','balanceCc'],['heldArc','heldCc'],['availableArc','availableCc']]);
export function toCcPlayers(data){return {...marker(data),players:data.players.map(player)};}
export function toCcDetail(data){return {...data,player:player(data.player),contract:rename(data.contract,[['salaryPerSeasonArc','salaryPerSeasonCc'],['paidThisSeasonArc','paidThisSeasonCc']])};}
export function toCcRosterContracts(data){return {...marker(data),players:data.players.map(row=>({...player(row),contract:rename(row.contract,[['currentSeasonalSalaryArc','currentSeasonalSalaryCc']])}))};}
export function toCcContractList(data){return {...marker(data),players:data.players.map(row=>({...row,contract:row.contract===null?null:rename(row.contract,[['annualSalaryArc','annualSalaryCc']])}))};}
export function toCcContractQuote(data){return rename(marker(data),[['minimumArc','minimumCc'],['referenceArc','referenceCc'],['maximumArc','maximumCc'],['annualSalaryArc','annualSalaryCc']]);}
export function toCcDraft(data){return {...marker(data),candidates:data.candidates.map(player)};}
export function toCcEconomySummary(data){return {...marker(data),accounts:data.accounts.map(balance),
 genesis:rename(data.genesis,[['plannedArc','plannedCc'],['issuedArc','issuedCc'],['clubCapitalArc','clubCapitalCc'],['plannedFreeReserveArc','plannedFreeReserveCc']]),
 rewards:{...data.rewards,rows:data.rewards.rows.map(row=>rename(row,[['forecastArc','forecastCc'],['creditedArc','creditedCc']]))},
 payroll:{...data.payroll,rows:data.payroll.rows.map(row=>rename(row,[['earnedArc','earnedCc'],['paidArc','paidCc'],['outstandingArc','outstandingCc'],['pendingArc','pendingCc'],['arrearsArc','arrearsCc']]))}
};}
export function toCcEconomyReconciliation(data){return {...marker(data),report:rename(data.report,[['stockArc','stockCc'],['netIssuedArc','netIssuedCc']])};}
export function toCcEconomyClubs(data){return {...marker(data),rows:data.rows.map(balance)};}
export function toCcEconomyLedger(data){return {...marker(data),rows:data.rows.map(row=>rename(row,[['amountArc','amountCc']]))};}

function baseMarker(data){
 if(Object.hasOwn(data,'arcDenomination')||Object.hasOwn(data,'ccDenomination'))throw new TypeError('invalid_cc_projection');
 return {...data,ccDenomination:version};
}
const ccInteger=nullableBaseToCc;
function ccDecimal(value){
 if(value===null)return null;
 if(typeof value!=='string'||!/^(-?[1-9][0-9]*|0)$/.test(value))throw new TypeError('invalid_cc_amount');
 return String(baseToCc(Number(value)));
}
const ccPlayer=row=>rename(row,[['market_value_arc','market_value_cc']],ccInteger);
const ccBalance=row=>rename(row,[['balanceArc','balanceCc'],['heldArc','heldCc'],['availableArc','availableCc']],ccDecimal);
/** Canonical base reads only. All monetary values scale exactly once. */
export function projectCcPlayers(data){return {...baseMarker(data),players:data.players.map(ccPlayer)};}
export function projectCcDetail(data){
 if(Object.hasOwn(data,'arcDenomination')||Object.hasOwn(data,'ccDenomination'))throw new TypeError('invalid_cc_projection');
 return {...data,player:ccPlayer(data.player),contract:rename(data.contract,[['salaryPerSeasonArc','salaryPerSeasonCc'],['paidThisSeasonArc','paidThisSeasonCc']],ccInteger)};
}
export function projectCcRosterContracts(data){return {...baseMarker(data),players:data.players.map(row=>({...ccPlayer(row),contract:rename(row.contract,[['currentSeasonalSalaryArc','currentSeasonalSalaryCc']],ccInteger)}))};}
export function projectCcContractList(data){return {...baseMarker(data),players:data.players.map(row=>({...row,contract:row.contract===null?null:rename(row.contract,[['annualSalaryArc','annualSalaryCc']],ccInteger)}))};}
export function projectCcContractQuote(data){return rename(baseMarker(data),[['minimumArc','minimumCc'],['referenceArc','referenceCc'],['maximumArc','maximumCc'],['annualSalaryArc','annualSalaryCc']],ccInteger);}
export function projectCcDraft(data){return {...baseMarker(data),candidates:data.candidates.map(ccPlayer)};}
export function projectCcEconomySummary(data){return {...baseMarker(data),accounts:data.accounts.map(ccBalance),
 genesis:rename(data.genesis,[['plannedArc','plannedCc'],['issuedArc','issuedCc'],['clubCapitalArc','clubCapitalCc'],['plannedFreeReserveArc','plannedFreeReserveCc']],ccDecimal),
 rewards:{...data.rewards,rows:data.rewards.rows.map(row=>rename(row,[['forecastArc','forecastCc'],['creditedArc','creditedCc']],ccDecimal))},
 payroll:{...data.payroll,rows:data.payroll.rows.map(row=>rename(row,[['earnedArc','earnedCc'],['paidArc','paidCc'],['outstandingArc','outstandingCc'],['pendingArc','pendingCc'],['arrearsArc','arrearsCc']],ccDecimal))}
};}
export function projectCcEconomyReconciliation(data){return {...baseMarker(data),report:rename(data.report,[['stockArc','stockCc'],['netIssuedArc','netIssuedCc']],ccDecimal)};}
export function projectCcEconomyClubs(data){return {...baseMarker(data),rows:data.rows.map(ccBalance)};}
export function projectCcEconomyLedger(data){return {...baseMarker(data),rows:data.rows.map(row=>rename(row,[['amountArc','amountCc']],ccDecimal))};}
