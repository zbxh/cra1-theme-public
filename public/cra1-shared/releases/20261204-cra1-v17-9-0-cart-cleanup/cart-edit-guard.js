/* Generated from public/cra1-shared/src. Edit the source and rebuild. */
/* Only editing an existing line needs a precondition. The module owns validation, payload and completion. */
(function () {
  'use strict';
  const page = new URL(location.href);
  if (!['1', 'true'].includes(page.searchParams.get('change'))) return;
  let original;
  try { original = JSON.parse(sessionStorage.getItem('product_information')); } catch (_) {}
  const product = page.searchParams.get('id') || page.searchParams.get('product_id');
  let revision = original?.cra1_revision, position = original?.position;
  const valid = value => /^[a-f0-9]{64}$/.test(value || '');

  function editTarget(method, url) {
    if (String(method).toUpperCase() !== 'PUT') return null;
    const target = new URL(url, document.baseURI);
    const match = /^\/(?:index\.php\/)?console\/v1\/cart\/(\d+)\/?$/.exec(target.pathname);
    if (!match || target.origin !== location.origin) return null;
    if (!original || String(original.product_id) !== product || String(original.position) !== match[1] || !valid(revision)) {
      return {url:target.href, revision:'missing'};
    }
    // V10 resolves the route position after body parameters. Keep custom module payloads intact.
    target.pathname = target.pathname.replace(/\d+\/?$/, String(position));
    return {url:target.href, revision};
  }

  function lineData(value) {
    return JSON.stringify([Number(value.product_id), Number(value.qty), value.config_options || {},
      value.customfield || {}, value.self_defined_field || {}], (_, field) =>
      field && typeof field === 'object' && !Array.isArray(field)
        ? Object.fromEntries(Object.keys(field).sort().map(key => [key, field[key]])) : field);
  }

  function showConflict() {
    let doc = document;
    try { if (window.parent.location.pathname === '/cart/goods.htm') doc = window.parent.document; } catch (_) {}
    doc.getElementById('cra1-cart-edit-conflict')?.remove();
    const notice = doc.createElement('div'), text = doc.createElement('span'), check = doc.createElement('button'), link = doc.createElement('a');
    notice.id = 'cra1-cart-edit-conflict'; notice.setAttribute('role', 'status');
    notice.style.cssText = 'position:fixed;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9999;box-sizing:border-box;max-width:min(calc(100vw - 24px),560px);width:max-content;display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;padding:10px 14px;border-radius:8px;background:#292b2e;color:white;box-shadow:0 3px 14px #0003;font:500 14px/1.5 system-ui,sans-serif;text-align:start';
    text.textContent = '购物车已更新，当前选配仍保留。';
    text.style.cssText = 'min-width:0;overflow-wrap:anywhere';
    link.href = '/cart/shoppingCar.htm'; link.target = '_blank'; link.rel = 'noopener';
    link.textContent = '查看购物车'; link.style.cssText = 'color:inherit;font:inherit;white-space:nowrap;text-decoration:underline;text-underline-offset:3px';
    check.type = 'button'; check.textContent = '核对原商品';
    check.style.cssText = 'background:transparent;color:inherit;border:1px solid currentColor;border-radius:5px;padding:4px 8px;cursor:pointer;font:inherit;white-space:nowrap';
    check.onclick = async () => {
      check.disabled = true;
      try {
        const response = await window.Axios.get('/cart', {headers:{'X-CRA1-Cart':'read','Cache-Control':'no-cache'}});
        const data = response.data?.data;
        if (Number(response.data?.status) !== 200 || !valid(data?.cra1_revision) || !Array.isArray(data.list)) throw Error();
        if (!valid(original?.cra1_revision) || data.cra1_revision.slice(0,24) !== original.cra1_revision.slice(0,24)) {
          text.textContent = '当前购物车与打开选配时不同，请在新标签页核对。'; return;
        }
        const before = lineData(original);
        const matches = data.list.map((row, index) => lineData(row) === before ? index : -1).filter(index => index >= 0);
        if (matches.length !== 1) {
          text.textContent = '原商品已移除、合并或更改，请在新标签页核对。当前选配仍保留。'; return;
        }
        position = matches[0]; revision = data.cra1_revision;
        text.textContent = '已找到原商品，选配已保留。请再次点击“保存修改”。';
        check.hidden = true;
      } catch (_) { text.textContent = '暂时无法读取购物车，你填写的选配仍保留，请重试。'; }
      finally { check.disabled = false; }
    };
    notice.append(text, check, link); doc.body.append(notice);
  }

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    const target = editTarget(method, url);
    if (!target) return open.apply(this, arguments);
    const args = Array.from(arguments); args[1] = target.url;
    const result = open.apply(this, args);
    this.setRequestHeader('X-CRA1-Cart', target.revision);
    this.addEventListener('load', () => { if (this.status === 409) showConflict(); }, {once:true});
    return result;
  };
  if (typeof window.fetch !== 'function') return;
  const fetch = window.fetch;
  window.fetch = async function (input, init) {
    const isRequest = input instanceof Request;
    const target = editTarget(init?.method || (isRequest ? input.method : 'GET'), isRequest ? input.url : input);
    if (!target) return fetch.apply(this, arguments);
    let response;
    if (isRequest) {
      const request = new Request(input, init);
      request.headers.set('X-CRA1-Cart', target.revision);
      if (request.url === target.url) {
        response = await fetch.call(this, request);
      } else {
        // Reusing Request.body as a stream would turn a normal form upload into
        // a streaming upload. Preserve its exact bytes and Content-Type after a move.
        const body = request.body ? await request.arrayBuffer() : null;
        response = await fetch.call(this, target.url, {
          ...init, method: request.method, headers: request.headers, body,
          mode: request.mode, credentials: request.credentials, cache: request.cache,
          redirect: request.redirect, referrer: request.referrer, referrerPolicy: request.referrerPolicy,
          integrity: request.integrity, keepalive: request.keepalive, signal: request.signal,
        });
      }
    } else {
      const headers = new Headers(init?.headers);
      headers.set('X-CRA1-Cart', target.revision);
      response = await fetch.call(this, target.url, {...init, headers});
    }
    if (response.status === 409) showConflict();
    return response;
  };
})();
