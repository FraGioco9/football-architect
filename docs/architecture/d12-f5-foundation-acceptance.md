# D12-F5 — Foundation acceptance (Draft/HOLD)
Refs #779, #390, [approved TC-01–14](https://github.com/FraGioco9/football-conductor/issues/390#issuecomment-7364015155), #939/#942/#944/#946. Start from merged F4 main `e3b2e66981dcd049bd3934528bb008ac5d492a65`. User authorized proceeding with F5. Acceptance-only changes; no new schema or rules, production hook, remote migration, deployment or merge.

## Evidence inventory and remaining acceptance
Prior F4 exact-head standard CI 4/4 PASS, native Worker 420/420, operator 32/32; full synthetic local D1 6,400-player run [47177149903](https://github.com/FraGioco9/football-conductor/actions/runs/47177149903) PASS at 6a9f8c0. This is source-pinned local evidence, not proof of remote performance or numerical calibration.

| Gate | Existing evidence on merged F1–F4 | F5 acceptance work |
| --- | --- | --- |
| T01 Initialization/Gaussian | attribute-xp, private-progression runtime | Reconfirm exact head, retained identity/one-time baseline |
| T02 Accumulation/threshold/cap | attribute-xp, natural-event runtime | Reconfirm XP-only/99/multiple crossings |
| T03 Positional allocation/saturation | natural-development, training-foundation | Reconfirm conservation, 14 profiles, support restrictions |
| T04 Training/config | training-foundation, training-persistence runtime | Reconfirm distinct Coach, stale Save, affiliation episode and Focus |
| T05 Calendar/eligibility | daily-event-policy and admission runtime | Test 56/45 daily schedule, transitions, exact admission |
| T06 Atomicity/concurrency/retry/failure | F1/F2/F3 runtime; F4 manifest/runtime | Reconfirm cross-phase guards and adversarial population drift |
| T07 History/timestamp | F2/F4 receipts and history | Cross-day history pagination, actual receipt timestamp/source and baseline assertions added |
| T08 Privacy/authority | public allowlist/detail and F3 role checks | Actual detail/directory/roster/contracts after joint events; reject private attribute filter; audit remaining public/API/cache/log surfaces |
| T09 Affiliation/aging/retirement | F3 episode tests, canonical 0046/0050 lifecycle migration tests | Need combined progression-state carryover across real lifecycle transition, final private XP/history for retired and expiry/transfer; do not activate official clock |
| T10 World Updates/economics | F2 market index, F4 reconciliation and repair | Verify unchanged actual signed terms, mandate, payroll/ledger, canonical current roster and derived valuation; audit canonical salary reference consumer (planner currently optional destination context) and promotion/earned obligations |
| T11 Reset/restore | F4 whole-store restore/resume operator test | Reconfirm coherent partial event and immutable evidence; no remote/reset authority |
| T12 Native performance/boundedness | source-pinned F4 6,400-player run, manifest + seal -80.2% calls/-79.6% elapsed | Reuse unchanged workload evidence and rerun affected native suites; no inference of remote SLA, official pipeline or all-season throughput |

First increment extends existing real local Worker/D1 destination-day runtime test with cross-day receipt/history, public and economic invariants. Test authored, not yet executed at new head. This does not certify every gate. Subsequent work targets actual canonical lifecycle transition and complete privacy/authority audit, resolves any demonstrated gap under approved scope, then records exact-head evidence. Any material new schema or policy requires separate approval. F4 benchmark need not be repeated for test/doc-only changes unless affected runtime behavior changes.

## Excluded from F5
D12-ME/T13 requires certified ME05/#919/#922 official match evidence; no fabricated sporting XP. C01/C02/T14 statistical calibration remains separate. D12 #580 Progression and D13 #585 Training need page-specific UX/API approval after foundation; no public XP amounts, suitability or private management exposure. Keep Draft/HOLD until owner separately authorizes merge.

## Second increment: exact population and native lifecycle boundary
Static audit identified that the existing completed consumer guard compared receipt/proof counts but did not independently reject a newly eligible outsider. Add exact active population count plus anti-join to the immutable manifest in the mandatory same-transaction dependent-consumer guard. The regression test changes a previously excluded fixture player's eligibility after completion, requires the guarded clock CAS to fail, restores it, and resumes. Existing 0061 SQL clock trigger itself lacks this explicit post-completion outsider check; no already-merged migration is rewritten here. Raw unguarded SQL must never be treated as an authorized consumer. Review whether an additive SQL fence is required before F5 closure; separate schema approval required.
The new native D1 test positions a disposable world at Day 55 (not a full-season rehearsal), commits a Day 56 Natural-only event, validates no Training receipts, advances only via completion guard, invokes the actual merged 0046 lifecycle trigger with a fixture Season 2 snapshot, tests late transaction rollback and then aging/retirement/expiry/mandate termination, unchanged ledger and entire private progression store, derived valuation invalidation/recalculation, historical replay, and genuine new-entry initialization. This is SQL-boundary evidence, not official archive/settlement/Season 2 approval authority, actual match evidence or a full authenticated lifecycle run. Fresh native execution pending. The F4 source-pinned scale evidence remains valid for the unchanged per-player writer; new final population guard must be verified natively. No schema change or activation.
