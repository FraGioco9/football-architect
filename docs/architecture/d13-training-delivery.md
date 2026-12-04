# D13 Training — I01 delivery audit and HOLD gates

Refs #585, #681, #390, #779, #855. Owner approved D13-01–13 and one Draft/HOLD PR, one commit per intervention. Baseline `80c47961c040fb23808ace12e3449d8ca5285765`. This audit is source inspection only; no runtime, migration, official calendar, remote data or deployment action.

## Canonical boundaries at baseline

- `backend/src/domain/progression/training-catalog.ts`: 23 canonical programs, four immutable group identities, primary-position defaults; publish support names only, never provisional numerical weights.
- `training-configuration.ts` in the same directory: exact roster coverage, episode identity, Position/Focus union, primary fallback at cap. Owner revision: custom groups may be renamed while occupied; confirmed deletion returns members to their primary-position default group in the local draft, preserving Individual targets. Whole-config Save permits subsequent explicit moves and rejects dangling assignments; permanent group identities/programs and all other validation remain fixed.
- `training-configuration-repository.ts`: append-only revisions, guarded read with needsReconciliation, system reconciliation, CAS Save, isolated freeze. Read has no Training writes. Existing Save increments revision; no durable request identity/no-op handling yet.
- `training-authority.ts`: current effective-contract roster and contiguous affiliation episodes; exact guard includes payload, contract and episode. Preserve canonical membership and no stale resurrection.
- `club-role-authority.ts`, `club-role-policy.ts`, `http-player.ts`: roster read, training write, session/CSRF/origin. Distinct inactive/ineligible Coach does not imply President write authority. Live sidebar must use authoritative account context; `assets/role-navigation.js` still uses preview context and placeholder Training link.
- `http-contract.ts`: account private no-store headers; streaming JSON parser default 4096 bytes; Training-only approved 256 KiB ceiling requires native resource verification.
- `daily-event-policy.ts`, `daily-event-manifest-repository.ts`, `natural-event-repository.ts`: destination boundary, immutable candidate/receipt evidence and reconciliation. Existing processing still guards current contract/config evidence; do not assume post-cutoff changes already work. No official scheduler activation.
- `assets/routes-registry.js` and `assets/club-model.js` currently list public Club views, not Training. Add distinct private route identity, preserve public tabs/redirects. Use canonical generators, same-page query navigation, no hand-edited output.
- `backend/migrations/0060_club_training_configuration.sql`: revisions/frozen sessions/applied links. Durable Save idempotency may need additive storage; **no DDL until separate exact owner approval**. No schema changes in I01.

## Parallel work inventory

Open PR file lists inspected at audit:
| PR | Observed changed paths / boundary |
|---|---|
| #954 D12 public progression | 9 files; public progression projection/period/snapshot and test ownership. No Training private payload leakage; coordinate ownership manifest. |
| #953 career milestones | 14 files; migration 0064, public player career/read and sporting reset preview; coordinate generation/reset and ownership. |
| #951 branding namespaces | 24 files; direct prospective overlap in club-model.js and club/browser QA. Recheck exact heads before shared-file edits, use canonical namespaces. |
| #943 contracts | 25 files; 0059, 0062, 0065, interval/fence/evidence modules and runtime tests. Head ba6f5db65390f3d1b84dd58cd3e4f4d7c098100b contains inert 0065 snapshot pin table with HOLD insert trigger. Neither activation nor F4 parity certified. Coordinate temporal authority; do not duplicate or reserve conflicting migrations. |
| #935 carry diagnostic | 10 files; no observed direct Training owner overlap. |
| #454 kit maker | 90 files; shared CI test ownership manifest only in inspected owner-path filter; remains independent. |

Recheck open PRs and exact main before each shared-path intervention. No changes to those branches. No new schema migration number selected.

## Delivery sequence

- I01 (this commit): source audit, conflict inventory, bounded delivery plan.
- I02: coherent private GET projection from one guarded snapshot; allowlisted public identity, 20 attributes, 23 catalog supports, opaque version/epoch/affiliation, authoritative session status, pending reconciliation and typed errors. No GET writes. Unit/HTTP/native privacy and coherence tests; unavailable cutoff must not be fabricated.
- I03: strict whole-config POST, semantic validation and no-op, current authority and exact atomic CAS, same-draft transitions, typed conflict responses. Durable idempotency exact DDL proposal and separate approval gate if required; do not ship unsafe retry semantics.
- I04: canonical private route/generators, real-role sidebar, Group tables and accessible drag/move, program selector and custom group actions.
- I05: Individual table, single categorized selector (Position - CB / Shooting (84)), canonical natural roles and cap-disabled attributes.
- I06: one shared in-memory draft, floating popup, history/refresh/BFCache guard, explicit three-way conflict review, no autosave or private persistence.
- I07: canonical event-driven reconciliation and recovery, effective affiliation changes and cap, no-op/initialization, reset/restore, immutable cutoff; certify #943 and F4 concurrent operation parity. No blanket contract lock or guard removal; no official activation.
- I08: EN/DE/ES/FR/IT, both themes, responsive, skeleton/first paint, keyboard/touch, request counts, isolated native Worker/D1 and benchmark, 256 clubs/6400 synthetic players, exact-head required CI and physical Safari QA. No unnecessary rerun.

## Acceptance and known constraints

Only local isolated Worker/D1 or approved isolated CI. Default dev launcher uses shared remote D1; use explicit --local. LAN is frontend-only and denies authenticated API; physical iPhone Safari private-page QA requires an authorized safe isolated fixture/approach, not exposing account API or treating Chromium as equivalent. Do not claim Safari/native/benchmark PASS until executed. No new CI exclusions, no fake data in real UI, no unrelated refactor. Existing shared assets/registry/generators, public APIs and sporting rules preserved. Full mandatory gates on stable exact SHA according to current CI policy. This document does not activate any feature. No merge/automerge, deployment, remote database operation, unauthorized DDL, issue closure or official calendar advancement.

Evidence: source inspection and open PR inventories only. Runtime tests and benchmark not executed in I01. Next I02 on same branch after baseline verification.

## I07 — bounded lifecycle recovery and temporal HOLD

Source baseline: `6373386e027dad2df9e9508eccb78a00e9b75441`. #943 inspected at `e61e519f694a46be75fa7e2e7f19a66f30554d3e`, still Draft. Current effective-contract relation is the legacy tick projection, not the future interval/pin writer. D12-F4 migration 0061 has Pending config fence, stale scope/contract/episode/receipt guards, and incomplete/completed clock fences. Frozen config references are immutable; the current contract proof still matters during processing and completion. Do not remove any of these guards, modify existing migrations, or make contracts wait on Training.

I07 provides bounded private system entry points in the existing Training repository: affected-club reconciliation (up to four) and ordered active-club sweep (up to four per batch), verified canonical current-world/season membership including AI and empty clubs, exact roster/revision guards, atomic page rollback, replay/no-op, no new queue or persistence. Partial opening or outstanding/unconsumed destination blocks recovery. On stale world restart the sweep under the new authority. GET remains side-effect-free. Reset preview explicitly covers new save receipts and frozen/applied evidence; existing generation-changing reset fence remains, not a destructive recovery protocol.

The actual official event/contract/clock hooks **remain HOLD**, not installed: invoke affected-club reconciliation after a committed effective membership or cap event, and sweep after published opening/season transition or recovery, only when the committed world is known and the snapshot has been consumed. Existing #943/F4 temporal guards do not yet support unrestricted concurrent contractual operations. The isolated test cases do not certify official scheduling, restore, full 6400-player scale or migration compatibility with #943. No automatic invocation on player GET, no new public route, no official calendar action. Final activation requires native interval/pin parity and a verified event-driven caller/recovery path independent of human visits. Full-world benchmark, full-chain/native results and manual QA remain pending.

## I08 — presentation hardening / isolated model evidence

All 23 program names localized in EN/DE/ES/FR/IT without changing IDs or custom names; supported attribute tooltips use local labels. Generated neutral shell headers match the known Group columns; restore/loading recreates only neutral skeletons, no invented rows. Popup width follows the content pane; focus and reduced-motion handling improved. Existing owned route tests include catalog coverage and a synthetic 256-club / 6400-player frontend model benchmark (not a Worker/D1 benchmark).

Exact-source isolated JS results: {"assertions":1300,"evidence":[{"name":"D13 catalog translations preserve canonical IDs in all five locales","ms":0},"D13 model synthetic benchmark: 256 clubs, 6400 players, 115ms, 672173 ASCII payload bytes (aggregate, not per request)",{"name":"D13 isolated browser model benchmark: 256 clubs, 6400 synthetic players","ms":115}]}. These timings are one isolated execution, not a browser or production SLA. Native D1 scale, physical Safari, visual screenshots, combined CI and I07 temporal/event integration remain uncertified. Prior FULL gate 47235370727 failed with GitHub Server Error while waiting for the required workflows; no bypass or manual rerun.

## I08 — exact-head Site failure repair

Site run 47236967620, landing job 144720533081 on 797770a: seven failures identified. Preserve all original route fixtures and security checks; pin the two approved Training redirects, one rewrite and two private header rules separately. Training shell/assets are allowlisted; backend and migration remain excluded. Protected Debug staging and local preview do not inject simulation into Training. Guard optional legacy sidebar DOM; retain Admin error geometry and conditional non-anonymous Training BFCache refresh, with no second anonymous 401. Exact-source checks in isolated JS: 22 PASS (ordered route fixture and neutral staging identity). Full Node/Browser/Admin and exact-head gate remain required; no broad rerun, no security exemptions, no schema or remote change.
