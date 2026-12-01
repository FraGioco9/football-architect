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

// Rewards V1 digest preimages deliberately keep their original field names.
// Neither the canonical plan nor the returned manifest exposes those names.
export function rewardManifestV1(configVersion,p){
 return {schemaVersion:1,configVersion,plan:{
  generation:p.generation,season:p.season,day:p.day,rewardVersion:p.rewardVersion,evidenceHash:p.evidenceHash,
  annualBudgetArc:p.annualBudgetBaseCc,startingHoldArc:p.startingHoldBaseCc,totalArc:p.totalBaseCc,endingHoldArc:p.endingHoldBaseCc,
  rows:p.rows.map(r=>({businessKey:r.businessKey,competitionId:r.competitionId,clubKey:r.clubKey,component:r.component,amountArc:r.amountBaseCc}))
 }};
}
export function rewardCompletionV1(i){
 return {schemaVersion:1,generation:i.generation,season:i.season,day:i.day,manifestHash:i.manifestHash,
  priorManifestHash:i.priorManifestHash,holdId:i.holdId,holdRemainingArc:i.holdRemainingBaseCc,paidArc:i.paidBaseCc,
  receipts:i.receipts.map(row=>({id:row.id,businessKey:row.business_key,requestHash:row.request_hash}))};
}
