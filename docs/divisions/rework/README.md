# Competition identity rework — #955 (DRAFT/HOLD)

Owner requested Sword League (ENG-1, stable ID unchanged), recalibrated palettes, and four theme/layout variants of supplied masters. The canonical domestic source and available catalogue projections rename ENG-1; the legacy archive digest label deliberately remains the historic Crown League filename so unchanged archived bytes are not silently reapproved.

This directory stages the 18 approved color pairs and the four supplied masters (int-1, int-2, IT-1, IT-2) plus 16 derived SVG previews. Primary retains the original full master; Compact removes the Wordmark group and switches to the existing square symbol viewBox; Dark swaps the exact two inks without changing geometry. Existing letter outlines retained. IT-1 has clip paths in the owner source: flatten them safely before runtime publication. Original source groups and IDs are preserved here, not passed to the legacy production validator. The palette values for Sword League retain the previously approved ENG-1 pair; no Sword master is available in this chat. No fictional replacement was invented.

## Remaining integration (blocking merge)

- [x] Rename canonical ENG-1 data and available catalogue projections.
- [x] Stage all 18 palette pairs and four owner masters / 16 derived theme-layout previews.
- [ ] Obtain Sword League master and remaining artwork, review exact master designs, resolve IT-1 clipping without visual changes.
- [ ] Promote the new palette source into canonical runtime catalogues and update all affected palette assertions, including scoreboard handoff; avoid old artwork/new ink mismatch.
- [ ] Implement deterministic validated variant generation and explicit allowlist/digest migration; no bypass of existing SVG validation. Update public URL helpers, inline first-paint logo rendering, theme switching and both international IDs. Preserve legacy artwork until atomic replacement.
- [ ] Regenerate all checked-in static outputs, backend/public projections and update tests/fixtures referring to old names and palettes (search service did not return reliable code results; full checkout unavailable).
- [ ] Run generator --check, targeted site and browser QA, exact-head CI and review. No database changes, merge or deploy authorized.

The preview directory is not runtime integration. Existing published asset paths and colors remain untouched; existing ENG-1 artwork is still Crown League pending the new master. This branch is intentionally held and not merge-ready. No claims of native browser QA or complete source search.
