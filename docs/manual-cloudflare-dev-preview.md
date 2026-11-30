# Canonical Football Conductor Preview — Cloudflare only

**Currently published Preview URL (before split-host release):** https://preview.footballconductor.com

**Approved split-host target:** https://preview.footballconductor.com (public site and Guide); https://app.preview.footballconductor.com (application and API).

**Sole manual release workflow:** [Manual Cloudflare DEV Preview](https://github.com/FraGioco9/football-conductor/actions/workflows/manual-cloudflare-dev-preview.yml). The former Manual Vercel Preview workflow has been retired; historical Vercel Preview URLs are not official application entry points.

## Immutable nonproduction boundary

The only Worker deployment target is `preview`, within Cloudflare account `e20c88bb42826f59efea469af0f82f96`, using existing D1 `football-architect-dev` (`6a6c7803-56d3-4e7f-bd01-752d06a32341`, pool `dev-preview`). Preserve existing login sessions, Player accounts, Admin permissions, world data, numeric-ID players, and Preview email settings. No Production, D1 migrations/imports/resets or credential changes are part of a release.

## Uncommitted player Preview retention

Player previews expire after one hour and cannot then be committed. New authenticated preview generation prunes a bounded set of expired, uncommitted drafts. The canonical hosted Preview Worker package also declares an hourly Cloudflare Cron Trigger (`15 * * * *`, UTC) to physically remove expired uncommitted previews when no one uses the generator. Confirmed batches remain FK parents for permanent players.

The cron requires a separately authorized manual Preview deployment; adding this source does not change the currently deployed Worker, its D1, or Production. Publishing this package will configure Preview triggers, so review the current schedule inventory, rollback path and Cron Events after deployment.

## Owner-only release

1. Ensure the **latest** push-triggered Site checks and Browser QA are `success` on the **exact** `main` SHA.
2. The owner runs `Manual Cloudflare DEV Preview` manually from `main`, with `expected_sha` equal to that exact SHA. The GitHub Actions secret `CLOUDFLARE_PREVIEW_API_TOKEN` must exist.
3. A secret-free job stages immutable frontend/Worker code and verifies source SHA, the public asset allowlist, target account, exact Worker name and existing D1 binding. The publishing job checks the downloaded file hashes independently, then deploys with pinned Wrangler and `--keep-vars`.
4. Read-only smoke checks must pass at the canonical domain: `/api/environment`, `/api/world`, `/api/players/page/1`, `/account/login`, `/players`, plus unauthenticated `/api/player/session` and `/api/player/permissions` (HTTP 401, not 302, 404 or 503).
5. Verify Football Conductor login using an actual account, then world, calendar, competitions, clubs, players and permissions in the browser. Anonymous smoke checks do not prove authenticated login works.

Shared DEV uses the same backend and D1 only when explicitly selected:

```powershell
node tools/dev.mjs --shared https://app.preview.footballconductor.com
```

The legacy Vercel Preview alias and redundant Worker `football-architect-preview` must be retired only **after** canonical smoke and authenticated QA succeed. Keep the historical Vercel project and any Production-related configuration unaffected.

## Repository rename compatibility (issue #864)

The manual publication and Debug manifest workflows accept only the two exact repository names `FraGioco9/football-architect` and `FraGioco9/football-conductor`, both tied to the immutable GitHub repository ID `1405554413`. Existing event, owner, main ref, exact-SHA and Preview target checks remain in force. This prepares a future separately authorized rename; it does not change the canonical Preview origin, Worker, D1, secrets, or deployment authorization. GitHub redirects and external integration permissions still require post-rename verification. Do not reuse the old repository name for a different repository.

## Approved custom-domain readiness (issue #864)

The owner approved `footballconductor.com` (future public site), `app.footballconductor.com` (future Production app) and `preview.footballconductor.com` (DEV Preview). No domain is activated by merging this code. The currently published Preview URL remains https://preview.football-architect.workers.dev until separately approved cutover.

The manual workflow now requires the exact `preview_origin` choice (legacy default), validated at packaging and independently before deployment. Both choices target the same existing Worker `preview`, D1 UUID, asset binding and single hourly cron. Do not select the custom origin before the custom-domain/TLS routing, rollback plan and release authorization are confirmed. No new Worker, production D1, or automatic DNS mutation is included. The local shared bridge accepts either explicit origin, subject to its existing environment handshake; default local development is unchanged.

At cutover, the Worker accepts exactly one configured `PLAYER_ORIGIN`; no cross-host session sharing, credential forwarding or mutation redirects. The legacy host fails closed once the configured origin switches. A separately reviewed legacy public-link redirect policy may be added later; outstanding account tokens/links and sessions require planned handling and reauthentication. Preserve provider credentials and verify real delivery only with separate approval. Roll back the exact Worker version and legacy origin if smoke or security checks fail; do not restore or mutate D1 as part of hostname rollback. Production remains a separate release and environment.

## Split-host Preview cutover (#864)

The new release defaults to the exact app origin. Attach app.preview.footballconductor.com to the existing Worker before separately authorized publication; retain the existing public custom domain. The public host serves the landing, Guide and guarded static assets only; API access is rejected. GET/HEAD legacy app paths redirect to the fixed app host without carrying any query, including recovery/verification tokens; request new account links and sign in again. App root redirects to Dashboard and Guide to the public site. Host-only session and exact Origin/CSRF checks remain unchanged. Production hostnames are not allowed. The old workers.dev choice is retained for controlled compatibility, not normal operation; retire it separately after hosted QA. Roll back to the recorded pre-split version and origin if needed. No new D1, cron, Worker, DNS changes or automatic deploy in this PR.
