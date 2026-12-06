/* Start the installed cart's first configuration read while its UI dependencies load. */
(function (window) {
  'use strict';
  function identity() {
    try { return [localStorage.getItem('jwt'), localStorage.getItem('lang')]; }
    catch (_) { return null; }
  }
  function unchanged(before) {
    const now = identity();
    return before && now && before[0] === now[0] && before[1] === now[1];
  }
  function warmConfiguration(id, observe, started) {
    const read = window.getOrederConfig, user = identity();
    if (!user || typeof read !== 'function' || typeof window.Axios?.get !== 'function' || !/^[1-9][0-9]*$/.test(id) || window.__THEME_PREVIEW__) return;
    const pending = started || read({id, flag:false});
    pending.catch(() => {}); // The existing loader handles the failure when it consumes this read.
    function restore() { if (window.getOrederConfig === consume) window.getOrederConfig = read; }
    function consume(params) {
      restore();
      if (!params || String(params.id) !== id || params.flag !== false || Object.keys(params).length !== 2 || !unchanged(user)) {
        return read.apply(this, arguments);
      }
      if (observe) pending.then(observe, observe);
      return pending;
    }
    window.getOrederConfig = consume;
    window.setTimeout(restore, 15000);
  }
  // The integrated Cloud form also reuses its initial result. Native modules
  // share only simultaneous, argument-identical reads during their first load.
  function shareProductDetail(axios, id, started, concurrentOnly = false, cloud = null) {
    const get = axios.get, user = identity();
    if (!user || typeof get !== 'function') return;
    let pending;
    const restore = () => {
      if (axios.get === read) axios.get = get;
      pending = null;
      clearTimeout(timer);
    };
    function read(url, options) {
      if (!unchanged(user)) { restore(); return get.apply(this, arguments); }
      if (cloud && arguments.length <= 2 && typeof url === 'string' && url.startsWith('/product/' + id + '/mf_cloud/')) {
        const early = cloud.take(url, options);
        if (early) {
          const nativeRead = () => get.apply(this, arguments);
          return early.then(result => cloud.current() ? result : nativeRead(), nativeRead);
        }
      }
      if ((concurrentOnly && arguments.length !== 1) || url !== '/product/' + id || (options && (Object.keys(options).some(key => key !== 'params')
          || !options.params || Object.keys(options.params).length !== 1 || String(options.params.id) !== id))) {
        return get.apply(this, arguments);
      }
      if (!pending) {
        const first = started?.() || get.apply(this, arguments);
        started = null;
        pending = first;
        const clear = () => { if (pending === first) pending = null; };
        if (concurrentOnly) first.then(restore, restore);
        else first.then(result => { if (Number(result.data?.status) !== 200) clear(); }, clear);
      }
      return pending.then(result => ({...result, data:JSON.parse(JSON.stringify(result.data))}));
    }
    const timer = setTimeout(restore, 15000);
    axios.get = read;
    return restore;
  }
  function shareInitialCommon() {
    const read = window.getCommon;
    if (typeof read !== 'function') return;
    let pending, user;
    const restore = () => { if (window.getCommon === common) window.getCommon = read; };
    function common() {
      if (arguments.length || (pending && !unchanged(user))) return read.apply(this, arguments);
      if (!pending) {
        user = identity();
        if (!user) return read.apply(this, arguments);
        pending = read.apply(this, arguments);
        pending.then(restore, restore);
      }
      return pending.then(result => ({...result, data:JSON.parse(JSON.stringify(result.data))}));
    }
    window.getCommon = common;
    setTimeout(restore, 15000);
  }
  window.CRA1CartInitialRead = {warmConfiguration, shareProductDetail, shareInitialCommon};
})(window);
