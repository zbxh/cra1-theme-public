{php}
require_once IDCSMART_ROOT.'public/cra1-shared/official-cart.php';
require_once IDCSMART_ROOT.'public/cra1-shared/cart-runtime.php';
$__product = \CRA1\Theme\Presentation\OfficialCart::integratedProduct();
if ($__product === null) {
    cra1_cart_allow_zoom();
    echo \CRA1\Theme\Presentation\OfficialCart::render('goods', get_defined_vars());
} else {
    cra1_cart_runtime((string)($themes ?? ''));
    $__switchAssets = \CRA1\Theme\Presentation\OfficialCart::switcherAssets();
    echo $__switchAssets;
    $__fallback = '/cart/goods.htm?'.http_build_query(array_merge($_GET, ['id'=>$__product['id'], 'standalone'=>1]), '', '&', PHP_QUERY_RFC3986);
{/php}
<link rel="stylesheet" href="{:cra1_theme_asset_url('cart', '20261017-compat-v3/css/product-quote.css')}">
</head>
<body>
  <div id="cra1-cart-startup" class="cq-startup">
    <p role="status">正在加载商品选配…</p>
    <a href="{:htmlspecialchars($__fallback, ENT_QUOTES, 'UTF-8')}">打开备用选配页</a>
  </div>
  <div class="template cart-page cq-page" data-cra1-config-product="{:intval($__product['id'])}"
    data-module="{:htmlspecialchars($__product['module'], ENT_QUOTES, 'UTF-8')}"
    data-name="{:htmlspecialchars($__product['name'], ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')}" hidden>
    <el-container>
      <aside-menu></aside-menu>
      <el-container>
        <top-menu ref="topMenu" :cart-page-name="cartPageName"></top-menu>
        <el-main class="cq-main">
          <div class="cq-page-toolbar">
            {php}echo \CRA1\Theme\Presentation\OfficialCart::switcherHeading($__product, $__switchAssets !== '');{/php}
          </div>
          {php}readfile(IDCSMART_ROOT.'public/cart/template/pc/cra1/partials/product-quote.html');{/php}
          {php}readfile(IDCSMART_ROOT.'public/cart/template/pc/cra1/partials/product-quote-trigger.html');{/php}
        </el-main>
      </el-container>
    </el-container>
  </div>
  <script src="{:cra1_theme_asset_url('cart','20261013-security-snapshot-v1/js/cart-config.js')}"></script>
  <script src="{:cra1_theme_asset_url('cart','20261012-cart-entry-v1/js/module-policy.js')}"></script>
  <script data-cra1-product-entry src="{:cra1_theme_asset_url('cart','20261017-compat-v3/js/goodsList.js')}"></script>
{php}}{/php}
