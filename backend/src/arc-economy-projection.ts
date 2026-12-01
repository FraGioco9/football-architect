/** #830: opt-in monetary read projection. No audit input, financial write,
 * snapshot fingerprint, stored journal or reconciliation predicate is changed. */
import {ARC_DENOMINATION,baseToArc} from '../../assets/arc-denomination.mjs';
import {ApiError} from './errors.ts';
import type {readAdminEconomySummary,readAdminEconomyReconciliation,readAdminEconomyClubs,readAdminEconomyLedger} from './admin-inspection.ts';

/** The inspection contract uses decimal strings, including signed issuance.
 * Reject invalid or unsafe amounts instead of returning a rounded audit value. */
export function economyAmountArc2(value:string|null):string|null{
 if(value===null)return null;
 if(typeof value!=='string'||!/^(-?[1-9][0-9]*|0)$/.test(value))throw new ApiError(503,'admin_inspection_unavailable');
 try{return String(baseToArc(Number(value)))}catch{throw new ApiError(503,'admin_inspection_unavailable')}
}
const marker={arcDenomination:ARC_DENOMINATION.version} as const;
const balances=<T extends {balanceArc:string|null;heldArc:string|null;availableArc:string|null}>(row:T)=>({...row,
 balanceArc:economyAmountArc2(row.balanceArc),heldArc:economyAmountArc2(row.heldArc),availableArc:economyAmountArc2(row.availableArc)});
export function economySummaryArc2(data:Awaited<ReturnType<typeof readAdminEconomySummary>>){
 const g=data.genesis;
 return {...data,...marker,accounts:data.accounts.map(balances),
  genesis:{...g,plannedArc:economyAmountArc2(g.plannedArc),issuedArc:economyAmountArc2(g.issuedArc),clubCapitalArc:economyAmountArc2(g.clubCapitalArc),plannedFreeReserveArc:economyAmountArc2(g.plannedFreeReserveArc)},
  rewards:{...data.rewards,rows:data.rewards.rows.map(row=>({...row,forecastArc:economyAmountArc2(row.forecastArc),creditedArc:economyAmountArc2(row.creditedArc)}))},
  payroll:{...data.payroll,rows:data.payroll.rows.map(row=>({...row,earnedArc:economyAmountArc2(row.earnedArc),paidArc:economyAmountArc2(row.paidArc),outstandingArc:economyAmountArc2(row.outstandingArc),pendingArc:economyAmountArc2(row.pendingArc),arrearsArc:economyAmountArc2(row.arrearsArc)}))}
 };
}
export function economyReconciliationArc2(data:Awaited<ReturnType<typeof readAdminEconomyReconciliation>>){
 return {...data,...marker,report:{...data.report,stockArc:economyAmountArc2(data.report.stockArc),netIssuedArc:economyAmountArc2(data.report.netIssuedArc)}};
}
export function economyClubsArc2(data:Awaited<ReturnType<typeof readAdminEconomyClubs>>){
 return {...data,...marker,rows:data.rows.map(balances)};
}
export function economyLedgerArc2(data:Awaited<ReturnType<typeof readAdminEconomyLedger>>){
 return {...data,...marker,rows:data.rows.map(row=>({...row,amountArc:economyAmountArc2(row.amountArc)}))};
}
/** A single literal terminal marker is allowed; all other query validation
 * remains in the existing endpoint parser. Do not reinterpret legacy reads. */
export function splitEconomyDenomination(search:string){
 const query=new URLSearchParams(search);
 const versions=query.getAll('denomination');
 if(!versions.length)return {arc2:false,cc2:false,query};
 if(versions.length!==1||!['arc2','cc2'].includes(versions[0])||!/(?:^\?|&)denomination=(?:arc2|cc2)$/.test(search))throw new ApiError(422,'invalid_economy_query');
 query.delete('denomination');
 return {arc2:versions[0]==='arc2',cc2:versions[0]==='cc2',query};
}
