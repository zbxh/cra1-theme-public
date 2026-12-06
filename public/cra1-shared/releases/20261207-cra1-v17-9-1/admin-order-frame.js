/* Generated from public/cra1-shared/src. Edit the source and rebuild. */
// Loaded only on the V10 order administrator's product configuration document.
(function () {
  'use strict';

  if (window.self === window.top) {
    var params = new URLSearchParams(window.location.search);
    var id = params.get('id') || params.get('product_id');
    var destination = '/cart/goodsList.htm';
    if (/^[1-9][0-9]{0,9}$/.test(id) && Number(id) <= 4294967295) {
      destination = '/cart/goods.htm?id=' + id;
    }
    // A copied backstage link can contain a customer token. The public navigation
    // carries only the product, including in the Referer sent by the browser.
    var policy = document.createElement('meta');
    policy.name = 'referrer';
    policy.content = 'no-referrer';
    document.head.appendChild(policy);
    window.location.replace(destination);
    return;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var menus = Array.from(document.querySelectorAll('.goods aside-menu[v-show], .goods top-menu[v-show]'))
      .filter(function (menu) { return menu.getAttribute('v-show').trim() === 'false'; });
    var start = window.onload;
    if (!menus.length || typeof start !== 'function' || !window.Axios) return;

    // These invisible components also used to fill V10's public configuration
    // cache. Modules read currency and checkout fields from it when they mount.
    menus.forEach(function (menu) { menu.remove(); });
    var settings = window.Axios.get('/common', {timeout: 5000}).then(function (response) {
      if (response.data.status === 200 && response.data.data) {
        localStorage.setItem('common_set_before', JSON.stringify(response.data.data));
      }
    }).catch(function () { /* V10 keeps its cached settings on a failed refresh. */ });
    window.onload = function (event) {
      settings.then(function () {
        start.call(window, event);
        // V10 reveals the form in its Vue updated hook. The hidden navigation
        // used to trigger that update; ask the mounted shell to run it once.
        var shell = document.querySelector('.goods');
        var view = shell && shell.__vue__;
        if (view && typeof view.$forceUpdate === 'function') view.$forceUpdate();
      });
    };
  }, {once: true});
})();
