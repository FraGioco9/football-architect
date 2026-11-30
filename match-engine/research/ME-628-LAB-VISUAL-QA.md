# ME-02 — Visual QA of the unified LAB engine (#628)

Status: **Draft/HOLD — owner visual review pending**. Baseline: main `303a917b1783ea473ce0b208e949ae2ad84caa52`, squash merge of #820. The 659 core automated tests (657 PASS, 0 FAIL, 2 skipped), routing, Chrome and FULL evidence passed on the identical pre-merge tree. This is not visual acceptance.

## Local setup (Windows PowerShell, Node.js 22)

From repository root, with a clean working tree and any previous local preview stopped:

```powershell
git fetch origin
git switch --track origin/qa/628-me-02-visual-labs
npm --prefix match-engine ci
node tools/dev-app-preview.mjs
```

If the branch already exists locally, use `git switch qa/628-me-02-visual-labs` and `git pull --ff-only` instead of the first switch. Open http://app.localhost:2000/dev/match-engine in desktop Chrome. The frontend-only preview needs no Worker or D1 for the LAB. Do not use the shared remote DEV launcher for this review; stop the preview with Ctrl+C. If another preview owns port 2000, stop that known process first.

## Review protocol

- Review one scenario (or a related group) at a time, in menu order; start with Carry · Control, Moderate, Sprint at the default Attributes 50/99, no attribute tuning. Use the default speed, Play, Reset, then slow playback/Step to inspect a defect.
- Initial sample: HOME and AWAY, variations 01, 02 and 03 (six sessions per menu entry). These are a practical starting sample, not a claim that all 30 variants are visually reviewed; expand when a defect or uncertainty appears. If a control is unavailable, record it rather than inventing a result.
- Record scenario label, HOME/AWAY, displayed variation (01–30), playback speed, attribute value if shown, time/tick if available, expected vs observed behavior and video/screenshot if useful. Report PASS, FAIL or BLOCKED; an unchecked box means not accepted. Never mark PASS based on automated tests alone.
- Group related confirmed defects; fix only the shared current engine. Exercise-specific changes may configure initial geometry, participants, permitted fundamentals or exercise constraints, not introduce another implementation. Do not tune attributes, change rules, relax accepted thresholds or change remote state.
- Recheck reported defects on the corrected HEAD and related scenarios for regression. Run grouped exact-head CI after the visual batch is stable; no repeated manual workflow dispatch. Separate owner authorization for merge, deploy or remote database changes.

## Owner visual checklist (0/38 accepted)

### Carry phases (3)

Natural acceleration, appropriate ball distance and touch cadence for the selected pace; no unwanted stop, drift or repeated touch.

- [ ] Carry · Control
- [ ] Carry · Moderate
- [ ] Carry · Sprint

### Passing (7)

Natural launch, speed and flight, correct receiving surface, readable first touch and subsequent ball movement.

- [ ] Pass · Ground
- [ ] Cross · Lofted
- [ ] Pass · Lofted short
- [ ] Pass · Lofted long
- [ ] Pass · Switch of play
- [ ] Control · Chest
- [ ] Control · Aerial foot

### Shooting (14)

Recognizable profile, physical strike, sensible trajectory and timing; first-time strikes must not require an extra settling touch.

- [ ] Shot · Power
- [ ] Shot · Low
- [ ] Shot · Placed
- [ ] Shot · Chip
- [ ] Shot · Curled
- [ ] Shot · Tap-in
- [ ] First-time · Power
- [ ] First-time · Low
- [ ] First-time · Placed
- [ ] First-time · Chip
- [ ] First-time · Curled
- [ ] First-time · Tap-in
- [ ] Header · Aerial
- [ ] Shot · Volley

### Goalkeeping (3)

Plausible approach, positioning, reaction, save/claim or punch, and natural continuation.

- [ ] 1v1 · goalkeeper
- [ ] Goalkeeper · High cross
- [ ] Goalkeeper · High interception

### Dribbling & defending (7)

Recognizable legal movement/contact, natural challenge outcome and recovery; no automatic success requirement.

- [ ] 1v1 · autonomous duel
- [ ] Standing tackle
- [ ] Sliding tackle
- [ ] Shoulder challenge
- [ ] Aerial duel · 1v1
- [ ] Interception
- [ ] Block

### Collective situations (4)

Natural support, pressure, transitions, team decisions and continued play; no scripted result.

- [ ] 1v1 + goalkeeper · autonomous play
- [ ] 2v1 · autonomous play
- [ ] 2v2 · autonomous play
- [ ] 3v3 · autonomous play

## Review log

No manual visual results recorded yet. Add concise evidence to this log or the PR conversation and update the checklist after each verified intervention.

| Scenario | HEAD | Side / variation | Observed / expected | Result |
| --- | --- | --- | --- | --- |
| — | — | — | Not yet reviewed | Pending |

## Final gate

- [ ] All 38 menu entries accepted by owner.
- [ ] Reported defects fixed and relevant regression rechecks accepted.
- [ ] Grouped exact-head CI green.
- [ ] Separate owner merge authorization.

#628 stays open. No new engine path, runtime change, attribute calibration, deployment or database operation is part of this initial checklist commit.
