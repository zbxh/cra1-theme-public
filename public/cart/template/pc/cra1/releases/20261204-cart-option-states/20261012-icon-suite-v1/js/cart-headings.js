/* Render the same cart heading icon in catalogues and module forms. */
(function (window) {
  'use strict';
  const Vue = window.Vue;
  if (!Vue || window.CRA1CartGlyph) return;
  const paths = {
    image: '<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8M12 17v4m-5-9 3-3-3-3m6 6h4"/>',
    storage: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/>',
    network: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>',
    security: '<path d="m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6z"/><path d="m8 12 3 3 5-6"/>',
    finance: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h3M15 15h2"/>',
    options: '<path d="M4 6h4m4 0h8M4 12h10m4 0h2M4 18h2m4 0h10"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    product: '<path d="m12 3 9 5-9 5-9-5zM3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"/>',
    basic: '<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 1v5m6-5v5M9 18v5m6-5v5M1 9h5m-5 6h5M18 9h5m-5 6h5"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>'
  };
  function glyph(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.basic) + '</svg>';
  }
  const headingKinds = {
    category_primary:'product', category_secondary:'product', product_model:'product',
    config_method:'options', billing_cycle:'finance', basic:'basic', package:'product',
    instance:'basic', model:'product', image:'image', storage:'storage', network:'network',
    security:'security', other:'options', option:'options', price:'finance'
  };
  // Vue observes the shared state, including when the snapshot arrives after a
  // server-module template was mounted. Embedded pages get the same snapshot.
  const headingState = Vue.observable({icons:{},styles:{},meta:{}});
  function setHeadingSnapshot(snapshot) {
    const icons=snapshot && snapshot.content && snapshot.content.goodslist && snapshot.content.goodslist.heading_icons;
    headingState.icons=icons && typeof icons === 'object' && !Array.isArray(icons) ? icons : {};
    const goods=snapshot && snapshot.content && snapshot.content.goodslist || {};headingState.styles=goods.heading_icon_styles || {};headingState.meta=goods.heading_icon_meta || {};
  }
  setHeadingSnapshot(window.__CRA1_CART_SNAPSHOT__);
  if (window.__CRA1_CART_SNAPSHOT_PROMISE__) window.__CRA1_CART_SNAPSHOT_PROMISE__.then(setHeadingSnapshot);
  function safeIconUrl(value) {
    if (typeof value !== 'string' || /[\s<>"'\\]/.test(value)) return '';
    return /^(?:https?:\/\/[^/]+\/|\/(?!\/)[^?#]*\.(?:svg|png|jpe?g|webp|gif|ico)(?:[?#]|$))/i.test(value) ? value : '';
  }
  Vue.component('cra1-cart-heading-icon', {
    props: ['label', 'kind', 'iconId'],
    data() { return {failedUrl:''}; },
    computed: {
      name() {
        if (headingKinds[this.iconId]) return headingKinds[this.iconId];
        if (this.kind) return this.kind;
        const text = String(this.label || '');
        if (/镜像|系统|image/i.test(text)) return 'image';
        if (/存储|磁盘|storage/i.test(text)) return 'storage';
        if (/网络|线路|带宽|network/i.test(text)) return 'network';
        if (/安全|密码|登录|security/i.test(text)) return 'security';
        if (/价格|费用|支付|计费|财务|订单|price|bill/i.test(text)) return 'finance';
        if (/选配|其他|自定义|option/i.test(text)) return 'options';
        if (/产品|型号|套餐|product|package/i.test(text)) return 'product';
        return 'basic';
      },
      tone() { return this.name === 'finance' ? 'finance' : this.name === 'security' ? 'security' : 'compute'; },
      customUrl() { return safeIconUrl(headingState.icons[this.iconId]); },
      iconStyle() { return window.CRA1Shared && window.CRA1Shared.IconStyle ? window.CRA1Shared.IconStyle.vars(headingState.styles[this.iconId],true) : {}; }
    },
    render(h) {
      const attrs={'data-cui-icon-tone':this.tone,'data-cart-heading':this.iconId || '', 'aria-hidden':'true'};
      if(headingState.styles[this.iconId])attrs['data-cui-icon-style']='1';
      const style=this.iconStyle;
      if (this.customUrl && this.failedUrl !== this.customUrl) {
        return h('span', {class:'cl-heading-icon cui-business-icon cui-business-icon--tile',attrs,style}, [
          headingState.meta[this.iconId] && headingState.meta[this.iconId].colorable ? h('span',{class:'cui-icon-mask',style:{'--cui-icon-url':'url("'+this.customUrl+'")'}}) : h('img',{attrs:{src:this.customUrl,alt:'',decoding:'async'},on:{error:()=>{this.failedUrl=this.customUrl;}}})
        ]);
      }
      return h('span', {class:'cl-heading-icon cui-business-icon cui-business-icon--tile',attrs,style,domProps:{innerHTML:glyph(this.name)}});
    }
  });
  window.CRA1CartGlyph = glyph;
})(window);
