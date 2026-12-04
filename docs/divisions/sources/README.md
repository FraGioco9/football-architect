# Competition logo sources — #955 / #981 (Draft/HOLD)

The published candidate artwork now occupies the canonical paths under `assets/competitions/<ID>/`. Existing light filenames `primary.svg`, `compact.svg` are retained; dark variants are `primary-dark.svg`, `compact-dark.svg`. No parallel runtime catalogue or rework folder. The 8 supplied identities (int-1, int-2, IT-1, IT-2, ES-1, ES-2, FR-1, FR-2) have 32 canonical assets, 20 remaining original domestic assets are unchanged. Master and source files here are non-public provenance only. `data/competition-identities.json` contains the target palette registry; generator `node tools/generate-competition-identity-variants.mjs --check` compares the canonical masters and actual public paths. The six replaced original SVGs have been deleted. Remaining 20 originals are pinned individually to their exact pre-rework main-tree Git blob IDs; the 32 new files retain their separate exact pins and strict SVG grammar. New runtime files are exact Git-blob pinned plus constrained SVG validated; metadata is retained on disk and stripped only from the isolated inline rendering projection.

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

## ENG-1 naming consistency and ES-1 source cleanup

- Fixed stale name in the static ENG-1 page (document title, first-paint heading, rules aria-label), both Club manifests and the generated admin rewards page. The source catalogue already uses Sword League; all names continue to resolve by stable ENG-1 identity. The old name is no longer retained in the active identity registry. The original ENG-1 artwork is still pending its Sword replacement; no invented logo.
- ES-1 now has exactly the same two source files as the other four identities: source.svg and master.svg. Removed original.svg, measurements.json, and rebuild.py from the working tree; prior evidence remains in Git history at 741f9031214b483c0346901b6a170a0e6facec53. The generator verifies the approved master hash and recorded provenance/font hashes, not the removed original bytes. Prior approved crossing gap exception remains 20.42 / 20.23 units. No geometry, font paths, metadata or runtime asset bytes changed.
- Added regression checks for all canonical domestic names in the Club and Competition full/compact catalogues, first-paint headings/titles, and ENG-1 rewards copy. Also checks uniform source directory contents and absence of obsolete input dependency. Full checkout generation and native browser CI still required.

## ES-2 — Liga de las Regiones

- Exact supplied master/source preserved; 4 canonical variants replace previous public artwork. Source SHA-256 `ee683f85365b95b5197eb17040d940afbb2477d3c184e053c7b52c343b2daac8`. Font provenance is recorded as verified in the supplied master; this integration does not independently reconstruct glyphs from the font or rehash the original artwork input.
- Light `#8E3C35` / `#243039`, Dark `#E5A099` / `#F5F1E8`; same geometry, Compact without wordmark. Canonical catalogue, match palette, club theme allowlist, index and detail first-paint SVGs updated. No additional source artifacts; 48 public SVGs total.
- Local raster bounds: symbol 88,51–936,973 (longest side 922/1024); wordmark x64–960, y1123–1365. Generator/browser CI still pending.

## FR-1 — Ligue des Sociétés
- Owner-approved exact master/source, verified Cinzel 800/900 provenance; source/master SHA-256 `292fbea615209a0f5a834bff1087464ceb9c579bb08342d47589508dbf18653e`; original artwork SHA-256 `34d7eb19edb84768c5baa5b113c0a02accd1a5e21dcd44601a7b14567c9780ea` recorded in the approved master. No font distributed.
- Light `#393F98` / `#243039`, Dark `#A0A9FC` / `#F5F1E8`; four canonical variants, 50 public SVG paths total. Compact excludes lettering; semantic IDs stripped only from the isolated inline projection. Canonical catalogue, match palette, theme allowlist, index and detail updated.
- Full checkout generator checks and browser/CI pending; HOLD.

## FR-2 — Ligue des Régions
- Owner-approved exact master/source, verified Cinzel 800/900 provenance; source/master SHA-256 `5a36d1f24917c8eac62dfebfcfdc83bfed816cecb45986d0d7d2ad4b986c03b1`; original artwork SHA-256 `5ad1735bc6ce0a4465832676d5574add9d83ab36ec9e7648c65572f9ec4903df` recorded in the approved master. No font distributed.
- Light `#6651A1` / `#243039`, Dark `#C0ACF3` / `#F5F1E8`; four canonical variants, 52 public SVG paths total. Compact excludes lettering; canonical catalogue, match palette, theme allowlist, index and detail updated.
- Approved symbol longest painted side 921.60/1024; minimum separation 56.31; 36-unit wordmark gap. Full generator checks and browser/CI pending; HOLD.
