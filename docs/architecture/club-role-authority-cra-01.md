# CRA-01 — Canonical club-role authority audit (#855)

Baseline: main `5b2dd1880ce7a59d0663dee278207e6e6e7ac690`. Owner-approved residual plan, 5 Dec 2026. Preserve merged #912 (`f1cb16a`), PLAN-02 V2 and subsequent immutable-compensation correction. This is a bounded first certification checkpoint, not a second role implementation.

## Reviewed authority paths

| Source | Evidence / boundary |
| --- | --- |
| `backend/migrations/0053_club_coach_authority.sql` | Partial unique license/open Coach indexes, reciprocal acquisition guards, accepted invitation origin, immutable events. No duplicate President authority store. |
| `backend/src/club-role-policy.ts` | President financial/club-side capabilities, effective Coach sporting capabilities, fallback only absent a distinct Coach; inactive/ineligible Coach reserves role, AI sport. Future negotiated successor cannot act prematurely. |
| `backend/src/club-role-authority.ts` | Approved opening membership or verified seasonal snapshot, exact world generation/revision/coordinate and role evidence, verified-account and session/credential/CSRF checks in guarded batch. Preparation alone is not mutation authority. |
| `backend/src/club-licenses.ts`, `club-license-coach-transition.ts` | Current Admin custody writer uses unified Admin session and expected version, active membership for assignments, atomic cross-role exclusion and pending invitation cleanup. Revocation/transfer preserves distinct Coach. Same-club acquisition consent is fail-closed pending CRA-03 / #781. |
| `backend/src/club-coach-invitation-plans.ts`, `club-coach-invitation-commands.ts` | President capability on invitation creation; participant/session, current license, incumbent and invitation guards on resolution; authenticated acceptance/replay and separate economic preconditions. |
| `backend/src/club-role-account-deletion.ts` | Active roles and pending invitation cohort protected. Historical Agent mandate deletion intentionally blocked, owned by #777 and contract delivery. |
| `backend/src/domain/progression/training-authority.ts` | Private read uses roster capability; write uses training capability. System paths use canonical active club set rather than a user-supplied role. #992 owns I07 and actual transport/ordered cutoff certification. |
| `backend/src/http-player.ts`, `club-role-account-read.ts` | Authenticated account/session/permissions and private role projections, no public role authority. Bootstrap freshness and interactive activity handoff are CRA-02, not UI implementation. |
| `backend/docs-auth-security-be-05.md` | Club role is not Admin; unified account session plus separate enabled operator and explicit grants for Admin. |

## Existing and new evidence

#912 certified native 387/387, four mandatory workflows, and actual enrolled multi-season lifecycle; these are historical evidence, not a new exact-head PASS. Existing `club-role-policy.test.ts` covers AI/fallback/distinct roles, inactive/ineligible identity, invalid evidence and successor timing. Existing `club-licenses-runtime.test.ts` and `coach-financial-exit-runtime.test.ts` cover actual custody commands, conflicts, deletion and concurrent acceptance.

CRA-01 adds native assertions to the already-owned funded D1 fixture (no new discovery path): positive current President and Coach proof, forbidden opposite capability and outsider, mismatched credential proof denied at batch time, pre-revocation proofs rejected after custody changes (including retained Coach's stale evidence), freshly derived Coach proof remains valid, new President proof succeeds and old President cannot regain authority. Existing custody/financial assertions unchanged. No production code change; no new schema. New assertions authored, execution pending.

## Concurrent work

Open PR inventory at audit: #943, #976, #1001, #1002. Checked their changed paths (101 / 13 / 4 / 1 respectively); no overlap with the targeted role runtime test or this audit. #943 owns ordered contracts, mandates, cutoff and payroll integration, including shared season lifecycle test and CI ownership. Do not edit that branch or shared paths as part of this checkpoint. Recheck all heads before subsequent changes. No duplicate Training, commercial fulfillment, UI or Profile work.

## Remaining CRA-01 work / gates

This is a targeted source audit, not an exhaustive repository-wide writer/consumer proof. Complete inventory of actual role consumers and system/Admin adapters, session expiry/revocation and account eligibility changes between proof and commit, cross-club transaction races, and relevant negative/rollback tests. Fix only demonstrated gaps; preserve historical receipts and existing semantics. Check exact-head mandatory CI at stable candidate per repository policy; no manual rerun or bypass. Separate later macrointerventions and dependencies remain open.

No local checkout or runtime execution in this checkpoint; source and connector inspection only. No deployment, remote database operations, calendar/economic action, gameplay activation, merge/automerge, UI, or issue closure authorized.

## Checkpoint 2 — session and eligibility proof regressions

General CI on exact `3abe9586a992c6d94045adad91d7adee9298fcda`: [47524005046](https://github.com/FraGioco9/football-conductor/actions/runs/47524005046), all six jobs PASS. Current policy is General PR gate; standalone FULL is not a PR gate. The fixed General runtime inventory in `tools/ci-general-tests.json` does not include `coach-financial-exit-runtime.test.ts`; the new native assertions are therefore not executed/certified by this result. No manual dispatch or rerun.

Reviewed `player-account-management.ts` (credential-version change and session invalidation) and `club-coach-exit-plans.ts` (current authority and session guards). Added focused disposable D1 assertions on the already-certified historical concurrent-acceptance fixture: exact expiry boundary, deleted session after prepared proof, credential version changed after preparation, fresh credential accepted, disabled account after preparation denies both stale and newly prepared sporting authority while preserving the formal Coach reservation. Contract/event/ledger/Inbox snapshots remain unchanged. The additional expiry and eligibility tests use synthetic sessions and account transitions, not a claim of HTTP password-change or actual user interaction coverage. No product code or CI changes. These tests are authored, not executed.

Main advanced to `507012ec9e54520acd00f3f22626a343edd3b1cf`; comparison showed only four disjoint Match Engine paths. Rechecked open #943/#976/#1002 paths; no intersection with these two files. CRA-01 remains open: wider consumer/writer inventory, actual focused runtime execution and exact-head acceptance remain necessary. No independent FULL dispatch, deployment, remote database operations or merge into main.

## Checkpoint 3 — authority consumer inventory and General-runtime guard regression

Verified exact `6deb06e209b24a65433d6f2007a2f958ea35e45a` [General CI 47525155318](https://github.com/FraGioco9/football-conductor/actions/runs/47525155318), all six jobs PASS. The funded Coach fixture is still outside General runtime. Main unchanged at `507012e`.

Inspected the complete backend source path inventory (261 blobs; Git tree not truncated), and reviewed the following additional authority routes in source:

| Consumer | Authority and boundary |
| --- | --- |
| `club-coach-exit-plans.ts` | Own authenticated Coach or effective President as applicable; exact term, generation, custody/version for dismissal; authenticated receipt replay. Acquisition is an internal plan only and requires separate atomic custody fulfillment (CRA-03). |
| `club-coach-renewal-opt-out.ts` | Authenticated participant; current President custody proof when acting as President; exact open term/version, immutable disabling; no automatic renewal restoration. |
| `club-coach-activity-plans.ts` | Interactive session guard and exact term/activity evidence; system callers must compose their own Admin/payday guards. Passive polling is not an activity writer. |
| `club-coach-boundary-plans.ts`, `club-coach-payday-plans.ts` | System/Admin orchestration with live Admin guard, world/term/settlement evidence; no club capability substitutes for Admin. |
| `lineup-lifecycle-command.ts`, `season-archive-command-lineup-v1.ts`, `season-close-command-lineup-v1.ts`, `season-two-prepare-command.ts` | Admin command guards and Coach calendar/payday/boundary checks at relevant transitions. Do not duplicate #943 cutoff integration or #791 season acceptance. |
| `opening-world-operator.ts`, `payroll-settlement-command.ts` | Opening cohort funding and combined payday preconditions. Production-scale acceptance and future writers still require integration evidence; not CRA-01 authority rewrites. |
| `http-admin.ts`, `reset-world-command.ts` | Separate Admin authorization and mutation session guard; not President/Coach authority. Reset lifecycle belongs to #788, with generation mismatch fail-closed in the role resolver. |

No demonstrated resolver defect in the reviewed paths. GitHub code search returned no indexed matches despite known imports, and local Git checkout failed DNS; cannot claim exhaustive symbol/call-site search or local native execution. Rechecked open #943/#976/#1002 for overlap (none with the target files).

Add one focused test to existing `player-auth-runtime.test.ts`, already selected by General runtime, without changing CI or adding an ownership entry. Real Worker login, canonical club session guard and successful batch marker; wrong CSRF binding and actual HTTP logout invalidate the guard and rollback an earlier batch effect. This covers the session guard only, not a fully funded President/Coach transition. Auth fixture already uses disposable D1; no production writes. New test authored, not executed. Full funded fixture remains a distinct certification requirement; documented isolated command from repository root: `npm --prefix backend test -- tests/coach-financial-exit-runtime.test.ts` after installing backend dependencies. Standalone FULL workflow may also provide evidence when explicitly authorized/selected. No manual dispatch, change to CI, merge, deploy, remote DB, UI or schema. CRA-01 remains incomplete pending native evidence and final inventory reconciliation.

## CRA-01 certification handoff / CRA-02 checkpoint 1

Exact HEAD `e03e4816c5f5723ea849b48a31e80bb3f0e884d3` on main `507012ec9e54520acd00f3f22626a343edd3b1cf`: General [47525728178](https://github.com/FraGioco9/football-conductor/actions/runs/47525728178) 6/6 PASS, Worker 16/16 files and 147/147 tests; Full Regression [47526655888](https://github.com/FraGioco9/football-conductor/actions/runs/47526655888) PASS, native Worker [145694633239](https://github.com/FraGioco9/football-conductor/actions/runs/47526655888/job/145694633239) 91/91 files, 480/480 tests, including the funded Coach fixture and 21/21 player-auth tests. Separate ongoing-world [145694633174](https://github.com/FraGioco9/football-conductor/actions/runs/47526655888/job/145694633174) 1/1 PASS. Optional explicit base visual/CSS parity skipped (no base requested), not a failure. CRA-01 scoped current authority regression is certified; repository-wide consumer reconciliation continues under CRA-04/05, not an exhaustive code-search claim. No resolver/policy change in CRA-01.

CRA-02 begins with a demonstrated source-level bootstrap gap: session/permissions/activity returned `sessionClubAuthority` using an account ID only, after the earlier authentication; the final projection did not pin the credential together with the role evidence. Reuse the canonical session guard, membership and exact evidence for role-bearing projections, and a session plus absence guard for no-role projections. A lost session or stale evidence is unavailable (never stale capabilities, never false authoritative no-role). Preserve the existing HTTP response shape/status contract and internal account-ID reader for already authenticated domain callers. This is projection hardening, not a claim that every outer session response is atomically authenticated or that a stale display grants writer authority. Direct writer guards remain mandatory. No change to activity timing, role policy, UI or schema. Test true no role and wrong/revoked session in existing General auth suite; test a funded active Coach projection before/after credential revocation in existing full fixture. New candidate assertions are not yet executed.

Rechecked open #943/#976/#1002/#1004 changed paths: disjoint from all six candidate paths. Main unchanged. Retain Draft/HOLD; no manual workflow dispatch, merge, remote D1 or deployment.

## CRA-02 checkpoint 2 — live activity and notice evidence

General CI on exact `7fa83e6e87e622ad199bf8ee176a742a01def66a`: [47528480718](https://github.com/FraGioco9/football-conductor/actions/runs/47528480718) 6/6 PASS. The funded fixture is outside General runtime; the modified CRA-02 candidate still needs its own native execution.

Add two historical, zero-wage, auto-renew Coach terms to the already funded, disposable D1 fixture (seeded accepted invitations and signed terms, not a claim of actual historical appointment execution). Verify the real server's HTTP GET session/permissions/club-roles and invalid activity requests do not change game activity, term or event/Inbox/ledger snapshots. At exactly seven elapsed days, effective sporting authority goes to AI, not President. Force late Inbox insertion failure and verify whole-batch rollback. Exercise the two authorized interactive paths separately: explicit POST activity and real password login; require effective Coach authority restored, opt-out preserved at the exact seven-day cutoff, one immutable inactive/reactivated/renewal-disabled receipt each, and exactly two matching source-bound notices per event. Repeated activity cannot duplicate those receipts or restore renewal. Native fixture assertions authored, execution pending. No new runtime or policy code in this checkpoint; HTTP shape, UI, training/contract integration and schema unchanged.

Source inspection confirms `coachActivityDecision` handles inactivity before refresh; `prepareCoachActivityObservation` composes exact term/activity guards and deterministic receipt IDs; `recordInteractiveCoachAccess` commits effects and source-bound notices together. No new production gap identified in those paths; test both entry points instead of redesigning. Main unchanged; open #943/#976/#1002/#1004 path checks disjoint. Retain Draft/HOLD.

## CRA-02 checkpoint 3 — FULL Site inventory correction

Owner-dispatched FULL [47530457627](https://github.com/FraGioco9/football-conductor/actions/runs/47530457627) on exact `7ba40af3c5642f4aabc6016f822806ee6804440b`: backend 91/91 files and 480/480 tests, funded Coach activity fixture and player authentication PASS; ongoing-world, operator and browser lanes PASS. Site [145706270862](https://github.com/FraGioco9/football-conductor/actions/runs/47530457627/job/145706270862) 2273/2274, single failure `BRAND-CLEANUP-01 exact checkout namespace inventory` at tests/branding.test.mjs:509/574. The added fourth literal local session-cookie name exceeded the three reviewed occurrences for the fixture. Consolidate the four request construction sites into a single explicit fixture helper with identical cookie values, reducing occurrences from four to one. Do not change the namespace inventory, security transport, workflow, application code or any functional assertion. No rerun of the failed SHA; new exact-head General and FULL evidence required. This is a test-maintenance correction, not a bypass of a failed assertion. Main unchanged; no overlap with #943/#976/#1002/#1004. Retain Draft/HOLD.
