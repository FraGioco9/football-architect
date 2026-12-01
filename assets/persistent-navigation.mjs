// NAV-PERSIST-01: isolated navigation primitives. No automatic mounting.
// A future browser adapter owns DOM, URL/history and native navigation fallback.
const pilotPaths = new Set(['/dashboard', '/transfers']);

// Only explicitly registered, canonical, same-origin public routes are eligible.
// Query/hash-only navigation belongs to the existing page controller.
export function resolvePersistentTarget(from, to, adapters) {
  try {
    const source = new URL(from), target = new URL(to, source);
    if (!['http:', 'https:'].includes(source.protocol) || target.origin !== source.origin ||
        source.username || source.password || target.username || target.password ||
        source.pathname === target.pathname || !pilotPaths.has(source.pathname) ||
        !pilotPaths.has(target.pathname) || typeof adapters.get(source.pathname) !== 'function' ||
        typeof adapters.get(target.pathname) !== 'function') return null;
    return target;
  } catch { return null; }
}

// Scope for a page controller: cancel its requests, detach global listeners,
// and release observers/subscriptions when leaving, without touching the shell.
export function createPageLifetime() {
  const controller = new AbortController(), cleanups = [];
  function own(dispose) {
    if (typeof dispose !== 'function') throw new TypeError('Expected disposer');
    if (controller.signal.aborted) dispose();
    else cleanups.push(dispose);
  }
  function dispose() {
    if (controller.signal.aborted) return;
    controller.abort();
    const errors = [];
    while (cleanups.length) {
      try { cleanups.pop()(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors, 'Page cleanup failed');
  }
  return Object.freeze({signal: controller.signal, own, dispose,
    active: () => !controller.signal.aborted});
}

// prepare must only construct detached content; commit is synchronous and owns
// the atomic DOM/history handoff. Neither can change session authority.
// A superseded preparation must never commit or trigger a native fallback.
export function createNavigationCoordinator({adapters, commit, fallback}) {
  let pending = null;
  function cancel() {
    const old = pending;
    pending = null;
    old?.abort();
  }
  async function navigate({from, to, mode = 'push'}) {
    cancel();
    const url = resolvePersistentTarget(from, to, adapters);
    if (!url || !['push', 'pop'].includes(mode)) return 'native';
    const controller = new AbortController();
    pending = controller;
    const current = () => pending === controller && !controller.signal.aborted;
    try {
      const prepared = await adapters.get(url.pathname)({url, signal: controller.signal});
      if (!current()) return 'superseded';
      commit({url, mode, prepared});
      return 'committed';
    } catch (error) {
      if (!current()) return 'superseded';
      fallback({url, mode, error});
      return 'fallback';
    } finally {
      if (pending === controller) pending = null;
    }
  }
  return Object.freeze({navigate, cancel});
}
