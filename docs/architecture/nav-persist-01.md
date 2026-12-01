# NAV-PERSIST-01 — shared shell lifecycle (#897)

Status: first isolated primitives only; no runtime installation or publication.

Baseline: main 609531f44310943c62768ea66876624292418e98. Generated pages contain a complete shell. The existing
role-navigation clock handoff explicitly anticipates cross-document transitions.
Changing the image cache or masking the logo cannot guarantee DOM persistence.

## Initial lifecycle inventory

| Owner | Observed coupling | Required before soft navigation |
| --- | --- | --- |
| app.js | Captures Dashboard, Calendar, Settings, Divisions and History elements once; owns shared clock and route selection | Split persistent shell paint from page-local mount, update selection on committed route without recreating controls |
| landing.js | Captures main for skip link, language controls and translation arrays | Retarget skip link and page-local translation bindings; preserve language state |
| theme.js | Mounts page controls on readiness; storage listener is shared | Rebind only page controls, preserve theme and brand nodes |
| app-search.js | Retains dialog and page-dependent search entries | Keep dialog, refresh only route-dependent entries, close appropriately before navigation |
| dashboard-overview.mjs | World subscription, global events, language observer, request controller | Explicit mount/dispose and abort stale data |
| transfers-page.mjs | Popstate, language observer, request controller | Explicit mount/dispose, page-local URL/history contract |
| Clubs/Competition/Players/Matches/Calendar/History | Distinct scripts and inline first-paint bootstraps | Audit each family and certify adapters individually |
| Account/Admin/DEV/private or external routes | Security, session and origin boundaries | Native navigation until explicit security compatibility is proven |

## Delivery sequence

1. Isolated transaction coordinator and page resource lifetime. The proposed
   initial allowlist is Dashboard and Transfers only, contingent on both
   explicit adapters being registered. Neither adapter is installed by this
   commit, so all actual routes still use their existing native navigation.
   The new module is not in the public artifact allowlist.
2. Refactor page controllers to explicit mount/dispose, preserve canonical
   initial document behavior. Coordinate #894 (Transfers, app.js, publication
   guard) and #896 (landing, theme and namespaces). Do not transplant scripts
   from fetched HTML, execute arbitrary inline scripts or use an iframe.
3. Build a detached, validated page payload; require same origin, expected
   canonical route, successful response and compatible shell version.
   Keep the same header/sidebar, brand/crest images and search nodes.
   Dispose the outgoing page, swap only content and commit URL/title/active
   route/focus/scroll in one synchronous handoff. No asynchronous commit.
   On abort, supersession, error or incompatible payload, preserve native
   navigation semantics and prevent stale commits/fallbacks.
4. Implement a bounded pilot and test DOM identity, logo visibility, route
   history, rapid clicks, refresh, locale/theme, drawer and security. Expand
   family by family after real browser proof, not by guessing script lifecycle.

Do not claim the visible flash is resolved until this browser integration is
implemented and tested. Full checkout currently blocked by GitHub DNS. No
generated markup, permissions, data, gameplay, deploy or merge in this block.

## Dashboard controller checkpoint

Dashboard now has an explicit, idempotent mountDashboard(root) returning a
page-only disposer, while ordinary document startup remains unchanged. It
unsubscribes from the canonical World state, disconnects language observation,
removes retry/global/page-show listeners, aborts current match reads and clears
the timeout; late callbacks and responses cannot update the departed page.
No router is mounted yet. Transfers and shared shell adapters remain pending;
coordinate with active #894/#896 before modifying their overlapping paths.

## Transfers controller checkpoint

Transfers exposes mountTransfers(root) with a root-scoped, idempotent lifetime.
Disposal aborts requests, invalidates request tickets, removes local/popstate
listeners and disconnects the language observer. A cross-route popstate must
never let the departed Transfers controller rewrite the incoming URL/title.
Currency parsing, query serialization, discovery endpoint and valuation
formatting are unchanged. #894 modifies these currency-specific lines; its
integration must preserve both sets of changes. No change to #894 branch.
The ordinary document still auto-mounts; shared shell integration is pending.

## First browser pilot

Dashboard and Transfers request the shared navigation installer after their
normal initial mount. The installer waits for document load and registers only
the two explicitly supported page controllers. It validates same-origin GET
HTML, exact canonical URL, matching inline shell bootstrap markers and expected
page section structure; never executes response scripts. It loads the target
page stylesheet before committing, retains the shared hidden Settings/Calendar
nodes and the main, top bar, sidebar, logo and Search/Account DOM. It aborts
stale preparation, disposes old page resources, commits URL and active route,
mounts the incoming controller, and handles Back/Forward, scroll and fragments.
A mismatched language, unsupported route, failed response or incompatible shell
falls back to ordinary document navigation. Explicit refresh and account/admin
routes remain native. Only the new module is added to the existing public
artifact allowlist; no generated HTML edited. Browser identity/history and
request-count regression is authored in the existing shared-shell suite for
both mobile and desktop cases. Native/browser execution pending.

The fetched document is parsed into inert template content rather than an
independent document that might load its detached shell images. Active local
Debug is explicitly excluded from the pilot to preserve its protected
page-specific bootstraps; local role preview is independent and can exercise
the persistent club/crest DOM when available. No change to fixture authority.

## Clubs directory increment

The existing two-route pilot passed the actual WebKit shared-shell browser suite
on head 612b606a8886614d1e04e40a9a758db7fd0ba8df (job 142320747325, mobile
and desktop with local club context, identical DOM and history; no duplicate
World/permissions reads). Browser aggregate and FE-02 were also successful.
The specific shared-shell check was not run by the Chromium core lane, so it
is explicitly registered there now. This does not claim a new-head PASS.

Clubs directory joins the explicit public allowlist. Its controller owns its
identity read, observers, menu document listeners and route-local event
listeners, with cancellation and active route guards. The fetched inline
placeholder marker is removed (not executed); the controller performs the
same localization before reading the existing canonical identity projection.
Dependencies are loaded on demand, while native cold loading stays unchanged.
Browser regression covers link activation, filters, Back and DOM identity.
Competition directory, detail and Players remain native until separately
adapted. Recheck #894/#896 overlap when integrating. No generated HTML edits.

## Competitions directory increment

The public directory now uses the same router. Its existing international
cup and reward formatters are document-scoped, dynamically query the current
nodes and are reused rather than rerunning the whole page. The international
cup formatter is registered once; the rewards formatter is exported for the
explicit directory mount, without changing calculation or display semantics.
The canonical 16 compact division logos contain SVG-only declarative shadow
roots. Detached HTML parsing does not activate them: validate the exact
generated host and restricted SVG/style grammar, then attach those roots to
the imported detached cards. The general active-content rejection stays in
place. The existing browser test covers logo roots, reward/cup labels,
history and persistent shared nodes. Competition details remain native.
Coordinate the formatter export with #894's currency rename. No generated
HTML edits, no economic or sporting changes. New head browser QA pending.

## Players directory increment

The existing directory controller is now root-scoped and explicitly disposable.
Disposal aborts batched reads, invalidates late callbacks, releases global
listeners and observers, closes the filter popover and its timer/animations,
clears page-specific view/group metadata, and releases generated paging nodes.
Active-route guards fence cross-route popstate and asynchronous crest hydration.
The shared mobile table helper notices detached scrollers; nationality tooltip
is hidden on departure. Neither helper reinitializes per page. The fetched
Players first-paint script is removed, never executed; normal synchronous
controller initialization restores the canonical URL view, group, filters,
headers and loading rows before the browser can paint the commit. No data or
currency contract changes. Native cold load and detail navigation retained.
Existing unit and dual-engine browser regressions extended; native evidence
still pending. Coordinate #894 on currency-specific source and #896 namespace.

## Matches, History and Settings increment

Matches and World History now expose disposable, root-scoped controllers;
their request lifetime, shared combobox document listeners, page observers,
source invalidations and cross-route history are guarded by active route and
abort signal. Matches waits on the existing shared World state with the page
signal. History retains only canonical archive and identity reads. Settings
reuses the hidden, already-bound language/theme section in the persistent
document; no new preference listeners or shell restart. All three are added
to the explicit router and dual-engine shared-shell regression. Detail routes
remain native. Calendar is audited but not enabled in this increment: its
full calendar section is different from the hidden stub, requires an explicit
URL/first-paint bootstrap and owns document-body dialog/tooltip, global
calendar handles, listeners and a World subscription. Adapt these lifetimes
before replacing that section. No sporting or economic rules changed.

## Calendar increment

The full Calendar now joins the nine public page families. Its two classic
controllers expose idempotent mount/dispose; global listeners and observers
are released, shared World subscription is unsubscribed, body dialog and
tooltip are removed, delayed close is cancelled and page-scoped globals and
metadata are cleared. The hidden stub is no longer retained; Settings remains
the only retained shared section. The router removes only three canonical
calendar first-paint markers from the inert section and initializes the
public URL view/week/season state explicitly, without DEV reads or executing
downloaded scripts. The existing model, season picker, clock and 56-day
projection remain authoritative. Cold HTML/DEV startup still uses the
existing generated bootstrap. Calendar is selected through the existing
top-bar link, not an invented sidebar item. Authored eligibility, entry-state,
and dual-engine overlay/history/identity regression. No generated HTML edits
or sporting state changes; actual native/browser acceptance pending.

## Nine-route CI remediation

Exact head e15c5a8 Chromium core shared-shell evidence passed in both viewport
cases, and FE-02 responsive passed in both engines. WebKit failed the DOM
identity assertion on Calendar -> Dashboard after the day dialog closed.
Its original log does not identify whether the click bypassed interception or
the router fell back during preparation/commit. Retain the real identity
assertion and native safety fallback. Harden delayed Calendar close focus
against a newly opened drawer/departed controller; perform pushState before
page disposal; add bounded phase/path-only fallback logging and capture
top-level document requests in browser failure evidence. These are targeted
hardening and diagnostic changes, not a proven WebKit root-cause fix.
Site full contracts reported two failures: Calendar helper extraction's
listener boundary changed with the AbortSignal, and Players source assertion
must include its new active-route guard. Fix both without loosening the
behavioral assertions. Do not attach Match Detail candidate f062607 until
nine-route certification is obtained. No generated HTML or API changes.

## Nine-route follow-up on aligned head

The exact 5e9cc12 Chromium core and responsive jobs passed. WebKit emitted
`commit:mount TypeError` on ENTRY into Calendar; the subsequent Dashboard
assertion exposed the intervening native fallback. The prior close-focus
hypothesis therefore does not identify this mount error. Scope Calendar
control lookup to its newly mounted section, avoid moving an already aligned
season picker, guard missing public World data, and advertise Calendar-ready
only after the UI has initialized. Add separate core/UI mount phase and
allowlisted source file/line-only failure evidence. Record the route only
after the complete same-document commit; the browser assertions check both
no fallback and no document requests after each supported activation.

Account matrix failed on both engines because its legacy first-paint test
required one new World GET per directory change. Keep the held directory
read, verify the clock/Account/brand/shell node identity during the hold and
after hydration, and explicitly require exactly one World GET on cold
Dashboard and zero additional World GETs on either directory navigation.
Native reload coverage is retained in the shared-shell suite. These changes
are narrowly scoped; WebKit underlying error location still needs exact-head
browser confirmation. No changes to protected route authority or APIs.

## Calendar clock dependency-order regression

Actual exact-head b3c0c4e WebKit failure identifies world-clock-adapter.js:23
from Calendar core renderClock. The shared app initializes the clock adapter
before its Calendar model exists; the old factory permanently captured that
missing dependency. Resolve the read-only projection model on demand instead,
with an explicit unavailable error when not loaded. Do not reload the clock
adapter, reset World state, duplicate listeners or weaken the browser identity
assertions. Regression loads the real clock first, then the real model, and
checks projections, existing World identity, subscriber continuity and
fail-closed lifecycle validation. Browser certification remains required.

## Match detail lifecycle candidate

Prepare the existing Match Detail controller for explicit mount/dispose without
enabling its dynamic routes yet. Mount captures the canonical route identity and
accepts only the caller's explicit initial JSON script; the existing authoritative
match/context validation still applies. All five independent read sites share
the page AbortSignal. Guard asynchronous continuations, language callbacks,
portrait hydration and tooltip creation by the captured route and signal. On
dispose disconnect observers, remove document/window/pane listeners and the
body tooltip, clear page data. Ordinary cold startup passes its existing
server-embedded initial script. No change to public API or sporting semantics.
Before routing numeric IDs, audit same-origin fetched server-injected initial
payload/identity, dynamic-path resolution, static shell/stylesheet compatibility,
and browser tests for Match A → Match B, leave/Back and delayed reads.
This candidate intentionally does not advance the tested PR ref while its
nine-route exact-head CI remains queued.

## Match Detail candidate reconciliation and integration audit

The candidate is rebased onto the exact nine-route head b3c0c4e, with the
controller and test bytes unchanged. The generated `matches/_shared/index.html`
contains the expected four main sections, including the `[data-match-detail]`
root, and no inline scripts inside main. Its canonical route is `/matches/<id>`
with the existing safe-integer numeric identity constraint; `_shared`, trailing
slash, arbitrary IDs and the API itself must not be accepted by the pilot.
The static rewrite and server-embedded JSON variants must both be handled,
validating the exact requested match identity and preserving native fallback.
The crest dependency is not just CSS: the generated head initializes
`window.faClubCrests` from the published canonical catalogue and the existing
`club-crests.js` closes over that catalogue at initialization. A warm entry
must reuse an already compatible renderer or initialize it from a validated
canonical catalogue without executing fetched scripts or duplicating its
body-wide observer. Do not silently drop team crests or overwrite an existing
shared catalogue. Test cold detail, directory-to-detail, detail-to-detail,
back/forward, no duplicate crest observers and delayed reads in both engines.
This reconciliation is an unattached candidate; no dynamic routing or PR ref
change until nine-route exact-head certification.

## Match Detail dynamic routing candidate

Register one explicit numeric Match Detail family, not a wildcard; safe integer
canonical IDs only. Distinct matches use the same transaction with distinct URL
identity. Reuse the canonical public identity module for crest membership, reject
an incompatible existing catalogue, and initialize the passive crest renderer
once. Fetched initial JSON is optional, detached, non-executable and checked for
exact match identity before handoff; the controller retains full authority and
context validation. Cold entry requests the same installer after its original
mount. Existing shared shell regression adds a synthetic missing-match link
case (42 -> 43 -> Back -> directory); no claim of real published-match or browser
certification. Explicit modified clicks, unsupported and protected families
remain native. This candidate stays unattached while nine-route CI runs.

## Integrated Match Detail after nine-route browser certification

The prior exact head ea6ceba passed the Chromium, WebKit and responsive
browser lanes and Admin World; Site theme DEV fixtures failed selecting round 8
(the route remained on round 1). The actual failure is not yet isolated or
fixed; no test expectation or timeout was changed. Reconcile current main,
including Inbox and Admin pages, then attach the prepared Match Detail family
and its strict regression. The expanded family requires new exact-head CI.

## Player Detail subview lifetime preparation

Stats, Matches and contract History now expose idempotent disposal. Global
listeners, timers and tooltip portals are owned by their controller, and late
responses cannot render or restart reads after disposal. The parent still uses
native navigation; its exact-path mount, public request cancellation and the
parser-time tab scroll bootstrap must be reconciled before enabling Player
Detail in the persistent router. Existing sporting and Admin behavior unchanged.

## Player Detail parent lifetime preparation

The public detail controller now has an idempotent explicit mount with a
captured exact pathname, one public fetch AbortSignal, stale import/response
fences, and disposal of language observer, media/global listeners, portrait
callbacks and contract tooltip. It disposes all three subview controllers.
Protected preview still uses ordinary initial mount and live session/draft
checks; the exposed public mount cannot enable preview. Dynamic routing stays
native until the parser-time tabs bootstrap has a compatible lifetime and
first-paint restore path, and Matches row click/keyboard activation is adapted.
No generated HTML, API or sporting changes in this candidate.

The parent lifetime regression mounts the exact controller with a held public
read, verifies repeated mount identity and rejection of the preview root,
changes the pathname, invokes the obsolete observer/history callback, disposes,
mounts a second player and releases responses in reverse order. No old title,
URL, view metadata or request may leak into the destination.

## Player tab bootstrap lifetime

Extract the same parser-time function into a public, self-contained module;
the generator embeds its exact function source for public and protected cold
entry. Warm entry imports that function and restores the captured player key
synchronously. AbortSignal removes global/tab listeners, disconnect the resize
observer, fence queued frames, and save the old key even after History changes.
Only the tab script differs in generated outputs; cold first-paint tests are
retained and the warm lifetime has its own regression. No route registration yet.

The second generated Player History scroll/fade bootstrap also shares its
exact function with warm entry. Its resize observer and global listeners are
now disposed by the parent; retained first-paint behavior and table geometry.

## Player Detail persistent family integration

Register only canonical public positive safe-integer `/players/:id`, with a
separate directory adapter. Validate and strip exactly the two known generated
inline scripts; import trusted tab/History helpers, nationality and market
formatters, never evaluate fetched code. Cold detail requests installation;
Admin preview stays native. Matches row and keyboard activation use its existing
canonical link for ordinary clicks so Match Detail shares the shell. Add
synthetic player identity, six views, tab restoration, row keyboard navigation,
Back and distinct-ID journeys to the existing dual-engine strict shell suite.
This expanded branch still requires fresh exact-head Site/Browser/Admin/FULL
certification; synthetic fixtures are not real player or physical-device QA.

## Players directory history replay

The existing bounded Players return hint is valid for both native and explicit
persistent pop navigation. Reuse its identity, query, page, scroll and maximum
segment checks unchanged; ordinary pushes do not opt in. The existing transport
suite now requires actual shell/main identity and the three expected offset reads
on Back, with no row data persisted in browser history.

## Player Detail certification corrections

Site exact-head run 46698368396 reported two missing-module errors in the
isolated CRLF generator fixture. Add the imported player tab module to the
fixture, exercise its CRLF function source too and explicitly normalize both
serialized player bootstrap functions to LF. Both generated player outputs
remain byte-identical on LF input. The third failure was a 320px Light touch
Current day action immediately after reload (theme-browser line 717), not
the earlier Fixtures tab entry. Correct the product mismatch where Current day
could be visible and enabled while the shared select gate rejected input;
keep its reserved geometry and disable it until the round selector is ready.
The touch regression still requires the exact round-8 rows; wait for genuine
interactive readiness and hit ownership, and report control state on timeout.
The original timeout did not record those states, so sole root cause is not
proven. Fresh browser certification required; no retry or weakened result.

## Club Detail preparation: Fixtures controller

The Club Fixtures controller now owns an explicit page lifetime, exact club
base fence, World subscription unsubscribe, public cache cancellation, pending
catalogue fetch signal, menu document listeners, and tooltip/hover cleanup.
Leaving a view in the same club remains supported; a different club or route
cannot publish stale rows. Native initial mounting and DEV source authority
are unchanged. This is a separate candidate until the Player Detail head is
certified and the parent Club controller can own the returned disposer.

## Club Detail parent lifetime candidate

Explicit synchronous mount returns a disposer while catalogue and view readers
initialize asynchronously. The scope owns identity/profile requests, roster
projection cache, overview/history readers and shared cache, World subscriptions,
external listeners, club tab position save, roster tooltip and Fixtures disposer.
Exact club-base fencing allows existing intra-club navigation; asynchronous
continuations check the scope after imports and before publication. No public
routing enabled in this increment. Remaining: canonical parser-time bootstrap
lifetimes, dependency/crest catalogue reconciliation and shared route adapter.

Exact-source parent regression holds both immutable catalogue reads, changes
club identity before delivery, and confirms no obsolete JSON parse, title or
crest update. Explicit disposal aborts both requests, is idempotent and a new
club uses its own signal. This is isolated simulated-environment evidence, not
native browser certification.

## Club Detail shared first paint

Move the canonical generated bootstrap into an allowlisted self-contained
module and share its exact code and argument factory with the generator and
warm entry. Scope queries to the club host, attach the roster preboot disposer
to that host, cancel the cold-only pageshow listener on departure; warm entry
restores tab position synchronously and never registers a document-restoration
callback. The parent owns preboot cleanup immediately, even while identity
requests are pending. Keep existing parser-time roster navigation, labels,
columns, record scope and fixture season projection. Extend the isolated CRLF
fixture to include the new module. The generated Club HTML differs only in the
canonical inline function; no sporting data or identity catalogue changes.

The first-paint regression executes the actual module in a simulated DOM:
separate hosts, per-club stored scroll, one cold pageshow replay, idempotent
dispose, roster preboot release, blocked stale callback and no new pageshow
listener on warm entry. Parent also owns partially created preboot on failure.
Route integration still needs the shared History modal extraction, canonical
crest catalogue check, native fallback and intra-club history coordination.

## Club record popup lifetime

Keep the existing competition History computation and dialog presentation.
Expose a separate idempotent Club host mount; importing the trusted script
on a different page is inert. Club disposal closes/removes its portals,
restores shell overflow synchronously and clears only its own public helpers.
A queued native close event cannot unlock or focus a subsequent Club page.
Cold Club mounting and the existing competition-only record API stay intact.

## Club Detail route adapter candidate

Register only canonical public Club country/ID/subview URLs. Cross-club
navigation uses the router; same-club tabs remain owned by the existing Club
controller, including its deliberate native Overview-only profile fallback.
Track local route events and delegate same-club popstate only after that
controller's history handler is ready. Strictly remove the sole generated
bootstrap marker, import trusted dependencies and check the canonical crest
registry shared with Match Detail. Preserve the cold/warm skip link and scope
its removal. Add canonical route tests and a strict shell browser journey with
real static identities, local Roster tab, cross-club History and Back.
This candidate requires review and native browser certification before branch
publication; no change to protected routes or sporting source authority.

Audit: canonical Club identity and Match public crest catalogues have equal
ID membership and paths. Browser contracts now observe the host-owned roster
preboot marker and require same-root intra-club Back/Forward before switching
clubs. No result or readiness expectations removed.
