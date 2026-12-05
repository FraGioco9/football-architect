# Club crest metadata standard

Canonical source: `data/clubs.json` and `data/clubs-registry.csv`; never change the catalogue to fit artwork. Each canonical SVG at `assets/clubs/{COUNTRY}/{id}/crest.svg` uses SVG 1.1, intrinsic 1024 × 1024, an English description starting with the club key and full name, canonical primaryName title, city, project name Football Conductor, official HEX values, `id="{country}-{id}-crest"`, `role="img"`, and `aria-labelledby="crest-title crest-description"`. Inkscape layers retain their hierarchy with sequential English labels. Explicit viewBoxes may differ to preserve framing. Do not remove clip paths or alter approved geometry simply to standardize metadata.

## Paint exceptions

`tools/club-crest-paint-exceptions.json` freezes the 29 existing club paint exceptions observed on main 4031b638ff6639e1cdb6a3305011f942994f76e2. These are legacy published colors, not a blanket grant of new accents or retrospective proof of owner approval. FR-1 #FFFFFF is a clip-path paint, not necessarily visible. The previously approved NL-2/NL-5 white and the individually documented accents are retained. Historical approval reconciliation remains a separate review; never silently recolor an approved crest. New exceptions require explicit owner approval and documented justification.

## Checks

General source CI checks all discovered SVGs, including new ones, against the metadata and exact palette contract. General desktop Chromium validates XML, dimensions, transparent perimeter and 88–92% alpha height. On PRs, metadata-only changes are compared to the base at 16, 24, 32, 48, 64 and 1024 pixels; identical files count as byte-equivalent. Changes to artwork must undergo independent visual approval. No geometry, registry, generated projections, or publication paths are changed by this migration.
