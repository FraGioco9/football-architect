# Competition identity catalogue — #955 / #981 (Draft/HOLD)

The canonical catalogue consists of 18 identities, 18 editable masters and 72 runtime SVG variants. No legacy runtime competition logos remain. Each non-public source directory contains exactly `source.svg` and `master.svg`; they are identical pinned masters, with previous source evidence retained in Git history. Do not distribute the font. See [pilot lettering reconstruction](../pilot-lettering-reconstruction.md) for the four updated candidates and [catalogue review](../catalogue-review.html) for the offline visual comparison.

- Runtime paths: `assets/competitions/<ID>/{primary,compact,primary-dark,compact-dark}.svg`.
- Canonical identity palette: `data/competition-identities.json`; domestic source and generated projections use the same Light primary.
- All 18 master metadata records identify Cinzel 2.000 with the same verified variable font SHA-256. The four reconstructed pilot wordmarks require owner visual acceptance; Symbol geometry was preserved byte-for-byte.
- The generator uses one strict geometry validator and one deterministic Primary/Compact Light/Dark derivation for all 18 pinned masters. Exact blob and SHA-256 checks remain mandatory. Runtime SVG validation is restricted; semantic IDs and approved classes are stripped only in isolated inline projections.
- First-paint inline competition logos contain two explicit-fill Compact SVGs per identity; persistent navigation must validate and restore the same pair without a full-document fallback.
- The domestic scoreboard palette allowlist is synchronized. International scoreboard branding remains tracked in #956; it is not included in this change.

## Release gate

- [x] 18 supplied identities; 72 canonical assets; no legacy runtime variants.
- [x] Four pilot wordmarks rebuilt from authentic Cinzel outlines; former artwork retained in Git history.
- [x] Unify deterministic generator and source provenance pins.
- [x] Correct unclassified site test and align branch to main at `248415e41a5098c814718a7a544957e0ffbb9c4f`.
- [x] Update persistent navigation validation for theme pairs and align domestic scoreboard allowlist.
- [ ] Owner visual acceptance of the four reconstructed wordmarks.
- [ ] Native desktop comparison, small-size and overall visual mass QA; previously accepted geometric exceptions remain unchanged.
- [ ] Full generator, publication, site, browser and exact-head CI PASS; verify live main compatibility.
- [ ] Explicit owner release authorization. No merge/deploy/database change.

Historical per-identity evidence and prior approved exceptions are retained in the PR and prior README revision at commit `edd0e4b18da44314a30dce1d3d46a25a25563944`.
