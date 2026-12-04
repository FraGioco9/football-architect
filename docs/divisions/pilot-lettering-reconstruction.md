# Four pilot wordmark reconstructions — visual approval pending
The original Symbol group bytes were compared with the former Compact Light asset and preserved exactly for each pilot. The pre-reconstruction source/master files remain in commit `8a06e503b28b64695b5372204f4a3f97582b52fc`. The actual former source SHA-256 was recomputed and matches its previous metadata. The 14 other masters and all of their runtime assets are untouched.

## Font provenance and method
- User-supplied Cinzel variable TrueType, family Cinzel, version 2.000, SIL Open Font License 1.1. SHA-256 `3192c4e40421bf2824f40f5b0eba1047eacfa7b08d6e8ba6941b803e701a29bf`.
- Actual local execution: fontTools 4.63.0, libharfbuzz 10.2.0 (C API), exact wght=800/900 instances via varLib.instancer. Glyph IDs and advances shaped with HarfBuzz, default features; NFC coverage checked, zero missing glyphs. DecomposingRecordingPen + SVGPathPen generated genuine closed outlines; independent fresh font instances yielded identical serialized paths. Six decimal font-unit precision (maximum coordinate rounding 0.0000005 font unit); uniform row scale/translation serialized to 9 decimals. No contour distortion, offsets, faux bold, raster tracing or retained old lettering.
- Conservative contour clearance: flatten quadratic/cubic segments at 64 subdivisions, union per glyph, measure adjacent shape distances and intersection areas with Shapely; tracking plus pair-specific additional spacing to remove collisions. Reported gaps are sampled estimates, not native small-size certification.
- Transfer of unique generated outlines checked against original local extraction: SHA-256 of ordered JSON glyph-id/path dictionaries: 800 `8e372570c6c55c668072649a91c52ff65a3239b5092feae6162d7fd9613578ab`; 900 `8606f0df7cea262358586b37400b4f27a5bb6c6243e5be696d9d14f593b5d61b`. Glyph dictionary is not part of the repository; only the outlined competition wordmarks are committed.
- All rows centered horizontally, painted block center Y=1244, visible gap 36, main max width 895.90. Cap heights exclude accent overshoot. For each row, use the actual glyph transforms and outlines in the master to reproduce the placement.

| ID / row | Weight | Cap height | Tracking (font units) | Extra pair spacing | Min sampled glyph gap | Painted bounds |
|---|---:|---:|---:|---|---:|---|
| int-1 SOVEREIGN | 900 | 92.55 | 44 | R–E +7 | 2.64 | 64.05,1135.35–959.95,1233.45 |
| int-1 CUP | 800 | 80.00 | 44 | none | 10.81 | 379.83,1269.45–644.17,1352.65 |
| int-2 FEDERATION | 900 | 88.32 | -4 | R–A +125 | 2.52 | 64.05,1137.84–959.95,1230.96 |
| int-2 CUP | 800 | 80.00 | 44 | none | 10.81 | 379.83,1266.96–644.17,1350.16 |
| IT-1 LEGA | 800 | 80.00 | 44 | none | 13.12 | 343.04,1128.08–680.96,1212.20 |
| IT-1 FEDERALE | 900 | 108.01 | 16 | R–A +105; A–L +14 | 3.09 | 64.05,1248.20–959.95,1359.92 |
| IT-2 LEGA DELLE | 800 | 80.00 | 44 | none | 13.12 | 124.03,1096.55–899.97,1180.67 |
| IT-2 CITTÀ | 900 | 126.00 | 44 | none | 13.14 | 203.93,1216.67–820.07,1391.45 |

SOVEREIGN and FEDERATION use the permitted 88-unit long-name cap floor; FEDERATION is close to the floor and has tight but noncolliding lettering. Owner visual acceptance remains pending. No new symbol deviations approved or hidden.

## Reproduction
With the original font locally available, load it using TTFont, assert its SHA-256 and wght range, instantiate each weight with `instantiateVariableFont(TTFont(font), {"wght": weight}, inplace=False)`. Shape the exact strings using HarfBuzz with scale equal to unitsPerEm. Apply tracking and the indicated extra spacing at the named adjacent pair. For each glyph ID use `getGlyphName(gid)`, draw into DecomposingRecordingPen, replay into SVGPathPen with six-decimal number formatting, and compare the resulting d attribute to each corresponding master path. Use the actual path translate and row transform attributes in the master for placement. The source group is not regenerated: take the exact Symbol group of the former checked-in master. Derive the four variants using the canonical generator.

## Exact master SHA-256
- int-1: `457fa6c28e8e054b1e66324ef9ab11c3fe484b8faab65045dff8c90ee32c7112`
- int-2: `9c88ffa1a597200c5240e255b140209e7ec2b5829d9e505b05327324449b7a31`
- IT-1: `bfbc7e63d6243f633f44ec905d6147c41afdcbc249f99e19df72a3e9879dbc01`
- IT-2: `e4e6706513219390e4315b99982b1d9e5963bd44e49c982c07314dfc59892329`

Native desktop render, comparative optical mass, release CI and visual acceptance are separate gates; no claim of completion for those steps.
