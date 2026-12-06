/* Measure the rendered price panel. Detail rows stay mounted during a requote. */
(function (Vue) {
  'use strict';
  if (!Vue || !Vue.directive) return;
  const panels = new WeakMap();

  function mount(panel) {
    if (panel.tagName === 'DIALOG') return;
    const owned = panel.matches('aside.cq-summary');
    const desktop = window.matchMedia(owned ? '(min-width:1025px)' : '(min-width:768px)');
    const toolbar = panel.closest('main')?.querySelector(':scope > .cq-page-toolbar, :scope > .cgs-heading');
    let frame = 0, list = null, button = null, expanded = false, active = false;
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const size = window.ResizeObserver && new ResizeObserver(schedule);
    const changes = new MutationObserver(schedule);

    function clearList() {
      if (!list) return;
      list.removeAttribute('data-cra1-fee-view');
      list.style.removeProperty('--cra1-fee-height');
      list.removeAttribute('tabindex');
      for (const row of list.querySelectorAll('[data-cra1-fee-hidden]')) row.removeAttribute('data-cra1-fee-hidden');
    }
    function measure() {
      frame = 0;
      if (!active || !panel.isConnected || !panel.getClientRects().length) return;
      const inset = toolbar && getComputedStyle(toolbar).position === 'sticky'
        ? Math.ceil((parseFloat(getComputedStyle(toolbar).top) || 0) + toolbar.getBoundingClientRect().height + 12) : null;
      if (inset !== null) panel.style.setProperty('--cra1-quote-top', inset + 'px');
      else panel.style.removeProperty('--cra1-quote-top');
      const stickyTop = parseFloat(getComputedStyle(panel).top) || 0;
      const bounds = panel.getBoundingClientRect();
      const viewport = document.documentElement.clientHeight;
      const stickyRoom = Math.max(1, viewport - stickyTop);
      const room = Math.max(0, viewport - Math.max(stickyTop, bounds.top));
      panel.style.setProperty('--cra1-quote-room', stickyRoom + 'px');

      const next = panel.querySelector('[data-cra1-fee-list]');
      if (next !== list) {
        changes.disconnect();
        clearList();
        list = next;
        expanded = false;
        if (list) changes.observe(list, {childList:true, characterData:true, subtree:true});
      }
      button = panel.querySelector('[data-cra1-fee-toggle]');
      // scrollHeight also measures a panel whose fixed controls alone exceed the viewport.
      const panelHeight = Math.max(bounds.height, panel.scrollHeight + bounds.height - panel.clientHeight);
      const listHeight = list ? list.getBoundingClientRect().height : 0;
      const toggleHeight = button && !button.hidden ? button.offsetHeight : 0;
      const fixed = panelHeight - listHeight - toggleHeight;
      const rows = list ? Array.from(list.children) : [];
      const full = list ? Math.max(listHeight, list.scrollHeight + list.offsetHeight - list.clientHeight) : 0;
      const overflow = !!button && rows.length > 0 && fixed + full > room + 1;
      if (button) button.hidden = !overflow;
      if (!overflow) {
        expanded = false;
        clearList();
        panel.toggleAttribute('data-cra1-short-rail', fixed + full > stickyRoom + 1);
        return;
      }

      const remaining = Math.max(0, room - fixed - button.offsetHeight);
      // On very short screens the controls may themselves need scrolling. Use
      // one scroll area there, so keyboard users can reach both fees and checkout.
      const style = getComputedStyle(list);
      const minimum = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + list.offsetHeight - list.clientHeight;
      const shortRail = fixed + button.offsetHeight + Math.max(minimum, expanded ? Math.min(full, 84) : 0) > stickyRoom;
      panel.toggleAttribute('data-cra1-short-rail', shortRail);
      const top = list.getBoundingClientRect().top - list.scrollTop;
      const ends = rows.map(row => row.getBoundingClientRect().bottom - top);
      const visible = expanded ? rows.length : ends.filter(end => end <= remaining + 0.5).length;
      const height = expanded ? (shortRail ? full : Math.max(Math.min(full, 84), remaining)) : (visible ? ends[visible-1] : 0);
      list.style.setProperty('--cra1-fee-height', (expanded ? Math.floor(height) : Math.ceil(height)) + 'px');
      list.dataset.cra1FeeView = expanded ? 'open' : 'preview';
      if (expanded && height < full) list.tabIndex = 0;
      else list.removeAttribute('tabindex');
      rows.forEach((row, index) => row.toggleAttribute('data-cra1-fee-hidden', index >= visible));
      const label = expanded ? '收起明细' : '查看全部 ' + rows.length + ' 项';
      if (button.textContent !== label) button.textContent = label;
      button.setAttribute('aria-expanded', String(expanded));
    }
    function toggle(event) {
      if (button && event.target.closest('[data-cra1-fee-toggle]') === button) {
        expanded = !expanded;
        if (list) list.scrollTop = 0;
        schedule();
      }
    }
    function stop() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(frame);
      frame = 0;
      size?.disconnect();
      changes.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      panel.removeEventListener('click', toggle);
      clearList();
      if (button) button.hidden = true;
      list = button = null;
      expanded = false;
      panel.removeAttribute('data-cra1-fit-quote');
      panel.removeAttribute('data-cra1-short-rail');
      panel.style.removeProperty('--cra1-quote-top');
      panel.style.removeProperty('--cra1-quote-room');
    }
    function resizeMode() {
      if (!desktop.matches) { stop(); return; }
      active = true;
      panel.setAttribute('data-cra1-fit-quote', '');
      size?.observe(panel);
      if (toolbar) size?.observe(toolbar);
      window.addEventListener('scroll', schedule, {passive:true});
      window.addEventListener('resize', schedule);
      panel.addEventListener('click', toggle);
      schedule();
    }
    desktop.addListener(resizeMode);
    resizeMode();
    panels.set(panel, {
      update() { if (active) schedule(); },
      dispose() { desktop.removeListener(resizeMode); stop(); }
    });
  }

  Vue.directive('cra1-quote-fit', {
    inserted: mount,
    componentUpdated(panel) { panels.get(panel)?.update(); },
    unbind(panel) { panels.get(panel)?.dispose(); panels.delete(panel); }
  });
})(window.Vue);

(function (window, undefined) {
  // The integrated product is already known from the server. Read its native
  // form while the shell mounts, then hand it to that form's first frame.
  function startProductRead() {
    if (!document.currentScript?.hasAttribute('data-cra1-product-entry') || window.__THEME_PREVIEW__ ||
        !window.CRA1Shared?.Request || typeof window.Axios?.get !== 'function') return;
    const product = document.querySelector('[data-cra1-config-product]')?.dataset;
    const id = product?.cra1ConfigProduct;
    if (!/^[1-9]\d*$/.test(id || '')) return;
    function identity() {
      try { return JSON.stringify([localStorage.getItem('jwt'), localStorage.getItem('lang')]); }
      catch (_) { return null; }
    }
    const user = identity();
    if (!user) return;
    const cloud = window.CRA1CloudStart?.id === id && window.CRA1CloudStart.current() ? window.CRA1CloudStart : null;
    if (cloud?.parked) return;
    const config = cloud?.config || window.Axios.get('/product/' + id + '/config_option', {params:{id, flag:false}});
    config.catch(() => {});
    // Only these installed modules request the plain product detail as they
    // initialize. Keep all configurable and pricing requests with the module.
    const detail = ['mf_cloud','remf_cloud'].includes(product.module)
      ? (cloud?.detail || window.Axios.get('/product/' + id, {params:{id}})) : null;
    detail?.catch(() => {});
    function discard() {
      if (window.CRA1TakeProductRead === take) delete window.CRA1TakeProductRead;
      window.removeEventListener('pagehide', discard);
      window.clearTimeout(timer);
    }
    function take(frame, requested) {
      if (id !== requested || frame !== document.querySelector('.cq-page iframe[data-cra1-cart-catalog]')?.contentWindow) return;
      discard();
      if (identity() === user) return {config, cloud, detail:() => identity() === user ? detail : null};
    }
    const timer = window.setTimeout(discard, 15000);
    window.addEventListener('pagehide', discard, {once:true});
    window.CRA1TakeProductRead = take;
  }
  startProductRead();
  function decodeDomainImport(buffer) {
    const bytes = new Uint8Array(buffer);
    let encoding = "utf-8";
    if (bytes[0] === 0xff && bytes[1] === 0xfe) encoding = "utf-16le";
    if (bytes[0] === 0xfe && bytes[1] === 0xff) encoding = "utf-16be";
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch (error) {
      if (encoding !== "utf-8") throw error;
      return new TextDecoder("gb18030", { fatal: true }).decode(bytes);
    }
  }
  function isSellable(item) {
    return !(Number(item.stock_control) === 1 && item.qty <= 0);
  }
  function quoteCents(amount) {
    const text = String(amount ?? '').replace(/,/g, '');
    const cents = Math.round(Number(text) * 100);
    return /^\d+(?:\.\d{1,2})?$/.test(text) && Number.isSafeInteger(cents) ? cents : null;
  }
  function sameQuoteRecord(left, right) {
    const keys = Object.keys(right);
    return left && Object.keys(left).length === keys.length && keys.every(key => left[key] === right[key]);
  }
  function quoteDetails(previous, incoming) {
    const byKey = new Map(previous.map(row => [row.key, row]));
    const counts = new Map();
    const next = [];
    for (const item of incoming) {
      if (!item || !(item.name || item.value)) continue;
      const name = String(item.name || '');
      const occurrence = counts.get(name) || 0;
      counts.set(name, occurrence + 1);
      const key = JSON.stringify([name, occurrence]);
      const row = { key, name, value: String(item.value ?? ''), price: String(item.price ?? '') };
      const prior = byKey.get(key);
      next.push(sameQuoteRecord(prior, row) ? prior : row);
    }
    return next.length === previous.length && next.every((row, i) => row === previous[i]) ? previous : next;
  }
  function catalogPriceAmount(item) {
    if (item.pay_type === "free") return "0.00";
    const discount = item.price_discounted;
    return discount !== null && discount !== undefined && String(discount).trim() !== "" && Number.isFinite(Number(discount)) && Number(discount) >= 0 ? discount : item.price;
  }
  function catalogPriceKnown(item) {
    if (item.pay_type === "free") return true;
    const price = catalogPriceAmount(item);
    if (price === null || price === undefined || String(price).trim() === "" || !Number.isFinite(Number(price)) || Number(price) < 0) return false;
    // A zero catalogue quote may be a module placeholder. Preserve explicit
    // free products and real discounts down to zero.
    return Number(price) > 0 || Number(item.price) > 0 || !(item.module || item.res_module);
  }
  // The native total on some V10 versions is limited or offset by the current page.
  // Locate its last page through the same filtered product API, without fetching the entire group.
  async function visibleCatalogTotal(params, known, isCurrent) {
    const size = params.limit;
    let full = params.page, empty = null;
    const hint = Math.ceil(Number(known.count) / size);
    let probe = Number.isSafeInteger(hint) && hint > full && hint <= 2147483647 ? hint : full + 1;
    const signatures = new Set([known.list.map(item => item.id).join(",")]);
    while (isCurrent()) {
      const result = await productGoods({ ...params, page: probe });
      if (!isCurrent()) return null;
      const rows = result.data?.data?.list;
      if (!Array.isArray(rows) || rows.length > size) throw new Error("Invalid catalogue page");
      if (rows.length) {
        const signature = rows.map(item => item.id).join(",");
        if (signatures.has(signature)) throw new Error("Catalogue pages repeat");
        signatures.add(signature);
        if (rows.length < size) return (probe - 1) * size + rows.length;
        full = probe;
      } else {
        empty = probe;
      }
      if (empty === full + 1) return full * size;
      probe = empty === null ? Math.min(full * 2, 2147483647) : full + Math.floor((empty - full) / 2);
      if (probe <= full) throw new Error("Catalogue page limit reached");
    }
    return null;
  }

  const catalogPager = {
    template: "#cra1-catalog-pager",
    props: { page: Number, pages: Number, busy: Boolean, countError: Boolean },
    data() { return { jump: "" }; },
    computed: {
      numbers() {
        const start = Math.max(1, Math.min(this.page - 1, this.pages - 2));
        return Array.from({ length: Math.min(3, this.pages) }, (_, index) => start + index);
      },
    },
    watch: { page() { this.jump = ""; }, pages() { this.jump = ""; } },
    methods: {
      submit() {
        const target = Number(this.jump);
        if (Number.isInteger(target) && target >= 1 && target <= this.pages) {
          this.$emit("choose", target);
          this.jump = "";
        }
      },
    },
  };

  const catalogCard = {
    template: "#cra1-catalog-card",
    props: {
      item: { type: Object, required: true },
      sections: { type: Array, required: true },
      currency: { type: Object, required: true },
      selected: Boolean,
      configureHref: String,
    },
    computed: {
      sellable() { return isSellable(this.item); },
      showStock() {
        return this.sections.includes("stock") && Number(this.item.stock_control) === 1
          && this.item.qty != null && this.item.qty !== "";
      },
      priceKnown() { return catalogPriceKnown(this.item); },
      priceAmount() { return catalogPriceAmount(this.item); },
      displaySections() {
        const blocks = this.sections.filter(key => key !== "stock");
        if (!blocks.includes("price")) blocks.push("configure");
        return blocks;
      },
    },
  };
  function measurePhoneDock(el) {
    const height = el.offsetHeight;
    if (height) el.ownerDocument.documentElement.style.setProperty("--cq-phone-dock-height", height + "px");
  }
  // The catalog API has already been parsed. Keep these one-use reads for the
  // root Vue instance while the browser parses the template and shell scripts.
  const initialGroups = new Map();
  if (document.currentScript?.hasAttribute('data-cra1-catalog-entry') && !window.__THEME_PREVIEW__ && window.Axios
      && typeof productGroupFirst === 'function' && typeof productGroupSecond === 'function') {
    const capture = (key, load) => {
      const task = load();
      task.catch(() => {});
      initialGroups.set(key, task);
      return task;
    };
    const first = capture('first', () => productGroupFirst());
    const query = new URLSearchParams(window.location.search);
    const hint = query.get('fpg_id');
    if (/^[1-9][0-9]*$/.test(hint || '')) {
      capture(Number(hint), () => productGroupSecond(Number(hint)));
    } else if (!hint && !query.get('product_id') && !query.get('change')) {
      // The normal catalogue opens the first group returned by V10. Start that
      // group's own read while the shell mounts, with the usual one-use handoff.
      first.then(response => {
        const id = Number(response?.data?.data?.list?.[0]?.id);
        if (Number(response?.data?.status) === 200 && Number.isSafeInteger(id) && id > 0) {
          capture(id, () => productGroupSecond(id));
        }
      }).catch(() => {});
    }
  }
  function initialGroupRead(key, load) {
    const task = initialGroups.get(key);
    initialGroups.delete(key);
    return task || load();
  }
  function mountCart() {
    const template = document.querySelector(".cart-page--flat") || document.querySelector("[data-cra1-config-product]");
    if (!template || template.__vue__) return;
    const productPage = !!template.dataset?.cra1ConfigProduct;
    const grid = template.dataset?.catalogGrid;
    const initialGrid = grid ? JSON.parse(grid) : null;
    Vue.prototype.lang = window.lang;
    new Vue({
      directives: {
        cloudFrame: {
          inserted(el, binding, vnode) {
            const page = vnode.context;
            const start = window.CRA1CloudStart?.parked;
            if (!start || start.src !== page.embedSrc) return page.reloadConfig();
            const frame = start.frame;
            frame.title = page.selectedProduct.name + ' 配置';
            frame.addEventListener('load',page.onFrameLoad);
            page.__earlyFormEvents = start.attach(el);
            if (frame.contentDocument?.readyState === 'complete') page.$nextTick(page.onFrameLoad);
          },
          componentUpdated(el, binding, vnode) {
            const frame = el.firstElementChild, page = vnode.context;
            if (!frame) return;
            const loading = page.configState === 'loading';
            frame.classList.toggle('is-loading',loading);
            frame.style.height = loading ? '' : page.frameHeight + 'px';
          },
        },
        phoneDockSize: {
          inserted(el) {
            measurePhoneDock(el);
            if (typeof ResizeObserver === "function") {
              el.__phoneDockObserver = new ResizeObserver(() => measurePhoneDock(el));
              el.__phoneDockObserver.observe(el, { box: "border-box" });
            }
          },
          componentUpdated(el) {
            if (!el.__phoneDockObserver) measurePhoneDock(el);
          },
          unbind(el) {
            el.__phoneDockObserver?.disconnect();
            el.ownerDocument.documentElement.style.removeProperty("--cq-phone-dock-height");
          },
        },
        cartDescription: {
          inserted(el, binding, vnode) {
            const page = vnode.context;
            el.__cartDescription = window.CRA1Shared?.CartDescription?.mount(el, binding.arg, mode => {
              if (binding.arg === "catalog") page.topDescriptionMode = mode;
              if (binding.arg === "group") page.groupDescriptionMode = mode;
            });
            el.__cartDescription?.select(binding.value);
          },
          update(el, binding) {
            if (binding.value !== binding.oldValue) el.__cartDescription?.select(binding.value);
          },
          unbind(el) {
            el.__cartDescription?.stop();
            delete el.__cartDescription;
          },
        },
      },
      components: {
        asideMenu,
        topMenu,
        ...(productPage ? {} : { scrollText, discountCode, eventCode, "cra1-catalog-card": catalogCard, "cra1-catalog-pager": catalogPager }),
      },
      beforeCreate() {
        // Keep the plugin's live link and handlers outside Vue's template compilation.
        this.__stockEntry = template.querySelector("#cr-stock-subscribe-entry");
        this.__stockEntry?.remove();
      },
      created() {
        this.__cartPopSequence = 0;
        if (productPage) {
          this.urlProductId = Number(template.dataset.cra1ConfigProduct);
          this.initializeProductEntry();
          this.beginConfiguration({ id: this.urlProductId, name: template.dataset.name, module: template.dataset.module });
          window.__CRA1_CART_SNAPSHOT_PROMISE__?.then(snapshot => {
            if (!this._isDestroyed && snapshot?.content?.goodslist?.copy?.tabs_title) {
              this.railTabsTitle = snapshot.content.goodslist.copy.tabs_title;
            }
          });
          return;
        }
        if (!window.__THEME_PREVIEW__) this.recordCartEntry("replace", window.location.href);
        window.addEventListener("scroll", this.scrollBottom);
        // 监听 页面点击事件 用于关闭 isShowSuffixBox
        this.__closeSuffix = (e) => {
          const classNameArr = [
            "suffix-list",
            "suffix-box",
            "suffix-item",
            "suffix-item suffix-active",
            "el-icon-arrow-down select-btn",
          ];
          if (!classNameArr.includes(e.target.className)) {
            this.isShowSuffixBox = false;
          }
        };
        document.addEventListener("click", this.__closeSuffix);

        this.getCommonData();
        // 购物车主题后台文案（cra1admin cart 配置域公开快照；拉取失败走多语言默认）
        if (window.__CRA1_CART_SNAPSHOT_PROMISE__) {
          // Category requests may start immediately. Only pagination needs the grid settings.
          const settings = window.__CRA1_CART_SNAPSHOT_PROMISE__.catch(() => null).then(snap => {
            const gl = snap?.content?.goodslist;
            if (!gl || this._isDestroyed) return;
            const copy = gl.copy || {};
            if (copy.title) this.pageTitle = copy.title;
            if (copy.subtitle) this.pageSubtitle = copy.subtitle;
            if (Object.prototype.hasOwnProperty.call(copy, 'card_title')) this.cardTitle = copy.card_title;
            if (copy.tabs_title) this.railTabsTitle = copy.tabs_title;
            if (copy.show_desc === false) this.showGroupDesc = false;
            if (gl.grid && typeof gl.grid === "object") this.gridConf = { ...initialGrid, ...gl.grid };
            if (Array.isArray(gl.card_sections)) {
              const enabled = gl.card_sections.filter(s => s && s.enabled !== false).map(s => s.key);
              this.cardSections = enabled;
            }
            if (gl.config_panel && typeof gl.config_panel === "object") {
              this.configPanel = gl.config_panel;
              if (!this.selectedProductId) this.configOpen = gl.config_panel.default_open !== false;
            }
            this.defaultProductId = Number(gl.default_selection?.product_id) || 0;
          });
          settings.then(() => {
            if (this._isDestroyed) return;
            this.cartConfigReady = true;
            if (!this.goodSLoading && !this.selectedProductId) this.applyDefaultSelection(this.goodsList);
          });
        }

        this.fpg_id = this.getQuery("fpg_id") * 1;
        this.spg_id = this.getQuery("spg_id") * 1;
        this.urlProductId = this.getQuery("product_id") * 1 || 0;
        this.initializeProductEntry();
        this.host_id = this.getQuery("host_id") * 1;
        this.domainInput = this.getQuery("domain") || "";
        this.initData();
      },
      mounted() {
        this.$watch("cartDocumentTitle", title => { document.title = title; }, { immediate: true });
        this.placeStockEntry();
        const stockHook = document.querySelector("script[data-stock-cart][data-member-url]");
        if (stockHook && !this.__stockEntry) {
          stockHook.addEventListener("load", this.placeStockEntry, { once: true });
          this.$once("hook:beforeDestroy", () => stockHook.removeEventListener("load", this.placeStockEntry));
        }
        // 融合页：消息桥 / 历史状态 / 视口监听
        this.__embedHandler = (e) => this.handleEmbedMessage(e);
        this.__popHandler = () => this.handlePopState();
        this.__viewportHandler = () => this.handleViewportChange();
        // v6.6：其他标签页加购时（storage 跨页广播）同步顶栏角标
        this.__cartStorageHandler = (e) => {
          if (e.key === "cartNum") this.refreshTopCart();
        };
        window.addEventListener("message", this.__embedHandler);
        if (this.__earlyFormEvents) {
          this.__earlyFormEvents.forEach(this.__embedHandler);
          this.__earlyFormEvents = null;
        }
        if (!productPage) window.addEventListener("popstate", this.__popHandler);
        window.addEventListener("resize", this.__viewportHandler);
        window.addEventListener("storage", this.__cartStorageHandler);
        this.$data.__viewportW = window.innerWidth;
        this.$el.hidden = false;
        const startup = document.getElementById("cra1-cart-startup");
        if (startup) startup.hidden = true;
        if (productPage) return;
        let addons = [];
        try {
          const value = JSON.parse(document.documentElement.getAttribute("addons_js") || "[]");
          if (Array.isArray(value)) addons = value;
        } catch (_) { /* The product catalogue can load without optional promotions. */ }
        const arr = addons.map((item) => item?.name);
        if (arr.includes("EventPromotion")) {
          // 开启活动满减
          this.isShowFull = true;
        }
        // 是否开启优惠码
        this.hasDiscount = arr.includes("PromoCode");
        // 是否开启用户等级
        this.isShowLevel = arr.includes("IdcsmartClientLevel");
      },
      destroyed() {
        document.removeEventListener("click", this.__closeSuffix);
        window.removeEventListener("scroll", this.scrollBottom);
        window.removeEventListener("message", this.__embedHandler);
        window.removeEventListener("popstate", this.__popHandler);
        window.removeEventListener("resize", this.__viewportHandler);
        window.removeEventListener("storage", this.__cartStorageHandler);
        clearTimeout(this.embedTimer);
      },
      data() {
        return {
          __viewportW: window.innerWidth,
          standaloneProductPage: productPage,
          catalogSwitcherReady: false,
          isShowView: false,
          // 购物车主题后台文案（快照合并；空 = 多语言默认）
          pageTitle: "",
          pageSubtitle: "",
          cardTitle: "产品型号", // 卡片区标题（快照 card_title，后台可设；空串隐藏）
          railTabsTitle: "选配方式", // 选配方式标题（快照 tabs_title，后台可设）
          showGroupDesc: true,
          // ---- 融合页：商品选择 + 下方配置区 ----
          navFirstLabel: "",   // v10 一级导航名称（/console/v1/common）
          navSecondLabel: "",  // v10 二级导航名称
          selectedProductId: 0,
          selectedProduct: null,
          featuredCatalogItem: null,
          nativeProductIds: [], // The config response can contradict the catalog module hint.
          entryProductId: 0, // URL 配置及购物车编辑数据只属于进入时的商品
          entryCartEdit: false,
          configState: "idle", // idle | loading | ready | error
          initialRegions: [],
          firstRegionKey: "",
          initialRegionLocked: false,
          initialCloudForm: false,
          useStartedFrame: false,
          moduleSelectionRequestId: 0,
          configErrorText: "",
          embedNonce: "",
          embedDirty: false,
          embedSeq: 0,         // 每次创建 iframe 自增，校验迟到消息
          frameHeight: 320,
          // ---- 价格计算器（v6）：桥接状态与数据 ----
          railState: "idle", // idle | bridged | fallback
          quoteOpen: false,
          quoteSheet: "fees",
          railHasQuote: false,
          phoneQtyDraft: null,
          railBillingType: "",
          railEditSequence: null,
          railLoading: false,
          railSubmission: null,
          railAvailability: "loading",
          railConfigStatus: "",
          railDurationRequired: true,
          railDurations: [],
          railDurationId: 0,
          railQty: { allow: false, min: 1, max: 999, cur: 1 },
          railPrice: { currency: "", suffix: "", calcText: "", originText: "", hasDiscount: false },
          railDifference: '',
          railChangedRows: [],
          railPreview: [], // 当前配置明细（桥接 preview）
          railCoupon: "",
          railCouponApplied: "",
          railCouponBusy: false,
          phoneCouponMessage: "",
          railFallbackText: "",
          gridConf: initialGrid,
          cardSections: null, // 快照 v2：卡片展示区块（顺序+显隐）
          cartConfigReady: !window.__CRA1_CART_SNAPSHOT_PROMISE__,
          defaultProductId: 0,
          configOpen: true,
          configPanel: null,   // 快照 v2：{default_open, sticky_summary}
          urlProductId: 0,
          productLinkNotice: "",
          productLinkRetry: false,
          selectionConfirmPending: false,
          cartPickerKind: "first",
          cartPickerOpen: false,
          searchValue: "", // 搜索内容
          searchLoading: false,
          topDescriptionMode: "none",
          groupDescriptionMode: "none",
          select_first_obj: {
            id: "", // 一级分组ID
            type: "", // 一级分组类型
          }, // 选中的一级分类对象
          select_second_obj: {
            id: "", // 二级分组ID
            type: "", // 二级分组类型
            description: "", // 二级分组描述
          }, // 选中的一级分类对象
          first_group_list: [], // 一级分类数组
          second_group_list: [], // 二级分类数组
          browseFirstId: 0,
          catalogGroupFolded: false,
          browseChildren: [],
          browsePending: false,
          browseFailed: false,
          browseRequestId: 0,
          catalogKeyword: "",
          catalogTotal: null,
          catalogPage: 1,
          catalogCountError: false,
          commonData: {},
          scrollDisabled: false,
          manualCatalogPage: false,
          secondLoading: false, // 二级分类加载
          goodSLoading: false,
          catalogError: "",
          catalogRetry: "initial",
          goodsListRequestId: 0, // 商品列表请求序号,用于忽略过期响应
          secondGroupRequestId: 0, // 二级分组请求序号,用于忽略过期响应
          goodsParmas: {
            keywords: "", // 关键字,搜索范围:商品ID,商品名,描述
            id: "", // 二级分组ID
            page: 1, // 页数
            limit: 12, // 每页条数（快照 v2 rows_per_load×列数 会覆盖）
          },
          goodsList: [], // 商品列表数组
          regType: "1",
          domainInput: "",
          selectSuffix: "",
          isAllCheck: false,
          isShowFull: false,
          suffixList: [],
          domainList: [],
          isSearching: false,
          isShowSuffixBox: false,
          carList: [],
          checkList: [],
          product_id: "",
          isCarLoading: false,
          domainCartError: '',
          domainCartRevision: '',
          domainCartRead: 0,
          domainCartSaving: false,
          isIndeterminate: false,
          isBatchIndeterminate: false,
          isBatchAllCheck: false,
          batchLoading: false,
          addAllLoading: false,
          textarea2: "",
          batchCheckGroup: [],
          availList: [],
          unavailList: [],
          faillList: [],
          activeNames: [],
          domainConfig: {},
          domainConfigState: "idle",
          domainSettingsRequestId: 0,
          domainSearchRequestId: 0,
          domainBatchRequestId: 0,
          domainEntryPending: true,
          lastDomainSearch: null,
          isShowUpload: false,
          fileName: "",
          fileDomains: [],
          fileReading: false,
          fileError: "",
          /* 传参搜索 */
          fpg_id: "",
          spg_id: "",
          host_id: "",
          isShowFilrer: false,
          selectFilterSuffix: [],
          // #region SSL 证书相关数据
          sslLoading: false,             // 产品列表加载状态
          sslListRequestId: 0,
          sslBrands: [],                 // 品牌列表
          sslCertTypes: [],              // 可用证书类型列表
          sslProducts: [],               // 产品列表
          sslSelectedProduct: null,      // 当前选中的产品
          sslSelectedProductId: null,    // 当前选中的产品ID（用于radio）
          sslDomainType: 'single',       // 域名类型: single/multi/wildcard/ip
          sslCertType: 'DV',             // 证书类型: DV/OV/EV
          sslBrandId: null,              // 品牌ID
          sslSanCount: 0,                // 多域名数量
          sslWildcardCount: 0,           // 通配符数量
          sslYears: 1,                   // 订购年限
          sslQty: 1,                     // 订购数量
          // SSL 价格相关
          sslTotalPrice: 0,              // 原价
          sslCalcTotalPrice: 0,          // 折后总价
          sslDiscount: 0,                // 优惠码折扣
          sslLevelNum: 0,                // 等级折扣
          sslEventDiscount: 0,           // 活动折扣
          sslLoadingPrice: false,        // 价格计算加载状态
          sslQuoteRequest: 0,
          sslQuoteReady: false,
          sslQuoteError: "",
          sslQuoteSelection: "",
          sslPromo: {                    // 优惠参数
            scene: "new",
            promo_code: "",
            billing_cycle_time: "",
            event_promotion: "",
          },
          sslEventData: {                // 活动数据
            id: "",
            discount: 0,
          },
          sslPreview: [],                // 配置费用明细
          hasDiscount: false,            // 是否开启优惠码插件
          isShowLevel: false,            // 是否开启用户等级插件
          isShowFull: false,             // 是否开启活动插件
          // 固定选项
          domainTypeOptions: [
            { label: lang.ssl_text_single, value: 'single' },
            { label: lang.ssl_text_multi, value: 'multi' },
            { label: lang.ssl_text_wildcard, value: 'wildcard' },
            { label: 'IP', value: 'ip' }
          ],
          certTypeOptions: [
            { label: 'DV', value: 'DV' },
            { label: 'OV', value: 'OV' },
            { label: 'EV', value: 'EV' }
          ],
          // #endregion
        };
      },
      filters: {
        formateTime(time) {
          if (time && time !== 0) {
            return formateDate(time * 1000);
          } else {
            return "--";
          }
        },
      },
      computed: {
        cartPageName() {
          return String(this.selectedProduct?.name || "").trim()
            || String(this.catalogFilters.second.current?.name || "").trim()
            || this.pageTitle || lang.new_goods || "商品列表";
        },
        cartDocumentTitle() {
          const site = String(this.commonData.website_name || window.CRA1Shared?.Runtime?.common()?.website_name || "").trim();
          return site && site !== this.cartPageName ? this.cartPageName + "-" + site : this.cartPageName;
        },
        quoteCompact() { return this.viewportW <= 1024; },
        quotePhone() { return this.viewportW < 768; },
        currentRailCycle() { return this.railDurations.find(row => row.id === this.railDurationId); },
        phoneQtyValue() { return this.phoneQtyDraft ?? String(this.railQty.cur); },
        phoneQtyInvalid() {
          const value = Number(this.phoneQtyValue);
          return !/^\d+$/.test(this.phoneQtyValue) || !Number.isSafeInteger(value) || value < this.railQty.min || value > this.railQty.max;
        },
        phoneQuoteReady() { return this.railAvailability === "ready" && this.phoneQtyDraft === null; },
        phoneAmountText() {
          if (this.phoneQtyInvalid) return "检查数量";
          if (this.phoneQuoteReady) return this.railPrice.currency + this.railPrice.calcText + this.railPrice.suffix;
          return { error:"报价失败", unavailable:"暂无可用周期", "select-period":"请选择周期" }[this.railAvailability] || "正在计算…";
        },
        phoneCycleLabel() {
          if (!this.railDurationRequired) return this.railBillingType === "free" ? "免费" : "一次性付费";
          if (this.currentRailCycle) return this.currentRailCycle.name;
          return this.railAvailability === "unavailable" ? "暂无周期" : this.railAvailability === "loading" ? "正在读取" : "选择周期";
        },
        phoneBuyLabel() {
          if (this.railSubmission && this.railSubmission.type !== "rail-add") return "正在提交";
          return this.isEditingCartItem ? "保存修改" : (this.lang.product_buy_now || "立即购买");
        },
        phoneCycleRows() {
          // A monthly reference is a one-item comparison, never a checkout total.
          const ready = this.phoneQuoteReady;
          return this.railDurations.map(cycle => {
            const selected = cycle.id === this.railDurationId;
            let monthly = cycle.monthlyReference;
            if (!monthly && ready && selected && cycle.months > 0) {
              const cents = quoteCents(this.railPrice.calcText);
              if (cents !== null) monthly = (cents / 100 / this.railQty.cur / cycle.months).toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2});
            }
            return { ...cycle, monthly: ready && monthly ? this.railPrice.currency + monthly + this.railPrice.suffix : "",
              payable: ready && selected ? this.phoneAmountText : "" };
          });
        },
        desktopRailPeriod() {
          return !this.quoteCompact && this.railState === "bridged" && (this.railDurationRequired
            ? this.railDurations.length > 0 : ["free","onetime"].includes(this.railBillingType));
        },
        quotePurchasable() {
          return this.configState === "ready" && this.railState === "bridged" && !this.railLoading && !this.railSubmission && this.railAvailability === "ready"
            && (!this.quotePhone || this.phoneQtyDraft === null);
        },
        railDiscountText() {
          if (this.railAvailability !== 'ready') return '';
          const original = quoteCents(this.railPrice.originText);
          const payable = quoteCents(this.railPrice.calcText);
          if (original === null || payable === null || original <= payable) return '';
          return ((original - payable) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        },
        railStatusText() {
          if (this.configState === "error") return this.configErrorText || "商品配置暂时无法加载，请重试。";
          if (this.railAvailability === "ready") return "";
          if (this.railAvailability === "loading" && this.railConfigStatus === "loading") return "正在读取商品配置…";
          if (this.railAvailability === "loading" && this.railHasQuote && this.railPreview.length) return "正在更新报价，明细暂为上次结果。";
          if (this.railAvailability === "select-period") return "请选择当前配置可用的计费周期。";
          if (this.railAvailability === "error") {
            if (this.railConfigStatus === "error") return "商品配置暂时无法读取，请重试。";
            return this.railDurationRequired && !this.railDurations.length ? "计费周期暂时无法读取，请重试。" : "配置费用计算失败，请重试。";
          }
          if (this.railAvailability === "unavailable") return "当前配置暂无可用订购周期，请调整配置或选择其他商品。";
          return this.railDurationRequired && !this.railDurations.length ? "正在加载订购周期…" : "正在计算配置费用…";
        },
        // 当前类型：'normal' | 'domain' | 'ssl'
        currentType() {
          const type = this.select_second_obj.type;
          return type || 'normal';
        },
        // 是否为普通商品类型
        isNormal() {
          return this.currentType === 'normal';
        },
        // 是否为域名类型
        isDomain() {
          return this.currentType === 'domain';
        },
        // 是否为SSL类型
        isSsl() {
          return this.currentType === 'ssl';
        },
        // ---- 融合页：受控响应式网格（快照 v2；缺省回落自适应规则） ----
        isMobileCart() { return this.viewportW <= 1024; },
        displayedFirstId() { return this.browseFirstId || this.select_first_obj.id; },
        expandedCategoryId() { return this.catalogGroupFolded ? 0 : Number(this.displayedFirstId); },
        displayedChildren() {
          return Number(this.displayedFirstId) === Number(this.select_first_obj.id) ? this.second_group_list : this.browseChildren;
        },
        usesCatalogPages() { return this.isNormal && this.gridConf?.loading_mode === "pagination"; },
        catalogPages() { return this.catalogTotal === null ? null : Math.ceil(this.catalogTotal / this.goodsParmas.limit); },
        catalogCountText() {
          if (this.catalogError || !this.select_second_obj.id || (this.goodSLoading && !this.goodsList.length)) return "";
          if (this.usesCatalogPages) return this.catalogTotal === null ? "" : this.catalogTotal + " 款商品";
          return this.scrollDisabled ? this.goodsList.length + " 款商品" : "已显示 " + this.goodsList.length + " 款";
        },
        catalogFilters() {
          return {
            first: {
              label: this.navFirstLabel || "一级分类",
              icon: "category_primary",
              options: this.first_group_list,
              current: this.first_group_list.find(item => Number(item.id) === Number(this.select_first_obj.id)),
              placeholder: "请选择一级分类",
              disabled: !this.first_group_list.length,
            },
            second: {
              label: this.navSecondLabel || "二级分类",
              icon: "category_secondary",
              options: this.second_group_list,
              current: this.second_group_list.find(item => Number(item.id) === Number(this.select_second_obj.id)),
              placeholder: this.secondLoading ? "正在加载分类…" : "暂无二级分类",
              disabled: this.secondLoading || !this.second_group_list.length,
            },
          };
        },
        activeCatalogFilter() { return this.catalogFilters[this.cartPickerKind]; },
        cartPickerTitle() {
          return this.activeCatalogFilter ? "选择" + this.activeCatalogFilter.label : "选择分类";
        },
        catalogCards() {
          if (this.usesCatalogPages) return this.goodsList;
          const selected = this.selectedProduct;
          if (!selected || this.goodsParmas.keywords.trim() ||
            this.goodsList.some(item => Number(item.id) === Number(selected.id))) {
            return this.goodsList;
          }
          // Keep a directly linked model visible even when it is outside the first page.
          return [selected, ...this.goodsList];
        },
        featuredProduct() {
          if (!this.isMobileCart || !this.featuredCatalogItem || this.goodsParmas.keywords.trim()) return null;
          const product = this.goodsList.find(item => Number(item.id) === Number(this.featuredCatalogItem.id)) || this.featuredCatalogItem;
          return isSellable(product) ? product : null;
        },
        viewportW() {
          return this.$data.__viewportW || (typeof window !== "undefined" ? window.innerWidth : 1440);
        },
        currentColumns() {
          const g = this.gridConf || {};
          const w = this.viewportW;
          if (w <= 360) return 1;
          if (w < 768) return g.mobile_columns || 1;
          if (w <= 1024) return g.tablet_columns || 2;
          return g.desktop_columns || 3;
        },
        gridStyle() {
          const n = this.currentColumns;
          if (!n || n < 1) return "";
          return { "--cart-cols": String(n) };
        },
        limitFromGrid() {
          const g = this.gridConf || {};
          const mobile = this.isMobileCart;
          const size = Number(mobile ? g.mobile_page_size : g.desktop_page_size);
          if (Number.isInteger(size) && size >= 1 && size <= 100) return size;
          // Old public snapshots may still describe batches in rows.
          if (g.rows_per_load) {
            const columns = mobile ? (g.mobile_columns || 1) : (g.desktop_columns || 3);
            return Math.min(24, Math.max(1, Math.min(6, Number(g.rows_per_load) || 3)) * columns);
          }
          return mobile ? 6 : 12;
        },
        catalogLayout() {
          return { size: this.limitFromGrid, mobile: this.isMobileCart, mode: this.gridConf?.loading_mode || "ajax" };
        },
        embedSrc() {
          if (!this.selectedProductId || this.configState === "error") return "";
          if(window.__THEME_PREVIEW__){const u=new URL(window.location.href);u.searchParams.set('part','goods');u.searchParams.set('id','1');u.searchParams.set('embed','1');u.searchParams.set('embed_nonce',this.embedNonce);return u.pathname+u.search;}
          if (!this.isThemedProduct(this.selectedProduct)) return "";
          const url = this.productConfigUrl("/cart/goods_embed.htm", this.selectedProductId);
          if (this.initialCloudForm) url.searchParams.set("cra1_cloud_start", "1");
          url.searchParams.set("embed", "1");
          url.searchParams.set("embed_nonce", this.embedNonce);
          // V10 module parsers decode percent escapes, but do not decode '+' spaces.
          return url.pathname + url.search.replace(/\+/g, "%20");
        },
        isEditingCartItem() {
          return this.entryCartEdit && Number(this.selectedProductId) === this.entryProductId;
        },
        orderedSections() {
          if (Array.isArray(this.cardSections)) {
            return this.cardSections.slice();
          }
          return ['desc', 'tags', 'stock', 'promo', 'price'];
        },
        // ---- 商品描述安全预览：仅保留白名单标签与协议 ----
        sanitizeDescription() {
          return (html) => this.sanitizeHtml(html);
        },
        // 计算购物车选中的商品的总价
        domainPanelKey() { return !productPage && this.isDomain ? this.domainScopeKey() : ''; },
        domainTotals() {
          const rows = this.carList, selected = this.checkList;
          return window.CRA1Shared?.DomainCart?.summary(rows, selected) || null;
        },
        totalMoneyCalc() { return this.domainTotals?.payable ?? null; },
        originalPrice() { return this.domainTotals?.original.toFixed(2); },
        domainCanContinue() {
          return !!this.domainCartRevision && !this.isCarLoading && !this.domainCartSaving &&
            !this.domainCartError && this.checkList.length > 0 && this.totalMoneyCalc !== null;
        },
        batchCanAdd() {
          const selected = new Set(this.batchCheckGroup);
          const adding=this.availList.filter(item => selected.has(item.name) && !this.isAddCart(item));
          return adding.length > 0 && adding.every(item => !item.priceLoading && item.priceArr.length);
        },
        showDomainList() {
          return (
            this.domainList.filter((item) => {
              return (
                item.avail === 0 ||
                item.avail === 1
              );
            }) || []
          );
        },
        // 是否登录
        isLogin() {
          return window.localStorage.jwt ? true : false;
        },
        domainBatchLimit() {
          const limit = Number(this.domainConfig.number_limit);
          return Number.isSafeInteger(limit) && limit > 0 ? limit : 500;
        },
        calcDomainList() {
          if (this.selectFilterSuffix.length === 0) {
            return this.showDomainList;
          } else {
            return this.showDomainList.filter((item) => {
              return this.selectFilterSuffix.includes(
                this.getDomainSuffix(item.name).suffix
              );
            });
          }
        },
        fillterDomainSuffix() {
          // 根据域名后缀分类
          return [
            ...new Set(
              this.showDomainList.map((item) => {
                return this.getDomainSuffix(item.name).suffix;
              })
            ),
          ];
        },
        showOriginal() { return (this.domainTotals?.discount || 0) > 0; },
      },
      methods: {
        placeStockEntry() {
          const slot = this.$refs.stockEntrySlot;
          const entry = this.__stockEntry || this.$el.querySelector("#cr-stock-subscribe-entry");
          if (entry && slot) {
            this.__stockEntry = entry;
            if (entry.parentNode !== slot) slot.appendChild(entry);
          }
        },
        // #region SSL 证书相关方法
        // 获取 SSL 品牌列表
        async getSslBrands() {
          const category = this.secondGroupRequestId;
          try {
            const res = await brandList();
            if (category !== this.secondGroupRequestId || !this.isSsl) return;
            this.sslBrands = res.data.data.list || [];
            // 默认选中第一个品牌
            if (this.sslBrands.length > 0) {
              this.sslBrandId = this.sslBrands[0].id;
            }
            // 获取产品列表
            this.getSslProducts();
          } catch (error) {
            if (category === this.secondGroupRequestId && this.isSsl) this.$message.error(lang.ssl_get_brands_failed || '证书品牌暂时无法读取，请重试。');
          }
        },
        // 获取 SSL 产品列表
        async getSslProducts() {
          const request = ++this.sslListRequestId;
          const category = this.secondGroupRequestId;
          const current = () => request === this.sslListRequestId && category === this.secondGroupRequestId && this.isSsl;
          this.sslLoading = true;
          this.sslQuoteReady = false;
          this.sslSelectedProduct = null;
          this.sslQuoteRequest++;
          try {
            const params = {
              cert_type: this.sslCertType,
              brand_id: this.sslBrandId,
              domain_type: this.sslDomainType,
            };
            const res = await sslProductList(params);
            if (!current()) return;
            const data = res.data.data;
            this.sslProducts = data.products || [];
            this.sslCertTypes = data.cert_types || [];
            this.sslBrands = data.brands || this.sslBrands;
            // 默认选中第一个产品
            if (this.sslProducts.length > 0) {
              this.selectSslProduct(this.sslProducts[0]);
            } else {
              this.sslSelectedProduct = null;
              this.sslSelectedProductId = null;
            }
          } catch (error) {
            if (current()) this.$message.error(lang.ssl_get_products_failed || '证书商品暂时无法读取，请重试。');
          } finally {
            if (current()) this.sslLoading = false;
          }
        },
        // 选择 SSL 产品
        selectSslProduct(product) {
          this.sslSelectedProduct = product;
          this.sslSelectedProductId = product?.id || null;
          // 初始化计数器
          const minSan = product?.min_san_count || 0;
          const showSan = product?.support_standard === 1 && product?.support_san === 1;
          const showWildcard = product?.support_wildcard === 1;
          if (showSan) {
            // 显示多域名时，min_san_count 赋给 sslSanCount
            this.sslSanCount = minSan;
            this.sslWildcardCount = 0;
          } else if (showWildcard) {
            // 不显示多域名但显示通配符时，min_san_count 赋给 sslWildcardCount
            this.sslSanCount = 0;
            this.sslWildcardCount = minSan;
          } else {
            // 都不显示时，都设为0
            this.sslSanCount = 0;
            this.sslWildcardCount = 0;
          }
          // 默认选中第一个年限
          if (product?.prices && product.prices.length > 0) {
            this.sslYears = product.prices[0].years;
          }
          // 重置优惠码和活动
          this.sslPromo.promo_code = "";
          this.sslPromo.event_promotion = "";
          this.sslEventData.id = "";
          this.sslDiscount = 0;
          this.sslEventDiscount = 0;
          // 重置价格，避免旧价格影响活动插件计算
          this.sslTotalPrice = 0;
          this.sslCalcTotalPrice = 0;
          // 延迟计算价格，避免和 event-code 组件的 billing_cycle_time 变化冲突
          this.$nextTick(() => {
            this.calcSslPrice();
          });
        },
        // 通配符数量变化
        handleWildcardChange(val) {
          const product = this.sslSelectedProduct;
          if (!product) return;
          const minSanCount = product.min_san_count || 0;
          const maxDomain = product.max_domain || 0;
          const showSan = product.support_standard === 1 && product.support_san === 1;
          const total = val + this.sslSanCount;
          if (showSan) {
            // san 支持时，此消彼长
            if (total < minSanCount) {
              const need = minSanCount - val;
              this.sslSanCount = Math.min(need, maxDomain);
            }
          } else {
            // san 不支持时，wildcard 不能低于 min_san_count
            if (val < minSanCount) {
              this.sslWildcardCount = minSanCount;
            }
          }
          // 重置价格后重新计算，避免活动插件使用旧价格
          this.sslTotalPrice = 0;
          this.$nextTick(() => {
            this.calcSslPrice();
          });
        },
        // 多域名数量变化
        handleSanChange(val) {
          const product = this.sslSelectedProduct;
          if (!product) return;
          const minSanCount = product.min_san_count || 0;
          const maxDomain = product.max_domain || 0;
          const showWildcard = product.support_wildcard === 1;
          const total = val + this.sslWildcardCount;
          if (showWildcard) {
            // wildcard 支持时，此消彼长
            if (total < minSanCount) {
              const need = minSanCount - val;
              this.sslWildcardCount = Math.min(need, maxDomain);
            }
          } else {
            // wildcard 不支持时，san 不能低于 min_san_count
            if (val < minSanCount) {
              this.sslSanCount = minSanCount;
            }
          }
          // 重置价格后重新计算，避免活动插件使用旧价格
          this.sslTotalPrice = 0;
          this.$nextTick(() => {
            this.calcSslPrice();
          });
        },
        // 订购年限变化
        handleSslYearsChange() {
          // 重置价格后重新计算，避免活动插件使用旧价格
          this.sslTotalPrice = 0;
          this.$nextTick(() => {
            this.calcSslPrice();
          });
        },
        // 订购数量变化
        handleSslQtyChange() {
          // 重置价格后重新计算，避免活动插件使用旧价格
          this.sslTotalPrice = 0;
          this.$nextTick(() => {
            this.calcSslPrice();
          });
        },

        // 计算 SSL 价格
        async calcSslPrice() {
          if (!this.sslSelectedProduct) return;
          const request = ++this.sslQuoteRequest;
          const selection = this.sslSelectionKey();
          this.sslQuoteReady = false;
          this.sslQuoteError = "";
          this.sslLoadingPrice = true;
          try {
            let params = {
              id: this.product_id,
              config_options: {
                ssl_product_id: this.sslSelectedProduct.id,
                wildcard_count: this.sslWildcardCount,
                san_count: this.sslSanCount,
                years: this.sslYears,
                event_promotion: this.sslPromo.event_promotion,
                promo_code: this.sslPromo.promo_code,
              },
              qty: this.sslQty,
            };
            // 处理 max_domain === 0 的情况
            if (this.sslSelectedProduct?.max_domain === 0) {
              params.config_options.wildcard_count = 0;
              params.config_options.san_count = 0;
            }
            const res = await calcPrice(params);
            if (request !== this.sslQuoteRequest || selection !== this.sslSelectionKey()) return;
            const amount = window.CRA1Shared.Checkout.quoteAmount;
            const price = amount(res.data?.data?.price), total = amount(res.data?.data?.price_total);
            if (Number(res.data?.status) !== 200 || price === null || total === null) throw new Error();
            this.sslTotalPrice = price;
            this.sslCalcTotalPrice = total;
            this.sslDiscount = res.data.data.price_promo_code_discount * 1 || 0;
            this.sslLevelNum = res.data.data.price_client_level_discount * 1 || 0;
            this.sslEventDiscount = res.data.data.price_event_promotion_discount * 1 || 0;
            // 配置费用明细
            this.sslPreview = res.data.data.preview || [];
            this.sslQuoteSelection = selection;
            this.sslQuoteReady = true;
          } catch (error) {
            if (request !== this.sslQuoteRequest || selection !== this.sslSelectionKey()) return;
            this.sslQuoteError = "配置费用计算失败，请重试。";
            this.sslPreview = [];
          } finally {
            if (request === this.sslQuoteRequest) this.sslLoadingPrice = false;
          }
        },
        sslSelectionKey() {
          return JSON.stringify([this.product_id, this.sslSelectedProduct?.id, this.sslWildcardCount,
            this.sslSanCount, this.sslYears, this.sslQty, this.sslPromo.promo_code, this.sslPromo.event_promotion]);
        },
        // SSL 活动变更
        sslEventChange(eventObj) {
          if (this.sslEventData.id !== eventObj.id) {
            this.sslEventData.id = eventObj.id || "";
            this.sslPromo.event_promotion = this.sslEventData.id;
            this.calcSslPrice();
          }
        },
        // SSL 使用优惠码
        sslGetDiscount(data) {
          this.sslPromo.promo_code = data[1];
          this.calcSslPrice();
        },
        // SSL 移除优惠码
        sslRemoveDiscountCode() {
          this.sslPromo.promo_code = "";
          this.sslDiscount = 0;
          this.calcSslPrice();
        },
        // SSL 立即购买
        goBuySsl() {
          if (!this.sslSelectedProduct || this.sslLoading || !this.sslQuoteReady || this.sslLoadingPrice
              || this.sslQuoteSelection !== this.sslSelectionKey()) return;
          let params = {
            id: this.product_id,
            config_options: {
              ssl_product_id: this.sslSelectedProduct.id,
              wildcard_count: this.sslWildcardCount,
              san_count: this.sslSanCount,
              years: this.sslYears,
            },
            qty: this.sslQty,
            customfield: this.sslPromo,
          };
          // 处理 max_domain === 0 的情况
          if (this.sslSelectedProduct?.max_domain === 0) {
            params.config_options.wildcard_count = 0;
            params.config_options.san_count = 0;
          }
          // 存储购买信息并跳转到结算页面
          sessionStorage.setItem('product_information', JSON.stringify(params));
          location.href = '/cart/settlement.htm';
        },
        // #endregion

        openFilter() {
          this.isShowFilrer = !this.isShowFilrer;
          this.selectFilterSuffix = [];
        },
        handelFilterSuffix(item) {
          const index = this.selectFilterSuffix.indexOf(item);
          if (index !== -1) {
            this.selectFilterSuffix.splice(index, 1);
          } else {
            this.selectFilterSuffix.push(item);
          }
        },
        calcEvent(eventList) { },
        getQuery(name) {
          return new URLSearchParams(window.location.search).get(name);
        },
        initializeProductEntry() {
          this.entryProductId = this.urlProductId;
          let info = null;
          try { info = JSON.parse(sessionStorage.getItem("product_information") || "null"); } catch (_) { }
          const wantsEdit = ["true", "1"].includes(this.getQuery("change"));
          this.entryCartEdit = !!(wantsEdit && this.entryProductId && info &&
            typeof info === "object" && !Array.isArray(info) && info.config_options &&
            (info.product_id == null || Number(info.product_id) === this.entryProductId));
          if (!this.entryCartEdit) {
            sessionStorage.removeItem("product_information");
            // An expired/copied edit link without its tab's cart data is ordinary browsing.
            if (this.getQuery("change") !== null) {
              this.updateUrlParam("change", null, "replace");
              this.updateUrlParam("name", null, "replace");
            }
          }
        },
        clearProductEntry(updateUrl = true) {
          this.entryProductId = 0;
          this.entryCartEdit = false;
          sessionStorage.removeItem("product_information");
          if (updateUrl) for (const key of ["config", "change", "name"]) this.updateUrlParam(key, null, "replace");
        },
        productConfigUrl(path, productId) {
          const url = new URL(path, window.location.origin);
          const source = new URLSearchParams(window.location.search);
          const routing = ["id", "product_id", "fpg_id", "spg_id", "view_html", "embed", "view_embed", "embed_nonce", "standalone", "iframe_token", "admin_order_mobile"];
          source.forEach((value, key) => {
            if (routing.includes(key)) return;
            if (["config", "change", "name"].includes(key) && Number(productId) !== this.entryProductId) return;
            url.searchParams.append(key, value);
          });
          url.searchParams.set("id", productId);
          url.hash = window.location.hash;
          return url;
        },
        catalogProductHref(id) {
          if (window.__THEME_PREVIEW__) return "";
          const url = this.productConfigUrl("/cart/goods.htm", id);
          return url.pathname + url.search.replace(/\+/g, "%20") + url.hash;
        },
        goLogin() {
          const target = new URL(window.location.href);
          if (this.lastDomainSearch) {
            for (const [key, value] of Object.entries(this.lastDomainSearch)) {
              if (target.searchParams.get(key) !== value) target.searchParams.set(key, value);
            }
          }
          sessionStorage.redirectUrl = target.pathname + target.search.replace(/\+/g, "%20") + target.hash;
          location.href = "/login.htm";
        },
        focusDomainUpload(ref) {
          this.$refs[ref]?.focus({ preventScroll: true });
        },
        readUploadFile(event) {
          const file = event.target.files[0];
          this.resetUploadFile();
          if (!file || !this.isShowUpload) return;
          if (file.type !== "text/plain" && !/\.txt$/i.test(file.name)) {
            this.fileError = lang.template_text137;
            return;
          }
          const reader = new FileReader();
          const current = () => this._domainUploadReader === reader && this.isShowUpload;
          const finish = (error = "") => {
            this._domainUploadReader = null;
            this.fileReading = false;
            this.fileError = window.CRA1Shared?.I18n?.t(error) || error;
          };
          this._domainUploadReader = reader;
          this.fileName = file.name;
          this.fileReading = true;
          reader.onload = () => {
            if (!current()) return;
            let content;
            try {
              content = decodeDomainImport(reader.result);
            } catch (_) {
              finish("无法读取文件，请重新选择 TXT 文件。");
              return;
            }
            this.fileDomains = content.split(/[,\r\n]+/).map(value => value.trim()).filter(Boolean);
            finish(this.fileDomains.length ? "" : "文件中没有可导入的域名。");
          };
          reader.onerror = () => {
            if (current()) finish("无法读取文件，请重新选择 TXT 文件。");
          };
          reader.readAsArrayBuffer(file);
        },
        confirmUpload() {
          if (!this.isShowUpload || !this.fileDomains.length) return;
          this.textarea2 = this.fileDomains.slice(0, this.domainBatchLimit).join("\n");
          this.isShowUpload = false;
        },
        resetUploadFile() {
          const reader = this._domainUploadReader;
          this._domainUploadReader = null;
          if (reader && reader.readyState === FileReader.LOADING) reader.abort();
          const input = this.$refs?.domainUploadFile;
          if (input) input.value = "";
          this.fileName = "";
          this.fileDomains = [];
          this.fileReading = false;
          this.fileError = "";
        },
        domainScopeKey() {
          return [this.select_first_obj.id, this.select_second_obj.id, this.host_id].join(":");
        },
        resetDomainState(cancelEntry = false) {
          this.domainSettingsRequestId++;
          this.domainSearchRequestId++;
          this.domainBatchRequestId++;
          this.domainConfigState = "idle";
          this.domainConfig = {};
          this.suffixList = [];
          this.selectSuffix = "";
          this.lastDomainSearch = null;
          this.domainList = [];
          this.availList = [];
          this.unavailList = [];
          this.faillList = [];
          this.isSearching = false;
          this.batchLoading = false;
          this.isShowUpload = false;
          this.resetUploadFile();
          if (cancelEntry) this.domainEntryPending = false;
        },
        // 后缀与设置必须属于当前域名分类，切换分类后的迟到响应不再生效。
        domainSettingsCurrent(requestId, scope) {
          return requestId === this.domainSettingsRequestId && this.isDomain && scope === this.domainScopeKey();
        },
        async getDomainSet(requestId, scope) {
          const res = await domainSetting();
          if (!this.domainSettingsCurrent(requestId, scope)) return false;
          const cfg = res?.data?.data;
          if (Number(res?.data?.status) !== 200 || !cfg || typeof cfg !== "object" || Array.isArray(cfg)) {
            throw new Error("domain settings unavailable");
          }
          this.domainConfig = cfg;
          const defaultSuffix = String(cfg.default_search_domain || "").trim().toLowerCase();
          this.selectSuffix = this.suffixList.find(item => item.suffix === defaultSuffix)?.suffix || this.suffixList[0].suffix;
          return true;
        },
        async loadDomainResultPrices(list, current) {
          let warned = false;
          try {
            const api = await window.CRA1Shared.Checkout.domainCart();
            if (!current()) return;
            const fetchPrices = this._domainQuotes || (this._domainQuotes = api.quotes(this.host_id));
            await Promise.all(list.filter(item => item.avail === 1).map(async item => {
              try {
                const prices = await fetchPrices(item.name, current);
                if (!current()) return;
                item.priceArr = prices;
                item.showPrice = prices[0].buyprice;
              } catch (_) {
                if (!current()) return;
                item.showPrice = '价格待确认';
                if (!warned) this.$message.warning('部分域名价格暂时无法读取，请重试报价。');
                warned = true;
              } finally { if (current()) item.priceLoading = false; }
            }));
          } catch (_) {
            if (current()) list.forEach(item => { item.priceLoading = false; item.showPrice = '价格待确认'; });
          }
        },
        retryDomainResult(item) {
          if (item.priceLoading) return;
          item.priceLoading = true;
          return this.loadDomainResultPrices([item], () => this.isDomain && (this.domainList.includes(item) || this.availList.includes(item)));
        },
        // 是否已经加入购物车
        isAddCart(item) {
          const api=window.CRA1Shared?.DomainCart;
          return !!api && this.carList.some(row => row.domainName === api.domainName(item.name));
        },
        // 价格计算
        priceCalc(item) { return window.CRA1Shared?.DomainCart?.price(item) ?? null; },
        async goBuyDomain() {
          if (!this.domainCanContinue) return;
          if (!this.isLogin) { this.$message.warning(lang.template_text139); this.goLogin(); return; }
          this.domainCartSaving = true;
          const scope = this.domainPanelKey;
          try {
            const api = await window.CRA1Shared.Checkout.domainCart();
            const keys = api.selectedKeys(this.carList,this.checkList);
            const before = this.domainCartRevision;
            const latest = await api.read();
            if (scope !== this.domainPanelKey) return;
            const rows = api.match(latest.rows,keys);
            if (before.slice(0,24) !== latest.revision.slice(0,24) || rows.length !== keys.length || rows.some(r=>r.domainIssue)) throw api.changed();
            const plugin = getPluginId('IdcsmartDomain');
            if (!/^[1-9]\d*$/.test(String(plugin))) throw new Error();
            const id = Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
            api.save(id,latest.revision,rows);
            const query = new URLSearchParams({selection:id});
            if (this.host_id) query.set('host_id',this.host_id);
            location.href = '/plugin/'+plugin+'/buyDomain.htm?'+query;
          } catch (err) {
            if (scope !== this.domainPanelKey) return;
            this.$message.error(window.CRA1Shared.Errors.message(err,{fallback:'暂时无法核对所选域名，请重新确认后再试。'}));
            await this.getCarList();
          } finally { if (scope === this.domainPanelKey) this.domainCartSaving = false; }
        },
        // 批量查询域名
        async batchSearchDomain() {
          if (this.batchLoading || !this.isDomain) return;
          if (!this.textarea2) {
            this.$message.warning(lang.template_text140);
            return;
          }
          if (this.domainConfigState !== "ready") {
            if (this.domainConfigState === "loading" || !await this.getSuffix(false)) return;
          }
          if (Number(this.domainConfig.batch_search_domain) !== 1) return;
          // 解析输入框中的换行 把换行替换成\n 传字符串
          const params = this.textarea2
            .replace(/[\r\n]/g, ",")
            .split(",")
            .filter((item) => {
              return item !== "";
            })
            .join(",");
          if (params.split(",").length > this.domainBatchLimit) {
            this.$message.warning(
              `${lang.template_text141}${this.domainBatchLimit}${lang.template_text142}`
            );
            return;
          }
          this.batchLoading = true;
          const requestId = ++this.domainBatchRequestId;
          const scope = this.domainScopeKey();
          const current = () => requestId === this.domainBatchRequestId && this.isDomain && scope === this.domainScopeKey();
          return domainBatch({ domains: params })
            .then((res) => {
              if (!current()) return;
              const result = res?.data?.data;
              if (Number(res?.data?.status) !== 200 || !Array.isArray(result?.avail) || !Array.isArray(result?.unavail) || !Array.isArray(result?.fail)) {
                throw new Error("domain batch unavailable");
              }
              this.availList = result.avail.map(item => ({ ...item, avail: 1, priceArr: [], showPrice: "—", priceLoading: true }));
              this.loadDomainResultPrices(this.availList, current);
              this.unavailList = result.unavail;
              this.faillList = result.fail;
            })
            .catch(() => {
              if (current()) this.$message.warning("域名查询暂时未完成，请重试。");
            })
            .finally(() => {
              if (current()) this.batchLoading = false;
            });
        },
        handleBatchChange(val) {
          let checkedCount = val.length;
          this.isBatchAllCheck = checkedCount === this.availList.length;
          this.isBatchIndeterminate =
            checkedCount > 0 && checkedCount < this.availList.length;
        },
        handleBatchCheckAllChange(val) {
          this.batchCheckGroup = val
            ? this.availList.map((item) => {
              return item.name;
            })
            : [];
          this.isBatchIndeterminate = false;
        },
        // 购物车列表
        async getCarList(snapshot, selected) {
          if (!this.domainPanelKey) return;
          const request = ++this.domainCartRead, scope = this.domainPanelKey;
          const current = () => request === this.domainCartRead && scope === this.domainPanelKey && !this._isDestroyed;
          this.isCarLoading = true;
          this.domainCartError = '';
          try {
            const api = await window.CRA1Shared.Checkout.domainCart();
            const keys = selected || api.selectedKeys(this.carList,this.checkList);
            const data = snapshot?.rows ? snapshot : await api.read();
            if (!current()) return;
            const sameOwner = !this.domainCartRevision || this.domainCartRevision.slice(0,24) === data.revision.slice(0,24);
            this.domainCartRevision = data.revision;
            this.carList = data.rows;
            this.checkList = sameOwner ? api.match(data.rows,keys).filter(r=>!r.domainIssue).map(r => r.positions) : [];
            this.handleCheckedCitiesChange(this.checkList);
            this.$nextTick(this.observeDomainRows);
          } catch (_) {
            if (current()) this.domainCartError = '暂时无法读取域名购物车，请重试。';
          } finally { if (current()) this.isCarLoading = false; }
        },
        observeDomainRows() {
          this._domainObserver?.disconnect();
          const elements = this.$el.querySelectorAll('.domain-right [data-domain-position]');
          const rows = new Map(this.carList.map(row => [row.positions,row]));
          if (!window.IntersectionObserver) { this.carList.forEach(this.quoteDomainRow); return; }
          this._domainObserver = new IntersectionObserver(entries => {
            for (const entry of entries) if (entry.isIntersecting) {
              this._domainObserver.unobserve(entry.target);
              const row = rows.get(Number(entry.target.dataset.domainPosition));
              if (row?.priceState === 'idle') this.quoteDomainRow(row);
            }
          }, {rootMargin:'80px'});
          elements.forEach(el => this._domainObserver.observe(el));
        },
        quoteDomainRow(row) {
          const api = window.CRA1Shared.DomainCart;
          const fetchPrices = this._domainQuotes || (this._domainQuotes = api.quotes(this.host_id));
          const request = this.domainCartRead;
          return api.quoteRow(row, fetchPrices, () => !!this.domainPanelKey && this.domainCartRead === request && !this._isDestroyed);
        },
        handleCheckAllChange(val) {
          this.checkList = val
            ? this.carList.filter(row=>!row.domainIssue).map((item) => {
              return item.positions;
            })
            : [];
          this.handleCheckedCitiesChange(this.checkList);
        },
        handleCheckedCitiesChange(value) {
          let checkedCount = value.length;
          const positions = new Set(value);
          this.carList.forEach(item => { if (positions.has(item.positions) && item.priceState === 'idle') this.quoteDomainRow(item); });
          const available=this.carList.filter(row=>!row.domainIssue).length;
          this.isAllCheck = checkedCount > 0 && checkedCount === available;
          this.isIndeterminate = checkedCount > 0 && checkedCount < available;
        },
        // 加入购物车
        addCart(item) {
          if (this.isAddCart(item) || this.domainCartSaving || this.isCarLoading || this.domainCartError || item.priceLoading || !item.priceArr.length) {
            return;
          }
          return this.addDomains([item]);
        },
        addAllCart() {
          if (!this.batchCheckGroup.length) return this.$message.warning(lang.template_text138);
          if (this.addAllLoading || !this.batchCanAdd || this.domainCartSaving || this.isCarLoading || this.domainCartError) return;
          const selected=new Set(this.batchCheckGroup);
          const items=this.availList.filter(item=>selected.has(item.name) && !this.isAddCart(item));
          return this.addDomains(items,true);
        },
        async addDomains(items, batch=false) {
          const api=window.CRA1Shared.DomainCart, products=[], seen=new Set();
          for (const item of items) {
            const name=api.domainName(item.name);
            if (seen.has(name)) continue;
            seen.add(name);
            products.push({product_id:this.product_id, config_options:{domain:item.name,year:item.priceArr[0].buyyear},
              qty:1, customfield:{is_domain:1}});
          }
          if (!products.length) return;
          this.addAllLoading=batch;
          try { await this.changeDomainCart('post','/cart',batch ? {products} : products[0]); }
          finally { this.addAllLoading=false; }
        },

        // 修改购物车
        async changeDomainCart(method, path, body, updated) {
          if (this.isCarLoading || this.domainCartSaving || this.domainCartError) return;
          const scope = this.domainPanelKey, api = window.CRA1Shared.DomainCart;
          this.domainCartSaving = true;
          try {
            const keys = api.selectedKeys(this.carList,this.checkList);
            const next = await api.write(this.domainCartRevision,method,path,body);
            if (scope !== this.domainPanelKey) return;
            await this.getCarList(next, updated ? keys.map(key => key === updated.old ? updated.next : key) : keys);
            this.refreshTopCart();
          } catch (error) {
            if (scope !== this.domainPanelKey) return;
            this.$message.error(window.CRA1Shared.Errors.message(error,{fallback:'暂时无法保存域名购物车，请核对商品后重试。'}));
            await this.getCarList();
          } finally { if (scope === this.domainPanelKey) this.domainCartSaving = false; }
        },
        changeCart(year, item) {
          item.selectYear = item.config_options.year;
          const api = window.CRA1Shared.DomainCart;
          if (!item.priceArr.some(p => String(p.buyyear) === String(year))) return;
          const body = api.yearChange(item,year);
          return this.changeDomainCart('put','/cart/'+item.positions,body,{old:item.key,next:api.key(body)});
        },
        keepOneDomain(item) {
          const api=window.CRA1Shared.DomainCart;
          return this.changeDomainCart('put','/cart/'+item.positions+'/qty',{qty:1},{old:item.key,next:api.key({...item,qty:1})});
        },
        deleteCart(item) { return this.changeDomainCart('delete','/cart/'+item.positions); },
        deleteClearCart() {
          if (this.carList.length) return this.changeDomainCart('delete','/cart/batch',{positions:this.carList.map(row=>row.positions)});
        },
        // 获取后缀
        async getSuffix(autoSearch = true) {
          // DA购买域名需要传入产品ID筛选对于的后缀
          const requestId = ++this.domainSettingsRequestId;
          const scope = this.domainScopeKey();
          this.domainSearchRequestId++;
          this.domainBatchRequestId++;
          this.domainConfigState = "loading";
          this.domainConfig = {};
          this.suffixList = [];
          this.selectSuffix = "";
          this.domainList = [];
          this.isSearching = true;
          this.batchLoading = false;
          let ready = false;
          try {
            const res = await domainSuffix(this.host_id);
            if (!this.domainSettingsCurrent(requestId, scope)) return false;
            if (Number(res?.data?.status) !== 200 || !Array.isArray(res?.data?.data)) {
              throw new Error("domain suffixes unavailable");
            }
            this.suffixList = res.data.data.filter(item => item && typeof item.suffix === "string" && /^\.[^.\s/?:#\\]+(?:\.[^.\s/?:#\\]+)*$/.test(item.suffix.trim()))
              .map(item => ({ ...item, suffix: item.suffix.trim().toLowerCase() }));
            if (!this.suffixList.length) {
              this.domainConfigState = "empty";
              this.$message.warning("暂未提供可查询的域名后缀，请稍后重试或联系客服。");
              return false;
            }
            ready = await this.getDomainSet(requestId, scope);
            if (ready) this.domainConfigState = "ready";
          } catch (_) {
            if (this.domainSettingsCurrent(requestId, scope)) {
              this.domainConfigState = "error";
              this.suffixList = [];
              this.selectSuffix = "";
              this.$message.warning("暂时无法读取域名查询设置，请点击查询重试。");
            }
          } finally {
            if (this.domainSettingsCurrent(requestId, scope)) this.isSearching = false;
          }
          if (ready && this.domainEntryPending) {
            this.domainEntryPending = false;
            const suffix = this.getQuery("suffix");
            if (suffix !== null) {
              const entrySuffix = suffix.trim().toLowerCase();
              this.selectSuffix = this.suffixList.find(item => item.suffix === entrySuffix)?.suffix || "";
              if (!this.selectSuffix) {
                this.$message.warning("请选择当前可用的域名后缀后查询。");
                return false;
              }
            }
            const domain = this.getQuery("domain");
            if (autoSearch && domain !== null && domain.trim()) await this.handelDomainSearch();
          }
          return ready;
        },
        // 选择后缀
        handelSelectSuffix(item) {
          this.selectSuffix = item;
        },
        // 完整域名按当前可用后缀解析，兼容 .co.uk 等多级后缀。
        getDomainSuffix(str) {
          const value = String(str || "").trim();
          const match = this.suffixList.slice().sort((a, b) => b.suffix.length - a.suffix.length)
            .find(item => value.toLowerCase().endsWith(item.suffix));
          if (match) return { domain: value.slice(0, -match.suffix.length), suffix: match.suffix };
          const dot = value.indexOf(".");
          return { domain: dot < 0 ? value : value.slice(0, dot), suffix: dot < 0 ? "" : value.slice(dot).toLowerCase() };
        },
        async handelDomainSearch() {
          if (this.isSearching || !this.isDomain) return;
          // 去除前后空格
          this.domainInput = String(this.domainInput || "").trim();
          if (!this.domainInput) {
            this.$message.warning(lang.template_text140);
            return;
          }
          if (this.domainConfigState !== "ready" && !await this.getSuffix(false)) return;
          const parsed = this.getDomainSuffix(this.domainInput);
          const selected = this.suffixList.find(item => item.suffix === (parsed.suffix || this.selectSuffix));
          if (!selected) {
            this.$message.warning("请选择当前可用的域名后缀后查询。");
            return;
          }
          if (!parsed.domain) {
            this.$message.warning(lang.template_text140);
            return;
          }
          this.domainEntryPending = false;
          this.selectSuffix = selected.suffix;
          this.domainInput = parsed.domain;
          this.lastDomainSearch = { domain: parsed.domain, suffix: selected.suffix };
          this.isShowSuffixBox = false;
          this.isSearching = true;
          this.domainList = [];
          const requestId = ++this.domainSearchRequestId;
          const scope = this.domainScopeKey();
          const current = () => requestId === this.domainSearchRequestId && this.isDomain && scope === this.domainScopeKey();
          return domainSearch({
            domain: parsed.domain,
            suffix: selected.suffix,
            host_id: this.host_id,
          })
            .then((res) => {
              if (!current()) return;
              if (Number(res?.data?.status) !== 200 || !Array.isArray(res?.data?.data)) {
                throw new Error("domain search unavailable");
              }
              this.domainList = res.data.data.map(item => ({ ...item, priceArr: [], showPrice: "—", priceLoading: item.avail === 1 }));
              this.loadDomainResultPrices(this.domainList, current);
              if (Number(selected.allow_zh) === 0 && /[\u4e00-\u9fa5]/.test(parsed.domain)) {
                this.domainList.unshift({
                  name: parsed.domain + selected.suffix,
                  avail: -2,
                  description: lang.template_text143,
                });
              }
            })
            .catch(() => {
              if (current()) this.$message.warning("域名查询暂时未完成，请重试。");
            })
            .finally(() => {
              if (current()) this.isSearching = false;
            });
        },
        // 获取域名价格
        getDomainPrice() { },
        goWhois(item) {
          window.open(
            `/plugin/${getPluginId("IdcsmartDomain")}/whois.htm?domain=${item.name
            }`
          );
        },
        getRule(arr) {
          let isHave = this.showFun(arr, "CartController::index");
          if (isHave) {
            this.isShowView = true;
          }
          if (!this.isShowView) {
            // 没有权限
            location.href = "/noPermissions.htm";
          }
        },
        showFun(arr, str) {
          if (typeof arr == "string") {
            return true;
          } else {
            let isShow = "";
            isShow = arr.find((item) => {
              let isHave = item.includes(str);
              if (isHave) {
                return isHave;
              }
            });
            return isShow;
          }
        },
        // 获取一级分类
        getProductGroup_first() {
          return productGroupFirst().then((res) => {
            this.first_group_list = res.data.data.list;
          }).catch(() => this.catalogFailure("initial"));
        },
        catalogFailure(phase) {
          this.catalogRetry = phase;
          this.catalogError = phase === "products" ? "暂时无法读取商品，请稍后重试" : "暂时无法读取商品分类，请稍后重试";
          this.goodSLoading = false;
          this.secondLoading = false;
          this.searchLoading = false;
          this.scrollDisabled = true;
        },
        retryCatalog() {
          const phase = this.catalogRetry;
          this.catalogError = "";
          if (phase === "products") return this.getProductGoodList();
          if (phase === "groups") return this.getProductGroup_second(this.select_first_obj.id);
          return this.initData();
        },
        // 重置商品列表状态并作废旧请求
        resetGoodsListState() {
          this.goodsListRequestId++;
          this.featuredCatalogItem = null;
          this.catalogError = "";
          this.catalogTotal = null;
          this.catalogCountError = false;
          this.catalogPage = 1;
          this.goodsList = [];
          this.goodSLoading = true;
          this.scrollDisabled = false;
          this.manualCatalogPage = false;
        },
        resetProductSelection() {
          this.moduleSelectionRequestId++;
          clearTimeout(this.embedTimer);
          this.selectedProductId = 0;
          this.selectedProduct = null;
          this.configState = "idle";
          this.embedDirty = false;
          this.railState = "idle";
          this.clearRailSubmission();
        },
        // 重置二级分组状态并作废旧请求
        resetSecondGroupState() {
          this.resetDomainState(true);
          this.secondGroupRequestId++;
          this.second_group_list = [];
          this.select_second_obj = {
            id: "",
            type: "",
            description: "",
          };
          this.secondLoading = true;
        },
        clearGoodsSearch() {
          this.catalogKeyword = "";
          this.searchGoods();
        },
        searchGoods() {
          const keyword = this.catalogKeyword.trim();
          const group = keyword && this.isMobileCart ? "" : this.select_second_obj.id;
          if (keyword === this.goodsParmas.keywords && group === this.goodsParmas.id && !this.catalogError) return;
          this.goodsParmas.keywords = keyword;
          this.goodsParmas.id = group;
          if (!this.isMobileCart) this.rememberDesktopFilter("replace", window.location.href);
          this.searchLoading = true;
          this.goodsParmas.page = 1;
          this.resetGoodsListState();
          return this.getProductGoodList();
        },
        readSecondGroups(id) {
          // Cache promises per page so quick A → B → A browsing shares the same classification read.
          const cache = this.__groupReads || (this.__groupReads = new Map());
          const key = Number(id);
          if (!cache.has(key)) {
            cache.set(key, initialGroupRead(key, () => productGroupSecond(id)).then(res => {
              if (!Array.isArray(res.data?.data?.list)) throw new Error("groups unavailable");
              return res;
            }).catch(error => { cache.delete(key); throw error; }));
          }
          return cache.get(key);
        },
        toggleCatalogGroup(id) {
          if (this.expandedCategoryId === Number(id)) {
            this.catalogGroupFolded = true;
            return;
          }
          return this.browseFirstGroup(id);
        },
        async browseFirstGroup(id) {
          const request = ++this.browseRequestId;
          this.catalogGroupFolded = false;
          this.browseFirstId = id;
          this.browseChildren = [];
          this.browseFailed = false;
          this.browsePending = Number(id) !== Number(this.select_first_obj.id);
          if (!this.browsePending) return this.second_group_list;
          try {
            const res = await this.readSecondGroups(id);
            if (request !== this.browseRequestId || this._isDestroyed) return;
            this.browseChildren = res.data.data.list;
            return this.browseChildren;
          } catch (_) {
            if (request === this.browseRequestId) this.browseFailed = true;
          } finally {
            if (request === this.browseRequestId) this.browsePending = false;
          }
        },
        restoreDesktopFilter(id) {
          const state = window.history.state;
          const saved = state?.cra1CartFilter;
          const key = Number(id);
          // Back from a standalone module can create a new Vue instance when the
          // browser evicts the document. Rehydrate this history entry's search terms.
          if (!this.__desktopKeywords) this.__desktopKeywords = new Map(
            Object.entries(state?.cra1CartFilters || {}).filter(([, value]) => typeof value === "string")
              .map(([groupId, value]) => [Number(groupId), value])
          );
          const keyword = Number(saved?.id) === key && typeof saved.keyword === "string"
            ? saved.keyword : this.__desktopKeywords.get(key) || "";
          this.__desktopKeywords.set(key, keyword);
          this.catalogKeyword = keyword;
          this.goodsParmas.keywords = keyword;
        },
        rememberDesktopFilter(mode, url) {
          const id = Number(this.select_second_obj.id);
          const keyword = this.goodsParmas.keywords;
          (this.__desktopKeywords || (this.__desktopKeywords = new Map())).set(id, keyword);
          const filters = Object.fromEntries([...this.__desktopKeywords].filter(([, value]) => value));
          this.recordCartEntry(mode, url, { cra1CartFilter: { id, keyword }, cra1CartFilters: filters });
        },
        // 获取二级分类
        getProductGroup_second(id) {
          this.catalogError = "";
          this.secondLoading = true;
          const requestId = ++this.secondGroupRequestId;
          return this.readSecondGroups(id).then((res) => {
            if (
              requestId !== this.secondGroupRequestId ||
              id !== this.select_first_obj.id
            ) {
              return;
            }
            this.secondLoading = false;
            this.second_group_list = res.data.data.list;
            if (res.data.data.list[0]) {
              this.select_second_obj.id = res.data.data.list[0].id;
              this.select_second_obj.type = res.data.data.list[0].type;
              this.select_second_obj.description =
                res.data.data.list[0]?.description;
              this.goodsParmas.id = this.select_second_obj.id;
              if (this.isDomain) {
                this.getSuffix();
              }
              return this.getProductGoodList();
            } else {
              this.resetGoodsListState();
              this.goodSLoading = false;
            }
          }).catch(() => {
            if (requestId === this.secondGroupRequestId && id === this.select_first_obj.id) this.catalogFailure("groups");
          });
        },
        goCatalogPage(target) {
          if (!this.usesCatalogPages || this.goodSLoading || !Number.isInteger(target)
            || target < 1 || target > this.catalogPages || target === this.catalogPage) return;
          this.goodsParmas.page = target;
          return this.getProductGoodList();
        },
        // 获取商品列表
        async getProductGoodList() {
          this.catalogError = "";
          this.goodSLoading = true;
          const requestId = ++this.goodsListRequestId;
          if (this.goodsParmas.page === 1) {
            this.goodsParmas.limit = this.limitFromGrid;
          }
          const goodsParmas = { ...this.goodsParmas };
          const paged = this.usesCatalogPages;
          return productGoods(goodsParmas).then(async (res) => {
            if (requestId !== this.goodsListRequestId) {
              return;
            }
            if (
             (this.select_second_obj.type === "domain" || this.select_second_obj.type === "ssl") &&
              res.data.data.list[0]
            ) {
              this.product_id = res.data.data.list[0].id;
              if (this.isSsl && goodsParmas.page === 1 && !this.productLinkNotice) this.getSslBrands();
            }
            this.searchLoading = false;
            this.catalogCountError = false;
            const list = res.data.data.list;
            if (paged && goodsParmas.page > 1 && !list.length) {
              // A catalogue can shrink between two visits. Re-read the current group.
              this.goodsParmas.page = 1;
              this.resetGoodsListState();
              return this.getProductGoodList();
            }
            const existing = paged || goodsParmas.page === 1 ? [] : this.goodsList;
            const seen = new Set(existing.map(item => String(item.id)));
            const added = [];
            for (const item of list) {
              const key = String(item.id);
              if (seen.has(key)) continue;
              seen.add(key);
              added.push(this.prepareCatalogCard(item));
            }
            this.goodsList = existing.concat(added);
            this.goodSLoading = false;
            // Some V10 installations report a decreasing count on later pages.
            this.scrollDisabled = list.length < goodsParmas.limit;
            // A reordered or repeated full page can precede more products. Pause automatic
            // loading until the visitor asks again so an unchanging endpoint cannot loop.
            this.manualCatalogPage = !paged && !this.scrollDisabled && added.length === 0;
            const previousPage = this.catalogPage;
            this.catalogPage = goodsParmas.page;
            // Resolve the mobile shortcut or explicit deep link once when entering a listing.
            if (goodsParmas.page === 1 && this.selectedProductId === 0 && this.cartConfigReady) {
              this.applyDefaultSelection(this.goodsList);
            }
            if (!paged) {
              this.$nextTick(this.needScroll);
              return;
            }
            if (previousPage !== this.catalogPage) this.$nextTick(() => {
              const grid = this.$refs.productGrid;
              if (!grid) return;
              // Leave room for both the site header and the sticky group switcher.
              const heading = this.$el.querySelector(".cl-catalog-header");
              const style = heading && window.getComputedStyle(heading);
              const offset = style && style.position === "sticky"
                ? (parseFloat(style.top) || 0) + heading.offsetHeight + 8
                : parseFloat(window.getComputedStyle(grid).scrollMarginTop) || 0;
              const distance = grid.getBoundingClientRect().top - offset;
              if (distance < 0) window.scrollBy(0, Math.floor(distance));
            });
            if (list.length < goodsParmas.limit) {
              this.catalogTotal = (goodsParmas.page - 1) * goodsParmas.limit + list.length;
            } else if (this.catalogTotal === null
                       || this.catalogTotal < goodsParmas.page * goodsParmas.limit) {
              this.catalogCountError = false;
              const current = () => requestId === this.goodsListRequestId && !this._isDestroyed;
              try {
                const total = await visibleCatalogTotal(goodsParmas, res.data.data, current);
                if (current()) this.catalogTotal = total;
              } catch (_) {
                if (current()) this.catalogCountError = true;
              }
            }
          }).catch(() => {
            if (requestId === this.goodsListRequestId) this.catalogFailure("products");
          });
        },
        needScroll() {
          this.scrollBottom();
        },
        // 初始化
        async initData() {
          this.resetDomainState();
          this.catalogError = "";
          this.productLinkNotice = "";
          this.productLinkRetry = false;
          this.resetGoodsListState();
          this.resetProductSelection();
          const requestId = ++this.secondGroupRequestId;
          try {
          // Independent reads start together. A supplied category is a hint only;
          // the public product and actual category lists still decide ownership.
          const settled = promise => promise.then(value => ({ value }), error => ({ error }));
          const firstTask = settled(initialGroupRead('first', () => productGroupFirst()));
          const detailTask = this.urlProductId ? settled(apiProductDetail({ id: this.urlProductId })) : Promise.resolve({ value: null });
          const hintedId = Number(this.fpg_id);
          const hintedGroups = hintedId ? settled(this.readSecondGroups(hintedId)) : null;
          const [first, detail] = await Promise.all([firstTask, detailTask]);
          if (requestId !== this.secondGroupRequestId) return;
          if (first.error) throw first.error;
          const pd = detail.value?.data?.data?.product;
          if (this.urlProductId) {
            if (detail.error) {
              const status = Number(detail.error.data?.status ?? detail.error.response?.status);
              this.setProductLinkIssue(status === 404 || status === 410 ? "unavailable" : "retry");
            } else if (Number(pd?.id) === this.urlProductId && Number(pd.hidden) !== 1 && pd.product_group_id) {
              this.fpg_id = Number(pd.product_group_id_first) || this.fpg_id;
              this.spg_id = Number(pd.product_group_id);
            } else {
              this.setProductLinkIssue("unavailable");
            }
          }
          this.first_group_list = first.value.data.data.list;
          if (this.first_group_list[0]) {
            const firstGroup = this.first_group_list.find(item => Number(item.id) === Number(this.fpg_id)) || this.first_group_list[0];
            this.select_first_obj.id = firstGroup.id;
            this.secondLoading = true;
            const second = await (Number(firstGroup.id) === hintedId && hintedGroups
              ? hintedGroups : settled(this.readSecondGroups(firstGroup.id)));
            if (requestId !== this.secondGroupRequestId) return;
            if (second.error) throw second.error;
            this.second_group_list = second.value.data.data.list;
            this.secondLoading = false;
            if (this.second_group_list[0]) {
              // spg_id 必须确属当前一级组；不匹配回退首个二级组并修正 URL
              const spgValid = this.second_group_list.find(
                (item) => Number(item.id) === Number(this.spg_id)
              );
              const secondId = spgValid
                ? spgValid.id
                : this.second_group_list[0].id;
              this.select_second_obj.id = secondId;
              const selectItem = this.second_group_list.find(
                (item) => item.id === secondId
              );
              this.select_second_obj.type = selectItem?.type;
              this.select_second_obj.description = selectItem?.description;
              this.goodsParmas.page = 1;
              this.goodsParmas.id = secondId;
              if (!this.isMobileCart && !this.urlProductId) this.restoreDesktopFilter(secondId);
              if (!spgValid) {
                if (this.urlProductId && !this.productLinkNotice) this.setProductLinkIssue("unavailable");
                this.spg_id = secondId;
                this.updateUrlParam("spg_id", secondId, "replace");
              }
              if (this.isDomain && !this.productLinkNotice) {
                this.getSuffix();
              }
              return this.getProductGoodList();
            } else {
              if (this.urlProductId && !this.productLinkNotice) this.setProductLinkIssue("unavailable");
              this.resetGoodsListState();
              this.goodSLoading = false;
            }
          } else {
            if (this.urlProductId && !this.productLinkNotice) this.setProductLinkIssue("unavailable");
            this.resetGoodsListState();
            this.goodSLoading = false;
          }
          } catch (_) {
            if (requestId === this.secondGroupRequestId) this.catalogFailure("initial");
          }
        },
        setProductLinkIssue(issue) {
          this.productLinkRetry = issue === "retry";
          this.productLinkNotice = {
            unavailable: "链接中的商品已不可选购，请选择其他商品。",
            soldOut: "链接中的商品已售罄，请选择其他商品。",
            retry: "暂时无法读取链接中的商品。您可以重试，或选择其他商品。",
          }[issue] || "";
        },
        clearProductSelectionForCategory(updateUrl = true) {
          this.cartPickerOpen = false;
          if (!this.isMobileCart) this.product_id = "";
          this.sslLoading = false;
          this.sslQuoteReady = false;
          this.sslLoadingPrice = false;
          this.sslSelectedProduct = null;
          this.sslSelectedProductId = null;
          this.sslProducts = [];
          this.sslQuoteRequest++;
          this.clearProductEntry(updateUrl);
          this.urlProductId = 0;
          this.setProductLinkIssue("");
          this.resetProductSelection();
          this.goodsParmas.keywords = "";
          this.catalogKeyword = "";
          if (updateUrl) this.updateUrlParam("product_id", null, "replace");
        },
        // 点击一级分类
        selectFirstType(val, fromHistory = false) {
          if (Number(val) === Number(this.select_first_obj.id) && !this.productLinkNotice) return;
          return this.confirmSelectionChange(() => {
            this.clearProductSelectionForCategory();
            this.select_first_obj.id = val;
            this.resetSecondGroupState();
            this.resetGoodsListState();
            this.goodsParmas.page = 1;
            return this.getProductGroup_second(val);
          }, fromHistory);
        },
        // 点击二级分类
        selectSecondType(val, fromHistory = false, browsed = false) {
          const desktop = !this.isMobileCart;
          const firstId = desktop || browsed ? this.displayedFirstId : this.select_first_obj.id;
          const groups = desktop || browsed ? this.displayedChildren : this.second_group_list;
          const group = groups.find(item => Number(item.id) === Number(val));
          if (!group || group.disabled) return;
          if (Number(firstId) === Number(this.select_first_obj.id) && Number(val) === Number(this.select_second_obj.id) && !this.productLinkNotice
              && !(browsed && !desktop && this.goodsParmas.keywords)) return;
          return this.confirmSelectionChange(() => {
            this.resetDomainState(true);
            this.secondGroupRequestId++;
            this.secondLoading = false;
            this.clearProductSelectionForCategory(!(desktop || browsed));
            this.select_first_obj.id = firstId;
            this.second_group_list = groups;
            this.select_second_obj.id = group.id;
            this.select_second_obj.type = group.type;
            this.select_second_obj.description = group.description;
            this.resetGoodsListState();
            this.goodsParmas.page = 1;
            this.goodsParmas.id = group.id;
            if (desktop || browsed) {
              if (desktop) this.restoreDesktopFilter(group.id);
              const url = new URL(window.location.href);
              for (const key of ["product_id", "config", "change", "name"]) url.searchParams.delete(key);
              url.searchParams.set("fpg_id", firstId);
              url.searchParams.set("spg_id", group.id);
              const address = url.pathname + url.search + url.hash;
              const mode = fromHistory ? "replace" : "push";
              if (desktop) this.rememberDesktopFilter(mode, address);
              else this.recordCartEntry(mode, address);
            }
            if (this.isDomain) this.getSuffix();
            return this.getProductGoodList();
          }, fromHistory);
        },
        async showCatalogGroup(parent, id) {
          const groups = await this.browseFirstGroup(parent);
          if (Number(this.displayedFirstId) !== parent || this._isDestroyed) return;
          if (!groups) { this.$message.warning("商品分组暂时没加载出来，请再试一次。"); return; }
          await this.selectSecondType(id, false, true);
          if (Number(this.select_second_obj.id) === id) this.$nextTick(() => {
            const section = this.$el.querySelector(".cl-catalog-toolbar, .cl-shop-nav");
            section?.scrollIntoView({block: "start"});
          });
        },
        // 获取通用配置
        getCommonData() {
          getCommon().then((res) => {
            this.commonData = res.data.data;
            // v10 一级/二级导航名称（系统设置，单一真相；不进主题后台）
            this.navFirstLabel = this.commonData.first_navigation || "";
            this.navSecondLabel = this.commonData.second_navigation || "";
            localStorage.setItem(
              "common_set_before",
              JSON.stringify(res.data.data)
            );
          });
        },
        // 点击购买
        goOrder(item) {
          if (
            Boolean(
              (JSON.parse(localStorage.getItem("common_set_before")) || {})
                .custom_fields?.before_settle === 1
            )
          ) {
            window.open("/account.htm");
            return;
          }
          // 新窗口打开
          window.open(this.catalogProductHref(item.id));
        },
        /* ================= 融合页：商品选择与配置嵌入 ================= */
        // 商品描述安全净化：白名单标签 + 去事件属性 + 本地与 HTTP/HTTPS 链接
        sanitizeHtml(html) {
          const allowed = new Set(["P", "BR", "STRONG", "EM", "B", "I", "U", "UL", "OL", "LI", "SPAN", "IMG", "A", "H3", "H4", "DIV"]);
          const tpl = document.createElement("template");
          tpl.innerHTML = String(html || "");
          const walk = (node) => {
            [...node.children].forEach((el) => {
              walk(el);
              if (!allowed.has(el.tagName)) {
                el.replaceWith(...el.childNodes);
                return;
              }
              [...el.attributes].forEach((attr) => {
                const name = attr.name.toLowerCase();
                const val = String(attr.value || "");
                if (name.startsWith("on")) { el.removeAttribute(attr.name); return; }
                if ((el.tagName === "A" || el.tagName === "IMG") && (name === "href" || name === "src")) {
                  const ok = val.startsWith("/") || /^https?:/i.test(val);
                  if (!ok) { el.removeAttribute(attr.name); return; }
                  if (el.tagName === "A") el.setAttribute("rel", "noopener noreferrer");
                  if (el.tagName === "IMG") { el.setAttribute("loading", "lazy"); el.removeAttribute("srcset"); }
                }
                if (name === "style") {
                  // 仅允许颜色/字重类内联样式，剔除定位/尺寸类以防破版
                  const cleaned = val.replace(/(position|top|left|right|bottom|width|height|margin|padding)\s*:[^;"]*;?/gi, "");
                  if (cleaned.trim()) el.setAttribute("style", cleaned); else el.removeAttribute("style");
                }
              });
            });
          };
          walk(tpl.content);
          const wrap = document.createElement("div");
          wrap.appendChild(tpl.content);
          return wrap.innerHTML;
        },
        prepareCatalogCard(item) {
          item.activeList = Array.isArray(item.event_promotions) ? item.event_promotions : [];
          item.safeDescription = this.sanitizeHtml(item.description);
          if (this.isShowFull && !Array.isArray(item.event_promotions)) {
            Promise.resolve().then(() => eventPromotion({ id: item.id })).then(res => {
              item.activeList = Array.isArray(res?.data?.list) ? res.data.list : [];
            }).catch(() => { item.activeList = []; });
          }
          return item;
        },
        isSellable,
        openCartPicker(kind, event) {
          // Touch browsers do not consistently focus a button before opening a dialog.
          event?.currentTarget.focus({ preventScroll: true });
          this.cartPickerKind = kind;
          this.cartPickerOpen = true;
        },
        focusCartPicker() {
          const close = this.$refs.cartPickerClose;
          close?.closest('[role="dialog"]')?.setAttribute("aria-labelledby", "cra1-cart-picker-title");
          const current = this.$refs.catalogOptions?.querySelector('button[aria-pressed="true"]:not(:disabled)');
          if (current) current.focus();
          else close?.focus({ preventScroll: true });
        },
        chooseCatalogGroup(item) {
          if (item.disabled || this.selectionConfirmPending) return;
          if (item === this.activeCatalogFilter.current && !this.productLinkNotice) {
            this.cartPickerOpen = false;
            return;
          }
          if (this.cartPickerKind === "first") return this.selectFirstType(item.id);
          return this.selectSecondType(item.id);
        },
        keepCartPickerFocus(event) {
          if (event.key !== "Tab" || this.selectionConfirmPending) return;
          const actions = Array.from(event.currentTarget.querySelectorAll("button:not([disabled]), a[href]"))
            .filter(action => action.tabIndex >= 0 && action.getClientRects().length > 0);
          const first = actions[0];
          const last = actions[actions.length - 1];
          const end = event.shiftKey ? first : last;
          if (end && document.activeElement === end) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
          }
        },
        focusNativePurchase() {
          const frame = this.$refs.configPanel?.querySelector("iframe");
          try {
            const win = frame?.contentWindow;
            const target = Array.from(win?.document.querySelectorAll(".f-order, .order-right") || [])
              .find(node => node.getClientRects().length);
            if (!target) { window.open(this.nativeConfigHref(), "_blank", "noopener"); return; }
            // Scroll to the module's own controls; never move or clone business nodes.
            target.scrollIntoView({ block: "center" });
          } catch (_) { window.open(this.nativeConfigHref(), "_blank", "noopener"); }
        },
        selectProduct(item) {
          if (!this.isSellable(item)) {
            this.$message.warning(lang.inventory_shortage || lang.no_goods || "该商品暂时无法选购");
            return;
          }
          if (Number(this.selectedProductId) === Number(item.id)) {
            this.cartPickerOpen = false;
            this.updateUrlParam("product_id", item.id, "push");
            return;
          }
          return this.confirmSelectionChange(() => {
            this.cartPickerOpen = false;
            return this.doSelectProduct(item);
          });
        },
        discardSelectionDecision() {
          if (this.__discardDecision) return this.__discardDecision;
          const active = document.activeElement;
          let focus = active;
          if (active?.tagName === "IFRAME") {
            try { focus = active.contentDocument?.activeElement || active; } catch (_) { /* native frame */ }
          }
          this.selectionConfirmPending = true;
          this.__discardDecision = this.$confirm("切换后，当前商品还没提交的选配内容会丢失。要继续吗？", "确认切换", {
            confirmButtonText: "继续切换",
            cancelButtonText: "取消",
            type: "warning",
          }).then(() => true, () => {
            if (focus?.isConnected) focus.focus({ preventScroll: true });
            return false;
          }).finally(() => {
            this.selectionConfirmPending = false;
            this.__discardDecision = null;
          });
          return this.__discardDecision;
        },
        async confirmSelectionChange(change, fromHistory = false) {
          if (fromHistory || (!this.embedDirty && !this.entryCartEdit)) return change();
          if (this.selectionConfirmPending) return;
          const selection = this.moduleSelectionRequestId;
          const sequence = this.__cartPopSequence;
          if (await this.discardSelectionDecision() &&
              selection === this.moduleSelectionRequestId && sequence === this.__cartPopSequence) return change();
        },
        doSelectProduct(item, historyMode = "push") {
          this.moduleSelectionRequestId++;
          if (!window.__THEME_PREVIEW__) {
            window.location[historyMode === "replace" ? "replace" : "assign"](this.catalogProductHref(item.id));
            return;
          }
          if (Number(item.id) !== this.entryProductId) this.clearProductEntry();
          this.urlProductId = 0;
          this.setProductLinkIssue("");
          this.catalogError = "";
          this.configOpen = this.configPanel?.default_open !== false;
          this.beginConfiguration(item);
          // An automatic preview leaves the catalog address and scroll position alone.
          if (historyMode === "auto") return;
          // URL 深链（pushState：后退可回上一商品）
          this.updateUrlParam("product_id", item.id, historyMode);
          this.$nextTick(() => {
            const panel = this.$refs.configPanel;
            if (panel && typeof panel.scrollIntoView === "function") {
              panel.scrollIntoView({ block: "start", behavior: "smooth" });
            }
          });
        },
        beginConfiguration(item) {
          this.selectedProductId = item.id;
          this.selectedProduct = item;
          this.embedDirty = false;
          this.reloadConfig();
        },
        reloadConfig() {
          if (!this.selectedProduct) return;
          this.resetRail();
          this.configState = "loading";
          this.initialRegions = [];
          this.initialRegionLocked = false;
          this.embedSeq++;
          const start = this.embedSeq === 1 && window.CRA1CloudStart?.id === String(this.selectedProductId)
            && window.CRA1CloudStart.current() ? window.CRA1CloudStart : null;
          this.initialCloudForm = !!start;
          this.useStartedFrame = !!start?.parked;
          if (start) {
            const sequence = this.embedSeq;
            start.finishRegion = () => {
              if (this.embedSeq === sequence) this.initialRegionLocked = true;
            };
            start.ended.then(() => { if (this.embedSeq === sequence) this.initialRegions = []; });
            start.regions.then(rows => {
              if (this.embedSeq !== sequence || this.configState !== 'loading' || !start.current() || start.regionSettled || rows.length < 2) return;
              this.initialRegions = rows;
              this.firstRegionKey = rows[0].key;
            });
          }
          this.embedNonce = start?.parked?.nonce || `n${Date.now().toString(36)}${this.embedSeq}`;
          this.configErrorText = "";
        },
        selectInitialRegion(event) {
          const row = this.initialRegions.find(item => item.key === event.target.value);
          const start = window.CRA1CloudStart;
          if (!row || !start?.current() || start.id !== String(this.selectedProductId)) return;
          if (start.regionSettled) { event.target.value = this.firstRegionKey; return; }
          this.firstRegionKey = row.key;
          this.embedDirty = true;
          start.region = row;
        },
        isThemedProduct(item) {
          const modules = window.CRA1CartModules;
          return !!(item && modules && !this.nativeProductIds.includes(Number(item.id)) && modules.profile(modules.catalogModule(item)));
        },
        nativeConfigHref() {
          const url = this.productConfigUrl("/cart/goods.htm", this.selectedProductId);
          url.searchParams.set("standalone", "1");
          return url.pathname + url.search.replace(/\+/g, "%20") + url.hash;
        },
        failConfiguration(message) {
          clearTimeout(this.embedTimer);
          this.resetRail();
          this.configState = "error";
          this.initialRegions = [];
          this.configErrorText = message;
          this.railAvailability = "error";
        },
        onFrameLoad() {
          // 模块在 iframe 内导航离开配置页（立即购买→结算 / 加购→购物车 / 会话失效→登录）：
          // 统一提升为顶层跳转。settlement 需要沿用子页 URL（含 id 参数）。
          try {
            const f = this.$refs.configPanel && this.$refs.configPanel.querySelector("iframe");
            const path = f && f.contentWindow ? f.contentWindow.location.pathname : "";
            if (/^\/cart\/(settlement|shoppingCar)\.htm/.test(path)) {
              // 子页导航是同步的：直接把顶层 URL 换成同一路径（sessionStorage 同源共享）
              const full = f.contentWindow.location.href;
              // 用 replace 避免子页记录留在历史里（后退回到配置页时无需二次子导航）
              window.location.replace(full);
              return;
            }
            if (path === "/login.htm" || path === "/noPermissions.htm") {
              this.failConfiguration("登录状态已失效，请刷新页面后重新进入。");
              return;
            }
          } catch (e) { /* 同源读取失败：继续走 ready 流程 */ }
          // iframe load 早于模块 ready：维持 loading 直到 config-ready 或超时
          if (this.configState === "loading") {
            clearTimeout(this.embedTimer);
            this.embedTimer = setTimeout(() => {
              if (this.configState === "loading") {
                this.failConfiguration("商品配置加载超时，请重试。");
              }
            }, 15000);
          }
          // v6.5：壳层配置下发（选配方式标题文本，后台可自定义）
          try {
            const sf = this.$refs.configPanel && this.$refs.configPanel.querySelector("iframe");
            if (sf && sf.contentWindow) {
              sf.contentWindow.postMessage({
                v: 1, source: "cart-parent", type: "shell-config",
                productId: this.selectedProductId, nonce: this.embedNonce,
                tabsTitle: this.railTabsTitle || "选配方式",
              }, window.location.origin);
            }
          } catch (e) { }
        },
        recordCartEntry(mode, url, extra = {}) {
          if (window.__THEME_PREVIEW__) return;
          const state = window.history.state;
          const current = state?.cra1CartPosition ?? this.__cartEntry?.position ?? 0;
          const position = mode === "push" ? current + 1 : current;
          window.history[mode === "push" ? "pushState" : "replaceState"]({ ...state, ...extra, cartSel: true, cra1CartPosition: position }, "", url);
          this.__cartEntry = { url: window.location.href, position, index: window.navigation?.currentEntry?.index };
        },
        updateUrlParam(key, val, mode) {
          const url = new URL(window.location.href);
          if (val === 0 || val === "" || val === null) url.searchParams.delete(key);
          else url.searchParams.set(key, val);
          const newUrl = url.pathname + url.search.replace(/\+/g, "%20") + url.hash;
          if (newUrl === window.location.pathname + window.location.search + window.location.hash) return;
          this.recordCartEntry(mode, newUrl);
        },
        syncUrlSelection() {
          this.updateUrlParam("fpg_id", this.select_first_obj.id, "replace");
          this.updateUrlParam("spg_id", this.select_second_obj.id, "replace");
        },
        async applyDefaultSelection(list) {
          if (!this.cartConfigReady || this.selectedProductId || this.productLinkNotice || this.selectionConfirmPending) return;
          const explicitProduct = this.urlProductId;
          if (!this.isNormal) return;
          if (!this.isMobileCart && !explicitProduct) return;
          if (!list.length && !explicitProduct) return;
          const requestId = this.goodsListRequestId;
          const selection = this.moduleSelectionRequestId;
          const stillCurrent = () => requestId === this.goodsListRequestId &&
            selection === this.moduleSelectionRequestId && !this.selectedProductId && !this.selectionConfirmPending;
          const preview = Boolean(window.__THEME_PREVIEW__);
          const preferred = explicitProduct || (preview && this.nativeProductIds.includes(this.defaultProductId) ? 0 : this.defaultProductId);
          if (!preview && !explicitProduct && (!preferred || this.goodsParmas.keywords.trim())) return;
          const matches = item => Number(item.id) === preferred;
          let target = preferred ? list.find(matches) : null;
          // The chosen product may be beyond the first list page. Read it through
          // the same group-filtered list API, so another group never leaks in.
          if (!target && preferred) {
            try {
              const res = await productGoods({ ...this.goodsParmas, keywords: "", id: this.select_second_obj.id, page: 1, limit: 1, 'product_ids[0]': preferred });
              target = (res.data?.data?.list || []).find(matches);
              if (target) this.prepareCatalogCard(target);
            } catch (_) {
              if (explicitProduct) {
                if (stillCurrent()) this.setProductLinkIssue("retry");
                return;
              }
            }
          }
          if (!stillCurrent()) return;
          if (explicitProduct) {
            if (target && this.isSellable(target)) this.doSelectProduct(target, "replace");
            else this.setProductLinkIssue(target ? "soldOut" : "unavailable");
            return;
          }
          if (!this.isMobileCart) return;
          if (!preview) {
            this.featuredCatalogItem = target && this.isSellable(target) && !this.goodsParmas.keywords.trim() ? target : null;
            return;
          }
          // The theme editor can still preview its configuration with sample data.
          const canPreview = item => item && this.isSellable(item) && this.isThemedProduct(item);
          const example = canPreview(target) ? target : list.find(canPreview);
          if (example) this.doSelectProduct(example, "auto");
        },
        handleEmbedMessage(event) {
          if (event.origin !== window.location.origin) return;
          if (!event.source || !this.$refs.configPanel) return;
          const frame = this.$refs.configPanel.querySelector("iframe");
          if (!frame || event.source !== frame.contentWindow) return;
          let data = event.data;
          if (typeof data === "string") { try { data = JSON.parse(data); } catch (e) { return; } }
          if (!data || data.v !== 1) return;
          if (Number(data.productId) !== Number(this.selectedProductId)) return;
          if (data.nonce !== this.embedNonce) return;
          switch (data.type) {
            case "config-native":
              clearTimeout(this.embedTimer);
              // Clicking an automatically selected card adds its product_id as well.
              if (productPage || Number(this.getQuery("product_id")) === Number(this.selectedProductId)) {
                window.location.replace(this.nativeConfigHref());
              } else {
                this.nativeProductIds.push(Number(this.selectedProductId));
                this.resetProductSelection();
                if (!this.goodSLoading) this.applyDefaultSelection(this.goodsList);
              }
              break;
            case "config-ready":
              clearTimeout(this.embedTimer);
              this.configState = "ready";
              if (Number.isSafeInteger(data.height) && data.height > 0) this.frameHeight = Math.max(240, data.height);
              break;
            case "config-resize":
              if (this.configState === "ready" && Number.isSafeInteger(data.height) && data.height > 0) {
                this.frameHeight = Math.max(240, data.height);
              }
              break;
            case "config-error":
              clearTimeout(this.embedTimer);
              this.failConfiguration(window.CRA1Shared.Errors.message(data.message, { fallback:'商品配置暂时无法加载，请稍后重试' }));
              break;
            case "config-dirty":
              this.embedDirty = !!data.dirty;
              break;
            case "cart-count":
              try {
                localStorage.setItem("cartNum", `cartNum-${data.count || 0}`);
              } catch (e) { }
              // v6.6：加购后即时刷新顶栏购物车角标
              this.refreshTopCart();
              break;
            case "checkout-navigation":
              if (data.url && /^\/cart\/(settlement|shoppingCar)\.htm/.test(String(data.url))) {
                window.location.href = data.url;
              }
              break;
            case "rail-data":
            case "rail-updated":
              // 价格计算器数据（v6）：桥接成功
              this.railState = "bridged";
              this.applyRailData(data.payload || {});
              if (data.type === "rail-data") this.railPost("rail-period-location", {inSidebar:this.desktopRailPeriod});
              break;
            case "rail-fallback":
              // 壳侧 VM 不可达：降级提示（iframe 内保留 v5 侧栏卡片）
              this.closeQuote();
              this.railState = "fallback";
              this.railLoading = false;
              this.railFallbackText = window.CRA1Shared.Errors.message(data.message, { fallback:'请在下方查看价格并完成订购' });
              break;
            case "rail-added":
            case "rail-action-result": {
              const submission = this.railSubmission;
              if (!submission || data.requestId !== submission.id) break;
              const adding = submission.type === "rail-add";
              if (adding !== (data.type === "rail-added")) break;
              this.finishRailSubmission(data.reason);
              if (adding && data.success === true && data.failed !== true) {
                this.embedDirty = false;
                this.refreshTopCart();
                this.closeQuote();
                this.railConfirmAfterAdd();
              }
              break;
            }
            case "rail-coupon-result":
              this.railCouponBusy = false;
              this.railCouponApplied = String(data.applied || "");
              if (data.success) this.railCoupon = this.railCouponApplied;
              if (data.message) {
                const message = window.CRA1Shared.Errors.message(data.message, { fallback: "优惠码暂时无法使用，请重试" });
                if (this.quotePhone && this.quoteOpen && this.quoteSheet === "fees") this.phoneCouponMessage = message;
                else this.$message[data.success ? "success" : "error"](message);
              }
              break;
            default:
              break;
          }
        },
        /* ---- 价格计算器（v6）：父侧状态与方法 ---- */
        resetRail() {
          this.clearRailSubmission();
          this.railState = 'idle';
          this.railHasQuote = false;
          this.railEditSequence = null;
          this.railLoading = true;
          this.railAvailability = 'loading';
          this.railConfigStatus = '';
          this.railDurationRequired = true;
          this.railBillingType = '';
          this.resetPhoneQty();
          this.railDurations = [];
          this.railDurationId = 0;
          this.railQty = { allow: false, min: 1, max: 999, cur: 1 };
          this.railPrice = { currency: '', suffix: '', calcText: '', originText: '', hasDiscount: false };
          this.railPreview = [];
          this.railCoupon = '';
          this.railCouponApplied = '';
          this.railCouponBusy = false;
          this.phoneCouponMessage = "";
          this.closeQuote();
          this.previousQuote = null;
          this.clearQuoteDifference();
        },
        clearQuoteDifference() {
          clearTimeout(this.quoteDifferenceTimer);
          this.railDifference = '';
          if (this.railChangedRows.length) this.railChangedRows = [];
        },
        compareQuote(p) {
          const cycle = this.railDurations.find(row => row.id === this.railDurationId);
          const scope = JSON.stringify([this.selectedProductId, this.embedNonce, this.railDurationRequired ? (cycle?.cycleId ?? cycle?.id) : null,
            this.railPrice.currency, this.railPrice.suffix, this.commonData.currency_code || '', this.railQty.cur, this.railCouponApplied]);
          const price = quoteCents(p.price?.calcText);
          if (!this.isThemedProduct(this.selectedProduct) || this.railAvailability !== 'ready' || !Array.isArray(p.preview)
              || (this.railDurationRequired && !cycle) || price === null) {
            if (this.railAvailability !== 'loading' || this.previousQuote?.scope !== scope) this.previousQuote = null;
            this.clearQuoteDifference();
            return;
          }
          const lines = this.railPreview.map(row=>[String(row.name||''),String(row.value||''),String(row.price||'')]);
          const now = {scope,price,lines};
          const before = this.previousQuote;
          this.previousQuote = now;
          if (!before || before.scope !== scope) { this.clearQuoteDifference(); return; }
          const changed = lines.filter(row=>!before.lines.some(old=>old.every((v,i)=>v===row[i]))).map(row=>row[0]);
          if (!changed.length && before.price===price) return;
          this.clearQuoteDifference();
          this.railChangedRows = changed;
          if (before.price !== price) {
            this.railDifference = '本次 '+(price>before.price?'+':'−')+this.railPrice.currency+
              (Math.abs(price-before.price)/100).toFixed(2)+this.railPrice.suffix+(cycle?.name?' / '+cycle.name:'');
          }
          this.quoteDifferenceTimer=setTimeout(()=>this.clearQuoteDifference(),5000);
        },
        applyRailData(p) {
          // A supported frame echoes the last edit it received. A snapshot
          // queued before a newer edit must not restore the previous price.
          if (this.railEditSequence != null && p.editSequence !== this.railEditSequence) return;
          if (p.editSequence === 0) this.railEditSequence = 0;
          this.railAvailability = p.availability || "ready";
          this.railConfigStatus = p.configStatus || "";
          this.railLoading = !!this.railSubmission || this.railAvailability !== "ready";
          // Native modules can briefly report empty cycles, defaults and an empty
          // preview during a recalculation. Keep the last confirmed controls and
          // details for this frame, withhold its payable total until the new quote.
          if (this.railAvailability === "loading" && !this.railConfigStatus && this.railHasQuote) {
            this.railPrice.calcText = '';
            this.railPrice.originText = '';
            this.clearQuoteDifference();
            return;
          }
          this.railHasQuote = this.railAvailability === "ready";
          if (p.couponApplied !== undefined) {
            const applied = String(p.couponApplied || "");
            if (this.quotePhone && (applied || this.railCoupon === this.railCouponApplied)) this.railCoupon = applied;
            this.railCouponApplied = applied;
          }
          this.railDurationRequired = p.durationRequired !== false;
          this.railBillingType = p.billingType || '';
          if (Array.isArray(p.durations) && (p.durations.length !== this.railDurations.length ||
            p.durations.some((cycle, index) => !sameQuoteRecord(this.railDurations[index], cycle)))) this.railDurations = p.durations;
          if (p.current !== undefined && p.current !== null) {
            const duration = this.railDurations.find(d => String(d.id) === String(p.current));
            this.railDurationId = duration ? duration.id : "";
          } else {
            this.railDurationId = "";
          }
          if (p.qty) Object.assign(this.railQty, {
            allow: !!p.qty.allow,
            min: Number(p.qty.min) || 1,
            max: Number(p.qty.max) || 999,
            cur: Number(p.qty.cur) || 1,
          });
          if (p.price) {
            Object.assign(this.railPrice, {
              currency: String(this.commonData.currency_prefix ?? p.price.currency ?? "¥"),
              suffix: String(this.commonData.currency_suffix ?? p.price.suffix ?? ""),
              calcText: String(p.price.calcText ?? ""),
              originText: String(p.price.originText ?? ""),
              hasDiscount: !!p.price.hasDiscount,
            });
          }
          if (this.railHasQuote && Array.isArray(p.preview)) this.railPreview = quoteDetails(this.railPreview, p.preview);
          else if (!this.railHasQuote && this.railPreview.length) this.railPreview = [];
          this.compareQuote(p);
        },
        railPost(type, extra) {
          if (!this.$refs.configPanel) return;
          const frame = this.$refs.configPanel.querySelector("iframe");
          if (!frame || !frame.contentWindow) return;
          try {
            frame.contentWindow.postMessage(Object.assign({
              v: 1, source: "cart-parent", type,
              productId: this.selectedProductId, nonce: this.embedNonce,
            }, extra || {}), window.location.origin);
          } catch (e) { }
        },
        requestRailQuote(type, extra = {}) {
          if (type === "rail-set") this.embedDirty = true;
          if (this.railEditSequence != null) extra.editSequence = ++this.railEditSequence;
          this.railLoading = true;
          this.railAvailability = 'loading';
          this.railPrice.calcText = '';
          this.railPrice.originText = '';
          this.clearQuoteDifference();
          this.railPost(type, extra);
        },
        railSetDuration(id) {
          const cycle = this.railDurations.find(row => row.id === id);
          this.requestRailQuote("rail-set", { field: "duration", value: id, cycleId: cycle?.cycleId });
        },
        railSetQty(val) {
          this.requestRailQuote("rail-set", { field: "qty", value: val });
        },
        resetPhoneQty() {
          clearTimeout(this.phoneQtyTimer);
          this.phoneQtyDraft = null;
        },
        editPhoneQty(value) {
          if (!this.railQty.allow || this.railSubmission) return;
          clearTimeout(this.phoneQtyTimer);
          this.phoneQtyDraft = value;
          this.embedDirty = true;
          if (!this.phoneQtyInvalid) this.phoneQtyTimer = setTimeout(this.commitPhoneQty, 200);
        },
        commitPhoneQty() {
          if (this.phoneQtyDraft === null || this.phoneQtyInvalid || this.railSubmission) return;
          const value = Number(this.phoneQtyDraft);
          this.resetPhoneQty();
          if (this.railQty.allow && this.railQty.cur !== value) {
            this.railQty.cur = value;
            this.railSetQty(value);
          }
        },
        stepPhoneQty(delta) {
          const base = this.phoneQtyInvalid ? this.railQty.cur : Number(this.phoneQtyValue);
          this.editPhoneQty(String(Math.max(this.railQty.min, Math.min(this.railQty.max, base + delta))));
          this.commitPhoneQty();
        },
        pickPhoneCycle(cycle) {
          if (this.railSubmission) return;
          if (cycle.id !== this.railDurationId) {
            this.railDurationId = cycle.id;
            this.railSetDuration(cycle.id);
          }
          this.closeQuote();
        },
        railApplyCoupon() {
          const code = String(this.railCoupon || "").trim();
          if (!code || this.railCouponBusy) return;
          this.phoneCouponMessage = "";
          this.railCouponBusy = true;
          this.requestRailQuote("rail-set", { field: "coupon", value: code });
        },
        railRemoveCoupon() {
          if (this.railCouponBusy) return;
          this.phoneCouponMessage = "";
          this.railCouponBusy = true;
          this.requestRailQuote("rail-set", { field: "coupon-remove" });
        },
        clearRailSubmission() {
          clearTimeout(this.railSubmitTimer);
          this.railSubmission = null;
        },
        finishRailSubmission(reason) {
          const type = this.railSubmission?.type;
          this.clearRailSubmission();
          this.railLoading = this.railAvailability !== "ready";
          if (reason === "timeout" && type === "rail-add") {
            this.$message.warning("暂未收到加购结果，请先查看购物车，再决定是否重试。");
          } else if (reason === "timeout" && type === "rail-save") {
            this.$message.warning("暂未收到保存结果，请先查看购物车，再决定是否重试。");
          }
        },
        submitRailAction(type) {
          if (!this.quotePurchasable) return;
          this.railLoading = true;
          const requestId = this.embedNonce + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
          this.railSubmission = { id: requestId, type };
          this.railPost(type, { requestId });
          this.railSubmitTimer = setTimeout(() => {
            if (this.railSubmission?.id === requestId) this.finishRailSubmission("timeout");
          }, type === "rail-buy" ? 8000 : 32000);
        },
        railAddCart() {
          this.submitRailAction("rail-add");
        },
        railPrimaryAction() {
          this.submitRailAction(this.isEditingCartItem ? "rail-save" : "rail-buy");
        },

        openQuote(sheet) {
          const panel = this.$refs.quotePanel;
          if (!this.quoteCompact || !panel || this.quoteOpen) return;
          this.quoteSheet = sheet === "period" ? "period" : "fees";
          this.phoneCouponMessage = "";
          if (this.quotePhone) this.watchPhoneSheet(panel);
          if (typeof panel.showModal === "function") panel.showModal();
          else panel.setAttribute("open", "");
          this.quoteOpen = true;
          this.$nextTick(() => {
            if (!this.quoteOpen) return;
            const target = this.quoteSheet === "period" && (panel.querySelector("input:checked") || panel.querySelector("input[type=radio]"));
            (target || panel.querySelector(".cq-close"))?.focus({ preventScroll: true });
          });
        },
        watchPhoneSheet(panel) {
          const dock = this.$refs.phoneDock;
          if (!dock) return;
          const update = () => {
            const viewport = window.visualViewport;
            const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
            // Above the dock, or just above the keyboard while entering a coupon.
            const bottom = Math.max(window.innerHeight - dock.getBoundingClientRect().top, window.innerHeight - visibleBottom, 0);
            panel.style.setProperty("--cq-sheet-bottom", bottom + "px");
            panel.style.setProperty("--cq-sheet-room", Math.max(0, window.innerHeight - bottom - (viewport?.offsetTop || 0) - 8) + "px");
          };
          update();
          const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
          observer?.observe(dock);
          window.visualViewport?.addEventListener("resize", update);
          window.visualViewport?.addEventListener("scroll", update);
          this.stopPhoneSheet = () => {
            observer?.disconnect();
            window.visualViewport?.removeEventListener("resize", update);
            window.visualViewport?.removeEventListener("scroll", update);
          };
        },
        closeQuote() {
          if (!this.quoteOpen) return;
          const panel = this.$refs.quotePanel;
          if (typeof panel?.close === "function" && panel.open) panel.close();
          else panel?.removeAttribute("open");
          this.onQuoteClosed();
        },
        onQuoteClosed() {
          if (!this.quoteOpen || this.$refs.quotePanel?.open) return;
          this.quoteOpen = false;
          this.stopPhoneSheet?.();
          this.stopPhoneSheet = null;
          const trigger = this.quoteSheet === "period" ? this.$refs.phonePeriodTrigger : this.$refs.quoteTrigger;
          trigger?.focus({ preventScroll: true });
        },
        quoteEscape(event) {
          const selector = this.$refs.quotePeriod;
          if (selector?.visible) {
            event.preventDefault();
            event.stopPropagation();
            selector.visible = false;
            selector.focus();
          } else if (this.quoteOpen) {
            event.preventDefault();
            this.closeQuote();
          }
        },
        railRetryBridge() {
          this.requestRailQuote(this.railAvailability === 'error' ? "rail-requote" : "rail-init");
        },
        railConfirmAfterAdd() {
          this.$confirm(
            this.lang.product_add_success || "已加入购物车",
            this.lang.tip || "提示",
            {
              confirmButtonText: this.lang.product_settlement || "去购物车结算",
              cancelButtonText: this.lang.product_continue || "继续配置",
              type: "success",
            }
          ).then(() => {
            window.location.href = "/cart/shoppingCar.htm";
          }).catch(() => { });
        },
        /* v6.6：即时刷新顶栏购物车角标（模块 iframe 同源，storage/桥接双通道触发） */
        refreshTopCart() {
          const tm = this.$refs.topMenu;
          if (tm && typeof tm.getCartList === "function") {
            try { tm.getCartList(); } catch (e) { }
          }
        },
        async handlePopState() {
          const sequence = ++this.__cartPopSequence;
          const previous = this.__cartEntry;
          const url = window.location.href;
          if (!previous || previous.url === url) return;
          const before = new URL(previous.url);
          const after = new URL(url);
          const changesSelection = ["product_id", "fpg_id", "spg_id", "config", "change", "name"]
            .some(key => before.searchParams.get(key) !== after.searchParams.get(key));
          if (changesSelection && (this.embedDirty || this.entryCartEdit)) {
            const discard = await this.discardSelectionDecision();
            if (sequence !== this.__cartPopSequence || url !== window.location.href) return;
            if (!discard) {
              // Traverse back to the accepted entry so Forward and Back both remain usable.
              const index = window.navigation?.currentEntry?.index;
              const position = window.history.state?.cra1CartPosition;
              const delta = Number.isInteger(previous.index) && Number.isInteger(index)
                ? previous.index - index : previous.position - position;
              if (Number.isInteger(delta) && delta !== 0) window.history.go(delta);
              else this.recordCartEntry("replace", previous.url);
              return;
            }
          }
          this.recordCartEntry("replace", url);
          if (!changesSelection) return;
          this.cartPickerOpen = false;
          const pid = this.getQuery("product_id") * 1 || 0;
          const fpg = this.getQuery("fpg_id") * 1 || 0;
          const spg = this.getQuery("spg_id") * 1 || 0;
          if (pid && pid !== this.selectedProductId) {
            const target = this.goodsList.find(x => Number(x.id) === pid && this.isSellable(x));
            if (target && (!spg || spg === Number(this.select_second_obj.id)) && (!fpg || fpg === Number(this.select_first_obj.id))) {
              this.doSelectProduct(target, "replace"); return;
            }
            // A history entry can refer to another category or a later list page.
            // Resolve its product again without pushing a new history entry.
            this.urlProductId = pid;
            this.fpg_id = fpg;
            this.spg_id = spg;
            this.selectedProductId = 0;
            this.selectedProduct = null;
            this.configState = "idle";
            this.resetGoodsListState();
            this.initData();
            return;
          }
          if (!pid) {
            this.urlProductId = 0;
            this.setProductLinkIssue("");
            if (this.selectedProductId) this.resetProductSelection();
          }
          if (!pid && fpg && spg) {
            const groups = await this.browseFirstGroup(fpg);
            if (sequence === this.__cartPopSequence && groups) return this.selectSecondType(spg, true, true);
            return;
          }
          if (fpg && fpg !== Number(this.select_first_obj.id)) {
            this.selectFirstType(fpg, true);
          } else if (spg && spg !== Number(this.select_second_obj.id)) {
            this.selectSecondType(spg, true);
          } else if (!pid) {
            this.applyDefaultSelection(this.goodsList);
          }
        },
        handleViewportChange() {
          this.$data.__viewportW = window.innerWidth;
          if (!productPage) this.$nextTick(this.needScroll);
        },
        /* ================= 融合页结束 ================= */
        loadMoreProducts() {
          if (this.usesCatalogPages || !this.isNormal || this.goodSLoading || this.catalogError || this.scrollDisabled) return;
          this.goodsParmas.page++;
          return this.getProductGoodList();
        },
        // 滚动计算
        scrollBottom() {
          if (this.usesCatalogPages || !this.$refs.productGrid || !this.isNormal || !this.goodsList.length || this.goodSLoading || this.scrollDisabled || this.manualCatalogPage || this.catalogError) {
            return;
          }
          const scrollTop =
            document.documentElement.scrollTop || document.body.scrollTop;
          const clientHeight = document.documentElement.clientHeight;
          const scrollHeight = document.documentElement.scrollHeight;
          const gridBottom = this.$refs.productGrid?.getBoundingClientRect().bottom;
          if ((gridBottom >= 0 && gridBottom <= clientHeight + 1) || scrollTop + clientHeight >= scrollHeight - 1) this.loadMoreProducts();
        },
      },
      beforeDestroy() {
        this._domainObserver?.disconnect();
        this.resetPhoneQty();
        clearTimeout(this.quoteDifferenceTimer);
        this.goodsListRequestId++;
        this.resetDomainState(true);
        this.moduleSelectionRequestId++;
        this.closeQuote();
        this.clearRailSubmission();
      },
      watch: {
        domainPanelKey(key) {
          ++this.domainCartRead;
          this._domainObserver?.disconnect();
          this._domainQuotes=null;
          this.checkList=[]; this.carList=[]; this.domainCartRevision=''; this.domainCartError='';
          this.domainCartSaving=false; this.isCarLoading=false;
          if (key) this.getCarList();
        },
        catalogLayout(layout, previous) {
          if (productPage || !this.isNormal || this.secondLoading || !this.select_second_obj.id) return;
          const group = layout.mobile && this.goodsParmas.keywords ? "" : this.select_second_obj.id;
          if (this.goodsParmas.limit === layout.size && this.goodsParmas.id === group && layout.mode === previous.mode) return;
          this.goodsParmas.id = group;
          this.goodsParmas.page = 1;
          this.resetGoodsListState();
          this.getProductGoodList();
        },
        desktopRailPeriod(inSidebar) { this.railPost("rail-period-location", {inSidebar}); },
        quoteCompact() { this.closeQuote(); },
        quotePhone() {
          this.closeQuote();
          this.commitPhoneQty();
          this.resetPhoneQty();
        },
        isMobileCart(mobile) {
          if (productPage) return;
          this.$nextTick(this.placeStockEntry);
          this.catalogGroupFolded = false;
          this.browseRequestId++;
          this.browseFirstId = 0;
          this.browsePending = false;
          this.browseFailed = false;
          if (mobile) {
            if (!this.goodSLoading) this.applyDefaultSelection(this.goodsList);
          } else {
            this.cartPickerOpen = false;
            // Preserve a visitor's in-progress mobile configuration across a resize.
            // Unedited automatic previews can be released when the wider catalogue appears.
            if (this.selectedProduct && !this.embedDirty && !this.entryCartEdit && !this.getQuery("product_id")) this.resetProductSelection();
          }
        },
        "select_first_obj.id": function (val) {
          // User category changes reset selection in the explicit handlers.
          // Normalising an entry must preserve its product/configuration query.
          this.updateUrlParam("fpg_id", val, "replace");
        },
        "select_second_obj.id": function (val) {
          this.updateUrlParam("spg_id", val, "replace");
        },
      },
    }).$mount(template);
  }
  if (window.CRA1CloudStart?.current() && document.currentScript?.hasAttribute('data-cra1-product-entry') &&
      typeof Vue === 'function' && typeof topMenu !== 'undefined' && typeof asideMenu !== 'undefined' && window.lang) {
    mountCart();
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountCart, { once: true });
  } else {
    mountCart();
  }
})(window);
