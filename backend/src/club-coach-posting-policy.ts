/** #855 typed Coach money directions, independent of the ARC/CC storage codec.
 * These are domain plans, NOT accepted LedgerIntent values until the schema
 * and journal route guards are extended. */
import {ApiError} from './errors.ts';
import {coachPaydayIdentity} from './club-coach-payday-policy.ts';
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

/** Canonical source-bound draft, not an accepted LedgerIntent. The eventual
 * atomic writer supplies live authorization, policy and the V1 journal codec.
 * Derive direction and identity from the same immutable Coach evidence. */
export function coachJournalDraft(input:{kind:CoachPostingKind;contractId:string;generation:string;season:number;day:number;eventId:string;clubKey:string;coachId:string;amountBase:number}){
 const {kind,contractId,generation,season,day,eventId,clubKey,coachId,amountBase}=input;
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const limit=1_000_000_000_000;
 const invalid=()=>new ApiError(503,'coach_settlement_unavailable');
 if(!uuid.test(contractId)||!uuid.test(generation)||!Number.isSafeInteger(season)||season<0||!Number.isSafeInteger(day)||day<0||day>56||
 (season===0?day!==0:day===0)||!eventId||eventId.length>160||eventId.trim()!==eventId||/[\u0000-\u001f]/.test(eventId)||
 !Number.isSafeInteger(amountBase)||amountBase<=0||amountBase>limit)throw invalid();
 const route=coachPostingPlan({kind,amountBase,clubKey,coachId,availableDebitBase:limit,creditBalanceBase:0,ledgerLimitBase:limit});
 let sourceId:string;
 if(kind==='payday'){
  if(season===0||(day!==28&&day!==56))throw invalid();
  const identity=coachPaydayIdentity(contractId,generation,{season,day});
  if(eventId!==identity.sealId)throw invalid();
  sourceId=identity.receiptId;
 }else sourceId='coach-termination:'+contractId;
 const businessKey=sourceId+':post';
 return {...route,contractId,eventId,sourceId,businessKey,requestKey:businessKey,generation,season,day};
}
