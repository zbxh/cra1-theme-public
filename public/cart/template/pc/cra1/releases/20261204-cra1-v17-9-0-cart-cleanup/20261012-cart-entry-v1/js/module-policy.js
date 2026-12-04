/** Only these three V10 module families use CRA1's integrated configurator. */
(function (window) {
  'use strict';
  const profiles = Object.freeze({
    mf_cloud: 'cloud', mf_dcim: 'dcim', idcsmart_common: 'common',
    remf_cloud: 'cloud', remf_dcim: 'dcim', reidcsmart_common: 'common'
  });
  function profile(module) {
    return typeof module === 'string' && Object.prototype.hasOwnProperty.call(profiles, module) ? profiles[module] : '';
  }
  function catalogModule(product) {
    if (!product || typeof product !== 'object') return '';
    // Match ProductModel::moduleClientConfigOption: only_api uses the reseller
    // module; a local server/server group uses its own module instead.
    if (product.mode === 'only_api' && product.res_module) return 're' + product.res_module;
    return product.module || product.module1 || '';
  }
  async function configurationModule(config, id) {
    const module = typeof config.module === 'string' ? config.module.trim() : '';
    if (module) return module;

    // Some V10 versions return the configuration without its module identifier.
    const { data } = await window.apiProductDetail({ id });
    const product = data?.data?.product;
    // An identified product can have no module assigned. A missing product
    // response does not establish which configurator to open.
    if (data?.status !== 200 || Number(product?.id) !== Number(id)) return null;
    const identified = catalogModule(product);
    return typeof identified === 'string' ? identified.trim() : null;
  }
  function url(path, id, address) {
    const value = new URL(address || window.location.href, window.location.href);
    value.pathname = path === '/cart/goodsList.htm' ? '/cart/goods.htm' : path;
    for (const key of ['id', 'product_id', 'fpg_id', 'spg_id', 'view_html', 'embed', 'view_embed', 'embed_nonce', 'standalone', 'iframe_token', 'admin_order_mobile']) value.searchParams.delete(key);
    value.searchParams.set('id', id);
    // Official module query parsers use decodeURIComponent, which leaves '+'.
    return value.pathname + value.search.replace(/\+/g, '%20') + value.hash;
  }
  window.CRA1CartModules = Object.freeze({profile, catalogModule, configurationModule, url});
})(window);
