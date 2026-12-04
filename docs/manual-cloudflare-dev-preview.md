# Canonical Football Conductor Preview — Cloudflare only

**Published public Preview URL:** https://preview.footballconductor.com

**Published split-host architecture:** https://preview.footballconductor.com (public site and Guide); https://app.preview.footballconductor.com (application and API).

**Sole manual release workflow:** [Manual Cloudflare DEV Preview](https://github.com/FraGioco9/football-conductor/actions/workflows/manual-cloudflare-dev-preview.yml). The former Manual Vercel Preview workflow has been retired; historical Vercel Preview URLs are not official application entry points.

## Immutable nonproduction boundary

The only Worker deployment target is `preview`, within Cloudflare account `e20c88bb42826f59efea469af0f82f96`, using the approved replacement D1 `football-conductor-dev` (`49fd05a0-47c1-4861-a9ca-1852e2ab11a7`, pool `dev-preview`). Preserve existing login sessions, Player accounts, Admin permissions, world data, numeric-ID players, and Preview email settings. No Production, D1 migrations/imports/resets or credential changes are part of a release.

## Uncommitted player Preview retention

Player previews expire after one hour and cannot then be committed. New authenticated preview generation prunes a bounded set of expired, uncommitted drafts. The canonical hosted Preview Worker package also declares an hourly Cloudflare Cron Trigger (`15 * * * *`, UTC) to physically remove expired uncommitted previews when no one uses the generator. Confirmed batches remain FK parents for permanent players.

The cron requires a separately authorized manual Preview deployment; adding this source does not change the currently deployed Worker, its D1, or Production. Publishing this package will configure Preview triggers, so review the current schedule inventory, rollback path and Cron Events after deployment.

## Owner-only release

1. Ensure the **latest** push-triggered Site checks and Browser QA are `success` on the **exact** `main` SHA.
2. The owner runs `Manual Cloudflare DEV Preview` manually from `main`, with `expected_sha` equal to that exact SHA. The GitHub Actions secret `CLOUDFLARE_PREVIEW_API_TOKEN` must exist.
3. A secret-free job stages immutable frontend/Worker code and verifies source SHA, the public asset allowlist, target account, exact Worker name and existing D1 binding. The publishing job checks the downloaded file hashes independently, then deploys with pinned Wrangler and `--keep-vars`.
4. Read-only smoke checks must pass at the canonical domain: `/api/dev/environment`, `/api/world`, `/api/players/page/1`, `/account/login`, `/players`, plus unauthenticated `/api/player/session` and `/api/player/permissions` (HTTP 401, not 302, 404 or 503).
5. Verify Football Conductor login using an actual account, then world, calendar, competitions, clubs, players and permissions in the browser. Anonymous smoke checks do not prove authenticated login works.

Shared DEV uses the same backend and D1 only when explicitly selected:

```powershell
node tools/dev.mjs --shared https://app.preview.footballconductor.com
```

The redundant Worker `football-architect-preview` was removed after canonical smoke checks; the former workers.dev endpoints are disabled. Keep historical Vercel references and any Production-related configuration unaffected.

## Canonical repository identity (issue #864)

The manual publication and Debug manifest workflows require the canonical repository `FraGioco9/football-conductor` and immutable GitHub repository ID `1405554413`. Existing event, owner, main ref, exact-SHA and Preview target checks remain in force. The former repository alias is rejected after the completed rename. This does not change the canonical Preview origin, Worker, D1, secrets, or deployment authorization.

## Current split-host Preview and legacy retirement (#864)

The published public site and Guide are at https://preview.footballconductor.com. The application, API and host-only account sessions are at https://app.preview.footballconductor.com. Production hostnames remain out of scope. The existing Worker, asset binding and single hourly cron are retained. The separately authorized DEV D1 cutover is recorded as completed in #864; see the historical cutover procedure below.

The manual workflow has only one dispatch input (`expected_sha`); the application origin `https://app.preview.footballconductor.com` is fixed in both jobs and cannot be selected or overridden through dispatch inputs, with independent package verification requiring workers_dev=false and preview_urls=false. Shared DEV's optional hosted API bridge accepts only the same app origin. Legacy workers.dev endpoints are no longer supported and both platform endpoint flags are disabled. The account-level suffix is now `football-conductor.workers.dev`; neither platform endpoint is enabled. Preserve historical evidence and persistent client/data identifiers across the separately authorized D1 cutover.

The public host rejects API requests; safe GET/HEAD app-path redirects use the fixed app origin without carrying query tokens. App root redirects to Dashboard and Guide to the public site. Host-only cookie, exact Origin and CSRF checks are unchanged. Existing split-host deployment is the rollback baseline; do not restore D1 as part of hostname rollback. Production remains separate.

## Replacement D1 cutover (#864) — historical procedure

**Current recorded state (1 Dec 2026):** #864 is closed and records the completed switch to `football-conductor-dev`, with owner QA. The source binding above is the current approved DEV configuration. This document does not independently certify live provider state; any further resource retirement belongs to #804 and requires separate approval. Do not repeat this copy or restore the original database as a routine release step.

**Historical pre-cutover HOLD (superseded):** The source configuration in this candidate targets the replacement UUID. The original D1 `football-architect-dev` (`6a6c7803-56d3-4e7f-bd01-752d06a32341`) remains active until the owner approves and certifies the cutover. The replacement is initially empty, EU jurisdiction and replication disabled. Do not start shared remote DEV from the candidate branch, merge it or publish it until the data copy is certified. Isolated `--local` tests are safe. No workflow copies or migrates data.

1. Separately authorize the maintenance window, stop all local shared DEV processes and all remote writers (including authenticated app traffic, operator actions and retention cron). Confirm no in-flight writes and inventory the original schema, migration ledger and critical data. Record the current Worker deployment and cron for rollback.
2. Export the entire original database with the supported D1-compatible dump and keep it privately; import into the empty replacement. Never commit or share the SQL dump, credentials or account records. Preserve the migration ledger and schema; do not run migrations blindly on the copy. Confirm all tables, indexes, triggers, row counts, deterministic row-content digests, foreign-key checks and world/financial/account invariants agree before switching. If any verification fails, keep the old binding and stop.
3. Obtain separate merge and deployment authorization; publish only from certified exact main using the existing owner-only workflow. Check token permissions for the new UUID without weakening the release guard. Verify live binding, canonical hosts, disabled endpoint flags, expected world/player reads, authentication and controlled write continuity. Resume writers only after successful validation.
4. Keep the original database untouched for rollback. Once writes occur on the replacement, reverting to the old binding requires reconciliation of those writes; never silently roll back to stale data. Deletion of the original requires separate owner approval after acceptance. Production is out of scope.
