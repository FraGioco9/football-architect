# Competition logo sources — #955 / #981 (Draft/HOLD)

The published candidate artwork now occupies the canonical paths under `assets/competitions/<ID>/`. Existing light filenames `primary.svg`, `compact.svg` are retained; dark variants are `primary-dark.svg`, `compact-dark.svg`. No parallel runtime catalogue or rework folder. The 18 supplied identities (int-1, int-2, IT-1, IT-2, ES-1, ES-2, FR-1, FR-2, ENG-1, ENG-2, DE-1, DE-2, PT-1, NL-1, NL-2, PT-2, BR-1, BR-2) have 72 canonical assets; no original domestic assets remain. Master and source files here are non-public provenance only. `data/competition-identities.json` contains the target palette registry; generator `node tools/generate-competition-identity-variants.mjs --check` compares the canonical masters and actual public paths. The six replaced original SVGs have been deleted. All 72 runtime variants retain exact pins and strict SVG grammar. New runtime files are exact Git-blob pinned plus constrained SVG validated; metadata is retained on disk and stripped only from the isolated inline rendering projection.

## Gate

- [x] Move candidate artwork into canonical public paths, remove staged copies.
- [x] Add explicit theme-aware URL and strict mixed legacy/new validation and generator output paths.
- [x] Update source renderer for theme-specific inline rendering and international index cards.
- [x] Update checked-in competition directory and five detail pages with the exact Light/Dark Compact artwork. Each inline SVG has its own explicit fills, not conflicting shared CSS classes.
- [x] Synchronize Light palette fields for the five supplied identities in the canonical domestic/international sources, CSV, full/compact manifest and match public context. Update domestic scoreboard palette assertions; international scoreboard redesign remains #956. Dark palettes are in the identity registry and SVG metadata.
- [x] Exact-head read-back: 46 canonical assets, 20 new variants, no rework tree, 18 directory logos, five detail pages use the exact theme-specific SVG geometries and fills, Light palette consistency across sources and both manifests.
- [ ] Execute the full page generator and reconcile all other generated outputs / downstream palette assertions; current published main is untouched and candidate branch is not release-ready.
- [ ] Verify actual Cinzel outlines of four earlier pilots (ES-1 verified in prior approved rebuild; four pilots retain not-verified status). All 18 masters have now been supplied. Do not invent typography or release without approvals.
- [ ] Complete generator --check, site/browser QA and exact-head CI. No merge/deploy/database change authorized.

## Club visibility and original archive removal

- [x] Delete the six replaced original files; remove the archive dependency from the publication validator without dropping integrity checks on any current asset. The 26 still-current original files remain until their replacement masters arrive.
- [x] Club Overview and History resolve both domestic and international Compact SVGs from the actual canonical paths. The current theme selects Light/Dark at render time and the theme handler updates mounted images. Unreplaced domestic files retain their existing single image; no speculative Dark URL.
- [x] Update regression tests for archive-free validation, tampered Dark asset rejection, Club theme paths and international History imagery.
- [ ] Execute site/browser checks; no deploy or merge.

## ENG-1 naming consistency and ES-1 source cleanup

- Fixed stale name in the static ENG-1 page (document title, first-paint heading, rules aria-label), both Club manifests and the generated admin rewards page. The source catalogue already uses Sword League; all names continue to resolve by stable ENG-1 identity. The old name is no longer retained in the active identity registry. The original ENG-1 artwork is superseded by the owner-approved Sword master (see ENG-1 section below).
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

## ENG-1 — Sword League
- Owner-approved exact master/source, verified Cinzel 900/800 provenance; source/master SHA-256 `515d0c6185ba047e192c83f1ba9212e71e904bb2870dbfe8c58e0dc2d2c7a614`; original artwork SHA-256 `ac9a2c68ca47307095a0bd84984cd08a4cf66c8a783f967d5f7eedb20ba9ef81` recorded in the approved master. No font distributed.
- Light `#A52644` / `#243039`, Dark `#F18BA8` / `#F5F1E8`; four canonical variants, 54 public SVG paths total. Compact excludes lettering; semantic IDs stripped only from the isolated inline projection. Canonical catalogue, match palette, theme allowlist, index and detail updated.
- Owner approved the geometric exception: internal gaps 5.77–17.70 units and blade accent maximum width 40.32 units below the 48-unit target; longest painted side 921.60/1024, 36-unit wordmark gap. Preserve approved geometry. Full generator checks and browser/CI pending; HOLD.

## ENG-2 — Shield League
- Owner-approved exact master/source, Cinzel 900/800 provenance verified in the supplied reconstruction. Master/source SHA-256 `c5609618c903e90be246160f58ce87e15ba2a5dc134e44886bc99b33b2190dc7`, original artwork SHA-256 `b0b2de9cb9d1f47f13f99396d9bea780c26a2add376b0a9c99b54892766d107f`. Font SHA matches the other verified masters; no font distributed.
- Light `#762947` / `#243039`, Dark `#D79AB5` / `#F5F1E8`; four canonical runtime variants. Symbol 90% of Compact canvas, 59.07-unit minimum opening estimate, 36-unit wordmark gap. Owner approved preserved geometry, including the primary/secondary area balance. Index/detail first-paint inline and theme-aware URL routing updated.
- Full generator checks, browser QA and exact-head CI pending; HOLD.

## DE-1 — Meisterliga
- Owner-approved exact master/source, Cinzel 900 provenance recorded. Master/source SHA-256 `315a3e01022943269e416db226547d83292d5937cde8c4a5f3a9d058808d5e5e`; original artwork SHA-256 `8e157510dafcfdfbb6ffc8c60c8e5bbeea1185c1b8e00f9d20177c95106357b3`; font SHA matches the other verified masters. No font distributed.
- Light `#444D59` / `#243039`, Dark `#B5C0CD` / `#F5F1E8`; four canonical runtime variants, 58 total public SVG paths. Owner accepted 17.13–30.83-unit opening exception to preserve the six-mass silhouette. Symbol 921.6 units, lettering cap height 88.164; small-size readability not certified.
- Catalogue, competition manifests, match palette, theme allowlist, index and detail first-paint inline updated. Full generator checks, native desktop QA and exact-head CI pending; HOLD.

## DE-2 — Vereinsliga
- Owner-approved exact master/source, Cinzel 900 provenance recorded. Master/source SHA-256 `c64a9ef33751cb27bbee83cdaa543f3553191f8bf90e6622adfc39deffa517c4`; original artwork SHA-256 `cc774aa8c354f4c3c5927e4199abfa44eecfda48636f4d2fd58439481194703d`; matching verified font SHA. No font distributed.
- Light `#64696A` / `#243039`, Dark `#C3C7C4` / `#F5F1E8`; four canonical runtime variants. Owner accepted approximately 21.43-unit minimum opening and 46.5% primary symbol area; symbol longest side 921.60, wordmark cap height 88.13. Small-size readability not certified.
- Catalogue, competition manifests, match palette, theme allowlist, index and detail first-paint inline updated. Full generator checks, native desktop QA and exact-head CI pending; HOLD.

## PT-1 — Liga Lusitana
- Owner-approved exact master/source, Cinzel 800/900 provenance recorded. Master/source SHA-256 `fe96a7cc85f497ffb3b5bc28fd64f7228a3fdd058fdfdc2ee8fda382591a1994`; original artwork SHA-256 `498724e41489ad3b0a7a584a5e91cce3e8802d1a633496951e016554de1ca373`; matching verified font SHA. No font distributed.
- Light `#752D81` / `#243039`, Dark `#D999E4` / `#F5F1E8`; four canonical runtime variants. Owner accepted 8.17–12.59-unit symbol separations and 1.57:1 mutual contrast to preserve the armillary geometry; symbol longest side 921.60. Small-size readability not certified.
- Catalogue, competition manifests, match palette, theme allowlist, index and detail first-paint inline updated. Full generator checks, native desktop QA and exact-head CI pending; HOLD.

## NL-1 — Oranjeliga
- Owner-approved exact master/source, authentic Cinzel 900 provenance recorded. Master/source SHA-256 `6fd8db5e990cd64aab57558ca80f8577784fe151d8a62d87d74db78bd4868ff4`; original artwork SHA-256 `a7db64d41109fb8e47d78dfc7b3c20b60f636059fe7bdf74c5d1606a4f3b36a1`; matching verified font SHA. No font distributed.
- Light `#A94C10` / `#243039`, Dark `#FFAE64` / `#F5F1E8`; four canonical runtime variants and theme-aware first-paint inline. Preserve approved tulip geometry, including the 14.44–20.45-unit internal openings below the 48-unit target; 89.75-unit capital height meets long-name floor. Small-size readability not certified.
- Full generator checks, native desktop QA, main alignment and exact-head CI pending; HOLD.

## NL-2 — Bondsklasse
- Owner-approved exact master/source, authentic Cinzel 900 provenance recorded. Master/source SHA-256 `fee6b53ca095af19157c0d549310fed21591a295fff7944e346a3ce85cf24240`; original artwork SHA-256 `cff5caca7e91accabdf7065f956bb0448364b3ce109e8b8789b0ae7d0e3aec07`; matching verified font SHA. No font distributed.
- Light `#8C5536` / `#243039`, Dark `#D9AF85` / `#F5F1E8`; four canonical runtime variants and theme-aware first-paint inline. Owner approved 83.48-unit cap height (below 88-unit long-name floor), no glyph distortion; symbol gap 49.49 units. Small-size readability not certified.
- Full generator checks, native desktop QA, main alignment and exact-head CI pending; HOLD.

## PT-2 — Liga Atlântica
- Owner-approved exact master/source, authentic Cinzel 800/900 provenance recorded. Master/source SHA-256 `5f2c2cc58e575adee74ca713ce39cc5d9d9eb2d40936177e464e4982badb7e68`; original artwork SHA-256 `6f670235f68d3019f08fc39550993c36ce85d6b966d4a4329dcaa4db83cd8f1e`; matching verified font SHA. No font distributed.
- Light `#895177` / `#243039`, Dark `#DDB1D0` / `#F5F1E8`; four canonical runtime variants and theme-aware first-paint inline. Preserve approved two-wave geometry, estimated 66.54-unit opening and 94.74-unit main cap height (long-name floor). Local tip thickness and native small-size readability not certified.
- Full generator checks, native desktop QA, main alignment and exact-head CI pending; HOLD.

## BR-1 — Liga das Associações
- Owner-approved exact master/source, authentic Cinzel 800/900 provenance recorded. Master/source SHA-256 `268f1f578713737bf72951756c93830cc59bce86edf0f311688897583c3390f9`; original artwork SHA-256 `44fdcfafc7d36c9c2a39e39044ce8cc25a2754e08c7913c065c3ae8c7608effd`; matching verified font SHA. No font distributed.
- Light `#365E26` / `#243039`, Dark `#94D278` / `#F5F1E8`; four canonical runtime variants and theme-aware first-paint inline. Owner approved original five-panel gaps of approximately 24.5–27.2 units and main cap height 76.12 units below the long-name floor; no glyph distortion. Native small-size readability not certified.
- Full generator checks, native desktop QA, main alignment and exact-head CI pending; HOLD.

## BR-2 — Liga das Regiões
- Exact owner-approved master/source SHA-256 `af22a3c5dc74d9edcbfd36233c7733371f7addee394b5d73a760b027db6de3a2`; original artwork SHA-256 `1add6c73118c07e6e4f2640e7a8ce8c214fe93855ab85e797618d8d7ffcbc5bd`; authentic Cinzel 800/900 provenance recorded, matching verified font SHA. No font distributed.
- Light `#626D22` / `#243039`, Dark `#BDCE67` / `#F5F1E8`; four canonical runtime variants and theme-aware first-paint inline. Owner approved the preserved river geometry, including estimated 34.05 and 35.69-unit apertures below 48; native small-size readability not certified.
- All 18 identities supplied, 72 runtime SVG variants; full generator checks, native desktop QA, main alignment and exact-head CI pending; HOLD.
