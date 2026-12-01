/** #891: persisted V1 economic evidence format.
 *
 * ARC keys in this file are historical wire literals, not current currency
 * names. Existing SQL guards and stored digests depend on these exact bytes.
 * All inputs are canonical BASE integers (no public denomination conversion).
 * A new evidence version requires separate guards and explicit replay support.
 */
export function ledgerLinesV1(lines){
 return lines.map(({accountId,amountCc})=>({accountId,amountArc:amountCc}));
}
export function encodeLedgerLinesV1(lines){
 return JSON.stringify(ledgerLinesV1(lines));
}
export function encodeLedgerIntentV1(i){
 // Preserve original property order: this is JSON.stringify, NOT canonical JSON.
 return JSON.stringify({businessKey:i.businessKey,requestKey:i.requestKey,purpose:i.purpose,actorKind:i.actorKind,actorId:i.actorId,
  configVersion:i.configVersion,sourceId:i.sourceId,generation:i.generation,season:i.season,day:i.day,
  reversalOf:i.reversalOf,holdId:i.holdId,lines:ledgerLinesV1(i.lines)});
}
export function payrollCompletionV1({runId,seal,plannedCc,paidCc,arrearsCc,receipts}){
 // Caller applies the existing sorted-key canonicalHash.
 return {runId,seal,plannedArc:plannedCc,paidArc:paidCc,arrearsArc:arrearsCc,receipts};
}
export function encodeOpeningContractQuoteV1(q){
 // Quote V1 is hashed as ordered JSON; keep historical keys and nested bounds.
 return JSON.stringify({kind:'opening-contract-quote-v1',generation:q.generation,revision:q.revision,club:q.club,id:q.id,duration:q.duration,
  playerPayloadHash:q.playerPayloadHash,salaryFormulaVersion:q.salaryFormulaVersion,forecastVersion:q.forecastVersion,
  expectedAnnualRewardsArc:q.expectedAnnualRewardsCc,financeVersion:q.financeVersion,bounds:q.bounds,newDue:q.newDue,committed:q.committed,availableArc:q.availableCc});
}
