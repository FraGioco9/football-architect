# Competition logo sources — #955 / #981 (Draft/HOLD)

The published candidate artwork now occupies the canonical paths under `assets/competitions/<ID>/`. Existing light filenames `primary.svg`, `compact.svg` are retained; dark variants are `primary-dark.svg`, `compact-dark.svg`. No parallel runtime catalogue or rework folder. The 5 supplied identities (int-1, int-2, IT-1, IT-2, ES-1) have 20 canonical assets, 26 remaining legacy domestic assets are unchanged. Master and source files here are non-public provenance only. `data/competition-identities.json` contains the target palette registry; generator `node tools/generate-competition-identity-variants.mjs --check` compares the canonical masters and actual public paths. Six replaced original SVGs are held under docs/divisions/legacy-original solely to reconstruct the existing 32-file approved archive SHA-256; they are not published or referenced by the UI. New runtime files are exact Git-blob pinned plus constrained SVG validated; metadata is retained on disk and stripped only from the isolated inline rendering projection.

## Gate

- [x] Move candidate artwork into canonical public paths, remove staged copies.
- [x] Add explicit theme-aware URL and strict mixed legacy/new validation and generator output paths.
- [x] Update source renderer for theme-specific inline rendering and international index cards.
- [ ] Regenerate checked-in pages and all catalogue projections; synchronize canonical catalogue/scoreboard palette adoption and tests. Current published main is untouched; candidate branch is not release-ready.
- [ ] Verify actual Cinzel outlines of four earlier pilots (ES-1 verified in prior approved rebuild; four pilots retain not-verified status). Obtain ENG-1 Sword League and other missing masters. Do not invent typography or release without approvals.
- [ ] Complete generator --check, site/browser QA and exact-head CI. No merge/deploy/database change authorized.
