# Competition identity rework — #955 (DRAFT/HOLD)

Owner requested Sword League (ENG-1, stable ID unchanged), recalibrated palettes, and four theme/layout variants of supplied masters. The canonical domestic source and available catalogue projections rename ENG-1; the legacy archive digest label deliberately remains the historic Crown League filename so unchanged archived bytes are not silently reapproved.

This directory stages the 18 approved color pairs and the four supplied masters (int-1, int-2, IT-1, IT-2) plus 16 derived SVG previews. Primary retains the original full master; Compact removes the Wordmark group and switches to the existing square symbol viewBox; Dark swaps the exact two inks without changing geometry. Existing letter outlines retained. IT-1 original source is pinned and retained; the two clipped symbol paths have had the wholly hidden contour prefixes removed from derived variants. Local CairoSVG RGBA rendering of the clip removal at 1x, 2x and 4x showed zero changed pixels. Derived graphic groups use a narrow path/group-only staging grammar, explicit flat fills, and only the two semantic top-level IDs; source groups remain intact in source.svg. They are not passed to the legacy production validator. The palette values for Sword League retain the previously approved ENG-1 pair; no Sword master is available in this chat. No fictional replacement was invented.

## Remaining integration (blocking merge)

- [x] Rename canonical ENG-1 data and available catalogue projections.
- [x] Stage all 18 palette pairs and four owner masters / 16 derived theme-layout previews.
- [x] Remove IT-1 hidden contour prefixes and clip references from derived SVGs; preserve original master bytes.
- [x] Add deterministic pilot generator with pinned source Git blob hashes and fail-closed output comparison (`node tools/generate-competition-identity-variants.mjs --check`).
- [ ] Obtain Sword League master and remaining artwork, review exact master designs.
- [ ] Promote the new palette source into canonical runtime catalogues and update all affected palette assertions, including scoreboard handoff; avoid old artwork/new ink mismatch.
- [ ] Integrate the deterministic pilot generator into runtime publication and implement explicit allowlist/digest migration; no bypass of existing SVG validation. Update public URL helpers, inline first-paint logo rendering, theme switching and both international IDs. Preserve legacy artwork until atomic replacement.
- [ ] Regenerate all checked-in static outputs, backend/public projections and update tests/fixtures referring to old names and palettes (search service did not return reliable code results; full checkout unavailable).
- [ ] Run generator --check, targeted site and browser QA, exact-head CI and review. No database changes, merge or deploy authorized.

The preview directory is not runtime integration. Existing published asset paths and colors remain untouched; existing ENG-1 artwork is still Crown League pending the new master. This branch is intentionally held and not merge-ready. No claims of native browser QA or complete source search.

## Canonical metadata v1 — owner-requested update

- Four exact uploaded sources are retained as `source.svg` (original bytes, pinned Git blob IDs); `master.svg` is the normalized editable Primary Light with a canonical XML header, English title/description and ordered JSON metadata as specified in the owner's metadata prompt. All 16 staged variants have corresponding title, description, assetRole=variant, theme, variant and viewBox values. Palette and provenance refer to the same underlying source. For Compact the typography object describes the source master, not visible text; Compact contains no wordmark.
- SHA-256 source hashes are calculated from original bytes, not self-referential. Cinzel 900/800 describes the required standard; font origin and license are unverified, so unknown fields are null. User lettering adjustments are preserved; their precise per-identity provenance is not documented. No invented artist/license/font attribution.
- The generator now regenerates the canonical master plus four variants from each pinned source and compares full text in --check, including metadata. Runtime SVG validator and published assets remain unchanged. Strip informational nodes when deriving a future runtime projection unless a new runtime allowlist is explicitly approved. No claims of runtime compatibility.
- Exact graphical tag/attribute/path parity checked for all 20 new files against previous normalized Primary Light geometry and its deterministic derived variants. Original IT-1 clipped trace remains only in source.svg; normalized master has no clipPath. Full native browser QA remains pending.

## ES-1 — owner-approved verified lettering

- Approved master preserved byte-for-byte as `ES-1/source.svg` and `ES-1/master.svg` (SHA-256 `26f2641eb128c83da17484cfe7576cbd3c08e9b64186e4404f8482c74ef3b753`). Original input is retained separately as `ES-1/original.svg`, matching the original artwork hash in metadata. No font files distributed.
- Cinzel variable v2.000, wght 800/900, verified using the supplied font; retain its actual typography and original artwork provenance in all four staging variants. `measurements.json` and `rebuild.py` document the prior conversion. The four previous pilots retain their existing unverified typography metadata.
- Owner approved the original silhouette and explicit exception for crossing openings of approximately 20.23–20.42 units (minimum target 48). No geometry alteration, no runtime publication. Five approved sources / 20 staged variants total. Full checkout and native CI still pending.
