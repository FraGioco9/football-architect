# #891 — Currency branding compatibility checkpoint

Baseline: `c878e6450ef142acf615aac991fb2522b4e2cc2f`. Owner-approved public name: **Conductor Credits ($CC)**. This is a partial source checkpoint, not a certified rebrand or release. No additional multiplication, conversion, financial rounding, database or API modification.

## Classified references inspected

| Class | Examples | Handling |
| --- | --- | --- |
| Public presentation | `assets/market-value-format.js`, directory and Transfers filters, `assets/app.js` Rewards translations, Admin Contracts and inspection copy | Central public metadata; use it for all monetary display; remaining labels and generator integrations pending. |
| Public static first paint | `tools/generate-app-pages.mjs`, `templates/transfers-content.html`, `tools/render-admin-contracts.mjs`, `tools/render-admin-inspection.mjs`, `tools/render-competition-rewards.mjs` | Run canonical generators; never patch generated HTML directly. |
| Technical transport | `denomination=arc2`, `arcDenomination`, `arc-denomination-v2`, `X-FA-ARC-Denomination`, `market_value_arc`, salary/paid Arc fields | Preserve exactly; no silent reinterpretation. Any API rename requires prior approval. |
| Canonical accounting | `assets/arc-denomination.mjs`, `backend/src/arc-contract-projection.ts`, `backend/src/arc-economy-projection.ts`, `backend/src/economic-ledger.ts`, 0039/0045 migrations | Preserve base integers, policy/version identifiers, original rounding, immutable ledger and signed/receipt/hash evidence. |
| Historical fixtures and research | `docs/economy-*`, historical #835, `assets/competition-rewards.mjs` legacy base-unit formatter | Preserve frozen economic results and historical identity. Review actual consumers before renaming any technical reference. |

The merged #843 Profile is username-only; its previous salary/career implementation is not in main. #835 certified 6,400 indexed valuations totaling 6,198,061 base units, 6,400 signed terms totaling 752,368 base annual wages, 320 club treasuries totaling 1,920,000 base, reward hold 2,400,000 base, Genesis 4,320,000 base and original hashes. #864 cutover and owner QA are recorded in #681; live endpoint/marker and post-cutover amount parity are not reverified here.

## Remaining work

- Complete full repository content inventory, remaining public/Admin localized copy, error/confirmation messages, Landing/Guide, and active economic docs; distinguish historical/internal uses.
- Coordinate Admin inspection with active #885 rather than overwrite its lifecycle work.
- Verify suffix typography against owner's examples. This initial symbol-only change preserves existing suffix tables, decimal grouping, compact rounding and exact formatting; current EN K and localized suffixes are not yet aligned with examples where they differ.
- Run canonical generation and check, update remaining display-only test expectations, run actual local/suite QA and grouped exact-head CI. Generated outputs are deliberately not hand edited; current draft is incomplete and is not ready to merge.
- Live read-only #830 acceptance, including protected Admin, is still outstanding. No remote operation, issuance, deploy, calendar advancement or merge authorized.

Tooling limitation: repository checkout/network and browser/hosted endpoint access unavailable in this session. GitHub code-search returned no hits despite known strings; direct source inspection only, not a comprehensive absence proof.

## Technical naming checkpoint

The owner subsequently required complete CC naming, not a public-only rebrand. The permanent retention recommendations in the initial table are superseded by the staged migration proposal in [currency-brand-891-cutover.md](currency-brand-891-cutover.md). Historical signed and hashed formats remain immutable. The new primary formatter function names are `formatExactCc` and `formatCompactCc`; old exports are temporary compatibility aliases pending inventory and retirement. No API or DB changes in this checkpoint.
