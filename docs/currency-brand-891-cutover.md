# #891 — CC-only API cutover decision (1 Dec 2026)

> **Current request contract (5 December 2026).** The [API cleanup](architecture/api-cleanup-01.md#a01--intervention-log) retired the optional currency query selector described below. Use the canonical URL without that selector. The response version marker and Player Detail denomination header still apply. The December 1 text records the original cutover.

The owner explicitly supersedes the earlier bounded HTTP compatibility window: **no ARC API transport remains supported**. Unmarked monetary requests and requests with the current optional `cc2` marker return exactly the same CC response; ARC denomination requests and old monetary sort keys are rejected. There is no separate unscaled public response. Public monetary fields and detail response headers are CC-only; amounts continue to scale exactly once from canonical accounting integers. Worker, local/shared DEV proxy, Transfers model and their consumer tests are coordinated in the same task-branch change. No old hosted compatibility gate is a prerequisite for implementing the removal; isolated validation, controlled deployment and verified data parity remain release requirements. #830 live read-only parity is historical acceptance evidence, not a requirement to keep old routes. No remote migration, deployment or merge is authorized by this decision.

Immutable V1 journal and receipt serialization, applied migrations and digest keys remain byte-preserved. These are storage/evidence formats, not alternative public API contracts. Remaining internal names and old page URL normalization must be audited separately before final acceptance.

---

# #891 — Historical staged cutover proposal and implementation checkpoints (Draft/HOLD)

The following dated checkpoints preserve the earlier proposal and evidence. Where they describe temporary legacy transport, source aliases or bookmark conversion, the CC-only decision above supersedes them. See [current currency contract](currency-brand-891.md).

## Scope and invariants

Target Conductor Credits / CC / cc in active currency code, interfaces and data schema. No second denomination conversion. A base accounting integer remains exactly the same integer. The public scale remains 1,000, and signed annual wage rounding to Day 28/56 remains in base units before scaling. No new economic rules, issuance, ledger postings, calendar changes, or remote operations.

Inspected on `da31265aa2ea38809bc4188063bb379b77f84805`: denomination helpers/declarations; public player/contract/economy projection adapters; public player read, HTTP entry and Admin HTTP; economic ledger normalization and migrations 0039/0045. This is a concrete proposed architecture, not a complete schema inventory or executable migration.

## 1. Source renames, independent of persisted formats

- Rename currency-specific source symbols/files and their complete import graph, test ownership, publication allowlist, generator inputs, CI archives and fixtures. Retain unrelated geometric arcs and archive/search identifiers.
- Use CC primary formatter functions; temporary source aliases may survive only until all consumers are migrated. Remove them before final acceptance unless proven necessary for a documented legacy reader.
- Keep numeric functions pure and unchanged. Separate public metadata from persisted version tags and immutable serialization.

## 2. Versioned HTTP cutover

- Introduce explicit `denomination=cc2` (same scale, not a new monetary value). Marker `ccDenomination: "cc-denomination-v2"`; Detail header `X-FA-CC-Denomination`, with exactly the existing three-field detail body.
- CC projection maps an explicit closed list of monetary fields (market_value_cc, salaryPerSeasonCc, paidThisSeasonCc, currentSeasonalSalaryCc, annualSalaryCc, minimumCc/referenceCc/maximumCc; protected economy balances, holds, forecasts, credits, payroll and journal amount fields) from canonical base units exactly once. Preserve nulls, signs, number/string types, ordering, counts, cursors, authorization, privacy, and all nonmonetary fields. No generic recursive key rewrite.
- Legacy unmarked and arc2 requests remain behaviorally identical during a bounded transition; do not silently relabel old responses or accept ambiguous duplicate/unknown denomination parameters. CC consumers request CC explicitly and reject wrong/missing markers; proxy forwards the corresponding allowlisted marker only. Public filter sorting/ranges and old bookmarked URLs migrate once with existing rounding and inclusive bounds. Legacy signed quote hash remains opaque and signing endpoint does not accept a replacement wage. Preserve immutable receipt fields; new display metadata is not part of historical hashes.
- Coordinate backend, frontend and static first-paint deployment only after isolated parity and owner approval; retire old active transport after verified consumer inventory and hosted acceptance. Any external compatibility requirement is a documented owner decision, not an indefinite alias.

## 3. Persistence and immutable history

Observed 0039 SQL monetary columns include genesis_reserve_arc, issuance_limit_arc, amount_arc, remaining_arc, balance_arc, reserved_arc and available_arc; contract SQL reads annual_salary_arc, player index reads market_value_arc. Some names are view aliases, not physical columns. 0045 Genesis guards extract $.annualRewardsArc / $.freeReserveArc from immutable policy JSON; 0039 triggers extract $.amountArc from lines_json, and the ledger hashes JSON.stringify(normalized intent) containing amountArc and purpose codes including ARC_ACQUISITION. Renaming serialized keys or enum values in old records would invalidate hashes and replay, even if integers did not change.

- Inventory all current tables, views, indexes, triggers, constraints, FKs, migrations, runtime SQL, persisted JSON formats, policy/version IDs, and digest inputs on an isolated copy. Never edit previously applied migrations.
- Prefer additive, forward-only migration for physical column renames using SQLite ALTER TABLE RENAME COLUMN only where an isolated proof confirms constraints, references, triggers/views and exact row values; explicitly rebuild affected view aliases as needed. Do not copy/reinsert signed or ledger rows, disable guards, or perform bulk arithmetic. Update all current SQL consumers in the same reviewed candidate. Migration number allocated from actual main after active lifecycle migrations. If a column is part of a cryptographic serialization, preserve the old serialization contract independent of its storage column name.
- Preserve historical JSON bytes, persisted policy IDs, old purpose values, request/signature hashes, idempotency keys and receipt fingerprints. Introduce explicit legacy codec for existing evidence and replays; never hash renamed objects as if they were old. For new evidence, propose a versioned CC serialization/purpose contract only after proving how new writes and existing immutability guards distinguish formats; do not reinterpret historical enums or create a new accounting asset. Historical legacy keys may remain in frozen verification/adapter code, not as the primary active currency nomenclature. Do not change ledger command protocol or triggers until exact versioned design and guards are approved.
- Prepare an isolated snapshot of current schema/data using authorized existing evidence; compare pre/post row counts, all monetary values keyed by immutable identity, FK/integrity checks, view/trigger semantics, Genesis holds, ledger reconciliation and every historical hash, replay including mismatch rejection, both payroll installments and safe bounds. Prove negative paths, no writes from read-only endpoints, and no repeated world generation/signing. No remote access implied.

## 4. Operational sequencing and rollback

1. Finish #830 live read-only old-marker parity on migrated DEV before switching names.
2. Finish safe source/presentation renames and canonical generation; review actual schema and immutable format mapping. Obtain owner approval of concrete API/schema/persistence design and any compatibility window before implementation.
3. Isolated migration and API parity tests; independent old and new clients, rollback rehearsal on disposable copy, test exact signed/replay evidence. Check all five locales, first paint, light/dark, desktop/mobile, Chrome/WebKit, actual Safari separately. Exact-head scoped CI with existing certified evidence policy; no weakened guards.
4. Separate owner approval for merge and for each remote migration/publication. Use existing guarded release process and a verified pre-cutover backup, freeze finance/calendar operations as a separately authorized maintenance action; never run two writers. Source/DB compatibility must be established before switching. Rollback uses compatible code and tested inverse schema migration or pre-cutover backup only if no intervening authorized writes; otherwise reconcile under owner-approved recovery plan, never erase new ledger entries.
5. Verify live marker/amount parity; remove temporary aliases in reviewed follow-up before declaring complete rebrand. Historical exceptions allowlisted by exact path/format and reason.

## Approval boundary

This proposal does not authorize or implement API changes, schema changes, new ledger serialization, persistent identifier rewrites, remote D1 operations, deployment, merge or financial activity. Full schema/codec inventory and isolated proof remain required. No claim of live #830 certification.


## Post-#885 schema inventory checkpoint (1 Dec 2026)

Owner approved the staged technical approach. Main `fdec70a` merged into the task branch at `6796100`; lifecycle monitoring through season 50 and beyond must be preserved. Source checkpoint `3e8bae099c2f3dd63b8453430d13db86b6b85c40` has active frontend CC v2 consumers, explicit legacy URL compatibility, and revised test fixtures; native test execution and generated artifacts are still pending.

Static review of migrations 0037, 0039, 0040, 0042–0047 and 0050 identified the following physical monetary columns (all remain base-unit integers, not public scaled amounts). Proposed renames change suffix only, never values:

| Table | Current columns (each `_arc` → `_cc`) |
| --- | --- |
| player_market_values | market_value_arc |
| economic_policy_versions | genesis_reserve_arc, issuance_limit_arc |
| economic_entries | amount_arc |
| economic_holds | amount_arc |
| economic_hold_releases | amount_arc |
| player_signed_contracts | annual_salary_arc, minimum_arc, reference_arc, maximum_arc, ai_demand_arc |
| payroll_claims | annual_salary_arc, due_arc |
| payroll_allocations | planned_arc |

Dependent explicit view aliases require separate treatment: economic_open_holds.remaining_arc; economic_balances.balance_arc; economic_available_balances.reserved_arc / available_arc; payroll_allocation_paid.paid_arc; payroll_claim_outstanding.outstanding_arc; economic_genesis_status.annual_rewards_arc / free_reserve_arc; player_contract_promotion_salary.annual_salary_arc. Views that select `*` (including open holds and allocation/claim projections) also change inherited column names. 0042 opening-world publication and immutable index/contract guards, 0047 Genesis guards and 0050 all-season lifecycle/payroll guards must be included in the dependency proof. The exact current schema must be replayed from all migrations before DDL implementation; static inspection alone is not certification.

Protected historical formats: 0039 `lines_json` contains `amountArc` and purpose enum `ARC_ACQUISITION`; 0042 opening contract evidence has `annualSalaryArc`; 0045/0047 `rules_json` contains `annualRewardsArc` / `freeReserveArc`. Preserve historical JSON byte-for-byte, legacy hash/replay identities, all applied SQL migrations and immutable rows. A versioned codec for future newly signed/posted records must have explicit guards and replay tests before that write format is changed. Do not blanket-replace strings in historical SQL or serialized evidence.

Next persistence checkpoint: inventory the runtime SQL/canonical codecs, replay full schema in isolated SQLite, construct tested forward DDL and dependency updates, compare all monetary columns, trigger/view definitions and digests before/after, and verify rollback on disposable data. No SQL migration has been authored or applied in this checkpoint; no remote D1 operation authorized. No new approval of the naming decision is required; merge/deploy/remote operations still require separate permission.

## CC source modules and SQLite reconnaissance

Canonical active modules are now `assets/cc-denomination.mjs`, `cc-amount-format.mjs` and `reward-cc-presentation.mjs`; the old source facades are temporary. Legacy error strings and transport marker stay unchanged when legacy clients call them. The canonical publication allowlist and isolated economic archive include the new dependencies. 46 extracted source assertions passed on `2792a8538514b720837f4ce39d00772663b188de`; native test coverage has been added but not executed here.

A local synthetic SQLite reproduction with the same `SELECT h.*` view shape found that renaming `economic_holds.amount_arc` can fail when a trigger uses the implicitly named `h.amount_arc` column of the view. This is a reduced reproduction, not proof that the full schema has the same blocker. Added offline-only `backend/tools/rehearse-cc-schema.py` to replay the actual migration chain through 0050 and probe each physical rename in an independent SAVEPOINT. It checks the explicit inventory, all table/view row values, schema rollback, FK and integrity checks; it refuses changed migration baselines. It does not remove guards, generate or execute production DDL, accept a database path, fund the ledger or connect to D1. A successful individual probe is not a combined migration or nonempty ledger/payroll replay proof. Full repository execution is pending because checkout remains unavailable. Use its diagnostics to produce a reviewed coordinated DDL candidate and complete funded/replay proofs before applying any migration.

## Coordinated disposable DDL candidate

The rehearsal now supports `python backend/tools/rehearse-cc-schema.py --coordinated`. It replays migrations 0001–0050, seeds a synthetic signed term and ledger postings, checks all rows and columns, and attempts a single SAVEPOINT-scoped DDL sequence. It preserves literal JSON paths and legacy purpose/version strings while renaming only allowlisted SQL identifiers. All views and triggers are recreated in their original relative creation order for this broad isolated candidate; no DML is performed while guards are absent. Negative guard tests and a valid hold release are performed only after recreation, and everything rolls back. Added an owned Python migration test. This is not an active migration, not a funded production Genesis replay, and not a native PASS until CI runs it. Actual production DDL must minimize the dependency perimeter and be paired with all runtime SQL/codec updates. No remote database operation.

## Historical evidence codecs: runtime dependency checkpoint

`backend/src/economic-evidence-codec.mjs` now explicitly owns the existing ordered ledger intent/line JSON, canonical payroll completion preimage, and ordered opening contract quote preimage. Ledger normalization uses amountCc internally; existing caller interfaces remain temporary and storage still uses the original versioned literal keys. The new code encodes byte-identical V1 evidence without rescaling. No rewrite of stored records or introduction of a new persistent version.

Runtime SQL inspection found monetary schema dependencies in economic-ledger, economic-genesis, payroll-affordability, payroll-settlement-command, reward-settlement-command, opening-world-inventory/store/retained, player-club-contracts, public-player-contract-read, admin-inspection, player-market-value-index, public-players-read and player-contract-policy. This list is a reviewed subset, not a complete repository inventory. Opening fingerprints use positional tuples; preserve the order and raw payload strings. Retained opening CAS compares JSON keys and must retain the old format as a deliberate alias or explicit codec. Payroll source/plan snapshots are ordered arrays, but completed receipts use named V1 keys. Genesis and reward receipt readers still validate historical amountArc and Genesis rules contain annualRewardsArc/freeReserveArc. Quote bounds, signed receipt JSON and policy/formula identities require additional exact-shape audits. Do not blanket-replace SQL result aliases that are hash inputs. Full schema rehearsal still awaits native CI; canonical HTML remains stale (confirmed by WebKit Admin QA locator failure on e9c7b0c). No production DDL authorized or applied.

## Full baseline proof and narrowed candidate

Native Admin foundation CI at `e9c7b0cd1f297351b0d21c41bf25ee686ab49210` passed **117/117** Python migration tests including both CC rehearsal tests. Source evidence: [Admin foundation job](https://github.com/FraGioco9/football-conductor/actions/runs/46547078887/job/142300860519). The broad coordinated DDL is proven for the full 0001–0050 chain and synthetic player/ledger/contract/hold fixture, not the live D1. The subsequent V1 evidence codec refactor passed 32 extracted assertions at `eab7296ac9aee14f34bcb8e1fb70b3370802116c`, not native tests. WebKit and Chromium Admin UI failed separately; stale generated HTML remains a blocker (generator source is updated).

Added a narrower candidate selection based on SQL tokens, transitive view dependencies and preservation of sibling trigger order. The new isolated proof seeds a synthetic completed Day 28 payroll with a partial allocation solely to exercise existing historical evidence guards, verifies amounts before/after, rejects ledger/contract/payroll mutations and rolls back. The candidate may be emitted deterministically only after its full isolated test passes (`python backend/tools/rehearse-cc-schema.py --emit-candidate`); CI emits schema-only DDL and digest for review. The previous broad test remains unchanged. This narrowed candidate is not yet a checked-in active migration, pending native validation and runtime SQL compatibility.

## Narrowed candidate certified and retained, generator recovery

Native Admin migration job at `bec6243e6ef521507b0f14861852ed761fbd30e8`: [job 142305652551](https://github.com/FraGioco9/football-conductor/actions/runs/46548497690/job/142305652551), 118 tests OK, all three CC rehearsal tests passed. Narrowed candidate: 76 of 151 views/triggers, 14 columns, 166 DDL statements, 12 negative guards, completed synthetic Day 28 payroll preserved, exact rollback. Recovered all 952 indexed SQL lines from this exact job and independently verified SHA-256 `4b54a239bec40bcfec256663fdbcf31d68afe4b66aa086b5e6ee6edaf6ef0772` (64,433 UTF-8 bytes). Stored unchanged as `backend/tools/cc-schema-candidate-0051.sql` at `ed25d38` (NOT an active migration). Native rehearsal now requires exact equality against that file. No production deployment/migration certification implied. Main `609531f` merged branch-only, preserving Player History and CC detail modifications.

Canonical generation remains required. The existing generator-windows test already exports actual drift outputs from a disposable fixture while retaining failure. Added the three new CC module fixture dependencies and hash-checked diagnostic delta chunks alongside its existing artifact. This permits restoring only the exact generated bytes from native CI, not editing HTML by hand. No workflow or gate changed, no manual dispatch. The local checkout DNS blocker was reproduced again.

## Canonical ledger caller boundary

The active ledger intent and hold inputs now use `amountCc` in base units. Genesis, reward and payroll posting construction and reconciliation use that field; receipt comparisons explicitly retain historical `amountArc` from persisted V1 JSON, and the ledger's evidence codec encodes the original bytes. Mixed/old amount fields fail closed at the posting/hold boundary. Updated known native fixtures and synthetic reward receipt creation to use the evidence codec. Genesis policy input, reward plan rows, legacy API fields and physical SQL column names remain unchanged until their separately tested cutover, avoiding a rehash of already persisted evidence. The otherwise unused legacy reward display helper also uses $CC without rescaling its input. Native verification pending; no schema activation or remote write.

## Canonical generator outputs restored; exact-head QA pending

Prior generator diagnostic from [Site job 142308826240](https://github.com/FraGioco9/football-conductor/actions/runs/46549397526/job/142308826240), source `751968bf05b37e355c829ff899d57c348219ff77`, produced 27 changed HTML files and 110 indexed delta chunks. Decoded the TAP escaping and split log line, verified each input SHA-256 against the unchanged source file at `5b30430`, reconstructed each output and verified all 27 output SHA-256 hashes before updating the branch at `1e2ee56`. The diff contains precisely those 27 generated files (Admin Contracts/Economy/Reset/Rewards/directory, club shared shell, competitions including all 18 competitions, Players and Transfers). No manual HTML edits, no parity gate changes. Subsequent generation needs exact-head verification (the intervening commit changes ledger caller fields and an otherwise unused reward display helper). Fixed the prior exact display-length assertion to 13 Unicode code points for the shorter $CC symbol; kept existing column width/layout. Local git checkout still fails DNS. Native Admin foundation on `751968b` succeeded (118 migration tests, 74 runtime test files); prior Admin UI failed before generated output restoration. Do not equate older native results or digest verification with final browser or FULL acceptance.
