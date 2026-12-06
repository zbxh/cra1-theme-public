(function (window, undefined) {
  const cartChangedText = '购物车里的商品已变动，请返回购物车重新核对。';
  function readJSON(value, fallback) {
    try { return value ? JSON.parse(value) : fallback; } catch (_) { return fallback; }
  }
  function object(value) { return value && typeof value === 'object' && !Array.isArray(value); }
  function product(value) {
    if (!object(value)) return null;
    const id = Number(value.product_id || value.id), qty = Number(value.qty);
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(qty) || qty < 1 || !object(value.config_options)) return null;
    return { ...value, product_id: id, qty, customfield: object(value.customfield) ? value.customfield : {} };
  }
  function checkedData(res) {
    if (Number(res?.data?.status) !== 200 || !object(res.data.data)) { const error=new Error(res?.data?.msg || '商品信息读取失败，请重试');error.status=Number(res?.data?.status)||0;throw error; }
    return res.data.data;
  }
  var old_onload = window.onload;
  window.onload = function () {
    // The product shell promotes this frame to a top-level checkout on load.
    // Let the destination alone consume the tab's single-use purchase details.
    if (window.frameElement?.matches('iframe[data-cra1-cart-catalog]')) {
      if (typeof old_onload === 'function') old_onload();
      return;
    }
    const template = document.getElementsByClassName("template")[0];
    Vue.prototype.lang = window.lang;
    const host = location.host;
    const fir = location.pathname.split("/")[1];
    const str = `${host}/${fir}/`;
    new Vue({
      components: {
        asideMenu,
        topMenu,
        payDialog,
        eventCode,
      },
      created() {
        localStorage.frontMenusActiveId = "";
        // 购物车主题后台文案（cra1admin cart 配置域公开快照；拉取失败走多语言默认）
        if (window.__CRA1_CART_SNAPSHOT_PROMISE__) {
          window.__CRA1_CART_SNAPSHOT_PROMISE__.then((snap) => {
            // v2 嵌套结构：文案在 settlement.copy 下（与 goodsList 的 gl.copy 同一约定）
            const st = snap?.content?.settlement?.copy || {};
            if (st.title) this.pageTitle = st.title;
            if (st.agree_text) this.agreeText = st.agree_text;
          });
        }
        const temp = this.getQuery(location.search);
        try {
          if (temp.cart) {
            const saved = window.history.state?.cra1CartCheckout;
            this.checkoutIntent = saved?.intent || sessionStorage.getItem('cra1:checkout:intent:cart');
            this.cartSelection = saved?.selection || sessionStorage.getItem('cra1:checkout:cart-selection');
            const selected = saved?.positions || readJSON(sessionStorage.shoppingCartList, null);
            this.isFormShoppingCart = true;
            if (!this.checkoutIntent || !Array.isArray(selected) || !selected.length ||
                selected.some(i => !/^\d+$/.test(String(i)) || !Number.isSafeInteger(Number(i))) ||
                !/^[a-f0-9]{64}$/.test(this.cartSelection || '')) {
              this.contextError = '未找到本次勾选的商品，请返回购物车重新选择。';
            } else {
              this.selectGoodsList = selected.map(Number);
              window.history.replaceState({...window.history.state, cra1CartCheckout: {
                intent:this.checkoutIntent, selection:this.cartSelection, positions:this.selectGoodsList,
              }}, '');
            }
          } else {
            this.isFormShoppingCart = false;
            const owner = window.CRA1Shared.Checkout.owner();
            const savedId = temp.purchase_intent || window.history.state?.cra1ProductCheckout;
            let intent = savedId, obj;
            if (savedId && /^[a-zA-Z0-9-]{12,90}$/.test(savedId)) {
              const record = readJSON(sessionStorage.getItem('cra1:direct:' + savedId), null);
              if (record && record.owner === owner) obj = product(record.product);
            } else if (!savedId) {
              const draft = readJSON(sessionStorage.getItem('product_information'), null);
              if (draft && !('position' in Object(draft)) && !('cra1_revision' in Object(draft))) obj = product(draft);
            }
            if (!obj || (temp.id && Number(temp.id) !== obj.product_id)) {
              this.contextError = '这次购买的配置已失效，请返回商品页重新选择。';
            } else {
              if (!savedId) {
                intent = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
                sessionStorage.setItem('cra1:direct:' + intent, JSON.stringify({owner, product:obj}));
                window.history.replaceState({...window.history.state, cra1ProductCheckout:intent}, '');
                sessionStorage.removeItem('product_information');
              }
              this.checkoutIntent = intent;
              this.productObj = obj;
            }
          }
        } catch (_) { this.contextError = '无法读取本次购买记录，请确认浏览器允许保存会话后重新选择商品。'; }
        this.getCommonData();
        // this.getPayLisy();
      },
      mounted() {
        const addons = readJSON(document.querySelector('#addons_js')?.getAttribute('addons_js'), []);
        this.addons_js_arr = Array.isArray(addons) ? addons : [];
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
        this.getRule();
        this.getCartList();
      },
      updated() {
        // 关闭loading
        document.getElementById("mainLoading").style.display = "none";
        document.getElementsByClassName("template")[0].style.display = "block";
      },
      beforeDestroy() {
        this.quotesStopped = true;
        this.permissionReadId++;
      },
      data() {
        return {
          contextError: '',
          loadError: '',
          quoteError: '',
          // 购物车主题后台文案（快照合并；空 = 多语言默认）
          pageTitle: "",
          agreeText: "",
          commonData: {}, // 公告接口数据
          addons_js_arr: [],
          orderPermission: 'pending',
          permissionReason: '',
          cartRevision: '',
          permissionReadId: 0,

          totalPriceLoading: false,
          quotesStopped: false,

          isUseDiscountCode: false,
          productObj: {
            customfield: {},
          }, // 单独结算的商品对象
          listLoading: false,
          selectGoodsList: [],
          isFormShoppingCart: true, // 是否从购物车页面结算
          showGoodsList: [], // 展示的列表
          payTypeList: [], // 支付渠道数组
          payType: "", // 选择的支付渠道
          checked: false, // 勾选隐私协议
          isShowPromo: false, // 是否开启优惠码
          isShowLevel: false, // 是否开启等级优惠
          isShowFull: false,
          subBtnLoading: false, // 提交按钮loading
          createdOrderId: null,
          submissionUncertain: false,
          checkoutIntent: '',
          cartSelection: '',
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
        canSettle() {
          return this.orderPermission === 'allowed' && !this.submissionUncertain && !this.contextError && !this.loadError && !this.quoteError && !this.listLoading && !this.totalPriceLoading && !this.subBtnLoading && this.allQuotesReady;
        },
        allQuotesReady() {
          return this.showGoodsList.length > 0 && this.showGoodsList.every(item => item.quoteReady && !item.priceLoading);
        },
        finallyPrice() {
          return this.totalPrice;
        },
        totalLevelDiscount() {
          return formatNuberFiexd(
            this.showGoodsList.reduce((pre, cur) => {
              return pre + cur.level_discount * 1;
            }, 0)
          );
        },
        totalPrice() {
          if (!this.allQuotesReady) return null;
          return formatNuberFiexd(
            this.showGoodsList.reduce((pre, cur) => {
              return pre + cur.calcItemPrice * 1;
            }, 0)
          );
        },
        orginPrice() {
          if (!this.allQuotesReady) return null;
          return formatNuberFiexd(
            this.showGoodsList.reduce((pre, cur) => {
              return pre + cur.price * 1;
            }, 0)
          );
        },
        totalCodelDiscount() {
          return formatNuberFiexd(
            this.showGoodsList.reduce((pre, cur) => {
              return pre + cur.code_discount * 1;
            }, 0)
          );
        },
        totalFullDiscount() {
          return formatNuberFiexd(
            this.showGoodsList.reduce((pre, cur) => {
              return pre + cur.eventDiscount * 1;
            }, 0)
          );
        },
      },
      methods: {
        async getRule(fresh = false) {
          if (this.subBtnLoading && !fresh) return;
          const readId = ++this.permissionReadId;
          const access = window.CRA1Shared?.Access;
          let permission = 'unavailable';
          let data, reason = '';
          try {
            data = fresh ? (await window.CRA1Shared.Request.request('/theme/access')).data : await access.read();
            if (data?.all === true || (data?.all === false && Array.isArray(data.known) && Array.isArray(data.rules))) {
              const settleRule = this.isFormShoppingCart ? 'Cart::settle' : 'Product::settle';
              if (!access.can(data, settleRule)) reason = '请联系主账号开通订购产品权限。';
              else if (!access.can(data, 'Pay::pay')) reason = '请联系主账号开通支付权限。';
              else if (!access.can(data, 'Order::index')) reason = '请联系主账号开通订单记录权限，再提交订单。';
              permission = reason ? 'denied' : 'allowed';
            }
          } catch (_) {
            // An unreadable grant is distinct from a confirmed denial.
          }
          if (readId !== this.permissionReadId) return;
          this.orderPermission = permission;
          this.permissionReason = reason;
          if (permission === 'allowed') return data;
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
        async readSelectedCart() {
          let rows;
          try {
            const response = await window.CRA1Shared.Request.request('/cart', {headers: {'X-CRA1-Cart':'read', 'Cache-Control': 'no-cache'}});
            rows = response?.data?.list;
            const revision = response?.data?.cra1_revision;
            if (Number(response?.status) !== 200 || !Array.isArray(rows) || !/^[a-f0-9]{64}$/.test(revision || '')) throw new Error();
            this.cartRevision = revision;
          } catch (_) {
            const error = new Error('暂时无法核对购物车，请稍后重试。');
            error.code = 'CART_SELECTION_READ_FAILED';
            throw error;
          }
          const selection = window.CRA1Shared.Checkout.cartSelection(rows, this.selectGoodsList, this.checkoutIntent);
          if (!selection || selection !== this.cartSelection) {
            const error = new Error(cartChangedText);
            error.code = 'CART_SELECTION_CHANGED';
            throw error;
          }
          return rows;
        },
        // 获取购物车列表
        async getCartList() {
          if (this.quotesStopped || this.listLoading || this.totalPriceLoading || this.contextError) return;
          this.listLoading = true;
          this.loadError = '';
          this.quoteError = '';
          this.showGoodsList = [];
          try {
            const selected = [];
            if (this.isFormShoppingCart) {
              const cart = await this.readSelectedCart();
              for (const position of this.selectGoodsList) {
                const item = product(cart[position]);
                if (!item) {
                  this.contextError = '购物车商品已变更，请返回购物车重新选择。';
                  return;
                }
                selected.push(item);
              }
            } else {
              const data = checkedData(await productDetail(this.productObj.product_id));
              if (!data.product) {
                this.loadError = '暂时无法读取这款商品，请重新读取或返回商品列表。';
                return;
              }
              this.productObj.name = data.product.name;
              selected.push(this.productObj);
            }

            // Initialize every quote field before Vue observes the row.
            this.showGoodsList = selected.map(item => ({
              ...item, info: null, preview: [], usageRates: [], price: null, calcItemPrice: null,
              level_discount: 0, code_discount: 0, eventDiscount: 0, quoteReady: false, priceLoading: true,
            }));
            this.totalPriceLoading = true;
            this.listLoading = false;
            await window.CRA1Shared.Checkout.loadCartQuotes(
              this.showGoodsList, this.getConfigOption, () => !this.quotesStopped
            );
          } catch (err) {
            if (err.code === 'CART_SELECTION_CHANGED') this.contextError = cartChangedText;
            else this.loadError = this.isFormShoppingCart ? '暂时无法核对购物车，请重新读取。' : '暂时无法读取商品，请重新读取。';
            this.showGoodsList = [];
          } finally {
            this.listLoading = false;
            this.totalPriceLoading = false;
          }
        },
        // 获取商品配置项价格
        getConfigOption(item) {
          const params = {
            config_options: {
              ...item.config_options,
              promo_code: item.customfield.promo_code,
              event_promotion: item.customfield.event_promotion,
            },
            qty: item.qty,
          };
          item.priceLoading = true;
          item.quoteReady = false;
          return Promise.resolve()
            .then(() => configOption(item.product_id, params))
            .then((res) => {
              const data = checkedData(res);
              const price = window.CRA1Shared.Checkout.quoteAmount(data.price);
              const priceTotal = window.CRA1Shared.Checkout.quoteAmount(data.price_total);
              if (!Array.isArray(data.preview) || price === null || priceTotal === null) throw new Error('价格信息不完整，请重试');
              item.info = data;
              item.usageRates = window.CRA1Shared.Checkout.usageRates(data, this.commonData, lang);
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
              item.calcItemPrice = priceTotal;
              item.level_discount =
                res.data.data.price_client_level_discount * 1 || 0;
              item.code_discount =
                res.data.data.price_promo_code_discount * 1 || 0;
              item.eventDiscount =
                res.data.data.price_event_promotion_discount * 1 || 0;
              item.quoteReady = true;
            })
            .catch(() => {
              item.info = null;
              item.preview = [];
              item.usageRates = [];
              item.price = null;
              item.calcItemPrice = null;
              item.quoteReady = false;
              this.quoteError = '商品价格暂时无法确认，请重新计算后再结算。';
            })
            .finally(() => {
              item.priceLoading = false;
            });
        },

        async goPay() {
          if (this.subBtnLoading || this.orderPermission !== 'allowed') return;
          if(this.createdOrderId){
            try { window.CRA1Shared.Payments.navigate({orderId:this.createdOrderId,operation:'purchase',returnTo:'/cart/orderResult.htm?order_id='+this.createdOrderId}); }
            catch(error){this.$message.error('订单已创建，请从财务中心继续支付，无需重新下单');}
            return;
          }
          if (!this.canSettle) return;
          if (!this.checked) {
            this.$message.warning(lang.shoppingCar_tip_text6);
            return;
          }
          this.subBtnLoading = true;
          const access = await this.getRule(true);
          if (!access) {
            this.subBtnLoading = false;
            return;
          }
          if (access.required_profile) {
            try {
              const target = new URL(location.href);
              if (!this.isFormShoppingCart) target.searchParams.set('purchase_intent', this.checkoutIntent);
              sessionStorage.setItem('cra1:checkout-return', target.pathname + target.search + target.hash);
              location.href = '/account.htm?complete_checkout=1';
            } catch (_) {
              this.subBtnLoading = false;
              this.$message.error('暂时打不开资料页面，请刷新后再试。');
            }
            return;
          }
          const settleApi = this.isFormShoppingCart
            ? body => Axios.post('/cart/settle', body, {headers:{'X-CRA1-Cart':this.cartRevision}})
            : product_settle;
          const params = this.isFormShoppingCart
            ? {
                positions: this.selectGoodsList,
              }
            : {
                product_id: this.productObj.product_id,
                config_options: this.productObj.config_options,
                customfield: this.productObj.customfield,
                self_defined_field: this.productObj.self_defined_field,
                qty: this.productObj.qty,
              };
          const identity=this.isFormShoppingCart ? this.showGoodsList.map(item=>({product_id:item.product_id,config_options:item.config_options,customfield:item.customfield,self_defined_field:item.self_defined_field,qty:item.qty})) : params;
          return window.CRA1Shared.Checkout.submit(this.isFormShoppingCart ? 'cart' : 'product', params, () => settleApi(params), {
            intent: this.checkoutIntent,
            identity,
            beforeSend: this.isFormShoppingCart ? this.readSelectedCart : undefined,
          })
            .then((res) => {
              checkedData(res);
              const id=res.data.data.order_id;
              if(!/^[1-9]\d*$/.test(String(id)))throw new Error('订单已提交，但订单信息暂未返回，请先到财务中心查看，避免重复下单');
              this.createdOrderId=id;
              window.CRA1Shared.Payments.navigate({orderId:id,operation:'purchase',returnTo:'/cart/orderResult.htm?order_id='+id,gateway:this.payType});
            })
            .catch((err) => {
              if (err.code === 'CART_SELECTION_CHANGED' || (this.isFormShoppingCart && (err.data?.code === 'CART_CHANGED' || Number(err.data?.status || err.status) === 409))) {
                this.contextError = cartChangedText;
                this.showGoodsList = [];
                return;
              }
              if (err.code === 'CART_SELECTION_READ_FAILED') {
                this.$message.error('暂时无法核对购物车，请稍后再点“提交订单”。');
                return;
              }
              if(err.code === 'CHECKOUT_LOOKUP_FAILED') {
                this.$message.error(err.message);
                return;
              }
              if (this.createdOrderId) {
                this.$message.warning('订单已创建，请点击“继续支付当前订单”，或到财务中心查看。');
                return;
              }
              if (!window.CRA1Shared.Checkout.definite(err)) {
                this.submissionUncertain=true;
                this.$message.warning('暂时无法确认下单结果，请先到财务中心查看是否已生成订单，避免重复下单。');
                return;
              }
              const body = err.response?.data || err.data || err;
              const message = window.CRA1Shared.Errors.message(body, {fallback:'订单未能提交，请核对商品和资料后重试。'});
              if (String(body.data?.certification) === '0') {
                const id = getPluginId('IdcsmartCertification');
                if (/^[1-9]\d*$/.test(String(id))) {
                  const h = this.$createElement;
                  this.$message.error({duration:0, showClose:true, message:h('span', [
                    message + ' ', h('a', {attrs:{href:'/plugin/' + id + '/authentication_select.htm'}}, '去实名认证'),
                  ])});
                  return;
                }
              }
              this.$message.error(message);
            })
            .finally(() => {
              this.subBtnLoading = false;
            });
        },

        // 支付成功回调 → 订单结果页（主题新增闭环页）
        paySuccess(e) {
          location.href = "/cart/orderResult.htm?status=success&order_id=" + e;
        },
        // Offline proof submission is pending, never a paid result.
        payPending(id) { location.href = "/cart/orderResult.htm?status=pending&order_id=" + id; },
        // 取消支付回调 → 订单结果页
        payCancel(e) {
          location.href = "/cart/orderResult.htm?status=cancel&order_id=" + e;
        },
        getPayLisy() {
          payLisy().then((res) => {
            this.payTypeList = res.data.data.list;
            this.payType = res.data.data.list[0]?.name || '';
          });
        },
        // 解析url
        getQuery(url) {
          const str = url.substr(url.indexOf("?") + 1);
          const arr = str.split("&");
          const res = {};
          for (let i = 0; i < arr.length; i++) {
            const item = arr[i].split("=");
            res[item[0]] = item[1];
          }
          return res;
        },
        goTermsServiceUrl() {
          window.open(this.commonData.terms_service_url);
        },
        goTermsPrivacUrl() {
          window.open(this.commonData.terms_privacy_url);
        },
        goHelpUrl(url) {
          window.open(this.commonData[url]);
        },

        // 获取通用配置
        getCommonData() {
          if(window.__CRA1_RUNTIME__?.error){this.contextError='页面暂时无法加载，请刷新重试';return;}
          const data = readJSON(localStorage.getItem('common_set_before'), {});
          this.commonData = object(data) ? data : {};
          document.title =
            (lang.shoppingCar_tip_text7 || "订单结算") + (this.commonData.website_name ? '-' + this.commonData.website_name : '');
        },
      },
    }).$mount(template);
    typeof old_onload == "function" && old_onload();
  };
})(window);
