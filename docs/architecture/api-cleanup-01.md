# API-CLEANUP-01 — API Canonicalization & Legacy Removal

Status: Draft/HOLD. Each macro intervention must update this checklist in the same commit, recording exact scope, verification, residual risks and dependencies. No merge, deployment, database migration or production mutation without explicit approval.

## Macro checklist
- [x] A01 — Canonical public CC requests: remove the obsolete denomination selector from HTTP query/body contracts, application callers and DEV proxy envelopes. Keep existing CC output markers and exact base-to-public projection.
- [ ] A01 verification — exact-head CI and browser/runtime QA; reconcile open PR overlaps before merge; confirm repository-wide request caller scan (GitHub code search incomplete at initial audit).
- [x] A02 — Retired and duplicate endpoints: remove four retired routes and duplicate Admin World read from Worker and DEV proxy.
- [ ] A02 verification — exact-head CI, full tracked caller scan and open PR reconciliation.
- [ ] A03 — Canonical namespaces and names.
  - [x] A03.1 — Move the account HTTP surface from singular Player to Account; flatten the duplicated account segment. Preserve public footballer APIs.
  - [ ] A03.1 verification — exact-head runtime/browser CI, full tracked caller scan and active PR reconciliation.
  - [x] A03.2 — Canonical DEV namespace, coordinated handshake source cutover, Training target contract recorded.
  - [ ] A03.2 verification — exact-head CI and coordinated Preview publication (separate authorization); reconcile #974 route before final integration.
- [x] A04 — Query semantics and pagination review (targeted verification complete).
  - [x] A04.1 — Review directory projection selector and pagination; retain existing contracts pending measured evidence for changing the projection.
  - [x] A04.2a — Preserve optional contract projection (distinct SQL and payload); add paired 6,400-player local D1 measurement and shared match directory query contract.
  - [x] A04.2b — Measured local D1 benchmark reviewed; retain explicit contractSummary selector.
  - [x] A04.2c — Harden Admin Matches, Contracts and Economy proxy query boundaries; preserve Worker semantic checks.
  - [x] A04.2d — Align query-less World and Club Roles Worker contracts with DEV; preserve auth/CSRF precedence.
  - [x] A04 verification — Runtime query contract, tracked caller guard and local/shared query matrices PASS on cbd5eb7d; unchanged implementation on 60027f2d; corrected Progression WebKit browser PASS. Global exact-head gate remains mandatory.
- [x] A05 — Shared route contract and DEV proxy parity (targeted verification complete).
  - [x] A05.1 — Remove ghost club overview from DEV proxy, with targeted caller audit and tracked-source CI guard; full scan execution pending.
  - [x] A05.2 — Forward canonical match events/context GETs; shared context query parser implemented.
  - [x] A05.3 — Share player match history query parser between Worker and proxy.
  - [x] A05.4 — Shared private Account Club Roles route identity and bounded DEV forwarding.
  - [x] A05.5 — Retire unused HTTP Admin archive history route; preserve internal receipt-checked reader and public history projections; full tracked guard execution pending.
  - [x] A05 verification — Targeted Worker/local/shared route and authorization matrices PASS on cbd5eb7d; all three DEV exceptions explicitly denied in Shared DEV, nine isolated patched-function denial checks PASS; fresh integrated CI and actual payload measurements remain in existing A06/global gates.
- [ ] A06 — Complete canonical API inventory, contract CI guard, exact-head regression and final approval.
  - [x] A06.1 — Source-derived inventory, shared static protected route registry and executable Worker/shared DEV route matrix.
  - [x] A06.2a — Concurrent PR intersection and incompatible caller audit recorded.
  - [x] A06.2b — Explicit local/shared proxy response-bound regression tests for ordinary public/private, club licenses and Admin players.
  - [x] A06.2c.1 — Share operator wire limit and test exact Worker body boundary plus isolated proxy rejection.
  - [x] A06.2c.2a — Instrument actual local HTTP payload bytes for bounded preview/draft, roster, club licenses, matches and multi-season history using the same DEV caps.
  - [ ] A06.2c.2b — Reviewed available payload evidence; bounded Admin catalogue and successful operator boundary coverage implemented; actual new test results, multi-season payload evidence and global regression/caller/PR reconciliation pending.

## A01 — intervention log
Base: `d8e2b7290e8df2d0691402d3b6f79222892fd9cf`.

- Public Players collection/detail and club roster/contracts, Admin contract list/preview, player draft and economy reads now use canonical URLs/bodies without `denomination=cc2`. Unknown selector rejected by strict Worker parsing; DEV proxy query allowlists reject it as well.
- Browser Players URL no longer emits the selector, but can scrub known legacy bookmarks (ambiguous obsolete markers still fail closed for monetary bounds). Internal filter conversion remains explicit and public results remain scaled exactly once.
- Preserve `ccDenomination`, `X-FA-CC-Denomination`, monetary field names, base-unit ledger, quote hashes, authorization and schema. No DB or deployment changes.
- Updated request/response, parser, proxy and browser regression fixtures. Coverage includes canonical reads, retired selector rejection, and unchanged amounts/quote behavior. Tests authored, execution pending exact-head CI.
- Open PRs audited: #935, #943, #951, #954, #974, #976, #981. #951 overlaps UI callers; #954 overlaps Worker/proxy; #943 overlaps contracts domain. Reconcile on rebase and recheck all callers before merge. No changes made to these PRs.
- Remaining audit limitation: GitHub code search returned incomplete results; targeted source/test scan performed, full tracked-tree scan remains a verification gate. Historical docs, negative tests and internal denomination helpers are not request selectors.

## A02 — intervention log
Parent: `e93d0b93be4b835b43ef8f871597aed216cea99a`. Main remains `d8e2b7290e8df2d0691402d3b6f79222892fd9cf`.

- Remove POST /api/admin/login, /api/admin/logout, /api/admin/seasons/calendar and /api/admin/seasons/start. They now follow the ordinary unknown-path 404 behavior, not an authenticated or legacy 410 handler.
- Remove GET /api/player/admin/world. GET /api/admin/world is the sole protected Admin World projection; public /api/world remains independent. Preserve unified Admin permission/link checks, CSRF, Origin and canonical season events.
- Targeted consumer scan found no calls in inspected production assets; historical/negative test references remain intentional. Tests exercise removed routes and canonical authorization. No database or deployment changes.
- A01 workflows were still running when A02 was implemented; do not mark either verification complete. Full caller scan and open PR overlap reconciliation remain gates.
- Test execution pending exact-head CI.

## A03.1 — intervention log
Parent: `bf4470e788e41768200ffd09b9eb127cb2222910`. Main at review: `d8e2b7290e8df2d0691402d3b6f79222892fd9cf`.

- Replace the singular `/api/player/*` account namespace with `/api/account/*`. Flatten old `/api/player/account/*` into `/api/account/*`. Login/logout/registration/email verification/password reset/session/permissions, profile/settings, Inbox and club-role actions move as one coherent macro intervention.
- Public footballer `/api/players` and protected `/api/admin/*` paths remain unchanged. Internal class/function names, cookie names, database tables, session hashing, CSRF, Origin, environment and idempotency contracts remain unchanged.
- Update Worker, route helper regexes, DEV proxy allowlist and shared proxy Inbox cache behavior, application fetch callers, runtime/browser fixtures and manual Preview workflow. Add regression guards for retired paths and tracked production request producers; old namespace is not an alias.
- Training #974 is not part of this branch and must adopt the approved canonical path on integration; DEV endpoints and Preview handshake stay unchanged pending coordinated cutover. No deployment, database, main or other PR mutation.
- Prior A01/A02 CI still pending at inspection (one superseded FULL run cancelled, replacement running); do not mark PASS. GitHub static scan is targeted and code search incomplete; tracked-source guard authored, execution pending. Reconcile #951/#954/#974 and other active branches before merge.

## A03.2 — intervention log
Parent: `3a5e651ecf6efbe9630d44697b63499c3d78e598`. Main at review: `d8e2b7290e8df2d0691402d3b6f79222892fd9cf`.

- Move the three infrastructure paths together: GET /api/environment → /api/dev/environment (hosted Preview handshake only); GET /api/local-dev/inbox → /api/dev/inbox (explicit local mode only); GET|POST /api/admin/dev-operator → /api/dev/operator (isolated shared-D1 loopback operator only).
- Update Worker, special Worker entry, proxy routing and allowlists, remote handshake callers, local launcher, PowerShell operator, browser inbox link, manual Preview workflow, runbooks and tests. Fix a missed A03.1 PowerShell account login caller. Keep the environment stamp, cookie mapping, origin, admin permission and CSRF checks, source SHA gating and local-only restrictions; no fallback to obsolete paths.
- Correct shared DEV readiness Players probe to /api/players?offset=0 instead of the rejected page=1. It stays anonymous/read-only and fail-closed. A05 no longer needs to fix this probe.
- Coordinated cutover requirement: the new source proxy intentionally rejects pre-cutover Preview Workers lacking /api/dev/environment. Do not deploy or enable compatibility aliases; publish matching approved source and verify handshake before enabling shared DEV against it.
- #974 exact reviewed head `8757673d4651280acd08a6c7143f3b25295957ca`: canonical target GET|POST /api/clubs/:clubId/training (club resource, not account identity). On integration, update training-page.mjs endpoint, http-player.ts matcher and index.ts dispatch BEFORE public routes, preserving protected account handler and existing club authority/CSRF/Idempotency-Key; add exact protected proxy match, app-host/origin restrictions, no anonymous/LAN forwarding, bounded Training save request (256 KiB) and explicitly bounded response. Exercise authenticated GET/POST, wrong club, no cookie, missing/invalid CSRF, replay and denied LAN. Do not add a placeholder or alias in #982: Training is not active on main, and #974 branch implementation/CI remains a distinct gate.
- A03.1 CI still queued/running at inspection. New tracked-source negative guard and DEV negative route tests authored; execution pending. No merges, deployments or database mutations.

## A01–A03 — exact-head regression repair R01
Head tested: `5c87969289709c3760845dad29c7ef7cd9b0b698`.
- Browser QA PASS (47353633879); Site FAIL (47353634029); Admin World FAIL (47353633974); FULL evidence FAIL (47353634957, due to failed required checks). No PASS inferred for the replacement commit.
- Repair residual callers/expectations in the provider baseline, performance profile, Preview publication guard, V2 retired route guard, authorization matrices, shared Preview revoked-write test, PowerShell operator fixture and full-season CC economy monitor.
- Preserve security evidence: active routes still require authorization, removed paths explicitly return 404, revoked writes exercise an active canonical event command, and obsolete CC query explicitly returns 422. No product gate weakened.
- New exact-head CI pending; A04 remains unimplemented until the existing regression baseline is restored. No deploy/DB/merge.

## A01–A03 — exact-head regression repair R02
Head inspected: `74cba0538c58b56a832083c0f735aeec2852d07b`.
- Admin World run 47357800778, operator-final job 145127103802: FAIL in `preview-package.test.mts:46` and `worker-restart.test.mts:45` (404 vs 200). The actual PowerShell client and Admin foundation contracts passed; remaining Site/Browser/Admin/FULL evidence was not complete at inspection.
- Move the packaged Preview handshake and anonymous session check to /api/dev/environment and /api/account/session. Explicitly assert 404 for the retired endpoints in the bundled Worker. Keep source SHA, environment pool, 401 anonymous session, package integrity and public world checks.
- Move real Wrangler restart login/session to /api/account/login and /api/account/session. Preserve authenticated initialize/read, CSRF, idempotency, persistent audit, restart and receipt assertions.
- Targeted exact-head scan: 18 Preview/operator/auth/tooling files inspected; the only old request literals found were in those two failing suites. This is not a full tracked-tree scan. No gate or production code changed.
- New exact-head CI pending; A04 remains open until regression baseline is restored. No deploy/DB/merge.

## A01–A03 — exact-head regression repair R03
Head inspected: `34790fbab84577ce0b12baafacb205f2a5373a16`.
- Admin World PASS (47358914092), including operator-final, restart and bundled Preview. Site FAIL (47358914086: tracked-source guard identified the performance sampler); Browser QA FAIL (47358914072: INT24 int-2 supplied standings 1 instead of 24); FULL FAIL (47358938319).
- Canonicalize performance sampler permissions preflight, anonymous 401 exception and the real contract/roster browser login. Retired permissions 401 and canonical permissions 404 remain failed reads. Broaden the tracked source guard to include .mts/.cts/.cjs/.yaml.
- INT24: after reload, explicitly require the live stats mount (downstream of supplied panel listener registration) and active isolated Debug source before injecting fictional data once. Require 24 real supplied identity rows and retain bracket, score and clear assertions; add diagnostic state on failure. Bootstrap ordering is a suspected cause, not proven; if persistent, investigate rendering rather than weakening the assertion.
- A04 remains open; new exact-head CI pending. No merge/deploy/DB. Full caller scan and cross-PR reconciliation remain open.

## A04/A05 — public match contract macro intervention
Parent: `8eb4af4b5a892b9fb548b00fcc25b76ac533ffe0`. R03 CI still pending at inspection; explicit instruction to proceed, so implementation is separated from verification. Do not mark the baseline or this head PASS.
- Directory always opts into contractSummary for view switching and hidden contract sorts; the public reader conditionally joins/projects contract data. Retain the selector pending measured default/summary cost and full non-directory caller scan. Keep fixed 50-row offset pagination, internal/response page coordinates, player-match cursor/limit and protected economy checkpoint pagination; they are different consistency contracts. No response/schema or currency changes.
- Share match context and player-match history query semantics in public-match-query.mjs with TypeScript declarations. Context accepts two canonical ASCII query pairs in either order; player-match cursor decoding and default limits remain unchanged, with semantic cursor/world validation still in the reader.
- Add missing anonymous GET events/context to local and shared DEV allowlists, preserving existing 512 KiB public response envelope, stripped credentials/cookies, method checks and LAN restrictions. No widening of protected endpoints.
- Extend loopback, LAN, shared Preview and pure parser regression tests; reject malformed IDs, duplicate/unknown parameters, invalid limits and context, and non-GET before upstream forwarding. Test execution pending exact-head CI. Ghost Club Overview remains open pending full caller scan; A04/A05 and cross-PR reconciliation remain incomplete.
- No merge, deployment, database mutation or CI rerun.

## A05.1/R04 — ghost route removal and CI discovery repair
Parent: `fa075f86a33483afe3262ac790e82c6e7d054f69`. R03 runs cancelled after superseding head; no baseline PASS. Parent Site (47363951454), Browser (47363951433), Admin World (47363951436) and FULL (47363989392) failed. Discovery logs for jobs 145148581579, 145149496353 and 145148579997 all identify unclassified tests/public-match-query.test.mjs, before expensive suites. Assign site-node in the canonical ownership manifest; do not bypass discovery or rerun a superseded head.
- Worker has no /api/clubs/:clubId/seasons/:season/overview route; remove proxy-only matcher. Club Overview UI and internal projection stay intact. Targeted review of 16 source files including club season/history/fixtures providers, club page, cache, model, tools and Worker confirms current UI uses /history, /fixtures and /roster. GitHub code search returned no matches but is not exhaustive.
- Convert positive local/LAN mock fixtures to negative coverage; assert exact ghost path denied in local/shared/LAN, unknown path 404 on Worker without DB access, retain canonical neighboring routes and anonymous credential stripping. Extend tracked production source lexical guard for literal/concatenated/template ghost API patterns. Full tracked scan is implemented as a CI test, not yet executed; dynamic constructions and active PR overlaps still need review.
- A05.1 implementation complete; A05 verification and A04.2/A06 remain open. No schema, deploy, merge, DB or rerun.
 
## A04.2a — query contract and projection cost evidence
Parent: `3b4ee78b9a256a95ec1b05a448c83463b3af2bff`. Site and Browser running, Admin/FULL queued at inspection; no PASS asserted.
- Retain contractSummary=1 as an explicit projection selector: default read avoids additional summary join, mandate lookup and serialization. Unlike denomination it changes the fields returned and query work, and existing tests require the base projection without contract fields. No API alias, response shape change, or forced expansion.
- Extend existing isolated synthetic 6,400-player D1 benchmark with paired public HTTP reads (first page, second page and indexed value ordering), three alternating pairs each. Compare exact response equivalence after removing contract field, actual serialized bytes and elapsed time. Log DIRECTORY_CONTRACT_SUMMARY_LOCAL_D1; timing is diagnostic, not a threshold. Add structural SQL assertions: same count query; default page lacks summary projection and mandate join. These measurements are authored, not executed or claimed as production figures.
- Share canonical /api/matches season/day parser between Worker and DEV; accept both parameter orders, reject duplicates, unknown parameters, noncanonical numeric encodings and invalid ranges. Extend existing owned parser tests, no new ownership entry required.
- Remaining protected route audit identified /api/admin/seasons/history?season=N in Worker but not DEV, and account club-role routes absent from DEV allowlist. Do not expose protected routes in this intervention: review callers, response bounds, method and origin/CSRF/idempotency first in A05. Verification, full caller scan and active PR reconciliation remain open.
- No merge, deploy, production/remote DB or rerun.

## A05.4 — protected Account Club Roles route parity
Parent: `a21741d160b81444c1873eaf705befa488563fd9`. Parent Site/FULL running, Browser/Admin queued; no PASS asserted.
- Share exact Club Roles method/route resolution between Worker and DEV: account read, activity POST, invitation creation/detail/accept/decline/cancel, contract disable-renewal/resign/dismiss. Preserve invitation UUID case policy and lowercase contract UUID policy; no wildcard or aliases.
- Only fixed-target loopback app.localhost, exact Origin for POST and supplied Origin, existing 4 KiB request / 64 KiB private response cap, no LAN or anonymous exposure. Preserve cookie translation and CSRF/idempotency header forwarding, Worker role authority and economic command authorization. Keep private no-store, Vary Cookie and noindex response headers in both DEV modes. Tests exercise exact methods, denied variants, LAN, wrong host/origin, oversize and propagated Worker permission failures; no actual economic commands or remote writes.
- Admin /api/admin/seasons/history remains intentionally unavailable through DEV pending audit: archive summary can include frozen player statistics across an entire season; default 64 KiB cap is not validated for this payload and no caller was established by incomplete code search. Decide bounded canonical read versus retirement after reviewing callers, actual archive bytes and existing public history. No arbitrary expansion of protected response bounds.
- Exact-head tests pending; contractSummary benchmark results and full tracked caller/open-PR reconciliation remain open. No merge/deploy/DB or rerun.

## A05.5 — retire redundant archive history HTTP surface
Parent: `a631006ba9d6b23816263811133fe72b36149d51`. Parent FULL running and Site/Browser/Admin queued at inspection; preceding A04.2a runs cancelled on superseding head. No CI PASS or benchmark evidence inferred.
- Targeted exact-head caller audit: 35 files across Admin assets, public history/season providers, browser/runtime tests and operator tools. No application request to /api/admin/seasons/history identified. Auth-boundaries test was the only HTTP reference identified in this sample; season56 tests call readClosedSeasonHistory directly. GitHub code search incomplete; full tracked guard and active PR reconciliation remain gates.
- Public World History exposes only championship identities; scoped club/competition histories expose their approved public projections. They do NOT reproduce the full raw Admin archive payload (qualification/holder evidence and frozen player-statistics summary). Preserve readClosedSeasonHistory, all stored archive/receipt facts, Admin /api/admin/seasons/archives metadata and all public projections. No schema or archive deletion.
- Remove only the unused HTTP route and import from http-admin; do not enable a wide proxy response allowance or add an alias. Worker now returns 404 before authorization/DB dispatch for the retired route, while canonical active Admin endpoints retain their negative authorization matrix. Local/shared DEV denies the bare path and query variants without upstream calls. Extend existing tracked-source guard to prevent reintroduction of literal request path. Test execution pending exact-head CI.
- This is a conservative removal of a currently unconsumed transport, not evidence that every external consumer or active branch has been audited. HOLD until full caller and PR reconciliation; if a legitimate raw archive consumer is found, design an explicit bounded protected projection before approval.
- A05 implementation subitems complete; verification/remaining route inventory and A04.2b/A06 open. No merge/deploy/DB or rerun.

## A06.1 — canonical inventory and static route parity guard
Parent: `352ff10cadbd6d113a71fc98551caa02d63b6ed3`. Parent FULL running and other checks pending at inspection; no PASS asserted.
- Inventory 91 active route templates: 21 public, 27 Account, 40 Admin, 3 DEV exceptions (GET|POST counted once). Document methods, query keys, scope and DEV response policy in api-inventory.md and machine-readable examples. Training #974 excluded until integration.
- Compare exact static Worker/DEV maps before replacing; all 40 Admin and 14 static Account path/method pairs matched. Share immutable maps and own-property lookup; preserve DEV operator exception and all dynamic matchers/auth/query checks. No change to HTTP paths or access grants.
- Existing owned Site test iterates inventory examples with mock shared upstream, checks exact path/method, public stripping/private forwarding, wrong-method rejection and private LAN denial. Existing Worker runtime checks unsupported DELETE resolves to 405 for every non-DEV route, without executing mutation. No new test ownership registration required. This is representative positive-path transport and method evidence, not full dynamic pattern, authorization or payload verification; new exact-head tests pending.
- A04.2b, A05 verification and A06.2 remain open; superseded CI not considered PASS. Full tracked caller and active PR reconciliation, Preview cutover and final approval required. No merge/deploy/DB or rerun.

## A04.2b/c and A06.2a/b — measured projection and residual query/response boundaries

Parent `7093abefef0d738a412b6bee4d3f379ee6e02102`. Admin foundation job [145165182226](https://github.com/FraGioco9/football-conductor/actions/runs/47368434040/job/145165182226): 86 runtime files, 425 tests PASS; public directory 17/17, HTTP public 7/7. Site discovery/head-exact, final operator, Admin access UI Chromium/WebKit, Account UI Chromium/WebKit, Browser responsive/WebKit jobs PASS. Site landing, Browser core, ongoing world and FULL still running at last inspection; no full PASS inferred. Parent benchmark evidence:

| 6,400 synthetic players | Base bytes | Summary bytes | Base median ms | Summary median ms |
|---|---:|---:|---:|---:|
| offset=0 | 31085 | 37701 | 13 | 26 |
| offset=50 | 31089 | 37733 | 12 | 31 |
| market value descending | 31296 | 37996 | 13 | 28 |

Three alternating pairs per query; all projection equality assertions passed. Approximately 21.3–21.4% more bytes, local end-to-end timings not production latency or SQL-only execution. Retain contractSummary as meaningful optional projection. No forced expansion.

- Admin Matches: reject repeated keys, malformed/unsafe numeric season, unknown competition/status and >180-character cursor at DEV boundary. Preserve Worker world/revision binding and cursor semantics; Season 0 allowed by proxy and checked by Worker.
- Admin Contracts: positive safe playerId, including exact MAX_SAFE_INTEGER boundary. Economy: club range 1–40, season cap 1,000,000,000, canonical encodings retained; do not copy finance authorization or world-dependent semantics into proxy. Remaining query-less Worker and encoded query differences require caller review.
- Keep existing response caps; add exact-bound and +1 byte local/shared tests with synthetic JSON for 64 KiB, 256 KiB, 512 KiB, 2 MiB. Fail closed on incomplete/over-limit local upstream response. No new response cap, no new route exposure; operator exception and actual large endpoint payloads still require evidence. These new tests authored, execution pending.
- Cross-PR audit (parent heads at prior inspection): #974 80edbab4, 10 overlaps (training legacy path and Account callers); #954 ebbf14a5, 7 overlaps (public progression route and obsolete namespace/denomination); #951 a73799cd, 21 overlaps (branding callers); #943 4c4b398f, 2 overlaps (economy selector runtime and ownership); #976 bbcb7560, 1 ownership overlap; #981 77ebb9af and #935 dce59835, no intersections at inspection. No concurrent branches modified. Recheck all heads after integration; Training and Progression inventory additions remain pending. See PR checklist and evidence comment 7416567254.
- Explicit next implementation requested while parent CI running; new HEAD supersedes it and requires fresh exact-head checks. No rerun of green, merge, deploy or remote database changes.

## A04.2d / A06.2c.1 — query-less boundaries and isolated operator wire contract
Parent `a8d7290100035ecd672acbc2d54560aa3c15dbb6`. Site/Admin/FULL running, Browser queued at inspection. No current-head substantive PASS claimed.
- Targeted source review of account/world/provider assets: World clock reads bare /api/world and world history uses its own canonical route. Club Roles Worker handlers ignored query strings while DEV rejected them; reject unexpected queries after authentication and (for POST) CSRF, before any role command; no change to valid body, method or financial command. Add public World invalid-selector and funded Coach exit/invitation tests, including no mutation snapshot and wrong CSRF precedence. Full caller scan remains open.
- Shared local operator 8 MiB byte constant and 300 s proxy timeout, exact existing source/Host/target/LAN/Preview policy unchanged. Worker readJsonBody tests accept exactly 8 MiB of valid synthetic JSON and reject +1; ordinary 4 KiB limit unchanged. DEV test rejects 8 MiB + 1 in two chunks before fixed upstream connection, wrong method and query; tests do not bind or call port 8787 or execute commands. Successful exact-limit operator response remains unmeasured, not simulated as production evidence.
- Static protected query-less handler policy and remaining real payload sizes still open. No schema, merge, deployment, remote DB or other PR mutations. New tests authored; fresh exact-head CI required.

## A06.2c.2a — actual HTTP response byte evidence
Parent `4e47b0a25843b98efbc954d6ace1ea1eafd399ed`. Parent FULL running, other jobs queued; preceding a8d72901 checks cancelled after superseding HEAD. No fresh PASS claimed.
- Extract existing transport response cap function into a pure shared module (unchanged 64/256/512 KiB and 2 MiB policy). Both local and shared DEV continue to consume identical bounds through existing export. Test evidence uses same function, no cap widening.
- Measure actual successful Response body bytes via clone().arrayBuffer() in existing local fixture suites. Emit API_RESPONSE_BOUND_LOCAL with route template, fixture, bytes, cap, fits and assertFits only. No raw payload, credentials, query values or personal data. Register fixture support ownership explicitly to avoid discovery regression.
- Add maximum 1,000 candidate Admin preview and draft HTTP fixture, require both to fit their existing 2 MiB cap; verify no permanent players created. Existing roster HTTP (mock 57/73/1 members), 320-club local D1 license list and paginated Admin/Player Matches must fit. Multi-season unpaginated Club History, competition/fixtures and Admin qualification/economy reads record actual bytes and fit diagnostic rather than claiming guaranteed bounds; any over-cap result is an open integration finding. No claims of maximum lifetime payload or production measurement.
- Actual generated-player list at full 6,400 population, all-season growth, match events/context full-payload evidence and isolated operator successful response boundary remain open. No remote request, no DB migration, no merge/deployment. New tests authored; review logs and exact-head CI before further approval. 
## A04 verification — final static query contract intervention
Parent `79dbf0790692454d5a468c608c669cc9a8f70880`. All parent substantive CI lanes queued at inspection; no PASS asserted. The remaining A04 implementation is completed in this single macro intervention; the existing A04 verification checkbox remains open until its already-required evidence is available. No checklist items added.
- Audited all 40 static Admin and 14 static Account route definitions against handler dispatch. 17 Admin paths already own query parsing or specific rejection/error semantics; 23 previously unchecked static Admin routes now reject unexpected selectors after unified permission/CSRF checks. All 14 static Account routes reject queries; unauthenticated commands after environment/origin validation, authenticated reads/writes after session/CSRF (logout preserves existing body/auth order). Existing Club Roles errors and Inbox parsers retained. No query or credential is forwarded to a new route.
- Added authenticated Worker matrix for generic Admin and every static Account route, malformed-query rejection, anonymous denial and CSRF precedence; world snapshot unchanged. Shared DEV inventory matrix rejects selectors on every query-less route before handshake. Existing tracked source guard extended to query-less static literal request paths. Documented intentionally stricter DEV lexical encoding policy while Worker retains semantic validation, without relaxing security.
- Remaining A04 blocker is execution of the tracked caller scan and exact-head CI, not another implementation subtask. No new checklist item or expansion of scope. The global final regression, payload and concurrent PR gates remain unchanged. No merge/deploy/DB.
 
## Main synchronization — #954 Progression
Merged main `f79a026baf9f44d368ae080691091811760e9232` into branch parent `4d36fec6cfb36e3e2303399c7672aec906d3d6ed` without merging #982 to main. Main advanced by one commit; all 34 changed files integrated (27 non-overlapping blobs, seven overlaps reconciled). Explicitly retain canonical player detail URL without denomination while integrating Progression bootstrap fencing. Preserve both the new main public progression reader/proxy matcher and #982 shared match/query, protected route, response-limit and operator policies. Union test ownership and browser/source regression changes. Add progression GET to current inventory (92 templates, 22 public); existing Worker/DEV matrix automatically includes it. #954 overlap reconciliation implemented, pending exact-head execution; other concurrent PRs still require integration. Main synchronization invalidates old exact-head evidence. No new checklist item, no PASS inferred. Draft/HOLD remains; no merge to main, deployment or DB operation.

## A04 verification — repair exact-head Progression browser regression
Parent `cbd5eb7d25aa4e2cd149a5fe42b40af1e9d1d332`, aligned to main `f79a026b`. Admin foundation job [145189851809](https://github.com/FraGioco9/football-conductor/actions/runs/47375569984/job/145189851809) PASS: 90 files, 467 runtime tests; public HTTP, protected query/CSRF, Progression contract and directory benchmark passed. Final local operator, Admin Chromium/WebKit, Account Chromium and responsive browser also PASS. Chromium core job [145190031051](https://github.com/FraGioco9/football-conductor/actions/runs/47375569983/job/145190031051) and WebKit job [145190031252](https://github.com/FraGioco9/football-conductor/actions/runs/47375569983/job/145190031252) both FAIL at tests/player-progression-browser.mjs:45 (one selected attribute rather than zero while loading). Source inspection establishes an incompatible mock: it intercepted the retired denomination selector, while the actual canonical profile GET is bare. With profile unavailable, the host renders unavailable rather than the intended held chart request. Repair the fixture to intercept the canonical bare URL, preserve CC response marker, and explicitly await the initial chart request before loading assertions. No assertion weakened; no product behavior changed. Other inspected #954 progression assets/preview/tests have no legacy selector. Exact-head browser confirmation required; Site landing and FULL still running at inspection, not PASS. No new checklist item. A04 remains the sole closure target.
 
## A05 — targeted route parity closure
Parent `60027f2dabb05f0d9b13ab1fe091532bc158cebe`. Site [145190068340](https://github.com/FraGioco9/football-conductor/actions/runs/47375569988/job/145190068340) recorded successful individual tests 1122–1129, 1132, 1134–1142, 1144–1149, 1867–1868, 1943–1944, 1950, 1956–1963, including canonical public paths, credential stripping, LAN/protected route isolation, both archive-history removals, Club Roles, exact response caps and 92-route matrix; overall job cancelled, not PASS. Worker foundation [145189851809](https://github.com/FraGioco9/football-conductor/actions/runs/47375569984/job/145189851809) 90 files / 467 tests PASS including all public method guards and protected permissions. Between that HEAD and 60027f2d only Progression browser fixture and docs changed. WebKit [145196457054](https://github.com/FraGioco9/football-conductor/actions/runs/47377456853/job/145196457054) exact 60027f2d PASS, including Progression; responsive PASS, Chromium and FULL pending.
Final exception audit: local delivery inbox Worker already rejects non-local mode (and requires explicit enable flag); previous shared proxy still admitted the exact local inbox path to upstream. Restrict its route match to non-shared mode; remove the matrix exclusion and exercise GET/POST/DELETE for all three DEV exceptions, with zero upstream calls. Executed the actual patched proxy function in isolated JS with imported dependencies and fixed target URL stubbed (no network, no Node suite): 9/9 returned 404 before upstream; previous inbox admitted GET to body/forwarding path. No new route, no cap increase, no weakened auth. New integrated regression test execution still pending. A05 closed at targeted contract level; full exact-head certification, real payloads and active PR reconciliation remain under existing A06/A01–A03 gates and any regression reopens A05. Consolidate previously closed A04 in versioned checklist. No new checklist item, no merge/deploy/DB.

## A06.2c.2b — bounded Admin catalogue and operator success boundary
Parent `10f85123635ca453abbe2881abe9f3510f97c4f2`. Reviewed prior exact-head Admin foundation job 145189851809 (90/90, 467/467); actual HTTP payloads in bytes: 1,000 candidate preview 652975/2097152, draft 652880/2097152, 320 club license maximum observed 44182/262144, roster 57 36001/524288, roster stats 73 27710/524288, one-player roster contracts 768/524288. Ongoing-world job 145189851914 recorded competition season 99057/524288, club fixtures 12558/524288, player detail 829/524288 before cancellation. No observed over-cap; no lifetime or production guarantee. Previous ongoing-world jobs cancelled before full multi-season measurements.
- Admin generated catalogue is intentionally bounded to the latest 100 rows plus total count (SQL LIMIT 100); never expand to an unbounded 6,400-player response. Extend existing synthetic local D1 benchmark with authenticated real Worker GET at 6,400 and 30,000 stored players. Assert count, exactly 100 rows, generation, retirement-field stripping, unchanged 2 MiB cap, unauthorized denial and query rejection; scoped synthetic account cleanup. No new DB schema or product endpoint.
- Test the actual local operator bridge success at exactly 8 MiB and fail-closed +1 byte with an ephemeral loopback fake upstream. Internal injected HTTP transport asserts original fixed 127.0.0.1:8787, exact route and 300 s timeout, then redirects only in the test. Default transport and route/host/source/LAN/Preview admission unchanged. No real Worker/remote connection or operator command. Ordinary bounds preserved.
- New integrated tests authored; no PASS asserted until executed. Existing A06.2c.2b checklist unchanged in count; remaining evidence and concurrent PR reconciliation still required. Do not equate synthetic benchmark with production payload guarantee. No merge/deploy/DB.

## Verification rules
- Check exact PR head and main alignment, no green-run reruns.
- Preserve monetary equivalence (including zero/null, range rounding, signed ledger and quotes), public/private cache headers and permission boundaries.
- Run Site, Browser QA, Admin World and FULL evidence checks as applicable; record outcomes before marking verification complete.
- Never mark an unexecuted check PASS.
