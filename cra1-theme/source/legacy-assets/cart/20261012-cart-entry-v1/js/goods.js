// Both link forms must reach the native module with its expected id parameter.
// Normalize before injecting its scripts, preserving the original history state.
(function (window) {
  var params = new URLSearchParams(window.location.search);
  var productId = params.get('product_id') || '';
  if (!params.has('id') && /^[1-9]\d*$/.test(productId)) {
    params.set('id', productId);
    window.history.replaceState(window.history.state, '',
      window.location.pathname + '?' + params.toString() + (window.location.hash || ''));
  }
})(window);

var orignalSetItem = localStorage.setItem;
localStorage.setItem = function (key, newValue) {
  var setItemEvent = new Event("setItemEvent");
  setItemEvent.newValue = newValue;
  window.dispatchEvent(setItemEvent);
  orignalSetItem.apply(this, arguments);
};

/*
 * 商品详情页标题顺序纠正（立即启动，不等到 onload / Vue 挂载）。
 *
 * 产品类型插件（如 mf_cloud）会把标题设成「站点名-商品名」，与本主题其余页面
 * 「页名-站点名」的约定相反；配置未就绪时还会先写出「undefined-商品名」。
 * 插件不在本主题目录内、不改（系统/插件层保持原样），因此在主题自己的脚本里纠正。
 *
 * 必须在此处（脚本解析时）就起轮询：实测插件在 ~250ms 就把标题写成
 * 「站点名-商品名」，而 Vue 的 $mount 与 window.onload 都晚于此，
 * 放在 onload 里会错过首次写入、又因商品名已就绪而不再有第二次机会。
 */
(function () {
  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    var site = "";
    try {
      var c = JSON.parse(localStorage.getItem("common_set_before") || "null");
      site = (c && c.website_name) || "";
    } catch (e) { /* 忽略：配置未就绪 */ }
    if (!site && window.__CRA1_SITE_NAME__) site = window.__CRA1_SITE_NAME__;
    var t = document.title || "";
    var prefix = null;
    if (site && t.indexOf(site + "-") === 0) prefix = site + "-";
    else if (t.indexOf("undefined-") === 0) prefix = "undefined-";
    if (prefix) {
      var rest = t.slice(prefix.length).trim();
      // 中段非空才改写：中间态「站点名-」（商品名还没拿到）留给插件补全
      if (rest && rest.indexOf("undefined") !== 0 && site) {
        document.title = rest + "-" + site;
        clearInterval(timer);
      }
    }
    if (tries >= 40) clearInterval(timer);
  }, 100);
})();

(function (window, undefined) {
  function mountGoods() {
    const template = document.getElementsByClassName("goods")[0];
    Vue.prototype.lang = window.lang;
    window.addEventListener("setItemEvent", function (e) {
      if (e.newValue && String(e.newValue).indexOf("cartNum") !== -1) {
        vm._data.shoppingCarNum = e.newValue.split("-")[1] * 1;
      }
    });
    const vm = new Vue({
      components: {
        asideMenu,
        topMenu,
        pagination,
      },
      created() {
        const params = getUrlParams();
        this.id = params.id || params.product_id || "";
        // 只获取 commonData 配置，不触发 getGoodDetail
        try { this.commonData = JSON.parse(localStorage.getItem("common_set_before")) || {}; }
        catch (e) { this.commonData = {}; }
      },
      mounted() {
        // goods_embed（融合页嵌入壳）固定前台模式：flag 不因处于 iframe 而放宽隐藏商品
        const embedParam = new URLSearchParams(window.location.search).get("embed");
        this.isEmbed = embedParam === "1" || /\/goods_embed\.htm$/.test(window.location.pathname);
        if (window.self !== window.top && !this.isEmbed) {
          this.isIfram = true;
        }
        // 先加载 content，完成后再加载 popover 数据，避免并发请求过多
        this.getList().then((loaded) => {
          if (loaded && !this.isEmbed && this.commonData.cart_change_product == 1) {
            this.getGoodDetail(this.id);
          }
        });
      },
      updated() {
        // The embed bridge owns its loading indicator until the module mounts.
        if (this.isEmbed) return;
        const loading = document.getElementById("mainLoading");
        if (loading) loading.style.display = "none";
        const root = document.getElementsByClassName("goods")[0];
        if (root) root.style.display = "block";
      },
      computed: {
        calcProductGroup() {
          // fillterKey 过滤关键字 secProductGroupList
          const fillterKey = this.fillterKey.trim().toLowerCase();
          const originList = JSON.parse(
            JSON.stringify(this.secProductGroupList)
          );
          const arr = originList
            .filter((item) => {
              return (
                item.goodsList.filter((i) => {
                  return i.name.toLowerCase().indexOf(fillterKey) !== -1;
                }).length > 0
              );
            })
            .map((item) => {
              item.goodsList = item.goodsList.filter((i) => {
                return i.name.toLowerCase().indexOf(fillterKey) !== -1;
              });
              return item;
            });
          return arr;
        },
      },
      data() {
        return {
          id: "",
          isIfram: false,
          isEmbed: false, // goods_embed 嵌入壳：固定前台模式，不上报 flag
          shoppingCarNum: 0,
          fillterKey: "",
          params: {
            page: 1,
            limit: 20,
            pageSizes: [20, 50, 100],
            total: 200,
            orderby: "id",
            sort: "desc",
            keywords: "",
          },
          commonData: {},
          content: "",
          productInfo: {},
          secProductGroupList: [],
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
      methods: {
        configError(message) {
          if (window.__CART_EMBED__) {
            window.__CART_EMBED__.fail(message);
          } else {
            this.$message.error(message);
            const loading = document.getElementById("mainLoading");
            if (loading) loading.style.display = "none";
          }
        },
        async getList() {
          if (!/^[1-9]\d*$/.test(String(this.id))) {
            this.configError("请选择需要配置的商品。");
            return false;
          }
          try {
            const params = { id: this.id, flag: this.isIfram };
            const res = await getOrederConfig(params);
            const config = res.data?.data;
            if (res.data?.status !== 200 || typeof config?.content !== "string") {
              this.configError("商品配置暂不可用，请重试或选择其他商品。");
              return false;
            }
            const modules=window.CRA1CartModules;
            if (!modules) throw new Error('商品页面尚未加载');
            const module = await modules.configurationModule(config, this.id);
            if (module === null) {
              this.configError("商品配置暂不可用，请重试或选择其他商品。");
              return false;
            }
            const managed=!!modules.profile(module);
            if (!managed) {
              if (window.__CART_EMBED__?.requestNativePage?.()) return false;
              // Legacy embed links retain the complete native document.
              window.top.location.replace(modules.url('/cart/goods.htm', this.id));
              return false;
            }
            await this.$nextTick();
            const host=document.querySelector('.config-box .content');
            if (!host || !window.CRA1ModuleDeps) throw new Error('配置组件尚未加载');
            await window.CRA1ModuleDeps.ensure('config');
            const nativeModule=!this.isEmbed;
            document.documentElement.toggleAttribute('data-cra1-native-module',nativeModule);
            const root=document.querySelector('.goods.cart-page');
            if(root)root.toggleAttribute('data-cra1-native-module',nativeModule);
            if(window.__CART_EMBED__)window.__CART_EMBED__.nativeModule=nativeModule;
            if (this.isEmbed && window.__CART_EMBED__?.prepare) window.__CART_EMBED__.prepare(module);
            if (nativeModule) {
              $.ajaxSetup({cache:true});
              $(host).html(config.content);
            } else {
              host.innerHTML=window.CRA1CartControls.transform(config.content,module);
              await window.CRA1ModuleDeps.mountScripts(host, {preload:true});
              await window.CRA1CartControls.waitForInitialSetup?.(host);
            }
            if (window.__CART_EMBED__ && this.isEmbed) window.__CART_EMBED__.markReady();
            this.content = config.content;
            return true;
          } catch (error) {
            this.configError("商品配置加载失败，请稍后重试。");
            return false;
          }
        },
        handleCommand(id) {
          // 打开新页面 替换id
          location.href = `/cart/goods.htm?id=${encodeURIComponent(id)}`;
        },
        getGoodDetail(id) {
          return apiProductDetail({ id }).then((res) => {
            const data = res && res.data;
            if (!data || data.status !== 200 || !data.data || !data.data.product) return;
            this.productInfo = data.data.product;
            return this.getProductGroup_second(this.productInfo.product_group_id_first);
          }).catch(() => { /* Optional product switcher must not break loaded configuration. */ });
        },
        // 获取二级分类
        getProductGroup_second(id) {
          return productGroupSecond(id).then((res) => {
            this.secProductGroupList = res.data.data.list.map((item) => {
              item.goodsList = [];
              return item;
            });
            return this.getProductGoodList();
          });
        },
        // 获取商品列表
        getProductGoodList() {
          return Promise.all(this.secProductGroupList.map((item) => {
            const params = {
              page: 1,
              limit: 999999,
              id: item.id,
            };
            return productGoods(params).then((res) => {
              item.goodsList = Array.isArray(res.data?.data?.list) ? res.data.data.list : [];
            }).catch(() => { item.goodsList = []; });
          }));
        },
        // 每页展示数改变
        sizeChange(e) {
          this.params.limit = e;
          this.params.page = 1;
          // 获取列表
        },
        // 当前页改变
        currentChange(e) {
          this.params.page = e;
        },

        // 获取通用配置
        getCommonData() {
          try { this.commonData = JSON.parse(localStorage.getItem("common_set_before")) || {}; }
          catch (e) { this.commonData = {}; }
          if (!this.isEmbed && /^[1-9]\d*$/.test(String(this.id)) && this.commonData.cart_change_product == 1) {
            this.getGoodDetail(this.id);
          }
        },
      },
    }).$mount(template);

  }
  if (window.__CART_EMBED__?.cloudEntry) {
    let mounted = false;
    const mountCloud = () => {
      if (mounted || typeof pagination === 'undefined' || typeof customGoods === 'undefined' || !window.lang) return;
      mounted = true;
      mountGoods();
    };
    window.__CART_EMBED__.mountCloud = mountCloud;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',mountCloud,{once:true});
    else mountGoods();
  } else {
    const previous = window.onload;
    window.onload = function () {
      mountGoods();
      if (typeof previous === 'function') previous.apply(this,arguments);
    };
  }
})(window);
