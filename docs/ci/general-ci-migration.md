# CI-ARCH-02 — general CI migration (#785)

**Candidate only, Draft/HOLD.** Existing required workflow identities and preview verifier remain in force. No ruleset, deployment or database changes. New workflow runs on PRs to main (including drafts) and main pushes without inspecting changed paths or PR body. Native dependencies require actual success for every lane. Exact source SHA, read-only token, local fixtures, locked backend/engine npm dependencies, pinned Chromium image. The browser package is version pinned (as existing browser CI); no remote application calls are intended.

General coverage: all backend pure contracts, migrations, typecheck and import audit; selected broad local Worker access/data invariants; all engine package tests; fixed desktop navigation/auth smoke; general site contracts and tracked frontend JS syntax/generated pages. The explicit general inventory is a stable purpose-based selection, not a feature-specific impact plan. Other tests remain in legacy FULL workflows until migration; no claim that general smoke equals exhaustive coverage. The new browser uses synthetic HTTP for UI access; the runtime lane tests actual disposable local Worker/D1. Existing weekly/manual FULL and operational workflows remain unchanged during comparison.

## Cutover order
1. Compare exact-head candidate and existing runs. Record wall/queue/runner time, fix failures, review coverage of newly added critical tests. No dummy checks.
2. After owner approval and hosted validation, merge additive candidate. Add CI Result to main ruleset and confirm new exact-main push plus PR evidence; only then remove the two old required contexts. Strict up-to-date and PR protections remain.
3. In a coordinated second change, remove legacy automatic triggers and observer, consolidate periodic regression and manual diagnostics, migrate preview verifier to successful exact-main general CI and retain exhaustive local regressions, including base-specific parity via explicit valid base/head. Replace tests coupled to removed workflow implementation rather than weakening them. Ensure legacy tests still have owners.
4. Align active PRs; benchmark actual normal usage before closing #785. No automated deploy or remote database action.

The initial transition temporarily adds one workflow and consumes extra runner minutes on the candidate. It deliberately does not pretend the final time saving has been measured.
