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

/**
 * goods_embed 桥接与加载器（融合页配置薄壳）
 *
 * 职责：
 *   1. 以「前台模式」加载商品配置（flag 恒为 false，不因处于 iframe 而放宽隐藏商品）；
 *   2. 加载完成后向父页上报 ready/resize/error，消息带 embed_nonce + product_id，
 *      父页负责校验 origin/source/nonce；
 *   3. 高度自适应：ResizeObserver + 兜底定时器；
 *   4. 模块在 iframe 内导航到结算/购物车时，由父页提升为顶层跳转（父页监听 iframe load）。
 *
 * 模块内容由共用加载器按声明顺序执行，保留模块内数据和模板节点；
 * 未登记的第三方模块使用自身控件，不接管其配置与计价逻辑。
 */
(function (window) {
  var params = new URLSearchParams(window.location.search);
  var productId = params.get('id') || params.get('product_id') || '';
  var nonce = params.get('embed_nonce') || '';
  var EMBED_FLAG = params.get('embed') === '1';

  // 原生商品模块仍从地址读取 id。先统一别名，再装载模块，避免只有
  // 外层加载器识别 product_id、内层却请求 undefined 商品的情况。
  // 保留原参数、父页校验用的 nonce、锚点和历史状态，不新增历史记录。
  if (!params.has('id') && /^[1-9]\d*$/.test(productId)) {
    params.set('id', productId);
    window.history.replaceState(window.history.state, '',
      window.location.pathname + '?' + params.toString() + window.location.hash);
  }

  let initialDetail, initialCloud;
  if (EMBED_FLAG) {
    let started;
    if (!window.__THEME_PREVIEW__ && window.CRA1Shared?.Request) {
      try {
        started = window.parent.CRA1CloudStart?.forFrame?.(window, productId, nonce)
          || window.parent.CRA1TakeProductRead?.(window, productId);
      }
      catch (_) { /* An independently embedded form uses its own reads. */ }
    }
    window.CRA1CartInitialRead?.warmConfiguration(productId, null, started?.config);
    initialDetail = started?.detail;
    initialCloud = started?.cloud;
  }
  let finishDetailReads;
  function post(type, extra) {
    if (!window.parent || window.parent === window) return;
    try {
      window.parent.postMessage(Object.assign({
        type: type,
        productId: productId,
        nonce: nonce,
        v: 1,
      }, extra || {}), window.location.origin);
    } catch (e) { /* 父页不存在或被销毁：静默 */ }
  }

  function postHeight() {
    // The document element is always at least as tall as its iframe. Measuring
    // the body lets the host shrink again after a tab or optional field closes.
    var body = document.body;
    var h = body && EMBED_FLAG && !window.__CART_EMBED__.nativeModule
      ? body.scrollHeight
      : Math.max(document.documentElement.scrollHeight, body ? body.scrollHeight : 0);
    post('config-resize', { height: h });
  }

  function markConfigDirty() {
    if (EMBED_FLAG && window.__CART_EMBED__.ready && !window.__CART_EMBED__.nativeModule) {
      post('config-dirty', { dirty: true });
    }
  }

  function onConfigControl(event) {
    var target = event.target;
    if (!event.isTrusted || !target.closest || target.closest('[disabled], .is-disabled, [aria-disabled="true"]')) return;
    // Element mounts its options outside the configuration container.
    if (event.type === 'click' && target.closest('.el-select-dropdown__item')) {
      markConfigDirty();
      return;
    }
    if (!target.closest('.config-box .content')) return;
    if (event.type === 'input' || event.type === 'change') {
      if (!target.closest('.el-select input[type="text"]')) markConfigDirty();
    } else if (event.type === 'pointerup' || event.type === 'keyup') {
      if (target.closest('.el-slider__runway')) markConfigDirty();
    } else if (target.closest('.el-input-number__increase, .el-input-number__decrease, .el-select .el-input__clear, .cloud-item, .v-item, .el-form-item .add, .el-form-item .del')) {
      markConfigDirty();
    }
  }

  window.__CART_EMBED__ = {
    productId: productId,
    nonce: nonce,
    embed: EMBED_FLAG,
    ready: false,
    cloudEntry: !!initialCloud,
    requestNativePage: function () {
      if (!EMBED_FLAG || !nonce || !window.frameElement?.hasAttribute('data-cra1-cart-catalog')) return false;
      post('config-native');
      return true;
    },
    /**
     * 配置内容装载完成后由 loader 调用：通知父页就绪并启动高度观察。
     */
    markReady: function () {
      finishDetailReads?.();
      if (this.ready) return;
      this.ready = true;
      var loading = document.getElementById('mainLoading');
      if (loading) loading.style.display = 'none';
      var root = document.querySelector('.cart-embed');
      if (root) {
        root.style.display = 'block';
        root.setAttribute('aria-busy', 'false');
      }
      post('config-ready', {});
      if (this.cloudStart) {
        window.dispatchEvent(new Event('cra1:cloud-form-ready'));
        requestAnimationFrame(postHeight);
      } else postHeight();
      if (EMBED_FLAG && !this.nativeModule) {
        ['input', 'change', 'click', 'pointerup', 'keyup'].forEach(function (type) {
          document.addEventListener(type, onConfigControl, true);
        });
      }
      if (typeof ResizeObserver !== 'undefined') {
        var ro = new ResizeObserver(function () { postHeight(); });
        ro.observe(document.documentElement);
        var content = document.querySelector('.config-box .content');
        if (content) ro.observe(content);
      }
      setInterval(postHeight, 1200); // 兜底：模块内部异步渲染后高度变化
    },
    /**
     * 配置加载失败：父页展示重试与独立页出口。
     */
    fail: function (msg) {
      finishDetailReads?.();
      var message = window.CRA1Shared?.Errors?.message(msg, { fallback:'商品配置暂时无法加载，请稍后重试' }) || '商品配置暂时无法加载，请稍后重试';
      post('config-error', { message: message });
      var box = document.querySelector('.config-box .content');
      if (box) {
        var state = document.createElement('div');
        state.className = 'embed-error';
        state.textContent = message;
        box.replaceChildren(state);
      }
      var loading = document.getElementById('mainLoading');
      if (loading) loading.style.display = 'none';
      var root = document.querySelector('.cart-embed');
      if (root) {
        root.style.display = 'block';
        root.setAttribute('aria-busy', 'false');
      }
    },
  };

  // 加购数量变化时通知父页（模块写 localStorage.cartNum，本壳转发）
  window.addEventListener('storage', function (e) {
    if (e.key === 'cartNum') {
      post('cart-count', { count: String(e.newValue || '').split('-')[1] * 1 || 0 });
    }
  });

  /* ======================================================================
   * v6 价格计算器桥接：父页侧栏 ↔ 模块 Vue 实例
   * 模块根实例挂载于 .template（cloud/dcim 与 common 同理），
   * 同源可直接读写 data / 调用方法（changeDuration/changQty/changeCycle）。
   * VM 不可达（超时）时 post rail-fallback，父栏降级提示、iframe 保留原生侧栏。
   * ==================================================================== */
  var RAIL_POLL_MS = 800;
  var railVM = null;
  var railKind = ''; // 'f-order' | 'order-right'
  var railLastSnap = '';
  var railEditSequence = 0;
  var railWatchTimer = null;
  var railAwaitSince = null;
  var railSubmission = null;
  var quoteExecution = null;
  var periodExecution = null;
  var quotePrepared = false;
  var couponPending = false;
  var couponFailure = '';
  var provisioningFields = new Set([
    'name', 'notes', 'password', 're_password', 'port', 'rand_port', 'auto_renew',
    'security_group_id', 'security_group_protocol',
  ]);

  function quoteSelection(vm) {
    if (!vm.params) {
      // V10 debounces cascade quantity changes separately from its ordinary fields.
      var cascade = typeof vm.getAllCascadeResults === 'function' ? vm.getAllCascadeResults() : null;
      return JSON.stringify([vm.configForm, cascade, vm.cycle, vm.orderData && vm.orderData.qty, vm.customfield]);
    }
    // These fields configure provisioning after purchase. Keep them in native
    // requests, but do not invalidate the price or retain passwords in the signature.
    return JSON.stringify([vm.params, vm.qty, vm.activeName, vm.packageId, vm.promo?.promo_code, vm.promo?.event_promotion],
      function (field, value) {
        if (this !== vm.params) return value;
        if (provisioningFields.has(field)) return undefined;
        // Cloud's native quote checks whether an SSH key can be used with
        // the selected image. The identity of the key does not affect it.
        if (field === 'ssh_key_id') return vm.__cra1Quote?.family === 'cloud' && value ? true : undefined;
        return value;
      });
  }

  // The three integrated modules retain their native calculation method. Run
  // it once at a time and coalesce changes made while it is awaiting a quote.
  // In particular, an old response may update its native VM, but can never
  // unlock the parent calculator before the current configuration is priced.
  window.__CART_EMBED__.prepare = function (module) {
    var family = window.CRA1CartModules?.profile(module);
    if (quotePrepared || !family) return;
    if (!window.Vue || !window.Axios) return;
    quotePrepared = true;
    if (family === 'cloud') {
      const cloud = module === 'mf_cloud' && initialCloud?.verified && initialCloud.current() ? initialCloud : null;
      this.cloudStart = cloud;
      if (cloud && typeof Vue.observable === 'function') {
        Vue.prototype.$cra1InitialForm = Vue.observable({visible:false});
      }
      finishDetailReads = window.CRA1CartInitialRead?.shareProductDetail(window.Axios, productId, initialDetail, false, cloud);
    }
    initialDetail = null;
    var axios = window.Axios, nativePost = axios.post, nativePut = axios.put;
    axios.post = function (url, data) {
      var path = String(url).split('?')[0].replace(/^\/console\/v1/, '');
      var quote = path === '/product/' + productId + '/config_option';
      var cyclePath = '/product/' + productId + '/configoption/calculate';
      var cycles = family === 'common' && (path === '/' + module + cyclePath || path === cyclePath)
        && quoteExecution && !['free','onetime'].includes(quoteExecution.owner.pay_type);
      var operation = (quote || cycles) ? quoteExecution : null;
      var period = family === 'dcim' && path === '/product/' + productId + '/' + module + '/duration' ? periodExecution : null;
      if (operation && quote) operation.selection = quoteSelection(operation.owner);
      var response = nativePost.apply(this, arguments);
      if (quote && window.__CART_EMBED__.cloudStart && !window.__CART_EMBED__.quoteStarted) {
        window.__CART_EMBED__.quoteStarted = true;
        setTimeout(() => window.dispatchEvent(new Event('cra1:cloud-quote')),0);
      }
      if (path === '/cart' && railSubmission?.type === 'rail-add') {
        return railObserveCartWrite(response, railSubmission);
      }
      if (!operation && !period && path !== '/promo_code/apply') return response;
      return response.then(function (result) {
        if (period) {
          var values = result?.data?.data;
          if (period.owner.__cra1Quote.period !== period) throw new Error('计费配置已切换');
          if (Number(result?.data?.status) !== 200 || !Array.isArray(values)) {
            period.failed = true;
            throw new Error('计费周期暂时无法读取');
          }
          period.empty = values.length === 0;
        }
        if (cycles) {
          var list = result?.data?.data?.custom_cycles;
          if (Number(result?.data?.status) !== 200 || !Array.isArray(list)) {
            operation.failed = true;
            operation.periodsFailed = true;
            throw new Error('计费周期暂时无法读取');
          }
          operation.emptyPeriods = list.length === 0;
        }
        if (operation && quote) {
          var value = result && result.data && result.data.data;
          operation.success = !!value && Number(result.data.status) === 200
            && railIsAmount(value.price_total);
          if (!operation.success) operation.failed = true;
        }
        return result;
      }, function (error) {
        if (operation) operation.failed = true;
        if (cycles) operation.periodsFailed = true;
        if (period) period.failed = true;
        if (path === '/promo_code/apply') couponFailure = window.CRA1Shared?.Errors?.message(error,
          { fallback: '优惠码暂时无法使用，请检查后重试' }) || '优惠码暂时无法使用，请检查后重试';
        throw error;
      });
    };
    if (typeof nativePut === 'function') {
      axios.put = function (url) {
        var response = nativePut.apply(this, arguments);
        if (railSubmission?.type === 'rail-save' && /^(?:\/console\/v1)?\/cart\/\d+(?:\?|$)/.test(String(url))) {
          return railObserveCartWrite(response, railSubmission);
        }
        return response;
      };
    }
    window.Vue.mixin({
      beforeCreate: function () {
        var methods = this.$options.methods;
        if (!methods || typeof methods.changeConfig !== 'function'
            || !(methods.handlerCart && methods.submitOrder || methods.addCart && methods.buyNow)) return;
        var nativeChange = methods.changeConfig;
        this.__cra1Quote = { family: family, state: 'loading', pending: false, running: null, args: [] };
        this.$options.methods = Object.assign({}, methods, { changeConfig: function () {
          var vm = this, state = vm.__cra1Quote;
          if (state.period?.empty || state.periodAvailability) return Promise.resolve();
          if (state.configStatus === 'loading') state.configStartedQuote = true;
          state.args = Array.from(arguments);
          state.pending = true;
          state.state = 'loading';
          if (railVM === vm) railPush(false);
          if (state.running) return state.running;
          // Defer one microtask so running is assigned even if the native
          // method returns before an image or billing period is available.
          state.running = Promise.resolve().then(async function () {
            while (state.pending && !vm._isDestroyed) {
              state.pending = false;
              var operation = { owner: vm, success: false, failed: false, selection: '' };
              quoteExecution = operation;
              try { await nativeChange.apply(vm, state.args); }
              catch (error) { operation.failed = true; }
              finally { if (quoteExecution === operation) quoteExecution = null; }
              if (!state.pending) {
                state.state = !operation.success || operation.failed ? 'error' : operation.emptyPeriods ? 'unavailable' : 'ready';
                state.periodsFailed = !!operation.periodsFailed;
                state.selection = operation.selection;
              }
            }
          }).finally(function () {
            state.running = null;
            if (railVM === vm) railPush(false);
          });
          return state.running;
        } });
        if (family === 'common' && typeof methods.getConfig === 'function') {
          this.$options.methods.getConfig = function (...args) {
            var vm = this, state = vm.__cra1Quote;
            if (state.configRequest) return state.configRequest;
            var previousInfo = vm.basicInfo, previousForm = vm.configForm, previousCycles = vm.custom_cycles;
            state.configStatus = 'loading';
            state.configStartedQuote = false;
            if (railVM === vm) railPush(false);
            // V10 absorbs initialization errors. A successful handoff starts its
            // native quote. Only a freshly loaded, empty recurring list means
            // there are no periods to sell.
            state.configRequest = Promise.resolve().then(() => methods.getConfig.apply(vm, args)).then(result => {
              var initialized = vm.basicInfo !== previousInfo || vm.configForm !== previousForm;
              var empty = vm.pay_type && !['free','onetime'].includes(vm.pay_type)
                && vm.custom_cycles !== previousCycles && Array.isArray(vm.custom_cycles) && !vm.custom_cycles.length;
              state.configStatus = 'error';
              if (initialized && empty) state.configStatus = 'unavailable';
              else if (initialized && state.configStartedQuote) state.configStatus = '';
              return result;
            }, () => { state.configStatus = 'error'; }).finally(() => {
              state.configRequest = null;
              if (railVM === vm) railPush(false);
            });
            return state.configRequest;
          };
        }
        if (family === 'dcim' && typeof methods.getCycleList === 'function') {
          this.$options.methods.getCycleList = async function () {
            var state = this.__cra1Quote;
            var period = { owner: this, failed: false, empty: false };
            state.period = period;
            state.periodAvailability = '';
            state.state = 'loading';
            if (railVM === this) railPush(false);
            try {
              var request;
              periodExecution = period;
              try { request = methods.getCycleList.apply(this, arguments); }
              finally { periodExecution = null; }
              await request;
            }
            catch (error) { period.failed = true; }
            if (state.period !== period) return;
            state.period = null;
            if (period.failed || period.empty) {
              this.loadingPrice = false;
              this.isInit = false;
              state.periodAvailability = period.failed ? 'error' : 'unavailable';
              state.state = state.periodAvailability;
            }
            if (railVM === this) railPush(false);
          };
        }
        if (family !== 'common' && typeof methods.formatData === 'function') {
          this.$options.methods.formatData = function () {
            // The native mode switch can clear the password while keeping its previous validation flags.
            if (family === 'cloud' && typeof this.changeInput === 'function'
                && window.lang?.set_pas && this.login_way === window.lang.set_pas) {
              this.changeInput(String(this.params?.password ?? ''));
            }
            var valid = methods.formatData.apply(this, arguments);
            if (valid !== true && railSubmission?.owner === this) {
              railFinishSubmission(railSubmission, false, 'rejected');
            }
            return valid;
          };
        }
      },
      created: function () {
        if (family !== 'cloud' || !this.__cra1Quote) return;
        this.$watch(function () { return !!this.params?.ssh_key_id; }, function () {
          if (railVM === this && (this.__cra1Quote.selection || this.__cra1Quote.running)) this.changeConfig();
        });
      },
    });
  };

  function couponComponent() {
    var pending = railVM ? [railVM] : [];
    while (pending.length) {
      var component = pending.shift();
      if (typeof component.handelApplyPromoCode === 'function'
          && typeof component.removePromoCode === 'function'
          && String(component.product_id) === String(productId)) return component;
      if (component.$children) pending.push.apply(pending, component.$children);
    }
    return null;
  }

  function couponAction(value, remove) {
    if (couponPending) return;
    var component = couponComponent();
    var restoreMessage = null;
    function finish(success, message) {
      if (restoreMessage) restoreMessage();
      couponPending = false;
      post('rail-coupon-result', { success: success, message: message || '',
        applied: String(component && component.appliedPromoCode || '') });
      railPush(true);
    }
    if (!component) { finish(false, '优惠码暂时无法使用，请刷新后重试'); return; }
    couponPending = true;
    couponFailure = '';
    // The native component owns validation and discount events. Its toast is
    // presented once in the parent document instead of inside a clipped frame.
    var originalMessage = component.$message;
    var hadMessage = Object.prototype.hasOwnProperty.call(component, '$message');
    var quietMessage = function () {};
    ['success', 'warning', 'error', 'info'].forEach(function (type) { quietMessage[type] = quietMessage; });
    component.$message = quietMessage;
    restoreMessage = function () {
      if (component.$message !== quietMessage) return;
      if (hadMessage) component.$message = originalMessage;
      else delete component.$message;
    };
    try {
      if (remove) {
        component.removePromoCode();
        finish(true, '已移除优惠码');
        return;
      }
      component.discountInputVal = String(value || '').trim();
      component.handelApplyPromoCode();
      var started = Date.now();
      var timer = setInterval(function () {
        if (component._isDestroyed || Date.now() - started > 65000) {
          clearInterval(timer); finish(false, '优惠码验证暂未完成，请稍后重试');
        } else if (!component.isLoading) {
          clearInterval(timer);
          var success = component.appliedPromoCode === String(value || '').trim() && !couponFailure;
          finish(success, success ? '优惠码已应用' : (couponFailure || '优惠码暂时无法使用，请检查后重试'));
        }
      }, 100);
    } catch (error) { finish(false, '优惠码暂时无法使用，请检查后重试'); }
  }

  function railFindVM() {
    var els = document.querySelectorAll('.m-cloud-m, .m-dcim-m, .template');
    var fallback = null;
    for (var i = 0; i < els.length; i++) {
      if (els[i].__vue__) { if (railContract(els[i].__vue__)) return els[i].__vue__; fallback = fallback || els[i].__vue__; }
    }
    return fallback;
  }

  function railFmt(n) {
    var v = Number(n);
    if (!isFinite(v)) return '';
    return v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function railIsAmount(value) {
    if (typeof value === 'string') {
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return false;
      value = Number(value);
    }
    return Number.isFinite(value) && value >= 0;
  }

  // The period catalogue describes one item. Discounts and quantity belong
  // to the selected configuration's separate, final quote.
  function cyclePricing(unit, length, unitPrice) {
    var count = Number(length);
    var months = unit === 'month' ? count : unit === 'year' ? count * 12 : 0;
    var info = {};
    if (Number.isSafeInteger(months) && months > 0) {
      info.months = months;
      if (railIsAmount(unitPrice)) info.monthlyReference = railFmt(Number(unitPrice) / months);
    }
    return info;
  }

  function railDetailRows(vm) {
    if (railKind === 'f-order') {
      var preview = vm.preview || {};
      var array = Array.isArray(preview);
      return Object.keys(preview).map(function (key) {
        var item = preview[key];
        return { name: String(array ? (item?.name ?? '') : (item?.name || key)),
          value: String(item?.value ?? ''), price: String(item?.price ?? '') };
      }).filter(function (row) { return row.name || row.value; });
    }
    // Common modules render these rows themselves, including any extension rows.
    return Array.from(document.querySelectorAll('.order-right .info .des'), function (element) {
      var label = element.querySelector('.name') || element;
      return { name: label.textContent.trim(), value: '', price: element.querySelector('.price')?.textContent.trim() || '' };
    }).filter(function (row) { return row.name; });
  }

  /** 采集当前模块的侧栏数据快照（cloud/dcim 与 common 两套结构） */
  function railCollect(withDetails = true) {
    var vm = railVM;
    if (!vm) return null;
    var snap = null;
    if (railKind === 'f-order') {
      // cloud / dcim：周期 cycleList + params.duration_id，数量 qty，服务端计价 calcTotalPrice/totalPrice
      var periodAvailability = vm.__cra1Quote?.periodAvailability;
      var durations = (periodAvailability ? [] : vm.cycleList || []).map(function (d, i) {
        var name = d && (d.name || ((d.num || '') + (d.unit || '')));
        return { id: d && d.id !== undefined ? d.id : i, name: String(name || ('周期' + (i + 1))),
          ...cyclePricing(d?.unit, d?.num, d?.price) };
      }).filter(function (d) { return d.name; });
      if (!durations.length && !periodAvailability) return null;
      var calc = railIsAmount(vm.calcTotalPrice) ? Number(vm.calcTotalPrice) : null;
      var total = railIsAmount(vm.totalPrice) ? Number(vm.totalPrice) : null;
      snap = {
        kind: railKind,
        durations: durations,
        current: vm.params && vm.params.duration_id !== undefined ? vm.params.duration_id : (durations[0] && durations[0].id),
        qty: {
          allow: vm.qty !== undefined,
          min: 1,
          max: Number(vm.calcQtyMax) > 0 ? Number(vm.calcQtyMax) : 999,
          cur: Number(vm.qty) || 1,
        },
        price: {
          currency: String(window.CRA1Shared.Runtime.common().currency_prefix ?? vm.currency_prefix ?? '¥'),
          suffix: String(window.CRA1Shared.Runtime.common().currency_suffix ?? vm.currency_suffix ?? ''),
          calcText: calc !== null ? railFmt(calc) : '',
          originText: total !== null && calc !== null && total > calc ? railFmt(total) : '',
          hasDiscount: !!vm.hasDiscount,
        },
        preview: [],
      };
    } else if (railKind === 'order-right') {
      // common：周期卡 custom_cycles + curCycle 索引；数量受 allow_qty 控制；totalPrice 应付
      var cycles = (Array.isArray(vm.custom_cycles) ? vm.custom_cycles : []).map(function (c, i) {
        return { id: i, cycleId: c?.id == null ? null : String(c.id), name: String((c && (c.name || c.cycle_name)) || '周期' + (i + 1)),
          ...cyclePricing(c?.cycle_unit, c?.cycle_time, c?.cycle_amount) };
      });
      var durationRequired = vm.pay_type !== 'free' && vm.pay_type !== 'onetime';
      if (!cycles.length && durationRequired && !vm.__cra1Quote?.configStatus && !['error','unavailable'].includes(vm.__cra1Quote?.state)) return null;
      // V10 bills by cycle ID. Its refreshed list can move that ID away from curCycle.
      var current = vm.curCycle ?? 0;
      if (durationRequired && vm.cycle != null && cycles.some(c => c.cycleId !== null)) {
        current = cycles.find(c => c.cycleId === String(vm.cycle))?.id ?? null;
      }
      var pay = railIsAmount(vm.totalPrice) ? Number(vm.totalPrice) : null;
      var orig = railIsAmount(vm.original_price) ? Number(vm.original_price) : null;
      snap = {
        kind: railKind,
        durationRequired: durationRequired,
        billingType: vm.pay_type,
        durations: cycles,
        current: current,
        qty: {
          allow: !!(vm.basicInfo && vm.basicInfo.allow_qty && vm.orderData),
          min: 1,
          max: 999,
          cur: vm.orderData ? Number(vm.orderData.qty) || 1 : 1,
        },
        price: {
          currency: String(window.CRA1Shared.Runtime.common().currency_prefix ?? vm.currency_prefix ?? '¥'),
          suffix: String(window.CRA1Shared.Runtime.common().currency_suffix ?? vm.currency_suffix ?? ''),
          calcText: pay !== null ? railFmt(pay) : '',
          originText: orig !== null && pay !== null && orig > pay ? railFmt(orig) : '',
          hasDiscount: !!vm.isShowPromo,
        },
        preview: [],
      };
    }
    if (snap) {
      var selected = snap.durationRequired === false || snap.durations.some(function (d) {
        return String(d.id) === String(snap.current);
      });
      var priced = railKind === 'f-order' ? calc !== null : pay !== null;
      snap.availability = selected && priced && !vm.loadingPrice && !vm.dataLoading ? 'ready' : 'loading';
      if (vm.__cra1Quote && vm.__cra1Quote.state !== 'ready') snap.availability = vm.__cra1Quote.state;
      if (vm.__cra1Quote?.state === 'ready' && vm.__cra1Quote.selection !== quoteSelection(vm)) snap.availability = 'error';
      if (railKind === 'order-right' && !selected && vm.__cra1Quote?.state === 'ready') snap.availability = 'select-period';
      // Cloud recalculates periods for the new disks before starting its final quote.
      var readingCloudPeriods = vm.__cra1Quote?.family === 'cloud' && vm.cycleLoading;
      if (readingCloudPeriods || vm.__cra1Quote?.period || vm.__cra1Quote?.running || vm.__cra1Quote?.pending || couponPending) snap.availability = 'loading';
      if (vm.__cra1Quote?.periodAvailability) snap.availability = vm.__cra1Quote.periodAvailability;
      if (vm.__cra1Quote?.configStatus) {
        snap.configStatus = vm.__cra1Quote.configStatus;
        snap.availability = snap.configStatus;
      }
      if (snap.configStatus || snap.availability === 'error' && vm.__cra1Quote?.periodsFailed) {
        snap.durations = [];
        snap.current = null;
      }
      var coupon = couponComponent();
      snap.couponApplied = String(coupon && coupon.appliedPromoCode || '');
      if (snap.availability !== 'ready') {
        snap.price.calcText = '';
        snap.price.originText = '';
      } else if (withDetails) {
        snap.preview = railDetailRows(vm);
      }
    }
    return snap;
  }

  function railPush(force) {
    var snap = railCollect();
    if (!snap) {
      // A supported VM can exist before its periods. Keep the parent rail in
      // place, but never project the module's initial zero as a valid quote.
      if (railAwaitSince === null || railVM.__cra1Quote?.period || railVM.__cra1Quote?.running) railAwaitSince = Date.now();
      var common = window.CRA1Shared.Runtime.common();
      snap = {
        kind: railKind,
        availability: Date.now() - railAwaitSince >= 12000 ? 'unavailable' : 'loading',
        durationRequired: true,
        durations: [],
        current: null,
        qty: { allow: false, min: 1, max: 999, cur: 1 },
        price: { currency: String(common.currency_prefix ?? railVM.currency_prefix ?? '¥'),
          suffix: String(common.currency_suffix ?? railVM.currency_suffix ?? ''),
          calcText: '', originText: '', hasDiscount: false },
        preview: [],
      };
    } else {
      railAwaitSince = null;
    }
    snap.editSequence = railEditSequence;
    document.body.classList.remove('rail-fallback');
    document.body.classList.add('rail-bridged');
    var sig = JSON.stringify(snap);
    if (!force && sig === railLastSnap) return;
    railLastSnap = sig;
    post(force ? 'rail-data' : 'rail-updated', { payload: snap });
  }

  function railStartBridge() {
    railAwaitSince = Date.now();
    railPush(true);
    if (railWatchTimer) clearInterval(railWatchTimer);
    railWatchTimer = setInterval(function () { railPush(false); }, RAIL_POLL_MS);
  }

  function railExec(action) {
    var vm = railVM;
    if (!vm || !action) return;
    var field = action.field, value = action.value;
    var selection = field === 'duration' || field === 'qty' ? quoteSelection(vm) : null;
    try {
      if (field === 'duration') {
        if (railKind === 'f-order') {
          if (vm.params) vm.params.duration_id = value;
          if (typeof vm.changeDuration === 'function') vm.changeDuration();
        } else {
          var cycles = vm.custom_cycles || [];
          var idx = action.cycleId == null ? Number(value) : cycles.findIndex(c => c?.id != null && String(c.id) === String(action.cycleId));
          var item = cycles[idx];
          if (item && typeof vm.changeCycle === 'function') vm.changeCycle(item, idx);
        }
      } else if (field === 'qty') {
        var q = Math.max(1, Math.min(Number(value) || 1, Number(vm.calcQtyMax) > 0 ? Number(vm.calcQtyMax) : 999));
        if (railKind === 'f-order') {
          vm.qty = q;
          if (typeof vm.changQty === 'function') vm.changQty();
        } else if (vm.orderData) {
          vm.orderData.qty = q;
          if (typeof vm.changeConfig === 'function') vm.changeConfig();
        }
      } else if (field === 'coupon' || field === 'coupon-remove') couponAction(value, field === 'coupon-remove');
    } catch (e) { /* 模块方法异常：轮询会把实际状态回传父页 */ }
    if (selection !== null && selection !== quoteSelection(vm)) markConfigDirty();
    // Always acknowledge actions, including unchanged quantities and rejected
    // coupons; deduplicated polling alone cannot clear the parent's busy state.
    setTimeout(function () { railPush(true); }, 900);
  }

  function railCanSubmit() {
    var snap = railCollect(false);
    return !!snap && snap.availability === 'ready';
  }

  function railClick(selector) {
    var el = document.querySelector(selector);
    if (el) { el.click(); return true; }
    return false;
  }

  function railFinishSubmission(operation, success, reason) {
    if (railSubmission !== operation) return;
    clearInterval(operation.timer);
    railSubmission = null;
    post(operation.type === 'rail-add' ? 'rail-added' : 'rail-action-result', {
      requestId: operation.id, success: success, failed: !success, reason: reason || '',
    });
  }

  function railObserveCartWrite(response, operation) {
    operation.sent = true;
    function fail(result) {
      var vm = operation.owner;
      if (operation.type === 'rail-save' && railVM === vm && !vm.__cra1Quote?.running
          && (!railSubmission || railSubmission === operation)) {
        // Some native modules clear this flag only after a successful save.
        vm.dataLoading = false;
        railPush(true);
      }
      var status = Number(result?.data?.status ?? result?.status);
      railFinishSubmission(operation, false, status >= 400 && status < 500 ? 'rejected' : 'timeout');
    }
    return response.then(function (result) {
      if (result?.data?.status && Number(result.data.status) !== 200) {
        fail(result);
        throw result;
      }
      return result;
    }, function (error) {
      fail(error?.response ?? error);
      throw error;
    });
  }

  function railSubmit(type, requestId) {
    if (railSubmission) return;
    var vm = railVM;
    var adding = type === 'rail-add';
    var operation = { type: type, id: requestId, owner: vm, timer: null };
    railSubmission = operation;
    if (!railCanSubmit()) {
      if (vm) railPush(true);
      railFinishSubmission(operation, false, 'quote');
      return;
    }
    var started = Date.now();
    var previousMessages = new Set(document.querySelectorAll('.el-message--error'));
    try {
      var common = railKind === 'order-right';
      if (adding) {
        railDoCloseDialog();
        if (!railClick(common ? '.order-right .f-btn .cart' : '.f-order .right .add-cart')) {
          if (common) vm.addCart();
          else vm.handlerCart();
        }
      } else if (type === 'rail-save' && typeof vm.changeCart === 'function') {
        // Saving keeps the original cart position through the module's update API.
        vm.changeCart();
      } else if (type === 'rail-buy') {
        if (!railClick(common ? '.order-right .f-btn .buy-btn' : '.f-order .right .buy, .botton-buy-btn .buy-btn, .botton-buy-btn .buy')) {
          if (common) vm.buyNow(new MouseEvent('click'));
          else vm.submitOrder(new MouseEvent('click'));
        }
      } else {
        railFinishSubmission(operation, false, 'rejected');
      }
    } catch (error) {
      railFinishSubmission(operation, false, 'rejected');
    }
    if (railSubmission !== operation) return;
    operation.timer = setInterval(function () {
      var elapsed = Date.now() - started;
      if (adding && vm.cartDialog === true && document.querySelector('.cartDialog')?.offsetHeight > 0) {
        // Native success is reflected by the parent dialog only.
        vm.cartDialog = false;
        railFinishSubmission(operation, true);
      } else if (!operation.sent && elapsed > 120 && Array.from(document.querySelectorAll('.el-form-item.is-error, .el-message--error')).some(function (el) {
        return el.offsetHeight > 0 && !previousMessages.has(el);
      })) {
        railFinishSubmission(operation, false, 'rejected');
      } else if (elapsed > (type === 'rail-buy' ? 6000 : 30000)) {
        railFinishSubmission(operation, false, 'timeout');
      }
    }, 60);
  }

  function railDoCloseDialog() {
    try {
      if (railVM && railVM.cartDialog === true) { railVM.cartDialog = false; return; }
      var btn = document.querySelector('.cartDialog .dialog-footer button');
      if (btn) btn.click();
    } catch (e) { }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== window.location.origin) return;
    var data = event.data;
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch (e) { return; } }
    if (!data || data.v !== 1 || data.source !== 'cart-parent') return;
    if (String(data.productId) !== String(productId) || data.nonce !== nonce) return;
    if (Number.isSafeInteger(data.editSequence) && ['rail-set','rail-requote','rail-init'].includes(data.type)) {
      if (data.editSequence < railEditSequence) return;
      railEditSequence = data.editSequence;
    }
    if (data.type === 'rail-init') railBoot(true);
    else if (data.type === 'rail-requote') {
      if (railVM?.__cra1Quote?.configStatus === 'error' || railVM?.__cra1Quote?.configRequest) railVM.getConfig();
      else if (railVM?.__cra1Quote?.periodAvailability === 'error') railVM.getCycleList();
      else if (railVM && typeof railVM.changeConfig === 'function') railVM.changeConfig();
    }
    else if (data.type === 'rail-period-location') {
      document.body.classList.toggle('cq-period-in-sidebar', data.inSidebar === true);
    }
    else if (data.type === 'shell-config') {
      // 父页下发壳层配置（v6.5：选配方式标题文本，后台可自定义）
      if (data.tabsTitle) {
        // 以合法 CSS 字符串注入（带 JSON 引号）：content: var(--tabs-title) 裸文本会在
        // 计算值阶段非法（IACVT → content: none，标题消失）；带引号则正常渲染文本本身。
        document.documentElement.style.setProperty('--tabs-title', JSON.stringify(String(data.tabsTitle).slice(0, 20)));
      }
    }
    else if (data.type === 'rail-set') railExec(data);
    else if (['rail-add', 'rail-buy', 'rail-save'].includes(data.type)) railSubmit(data.type, data.requestId);
    else if (data.type === 'rail-close') railDoCloseDialog();
  });

  function railContract(vm) {
    // Native templates may not render their order bar until models/periods
    // arrive. Detect the callable VM contract, not that conditional DOM node.
    if (Array.isArray(vm.cycleList) && vm.params
        && vm.calcTotalPrice !== undefined && typeof vm.handlerCart==='function' && typeof vm.submitOrder==='function') return 'f-order';
    if (Array.isArray(vm.custom_cycles)
        && vm.totalPrice !== undefined && typeof vm.addCart==='function' && typeof vm.buyNow==='function') return 'order-right';
    return '';
  }
  function nativeControls() {
    document.body.classList.remove('rail-bridged');
    document.body.classList.add('rail-native');
    postHeight();
    post('rail-fallback', { message: '请在下方查看价格并完成订购。' });
  }
  function railBoot(force) {
    if (window.__CART_EMBED__.nativeModule === true) { nativeControls(); return; }
    if (new URLSearchParams(location.search).get('native_controls')==='1') { nativeControls(); return; }
    if (railVM && !force) { railStartBridge(); return; }
    var currentVM = railFindVM();
    if (currentVM) {
      railKind = railContract(currentVM);
      if (!railKind) { nativeControls(); return; }
      railVM = currentVM;
      railStartBridge();
      return;
    }
    var waited = 0;
    var t = setInterval(function () {
      var vm = railFindVM();
      if (vm) {
        clearInterval(t);
        railKind = railContract(vm);
        if (!railKind) { nativeControls(); return; }
        railVM = vm;
        railStartBridge();
      } else if ((waited += 400) >= 12000) {
        clearInterval(t);
        // 桥接超时降级：显示模块原生侧栏（v5 卡片形态），父栏同步提示
        document.body.classList.add('rail-fallback');
        postHeight();
        post('rail-fallback', { message: '请在下方查看价格并完成订购。' });
      }
    }, 400);
  }

  // markReady 后启动桥接探测（模块 JS 由系统 header jQuery 机制异步装载）
  var origMarkReady = window.__CART_EMBED__.markReady;
  window.__CART_EMBED__.markReady = function () {
    origMarkReady.call(window.__CART_EMBED__);
    railBoot(false);
  };
})(window);
