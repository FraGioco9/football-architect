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
