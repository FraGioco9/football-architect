# Domain email — Preview implementation / HOLD (#1017 BR-07B-R1)

This supersedes Gmail recreation as the chosen direction, not the historical record or the current hosted configuration. No binding, activation variables, DNS, billing, secrets, or real delivery are provisioned by this change.

## Contract
- Preview: explicit `cloudflare-preview` delivery mode, `preview` account mode, Cloudflare trusted source, exact origin `https://app.preview.footballconductor.com`, exact sender `notifications@footballconductor.com`, native `EMAIL` binding and 1–10 distinct exact lowercase recipients. Reject malformed or duplicate lists and nonmembers before sending. Errors are sanitized; no retries or fallback. Existing account origin/pool, throttling, token cleanup and verification/recovery protections remain the authority.
- Production: existing `cloudflare` opt-in and adapter unchanged. Preview mode never grants Production access. Local inbox behavior unchanged. Explicit `gmail-preview` remains as rollback compatibility only.
- Future Preview package must bind EMAIL with provider-side allowed sender and recipient restrictions matching the application allowlist, subject to provider verification and exact package review. Do not configure `remote=true` or activate a binding in local/disposable CI. No package or Wrangler config changes here.
- Native binding uses the existing narrow interface (no dependency upgrade); generated binding types and real provider compatibility must be verified with the approved activation package.
- Support forwarding is separate infrastructure (#804), no mailbox/send-as claim.

## Activation / rollback gates (not authorized)
Confirm account plan and domain onboarding, authentication DNS and verified destinations, explicit owner approval of recipients and exact Worker version, then prepare a separately reviewed configuration and rollback receipt. No new Gmail account, no secrets in logs. Prefer disable delivery on unexpected failure; never silently fall back to Gmail, revoke old OAuth credentials or retire the adapter without proof and approval. A provider acceptance is not evidence of inbox receipt. Controlled live verification/reset smoke and any required shared DEV DB writes require separate authorization. Production remains separate.

References: [Workers API](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/), [binding restrictions](https://developers.cloudflare.com/email-service/configuration/send-bindings/), [pricing](https://developers.cloudflare.com/email-service/platform/pricing/).
