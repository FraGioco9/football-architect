# #858 — Public profile links and permanent username retirement

A verified account's former username is permanently unavailable to everyone, including its original holder. Case-only edits preserve the same identity. Deleting a verified account retires its last username; deleting a never-verified pending registration does not (delivery-failure retry preserved). Disabled/unverified accounts have no public profile.

Migration 0048 adds retired_usernames, a normalized ASCII NOCASE key only, with database guards on account insert/update and atomic retirement on rename/delete. Registration and profile writes check reservations within the mutation, retaining existing conflict responses and concurrent uniqueness. Failed writes roll back retirement. No aliases, redirects, owner IDs or additional private data are exposed. Former names from before the migration cannot be reconstructed from current account rows; no speculative backfill.

Public lookup returns only the current username of active verified accounts; unknown, retired and disabled names share the same 404. Contract and roster projections join current account username; Account renders the returned current username. History restoration revalidates the public profile and relevant link pages. Case-insensitive URLs normalize display casing only.

Full Profile, roles, navigation, rebrand and gameplay remain deferred/out of scope. Migration is repository-only until separately authorized; no remote DB, deploy or merge.
