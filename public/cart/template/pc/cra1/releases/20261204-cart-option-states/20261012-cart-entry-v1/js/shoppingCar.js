(function (window, undefined) {
  function offerValue(field, value) {
    if (value == null || (field === "event_promotion" && (value === 0 || value === "0"))) return "";
    return String(value);
  }
  function rowKey(row) {
    return JSON.stringify([Number(row.product_id), row.config_options || {}, row.customfield || {}, row.self_defined_field || {}],
      (_, value) => value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value);
  }
  function carrySelection(previous, checked, rows) {
    const groups = new Map(), selected = new Set(checked), positions = [];
    for (const old of previous) {
      const key = rowKey(old), group = groups.get(key) || {total:0, selected:0};
      group.total += old.savedQty;
      if (selected.has(old.position)) group.selected += old.savedQty;
      groups.set(key, group);
    }
    let mixed = false;
    rows.forEach((row, pos) => {
      const group = groups.get(rowKey(row));
      if (!group?.selected) return;
      if (group.selected === group.total && Number(row.qty) === group.total) positions.push(pos);
      else mixed = true;
    });
    return {positions, mixed};
  }
  var old_onload = window.onload;
  window.onload = function () {
    const template = document.getElementsByClassName("template")[0];
    Vue.prototype.lang = window.lang;
    new Vue({
      components: {
        asideMenu,
        topMenu,
        discountCode: {
          extends: discountCode,
          props: { savedCode: String, savingOffer: Boolean },
          watch: {
            isLoading: {sync:true, handler(busy) { this.$emit('cart-validation', busy, !!this.appliedPromoCode); }},
            savedCode: { immediate: true, handler: "showSavedCode" },
            savingOffer(pending) { if (!pending) this.showSavedCode(); },
          },
          methods: {
            showSavedCode() {
              if ("appliedPromoCode" in this.$data) this.appliedPromoCode = this.savedCode || "";
            },
          },
        },
        eventCode,
      },
      created() {
        localStorage.frontMenusActiveId = "";
        this.getCommonData();
        // 购物车主题后台文案（cra1admin cart 配置域公开快照 v2；拉取失败走多语言默认）
        if (window.__CRA1_CART_SNAPSHOT_PROMISE__) {
          window.__CRA1_CART_SNAPSHOT_PROMISE__.then((snap) => {
            const sc = snap?.content?.shoppingcar;
            if (!sc || this._cartClosed) return;
            const empty = sc.empty || {};
            this.emptyTitle = empty.title || "";
            this.emptyDesc = empty.description || "";
            this.emptyBtn = empty.button_text || "";
            this.emptyTarget = empty.button_target || "";
            this.emptyReady = true;
            const rec = sc.recommendations || {};
            if (rec.enabled && Array.isArray(rec.items) && rec.items.length) {
              this.hotTitle = rec.title || "";
              this._recommendationOrder = rec.items.map(item => String(item?.product_id));
              this._pendingRecommendations = rec.items;
              this.loadEmptyCartRecommendations();
            }
          });
        }
      },
      mounted() {
        this.addons_js_arr = JSON.parse(
          document.querySelector("#addons_js").getAttribute("addons_js")
        ); // 插件列表
        const arr = this.addons_js_arr.map((item) => {
          return item.name;
        });
        if (arr.includes("PromoCode")) {
          // 开启了优惠码插件
          this.isShowPromo = true;
        }
        if (arr.includes("IdcsmartClientLevel")) {
          // 开启了等级优惠
          this.isShowLevel = true;
        }
        if (arr.includes("EventPromotion")) {
          // 开启活动满减
          this.isShowFull = true;
        }
        this.getCartList();
        const footer = this.$el.querySelector('.el-footer');
        if (footer && typeof ResizeObserver !== 'undefined') {
          this._cartFooterObserver = new ResizeObserver(this.syncCartFooterHeight);
          this._cartFooterObserver.observe(footer);
        }
        window.addEventListener('resize', this.syncCartFooterHeight);
        this.syncCartFooterHeight();
      },
      updated() {
        // 关闭loading
        document.getElementById("mainLoading").style.display = "none";
        document.getElementsByClassName("template")[0].style.display = "block";
        this.syncCartFooterHeight();
      },
      beforeDestroy() {
        this._cartClosed = true;
        ++this.listRequest;
        this.showList.forEach(item => clearTimeout(item.quantityTimer));
        if (this._cartFooterObserver) this._cartFooterObserver.disconnect();
        window.removeEventListener('resize', this.syncCartFooterHeight);
      },
      data() {
        return {
          timer1: null,
          // 购物车主题后台文案（快照合并；空 = 多语言默认）
          emptyTitle: "",
          emptyDesc: "",
          emptyBtn: "",
          emptyTarget: "",
          emptyReady: false,
          cartIsEmpty: false,
          hotTitle: "",
          hotProducts: [],
          recommendationsFailed: false,
          recommendationsLoading: false,
          cartWriteFailures: 0,
          listLoding: false,
          listError: "",
          listRequest: 0,
          cartRevision: "",
          commonData: {},
          searchVal: "",
          checkedCities: [],
          visible: false,
          showList: [],
          addons_js_arr: [], // 插件列表
          shoppingList: [],
          isShowPromo: false, // 是否开启优惠码
          isShowLevel: false, // 是否开启等级优惠
          isShowFull: false, // 是否开启满减优惠
          settleLoading: false,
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
        filterMoney(money) {
          const amount = window.CRA1Shared.Checkout.quoteAmount(money);
          return amount === null ? '价格待确认' : formatNuberFiexd(amount);
        },
      },
      computed: {
        hotVisible() {
          return this.cartIsEmpty ? this.hotProducts : [];
        },
        selectedRows() {
          const positions = new Set(this.checkedCities);
          return this.showList.filter(row => positions.has(row.position));
        },
        totalPrice() {
          if (this.listLoding || this.listError || (this.checkedCities.length && this.checkoutBlocked)) return null;
          return this.selectedRows.reduce((total, row) => total + Number(row.calcItemPrice), 0);
        },
        checkoutBlocked() {
          return this.listLoding || !!this.listError || !this.checkedCities.length ||
            this.selectedRows.length !== this.checkedCities.length || this.selectedRows.some(row => !this.canSelectRow(row));
        },
        selectableRows() {
          return this.nowList.filter(this.canSelectRow);
        },
        offerWaiting() {
          return this.selectedRows.some(row => row.offerChecks || row.offerPending || row.offerPricing);
        },
        checkAll() {
          const selected = new Set(this.checkedCities);
          return this.selectableRows.length > 0 && this.selectableRows.every(row => selected.has(row.position));
        },
        nowList() {
          if (this.searchVal !== "") {
            return this.showList.filter((item) =>
              item.name.includes(this.searchVal)
            );
          } else {
            return this.showList;
          }
        },
      },
      methods: {
        syncCartFooterHeight() {
          const footer = this.$el.querySelector('.el-footer');
          if (footer) this.$el.style.setProperty('--cra1-basket-footer-height', Math.ceil(footer.getBoundingClientRect().height) + 'px');
        },
        go(url) {
          location.href = url;
        },
        async loadEmptyCartRecommendations(retry = false) {
          if (this.recommendationsLoading || !this.cartIsEmpty || !this._pendingRecommendations ||
              (this.recommendationsFailed && !retry)) return;
          this.recommendationsLoading = true;
          const failed = [];
          // 配置和购物车可能先后到达。先取走条目，避免刷新列表时重复请求。
          const items = this._pendingRecommendations;
          this._pendingRecommendations = null;
          const products = await Promise.all(items.map(async (item) => {
            if (!item?.product_id || item.enabled === false) return null;
            try {
              const { data } = await apiProductDetail({ id: item.product_id });
              const product = data?.data?.product;
              if (data?.status != null && Number(data.status) !== 200) throw {data};
              if (!product?.id || String(product.id) !== String(item.product_id) || product.hidden == 1) return null;
              const amount = window.CRA1Shared.Checkout.quoteAmount(product.price);
              const price = amount === null ? '' : (this.commonData.currency_prefix || '') +
                formatNuberFiexd(amount) + (this.commonData.currency_suffix || '') + (product.cycle ? '/' + product.cycle : '');
              return {
                pid: product.id,
                title: item.title_override || product.name || "",
                desc: item.desc_override || price,
              };
            } catch (error) {
              const status = Number(error.data?.status || error.response?.status || error.status);
              if (![400,403,404,410].includes(status)) failed.push(item);
              return null;
            }
          }));
          this.recommendationsLoading = false;
          if (this._cartClosed) return;
          this._pendingRecommendations = failed.length ? failed : null;
          this.recommendationsFailed = failed.length > 0;
          const order = this._recommendationOrder || items.map(item => String(item?.product_id));
          const available = new Map(this.hotProducts.concat(products.filter(Boolean)).map(p => [String(p.pid), p]));
          this.hotProducts = order.map(id => available.get(id)).filter(Boolean);
        },
        // 获取购物车列表
        getCartList(snapshot, offerKey) {
          if (this._cartClosed) return;
          const request = ++this.listRequest;
          // A guarded write may merge rows. Keep uniquely identifiable, unchanged rows
          // alive so their debounced inputs and queued writes follow their new positions.
          const retained = new Map();
          const mergedQuantities = new Map();
          if (snapshot && offerKey) {
            const old = new Map(), incoming = new Map();
            for (const row of this.shoppingList) {
              const key = rowKey(row);
              old.set(key, old.has(key) ? null : row);
            }
            for (const row of snapshot.list) {
              const key = rowKey(row);
              incoming.set(key, incoming.has(key) ? null : row);
            }
            for (const [key, row] of old) {
              if (row && incoming.get(key) && row.savedQty === Number(incoming.get(key).qty)) retained.set(key, row);
            }
            // V10 has committed this merge under our cart revision. Rebase any
            // local quantity edits from its contributing rows onto that exact result.
            const group = this.shoppingList.filter(row => rowKey(row) === offerKey);
            const merged = incoming.get(offerKey);
            if (merged && group.length > 1 && group.some(row => row.quantityPending) &&
                group.reduce((sum,row) => sum + row.savedQty, 0) === Number(merged.qty)) {
              mergedQuantities.set(offerKey, group.reduce((sum,row) => sum + (row.quantityPending ? Number(row.qty) : row.savedQty), 0));
            }
          }
          const keep = new Set(retained.values());
          for (const row of this.shoppingList) {
            if (!keep.has(row)) clearTimeout(row.quantityTimer);
          }
          if (!snapshot) this.checkedCities = [];
          this.cartIsEmpty = false;
          this.listLoding = true;
          this.listError = "";
          const read = snapshot ? Promise.resolve({data:{data:snapshot}}) : Axios.get('/cart', {headers:{'X-CRA1-Cart':'read'}});
          return read
            .then((res) => {
              if (request !== this.listRequest) return;
              if (res.data.status != null && Number(res.data.status) !== 200) throw res;
              this.cartRevision = res.data.data.cra1_revision || '';
              this.shoppingList = res.data.data.list.map((item, index) => {
                const old = retained.get(rowKey(item));
                if (old) {
                  old.position = index;
                  old.name = item.name;
                  old.stock_qty = Number(item.stock_qty);
                  old.stock_control = Number(item.stock_control);
                  old.isShowTips = old.stock_control === 1 && old.qty > old.stock_qty;
                  return old;
                }
                item.price = null;
                item.calcItemPrice = null;
                item.base_price = null;
                item.preview = [];
                item.info = null;
                item.usageRates = [];
                item.priceError = "";
                item.quoteRequest = 0;
                item.quantityTimer = null;
                item.quantityPending = false;
                item.quantityEdit = 0;
                item.offerPending = 0;
                item.qty = Number(item.qty);
                item.savedQty = item.qty;
                item.unitPrice = null;
                item.offerChecks = 0;
                item.offerPricing = !!offerKey && offerKey === rowKey(item);
                item.offerMessage = '';
                item.stock_control = Number(item.stock_control);
                item.stock_qty = Number(item.stock_qty);
                item.customfield = item.customfield || {};
                item.code_discount = 0; // 商品优惠码抵扣金额
                item.level_discount = 0; // 商品等级优惠折扣金额
                item.eventDiscount = 0; // 商品活动优惠金额
                item.position = index; // 商品所在购物车位置
                item.isShowTips = item.stock_control === 1 && item.qty > item.stock_qty;
                item.priceLoading = !item.isShowTips;
                item.isLoading = !item.isShowTips;
                return item;
              });
              const arr = this.shoppingList.filter((arritem) => {
                return Number(arritem.customfield?.is_domain) !== 1;
              });
              this.listLoding = false;
              this.showList = [...arr];
              for (const row of arr) {
                if (mergedQuantities.size === 0) break;
                const intended=mergedQuantities.get(rowKey(row));
                if (intended === undefined || intended === row.savedQty) continue;
                if (row.stock_control === 1 && intended > row.stock_qty) {
                  this.cartWriteFailures++;
                  this.checkedCities=this.checkedCities.filter(position=>position!==row.position);
                  this.$message.warning('相同商品已合并，所选总数量超过库存。请重新确认购买数量。');
                } else {
                  this.handleChange(intended,row.savedQty,row);
                  if (row.flushQuantity) row.flushQuantity();
                }
              }
              this.cartIsEmpty = arr.length === 0;
              this.loadEmptyCartRecommendations();
              // Keep occupied slots when a write replaces the list. Unstarted rows
              // still need a quote even when their existing row object was retained.
              const active = this._listQuotes || (this._listQuotes = new Set());
              const jobs = Array.from(active, quote => () => quote);
              for (const row of arr) {
                if (row.quoteRequest || row.isShowTips) continue;
                jobs.push(() => {
                  if (row.quoteRequest || row.quantityPending || row.offerPending || row.isShowTips) return;
                  const quote = this.getConfigOption(row);
                  active.add(quote);
                  return quote.finally(() => active.delete(quote));
                });
              }
              return window.CRA1Shared.Checkout.loadCartQuotes(jobs, run => run(), () => request === this.listRequest);
            })
            .catch((err) => {
              if (request !== this.listRequest) return;
              this.listError = "暂时无法读取购物车，请稍后重试";
              this.listLoding = false;
            });
        },
        // 获取商品配置项价格
        getConfigOption(item) {
          const request = item.quoteRequest = (item.quoteRequest || 0) + 1;
          const params = {
            config_options: {
              ...item.config_options,
              promo_code: item.customfield.promo_code,
              event_promotion: item.customfield.event_promotion,
            },
            qty: item.qty,
          };
          item.priceLoading = true;
          item.isLoading = true;
          item.priceError = "";
          return configOption(item.product_id, params)
            .then(async (res) => {
              if (request !== item.quoteRequest) return;
              const price = window.CRA1Shared.Checkout.quoteAmount(res.data?.data?.price);
              const priceTotal = window.CRA1Shared.Checkout.quoteAmount(res.data?.data?.price_total);
              if (Number(res.data?.status) !== 200 || !Array.isArray(res.data.data?.preview) || price === null || priceTotal === null) throw new Error('暂时无法确认商品价格');
              item.info = res.data.data;
              item.usageRates = window.CRA1Shared.Checkout.usageRates(item.info, this.commonData, lang);
              const son_previews = [];
              if (res.data.data.other && res.data.data.other.son_previews) {
                res.data.data.other.son_previews.forEach((i) => {
                  i.forEach((items) => {
                    son_previews.push(items);
                  });
                });
              }
              if (res.data.data.sub_host && res.data.data.sub_host.length > 0) {
                res.data.data.sub_host.forEach((i) => {
                  i.preview.forEach((items) => {
                    son_previews.push(items);
                  });
                });
              }
              item.preview = res.data.data.preview.concat(son_previews);
              item.price = price;
              item.unitPrice = price / params.qty;
              item.base_price = window.CRA1Shared.Checkout.quoteAmount(res.data.data.base_price);
              item.calcItemPrice = priceTotal;
              item.level_discount =
                res.data.data.price_client_level_discount * 1 || 0;
              item.code_discount =
                res.data.data.price_promo_code_discount * 1 || 0;
              item.eventDiscount =
                res.data.data.price_event_promotion_discount * 1 || 0;
            })
            .catch((err) => {
              if (request !== item.quoteRequest) return;
              item.info = null;
              item.usageRates = [];
              item.price = null;
              item.calcItemPrice = null;
              item.priceError = window.CRA1Shared.Errors.message(err, { fallback:'暂时无法确认商品价格，请重新加载' });
              item.preview = [];
            })
            .finally(() => {
              if (request !== item.quoteRequest) return;
              item.priceLoading = false;
              item.isLoading = false;
              item.offerPricing = false;
            });
        },
        // V10 保存整辆购物车。数量、优惠与活动写入使用同一个队列。
        queueCartWrite(write) {
          this._cartWrites = (this._cartWrites || Promise.resolve()).then(write, write);
          return this._cartWrites;
        },
        async writeCart(method, path, body, withList = false) {
          try {
            if (!/^[a-f0-9]{64}$/.test(this.cartRevision)) throw {data:{status:409,msg:'购物车已更新，请核对商品后再操作。'}};
            const headers = {'X-CRA1-Cart':this.cartRevision};
            if (withList) headers['X-CRA1-Cart-List'] = '1';
            const res = await Axios.request({method, url:path, data:body, headers});
            if (Number(res.data?.status) !== 200) throw res;
            const data = res.data.data;
            if (!/^[a-f0-9]{64}$/.test(data?.cra1_revision || '') || (withList && !Array.isArray(data.cra1_list))) {
              throw {data:{status:409,msg:'已收到保存回复，请核对最新购物车。'}};
            }
            this.cartRevision = data.cra1_revision;
            return data;
          } catch (error) {
            const status = Number(error.data?.status || error.response?.status || error.status || 0);
            if (status === 409 || !status || status >= 500) {
              // A lost response can follow a committed write. Discard pending old positions.
              await this.getCartList();
            }
            throw error;
          }
        },
        setOfferValidation(item, layout, busy, applied) {
          item.offerChecks = busy ? item.offerChecks | layout : item.offerChecks & ~layout;
          if (busy) item.offerMessage = '';
          else if (!applied && !item.offerPending) item.offerMessage = '优惠码未生效，请核对使用条件后重试。';
        },
        saveCartOffer(item, field, value) {
          if (this.listLoding || !this.showList.includes(item)) return;
          // 空活动可能来自未设置的字段、数字零或组件首次加载时的空字符串。
          const unchanged = () => offerValue(field, item.customfield[field]) === offerValue(field, value);
          if (!item.offerPending && unchanged()) return;
          item.offerPending++;
          const save = async () => {
            if (this.listError || this._cartClosed) return;
            if (!this.showList.includes(item)) {
              this.cartWriteFailures++;
              this.$message.warning('商品已合并或变动，请在最新的商品行重新选择优惠。');
              return;
            }
            try {
              if (unchanged()) return;
              const customfield = { ...item.customfield, [field]: value };
              const data = await this.writeCart('put', '/cart/' + item.position, {
                position: item.position,
                product_id: item.product_id,
                config_options: item.config_options,
                qty: item.savedQty,
                self_defined_field: item.self_defined_field,
                customfield,
              }, true);
              item.customfield = customfield;
              item.offerMessage = '';
              item.offerPricing = true;
              const rows = data.cra1_list;
              // Preserve other in-flight inputs and quotes when no positions changed.
              if (rows.length !== this.shoppingList.length || rows.some((row, pos) => {
                const old = this.shoppingList[pos];
                return Number(row.qty) !== old.savedQty || rowKey(row) !== rowKey(old);
              })) {
                const next = carrySelection(this.shoppingList, this.checkedCities, rows);
                this.checkedCities = next.positions;
                this.$message.warning(next.mixed ? '相同配置的商品已合并，请重新勾选并确认数量。' : '购物车商品已更新，请核对商品和数量。');
                await this.getCartList({list:rows, cra1_revision:data.cra1_revision}, rowKey(item));
              }
            } catch (error) {
              this.cartWriteFailures++;
              item.offerMessage = window.CRA1Shared.Errors.message(error, {fallback:"这项优惠暂时无法保存，请重试。"});
              this.$message.error(item.offerMessage);
            } finally {
              item.offerPending--;
              if (!item.offerPending && !item.quantityPending && !item.isShowTips && this.showList.includes(item)) this.getConfigOption(item);
            }
          };
          return this.queueCartWrite(save);
        },
        canSelectRow(item) {
          return !!item.info && !item.offerChecks && !item.offerPending && !item.offerPricing && !item.quantityPending && !item.isLoading &&
            !item.priceLoading && !item.priceError && !item.isShowTips;
        },
        searchValChange() {
          this.checkedCities = [];
        },
        handleCheckAllChange(checked) {
          this.checkedCities = checked ? this.selectableRows.map(row => row.position) : [];
        },
        // 编辑商品数量
        handelEditGoodsNum(index, num) {
          return this.writeCart('put', '/cart/' + index + '/qty', {qty:num});
        },
        // 编辑商品
        async goGoods(item) {
          if (this._openingProduct || this.listLoding) return;
          this._openingProduct = true;
          try {
            const failures = this.cartWriteFailures;
            do {
              if (this.showList.some(row => row.offerChecks)) {
                this.$message.warning('正在验证优惠，请稍后再修改配置。');
                return;
              }
              for (const row of this.showList) {
                if (row.quantityTimer && row.flushQuantity) row.flushQuantity();
              }
              await this._cartWrites;
              if (this.listError || failures !== this.cartWriteFailures) return;
              if (!this.showList.includes(item)) {
                this.$message.warning('购物车已更新，请重新选择要修改的商品。');
                return;
              }
            } while (this.showList.some(row => row.quantityPending || row.offerPending));
            this.openProduct(item);
          } finally { this._openingProduct = false; }
        },
        openProduct(item) {
          if (item.info) {
            const obj = {
              product_id: item.product_id, // 绑定编辑配置，避免误用到其他商品
              config_options: item.config_options, // 配置信息
              position: item.position, // 修改接口要用的位置信息
              cra1_revision: this.cartRevision,
              qty: item.qty, // 商品数量
              customfield: item.customfield,
              self_defined_field: item.self_defined_field,
            };
            sessionStorage.setItem("product_information", JSON.stringify(obj));
          } else {
            sessionStorage.removeItem("product_information");
          }
          const query = new URLSearchParams({ id: item.product_id });
          if (item.info) {
            query.set("change", "true");
            query.set("name", item.name || "");
          }
          location.href = `/cart/goods.htm?${query.toString().replace(/\+/g, "%20")}`;
        },
        // 删除商品函数
        async deleteGoodsList(positions) {
          if (this.listLoding) return;
          if (this.showList.some(row => row.quantityPending || row.offerPending || row.offerChecks)) {
            this.$message.warning("购物车正在保存，请稍后再移除。");
            return;
          }
          this.listLoding = true;
          try {
            const data = await this.writeCart('delete', '/cart/batch', {positions}, true);
            const removed = new Set(positions);
            const old = this.shoppingList.filter(row => !removed.has(row.position));
            this.checkedCities = carrySelection(old, this.checkedCities, data.cra1_list).positions;
            await this.getCartList({list:data.cra1_list, cra1_revision:data.cra1_revision});
            this.$refs.topMenu.getCartList();
          } catch (error) {
            this.$message.error(window.CRA1Shared.Errors.message(error, {fallback:"暂时无法移除商品，请刷新购物车核对。"}));
          } finally {
            this.listLoding = false;
          }
        },
        handelDeleteGoods(item) {
          return this.deleteGoodsList([item.position]);
        },
        deleteCheckGoods() {
          if (!this.checkedCities.length) return this.$message.warning(lang.referral_status9);
          return this.deleteGoodsList(this.checkedCities.slice());
        },
        handleChange(value, oldValue, item) {
          const qty = Number(value);
          if (this.listLoding || !Number.isSafeInteger(qty) || qty < 1 || (item.stock_control === 1 && qty > item.stock_qty)) {
            item.qty = oldValue || item.savedQty;
            if (!this.listLoding) this.$message.warning("请输入库存范围内的正整数。");
            return;
          }
          const edit = ++item.quantityEdit;
          item.qty = qty;
          item.quantityPending = true;
          item.priceLoading = true;
          ++item.quoteRequest;
          clearTimeout(item.quantityTimer);
          item.flushQuantity = () => {
            clearTimeout(item.quantityTimer);
            item.quantityTimer = null;
            item.flushQuantity = null;
            const save = async () => {
              if (!this.showList.includes(item) || this._cartClosed || this.listError || edit !== item.quantityEdit) return;
              try {
                if (qty !== item.savedQty) await this.handelEditGoodsNum(item.position, qty);
                item.savedQty = qty;
                if (edit === item.quantityEdit) {
                  try { await this.syncBindTool(item); }
                  catch (_) { this.$message.warning("商品数量已保存，关联商品未能同步，请核对两项数量。"); }
                }
              } catch (error) {
                this.cartWriteFailures++;
                if (edit === item.quantityEdit) {
                  item.qty = item.savedQty;
                  this.$message.error(window.CRA1Shared.Errors.message(error, {fallback:"商品数量暂时无法保存，请刷新后核对。"}));
                }
              } finally {
                if (this.showList.includes(item) && edit === item.quantityEdit) {
                  item.quantityPending = false;
                  item.isShowTips = item.stock_control === 1 && item.savedQty > item.stock_qty;
                  if (item.isShowTips) item.isLoading = item.priceLoading = false;
                  else if (!item.offerPending) this.getConfigOption(item);
                }
              }
            };
            return this.queueCartWrite(save);
          };
          item.quantityTimer = setTimeout(item.flushQuantity, 350);
        },
        async syncBindTool(item) {
          const ids = item.customfield?.product_related_limit?.related;
          if (!Array.isArray(ids) || !ids.length) return;
          const relatedIds = new Set(ids.map(Number));
          const related = this.showList.filter(row => relatedIds.has(Number(row.product_id)));
          const target = related[0];
          if (!target || target === item || target.quantityPending) return;
          const total = rows => rows.reduce((sum, row) => sum + Number(row.savedQty), 0);
          const required = total(this.showList.filter(row => Number(row.product_id) === Number(item.product_id)));
          const qty = Math.max(1, target.savedQty + required - total(related));
          if (qty === target.savedQty) return;
          await this.handelEditGoodsNum(target.position, qty);
          target.savedQty = qty;
          if (!target.quantityPending) {
            target.qty = qty;
            target.isShowTips = false;
            this.getConfigOption(target);
          }
        },
        checkBindFun(selctedArr) {
          let flag = true;
          selctedArr.forEach((item) => {
            if (
              item.customfield.product_related_limit &&
              item.customfield.product_related_limit?.related.length > 0
            ) {
              const arr = item.customfield.product_related_limit.related || [];
              //  循环判断是否有关联商品
              // 过滤出关联商品
              const relatedList = selctedArr.filter((items) => {
                return (
                  arr.includes(items.product_id * 1) ||
                  arr.includes(String(items.product_id))
                );
              });
              // 过滤出和当前商品ID一样的列表
              const someList = selctedArr.filter((items) => {
                return items.product_id == item.product_id;
              });
              // 对比关联商品和当前商品的数量
              const relatedNum = relatedList.reduce((pre, cur) => {
                return pre + cur.qty;
              }, 0);
              const someNum = someList.reduce((pre, cur) => {
                return pre + cur.qty;
              }, 0);
              if (relatedNum != someNum) {
                flag = false;
              }
            }
          });
          return flag;
        },
        // 结算
        goSettle() {
          if (this.settleLoading) return;
          // Settlement checks the signed-in account's current profile and saves its return address.
          if (this.checkedCities.length === 0) {
            this.$message.warning(lang.referral_status11);
            return;
          }
          if (this.checkoutBlocked) {
            this.$message.warning('请等待商品价格确认后再结算');
            return;
          }
          if (!this.checkBindFun(this.selectedRows)) {
            this.$message.warning(lang.cart_tip_text14);
            return;
          }
          const intent = String(Date.now()) + '-' + Math.random().toString(36).slice(2);
          const selection = window.CRA1Shared.Checkout.cartSelection(this.shoppingList, this.checkedCities, intent);
          if (!selection) {
            this.$message.warning('暂时无法核对所选商品，请刷新购物车后重新选择。');
            return;
          }
          try {
            sessionStorage.setItem('shoppingCartList', JSON.stringify(this.checkedCities));
            sessionStorage.setItem('cra1:checkout:intent:cart', intent);
            sessionStorage.setItem('cra1:checkout:cart-selection', selection);
          } catch (_) {
            this.$message.error('无法保存结算记录，请检查浏览器存储设置后刷新页面。');
            return;
          }
          this.settleLoading = true;
          location.href = '/cart/settlement.htm?cart=1';
        },

        // 获取通用配置
        getCommonData() {
          this.commonData = window.CRA1Shared.Runtime.common();
          document.title =
            (lang.shoppingCar_title || "购物车") + "-" + this.commonData.website_name;
        },
      },
    }).$mount(template);
    typeof old_onload == "function" && old_onload();
  };
})(window);
