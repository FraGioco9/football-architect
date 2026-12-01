/** #855 typed Coach money directions, independent of the ARC/CC storage codec.
 * These are domain plans, NOT accepted LedgerIntent values until the schema
 * and journal route guards are extended. */
import {ApiError} from './errors.ts';
export type CoachPostingKind='payday'|'dismissal'|'resignation';
export type CoachPostingPurpose='COACH_PAYROLL'|'COACH_DISMISSAL'|'COACH_RESIGNATION';
export function coachPostingPlan(input:{kind:CoachPostingKind;amountBase:number;clubKey:string;coachId:string;availableDebitBase:number;creditBalanceBase:number;ledgerLimitBase:number}){
 const {kind,amountBase,clubKey,coachId,availableDebitBase,creditBalanceBase,ledgerLimitBase}=input;
 if(!['payday','dismissal','resignation'].includes(kind)||!/^[A-Z]{2,3}-[1-9][0-9]?$/.test(clubKey)||!coachId||
 coachId.length>160||coachId.trim()!==coachId||/[\u0000-\u001f]/.test(coachId)||
 ![amountBase,availableDebitBase,creditBalanceBase,ledgerLimitBase].every(n=>Number.isSafeInteger(n)&&n>=0)||
 ledgerLimitBase===0||availableDebitBase>ledgerLimitBase||creditBalanceBase>ledgerLimitBase)throw new ApiError(503,'coach_settlement_unavailable');
 const purpose:CoachPostingPurpose=kind==='payday'?'COACH_PAYROLL':kind==='dismissal'?'COACH_DISMISSAL':'COACH_RESIGNATION';
 const club='club:'+clubKey,wallet='user:'+coachId;
 const debit=kind==='resignation'?wallet:club,credit=kind==='resignation'?club:wallet;
 // The current ledger caps each balance and total issuance. A settlement
 // larger than the cap cannot be funded, even if split into multiple postings.
 if(amountBase>availableDebitBase||amountBase>ledgerLimitBase-creditBalanceBase)throw new ApiError(409,'coach_insufficient_settlement_funds');
 return {purpose,debit,credit,amountBase,lines:amountBase===0?[]:[{accountId:debit,amountBase:-amountBase},{accountId:credit,amountBase}]};
}
