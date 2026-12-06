// Start the installed cloud form's first reads while the navigation and Vue mount.
// All results belong to this one visit. Only the module's matching GET can use one.
(function (window) {
  'use strict';
  const id = document.currentScript?.dataset.cloudProduct;
  if (!/^[1-9]\d*$/.test(id || '') || window.__THEME_PREVIEW__) return;
  const query = new URLSearchParams(location.search);
  if (['config','change','embed','standalone','queryParam','iframe_token'].some(key => query.has(key))) return;
  try { if (sessionStorage.getItem('product_information')) return; } catch (_) { return; }

  let seed;
  // Start the real document while the catalog shell mounts. moveBefore preserves
  // its browsing context. Older browsers use the usual iframe in the Vue form.
  function startReads() {
    const client = window.Axios;
    const request = window.CRA1Shared?.Request;
    if (!client || !request) { seed?.slot.remove(); return; }
    const token = request.getToken();
    const language = request.headers().language;
    const base = '/product/' + id;
    const cloud = base + '/mf_cloud/';
    const reads = new Map();
    let active = true;
    const current = () => active && token === request.getToken() && language === request.headers().language;
    function key(path, params) {
      if (params != null && (typeof params !== 'object' || Array.isArray(params) ||
          Object.values(params).some(value => !['string','number','boolean'].includes(typeof value)))) return null;
      return path + JSON.stringify(Object.keys(params || {}).sort().map(k => [k,String(params[k])]));
    }
    function start(path, params) {
      const read = params ? client.get(path,{params}) : client.get(path);
      const k = key(path,params);
      reads.set(k,read);
      read.catch(() => { if (reads.get(k) === read) reads.delete(k); });
      return read;
    }
    function take(path, options) {
      if (!current() || (options != null && (Object.keys(options).length !== 1 || !options.params))) return;
      const k = key(path,options?.params), value = reads.get(k);
      reads.delete(k);
      return value;
    }
    const config = client.get(base + '/config_option',{params:{id,flag:false}});
    const detail = client.get(base,{params:{id}});
    const state = {id, config, detail, current, take, verified:false};
    window.CRA1CloudStart = state;
    const controller = new AbortController();
    state.ended = new Promise(resolve => controller.signal.addEventListener('abort',resolve,{once:true}));
    function park() {
      if (!current() || typeof Element.prototype.moveBefore !== 'function' || ![...query.keys()].every(k => ['id','product_id','fpg_id','spg_id'].includes(k))) return;
      const frame = document.createElement('iframe');
      const slot = document.createElement('div');
      const nonce = 'c' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const src = '/cart/goods_embed.htm?id=' + id + '&cra1_cloud_start=1&embed=1&embed_nonce=' + nonce;
      slot.hidden = true;
      frame.referrerPolicy = 'same-origin';
      frame.className = 'cl-config-frame cq-frame is-loading';
      frame.setAttribute('data-cra1-cart-catalog','');
      frame.src = src;
      document.head.appendChild(slot);
      slot.appendChild(frame);
      seed = {frame,slot,nonce,src};
      const events = new Map();
      let used = false;
      const capture = event => {
        if (event.source !== frame.contentWindow || event.origin !== location.origin || event.data?.nonce !== nonce ||
            String(event.data.productId) !== id || !['config-fields','config-ready','config-resize','config-error','config-native','rail-data','rail-updated','rail-fallback'].includes(event.data.type)) return;
        events.delete(event.data.type);
        events.set(event.data.type,event);
      };
      window.addEventListener('message',capture,{signal:controller.signal});
      state.parked = {frame, nonce, src, attach(host) {
        host.moveBefore(frame,null);
        slot.remove();
        window.removeEventListener('message',capture);
        return Array.from(events.values());
      }};
      state.forFrame = (caller, product, requestedNonce) => {
        if (used || !current() || id !== product || nonce !== requestedNonce || caller !== frame.contentWindow) return;
        used = true;
        return {config, cloud:state, detail:() => current() ? detail : null};
      };
      controller.signal.addEventListener('abort',() => slot.remove(),{once:true});
    }
    window.addEventListener('cra1:cloud-shell',park,{once:true,signal:controller.signal});
    const close = () => {
      active = false;
      reads.clear();
      controller.abort();
      if (window.CRA1CloudStart === state) delete window.CRA1CloudStart;
      clearTimeout(timer);
    };
    const timer = setTimeout(close,15000);
    window.addEventListener('pagehide',close,{once:true,signal:controller.signal});

    const confirmed = config.then(response => {
      const data = response.data?.data;
      if (!current() || data?.module !== 'mf_cloud' || typeof data.content !== 'string') return false;
      const template = document.createElement('template');
      template.innerHTML = data.content;
      const tags = Array.from(template.content.querySelectorAll('script[src],link[rel="stylesheet"][href]'));
      const resolved = tags.map(tag => [tag,new URL(tag.getAttribute('src') || tag.getAttribute('href'),location.href)]);
      if (!resolved.some(([tag,url]) => tag.localName === 'script' && url.origin === location.origin &&
          url.pathname === '/plugins/server/mf_cloud/template/clientarea/pc/default/js/mf_cloud.js')) return false;
      if (!current()) return false;
      state.verified = true;
      const hinted = new WeakSet();
      state.hint = doc => {
        if (!current() || hinted.has(doc)) return;
        hinted.add(doc);
        for (const [tag,url] of resolved) {
          if (url.origin !== location.origin || !url.pathname.startsWith('/plugins/server/mf_cloud/template/')) continue;
          const link = doc.createElement('link');
          link.rel = 'preload';
          link.as = tag.localName === 'script' ? 'script' : 'style';
          link.href = url.href;
          for (const attr of ['integrity','crossorigin','referrerpolicy']) if (tag.hasAttribute(attr)) link.setAttribute(attr,tag.getAttribute(attr));
          doc.head.appendChild(link);
        }
      };
      if (seed?.frame.contentDocument?.location.pathname === '/cart/goods_embed.htm') state.hint(seed.frame.contentDocument);
      return true;
    });
    state.prime = (frame, actualId, actualNonce) => {
      if (!seed || frame !== seed.frame.contentWindow || actualId !== id || actualNonce !== seed.nonce) return;
      confirmed.then(verified => { if (verified && current()) state.hint(frame.document); }).catch(() => {});
    };
    const order = Promise.all([confirmed,detail]).then(([verified,resp]) => {
      const product = resp.data?.data?.product;
      if (!verified || !current() || !product?.pay_type) return;
      const billing = product.pay_type === 'on_demand' ? 'on_demand' : 'recurring_prepayment';
      return start(cloud+'order_page',{id,billing_cycle:billing,scene:'recommend'});
    });
    state.regions = order.then(response => {
      const countries = response?.data?.data?.data_center;
      if (!current() || !Array.isArray(countries) || !countries[0]?.city?.[0]?.area?.some(area => area.recommend_config?.length)) return [];
      return countries.flatMap(country => (country.city || []).filter(city => city.name &&
        city.area?.some(area => area.recommend_config?.length)).map(city => ({
          key:JSON.stringify([country.id,city.name]), countryId:String(country.id),city:city.name,
          label:country.name && country.name !== city.name ? country.name + ' · ' + city.name : city.name
        })));
    }).catch(() => []);
    order.then(async config => {
      if (!current()) return;
      // The native recommended form starts with the first package of its first
      // region and city. An empty region or a different scene stays with V10.
      const areas = config?.data?.data?.data_center?.[0]?.city?.[0]?.area;
      if (!Array.isArray(areas)) return;
      const item = areas.find(area => area.recommend_config?.length)?.recommend_config[0];
      if (![item?.id, item?.line_id].every(value => Number.isSafeInteger(Number(value)) && Number(value) > 0)) return;
      start(cloud+'line/'+item.line_id);
      const images = await start(cloud+'image',{id,is_market:0,recommend_config_id:item.id});
      if (!current()) return;
      const image = images.data?.data?.list?.[0]?.image?.[0]?.id;
      if (Number.isSafeInteger(Number(image)) && Number(image)>0) {
        start(cloud+'app_preset',{id,image_id:image,action:'create',include_incompatible:1});
      }
    }).catch(() => {}); // Unsupported templates and failed speculative reads use the native path.
  }
  if (window.Axios && window.CRA1Shared?.Request) startReads();
  else window.addEventListener('cra1:cloud-client',startReads,{once:true});
})(window);
