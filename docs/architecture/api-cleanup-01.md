# API-CLEANUP-01 — API Canonicalization & Legacy Removal

Status: Draft/HOLD. Each macro intervention must update this checklist in the same commit, recording exact scope, verification, residual risks and dependencies. No merge, deployment, database migration or production mutation without explicit approval.

## Macro checklist
- [x] A01 — Canonical public CC requests: remove the obsolete denomination selector from HTTP query/body contracts, application callers and DEV proxy envelopes. Keep existing CC output markers and exact base-to-public projection.
- [ ] A01 verification — exact-head CI and browser/runtime QA; reconcile open PR overlaps before merge; confirm repository-wide request caller scan (GitHub code search incomplete at initial audit).
- [ ] A02 — Retired and duplicate endpoints: inventory consumers before removing HTTP 410 routes and redundant Admin World reads.
- [ ] A03 — Canonical namespaces and names: approve target mapping before migration; account vs footballer, club training, DEV isolation.
- [ ] A04 — Query semantics and pagination review: preserve necessary filters; assess contractSummary, page/offset/cursor, sort/order, season and match context semantics.
- [ ] A05 — Shared route contract and DEV proxy parity: reconcile ghost club overview, missing match events/context and obsolete Players page probe; preserve authorization, origin, CSRF, idempotency, environment and anonymous-read boundaries.
- [ ] A06 — Complete canonical API inventory, contract CI guard, exact-head regression and final approval.

## A01 — intervention log
Base: `d8e2b7290e8df2d0691402d3b6f79222892fd9cf`.

- Public Players collection/detail and club roster/contracts, Admin contract list/preview, player draft and economy reads now use canonical URLs/bodies without `denomination=cc2`. Unknown selector rejected by strict Worker parsing; DEV proxy query allowlists reject it as well.
- Browser Players URL no longer emits the selector, but can scrub known legacy bookmarks (ambiguous obsolete markers still fail closed for monetary bounds). Internal filter conversion remains explicit and public results remain scaled exactly once.
- Preserve `ccDenomination`, `X-FA-CC-Denomination`, monetary field names, base-unit ledger, quote hashes, authorization and schema. No DB or deployment changes.
- Updated request/response, parser, proxy and browser regression fixtures. Coverage includes canonical reads, retired selector rejection, and unchanged amounts/quote behavior. Tests authored, execution pending exact-head CI.
- Open PRs audited: #935, #943, #951, #954, #974, #976, #981. #951 overlaps UI callers; #954 overlaps Worker/proxy; #943 overlaps contracts domain. Reconcile on rebase and recheck all callers before merge. No changes made to these PRs.
- Remaining audit limitation: GitHub code search returned incomplete results; targeted source/test scan performed, full tracked-tree scan remains a verification gate. Historical docs, negative tests and internal denomination helpers are not request selectors.

## Verification rules
- Check exact PR head and main alignment, no green-run reruns.
- Preserve monetary equivalence (including zero/null, range rounding, signed ledger and quotes), public/private cache headers and permission boundaries.
- Run Site, Browser QA, Admin World and FULL evidence checks as applicable; record outcomes before marking verification complete.
- Never mark an unexecuted check PASS.
