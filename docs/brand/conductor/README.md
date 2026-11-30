# Football Conductor — staged identity and migration

Owner-approved product name (issue #606). This preview deliberately does not change active assets, public pages, infrastructure or the economic denomination. The original compass/pitch symbol, palette, FOOTBALL outlines, layout and SVG dimensions are preserved for visual review; CONDUCTOR is set in outlined Inter Regular, matching the previous second-line weight. No webfont, raster, script or new runtime dependency.

| Layout | Dark | Light | Mono graphite | Mono white |
| --- | --- | --- | --- | --- |
| Horizontal | [SVG](horizontal-dark.svg) | [SVG](horizontal-light.svg) | [SVG](horizontal-mono-graphite.svg) | [SVG](horizontal-mono-white.svg) |
| Vertical | [SVG](vertical-dark.svg) | [SVG](vertical-light.svg) | [SVG](vertical-mono-graphite.svg) | [SVG](vertical-mono-white.svg) |

The compass is historically associated with architecture. Retaining it is a deliberate continuity candidate, not a decision to redesign the symbol. Confirm visual fit before activation. Domain and commercial trademark clearance are still open.

## Activation (separate stable implementation, no partial public rename)

1. Review the eight staged wordmarks against the active variants at actual desktop and mobile sizes, dark/light and mono. Retain the existing symbol and favicon geometry unless a separate design is approved.
2. Search the exact checkout for case-insensitive display-name occurrences, including `Football Architect`, `FOOTBALL ARCHITECT`, localized accessible names, metadata, title suffixes, email subjects and tests. Classify technical identifiers, historical evidence, economy references and user-facing strings before replacement. Preserve ARC/$ARC, existing persistent IDs, storage keys, cookies, API routes and resource names; any credit rename needs a distinct decision.
3. Change canonical sources including `templates/app-page.html`, `tools/generate-app-pages.mjs`, `tools/generate-club-pages.mjs`, applicable competition renderers, landing and guide, i18n/branding and relevant backend mail copy, docs and tests. Swap all active wordmarks together, update symbol SVG accessible labels, leave symbol-only raster favicon files unchanged if their geometry does not change. Do not hand-edit generated HTML/manifests.
4. Run the existing generators on Node.js 22, then `node tools/generate-app-pages.mjs --check` and the relevant club/competition generator consistency checks; inspect resulting diff for unintended changes. Run branding, title, landing, guide, accessibility/localization, navigation and relevant Site/backend/browser suites from the CI guide. Check English, German, Spanish, French and Italian, desktop and iPhone Safari, refresh/first-paint geometry and mail copy where affected. Group mandatory CI at exact stable head; no economic or engine bypass.
5. After approval of the Draft/HOLD integration PR and separate release approval, plan GitHub repository name, domain registration/redirects, OAuth callbacks, allowed origins, email and Cloudflare Preview/Production changes. No D1 rename or migration is required for the display-name change. Keep DEV data and historical evidence intact.

## Evidence and limitations

Base reviewed: `6508db31681f51f886635ac3ddcb869d73fa903e`. Active horizontal and vertical SVG source, symbol, branding test, app template and generator inspected. Staged SVG checks during construction: exact second-line glyph order, valid internal references, unchanged compass group, same original viewBox/dimensions, no text/image/script, calculated wordmark horizontal bounds within the original canvas. These are construction checks, not a rendered visual or repository CI PASS. The execution environment could not resolve github.com for git clone; therefore canonical generators and repository test suites were not run. Active assets and pages are unchanged until a full checkout is available. No deployment, database, domain purchase or repository rename authorized by this preview.
