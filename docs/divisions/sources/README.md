# Competition logo sources — #955 / #981 (Draft/HOLD)

The published candidate artwork now occupies the canonical paths under `assets/competitions/<ID>/`. Existing light filenames `primary.svg`, `compact.svg` are retained; dark variants are `primary-dark.svg`, `compact-dark.svg`. No parallel runtime catalogue or rework folder. The 5 supplied identities (int-1, int-2, IT-1, IT-2, ES-1) have 20 canonical assets, 26 remaining legacy domestic assets are unchanged. Master and source files here are non-public provenance only. `data/competition-identities.json` contains the target palette registry; generator `node tools/generate-competition-identity-variants.mjs --check` compares the canonical masters and actual public paths. The six replaced original SVGs have been deleted. Remaining 26 originals are pinned individually to their exact pre-rework main-tree Git blob IDs; the 20 new files retain their separate exact pins and strict SVG grammar. New runtime files are exact Git-blob pinned plus constrained SVG validated; metadata is retained on disk and stripped only from the isolated inline rendering projection.

## Gate

- [x] Move candidate artwork into canonical public paths, remove staged copies.
- [x] Add explicit theme-aware URL and strict mixed legacy/new validation and generator output paths.
- [x] Update source renderer for theme-specific inline rendering and international index cards.
- [x] Update checked-in competition directory and five detail pages with the exact Light/Dark Compact artwork. Each inline SVG has its own explicit fills, not conflicting shared CSS classes.
- [x] Synchronize Light palette fields for the five supplied identities in the canonical domestic/international sources, CSV, full/compact manifest and match public context. Update domestic scoreboard palette assertions; international scoreboard redesign remains #956. Dark palettes are in the identity registry and SVG metadata.
- [x] Exact-head read-back: 46 canonical assets, 20 new variants, no rework tree, 18 directory logos, five detail pages use the exact theme-specific SVG geometries and fills, Light palette consistency across sources and both manifests.
- [ ] Execute the full page generator and reconcile all other generated outputs / downstream palette assertions; current published main is untouched and candidate branch is not release-ready.
- [ ] Verify actual Cinzel outlines of four earlier pilots (ES-1 verified in prior approved rebuild; four pilots retain not-verified status). Obtain ENG-1 Sword League and other missing masters. Do not invent typography or release without approvals.
- [ ] Complete generator --check, site/browser QA and exact-head CI. No merge/deploy/database change authorized.

## Club visibility and original archive removal

- [x] Delete the six replaced original files; remove the archive dependency from the publication validator without dropping integrity checks on any current asset. The 26 still-current original files remain until their replacement masters arrive.
- [x] Club Overview and History resolve both domestic and international Compact SVGs from the actual canonical paths. The current theme selects Light/Dark at render time and the theme handler updates mounted images. Unreplaced domestic files retain their existing single image; no speculative Dark URL.
- [x] Update regression tests for archive-free validation, tampered Dark asset rejection, Club theme paths and international History imagery.
- [ ] Execute site/browser checks; no deploy or merge.
