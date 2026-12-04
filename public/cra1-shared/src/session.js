/* Page-level login checks also cover standalone, native and plugin views. */
(function (root) {
  'use strict';
  var shared = root.CRA1Shared;
  if (shared.Session || !shared.Request.requiresLogin()) return;
  var pending = null, pendingToken = '', lastCheck = 0;
  var pageToken = null, replacing = false;
  function changed() {
    var token = shared.Request.getToken();
    if (pageToken === null) { pageToken = token; return false; }
    if (pageToken === token || replacing) return replacing;
    replacing = true;
    // Every page owns account-specific data and action handlers. Replace the
    // document together so an old view cannot submit with the new identity.
    root.document.documentElement.style.visibility = 'hidden';
    if (!token) shared.Request.unauthorized({ policy: 'redirect', token: token });
    else root.location.reload();
    return true;
  }
  function check(force) {
    if (!shared.Request.requiresLogin()) return Promise.resolve();
    if (changed()) return Promise.resolve();
    var token = shared.Request.getToken();
    if (!token) {
      shared.Request.unauthorized({ policy: 'redirect', token: token });
      return Promise.resolve();
    }
    if (pending && pendingToken === token) return pending;
    if (force && shared.Access) shared.Access.invalidate();
    lastCheck = Date.now();
    var read = shared.Access ? shared.Access.read() : shared.Request.request('/theme/access', { unauthorized: 'redirect' });
    // Only 401 means logged out. Existing page UI keeps handling other errors.
    pendingToken = token;
    var current = read.then(function () {
      if (force && shared.Access && token === shared.Request.getToken() && root.__CRA1_ACCESS__) {
        root.dispatchEvent(new Event('cra1:access-refreshed'));
      }
    }, function () {}).then(function () { if (pending === current) pending = null; });
    pending = current;
    return pending;
  }
  shared.Session = { check: check };
  // queryParam handoffs are adopted by the theme Axios adapter in the footer.
  // Waiting for DOM ready avoids discarding an otherwise valid handoff token.
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', function () { check(false); }, { once: true });
  else check(false);
  root.addEventListener('storage', function (event) {
    if (event.key === 'jwt' || event.key === null) check(true);
  });
  root.addEventListener('pageshow', function (event) { if (event.persisted) check(true); });
  root.document.addEventListener('visibilitychange', function () {
    if (!root.document.hidden && (pageToken !== shared.Request.getToken() || !shared.Request.getToken() || Date.now() - lastCheck > 60000)) check(true);
  });
})(window);
