{php}require_once IDCSMART_ROOT.'public/cra1-shared/cart-runtime.php';cra1_cart_runtime((string)($themes??''));{/php}
{php}require_once IDCSMART_ROOT.'public/cra1-shared/official-cart.php';$__browseAssets=(int)configuration('cart_change_product') === 1 ? \CRA1\Theme\Presentation\OfficialCart::switcherAssets() : '';echo $__browseAssets;
$__preview=defined('CRA1_THEME_PREVIEW_DISPLAY_ONLY') && CRA1_THEME_PREVIEW_DISPLAY_ONLY;
require_once CRA1_THEME_BACKEND.'/Storage/cart_store.php';
$__grid=$cra1CatalogGrid ?? (new \CRA1\Theme\Storage\CartThemeStore(CRA1_THEME_ROOT.'/runtime'))->catalogGrid();{/php}
<!-- 页面独有样式 -->
<link rel="stylesheet" href="{:cra1_theme_asset_url('cart', '20261011-titanium-v1/css/goodsList.css', '/cart/template/pc/cra1/releases/20261011-titanium-v1/css/goodsList.css')}">
{php}if ($__preview) {{/php}
<link rel="stylesheet" href="{:cra1_theme_asset_url('cart', '20261012-icon-suite-v1/css/cart-theme.css', '/cart/template/pc/cra1/releases/20261012-icon-suite-v1/css/cart-theme.css')}">
<link rel="stylesheet" href="{:cra1_theme_asset_url('cart', '20261017-compat-v3/css/product-quote.css')}">
{php}} else {{/php}
<link rel="stylesheet" href="{:cra1_theme_asset_url('cart', '20261017-compat-v3/css/catalog.css', '/cart/template/pc/cra1/releases/20261017-compat-v3/css/catalog.css')}">
{php}}{/php}
{php}if (!\CRA1\Theme\Context::isCRA1((string)($themes ?? ''))) {{/php}
<script src="{:cra1_theme_asset_url('native', 'js/module-deps.js', '/clientarea/template/pc/cra1/js/module-deps.js')}"></script>
{php}}{/php}
<style>
  .cart-page--flat[hidden], #cra1-cart-startup[hidden], #cra1-cart-startup [hidden] { display: none !important; }
  .cra1-cart-startup { max-width: 480px; margin: 80px auto; padding: 16px; font-size: 14px; line-height: 1.6; text-align: center; }
  .cra1-cart-startup__retry { display: inline-block; margin-top: 12px; color: var(--cui-ink, #22292b); text-decoration: underline; }
</style>
<script src="/{$template_catalog_cart}/template/{$themes_cart}/api/goodsList.js?v={:filemtime(IDCSMART_ROOT . 'public/cart/template/pc/cra1/api/goodsList.js')}"></script>
<script data-cra1-catalog-entry src="{:cra1_theme_asset_url('cart', '20261017-compat-v3/js/goodsList.js', '/cart/template/pc/cra1/releases/20261017-compat-v3/js/goodsList.js')}"></script>
</head>

<body>
  <div id="cra1-cart-startup" class="cra1-cart-startup">
    <p role="status">正在加载商品…</p>
    <a class="cra1-cart-startup__retry" href="" hidden>重新加载</a>
  </div>
  <noscript>
    <style>#cra1-cart-startup { display: none; }</style>
    <p class="cra1-cart-startup">请启用 JavaScript 后重新加载商品页面。</p>
  </noscript>
  <script>
    (function () {
      var status = document.getElementById('cra1-cart-startup');
      function showRetry() {
        if (status.hidden) return;
        status.querySelector('p').textContent = '商品页面暂时无法加载，请重试。';
        status.querySelector('a').hidden = false;
      }
      var timeout = window.setTimeout(showRetry, 12000);
      document.addEventListener('DOMContentLoaded', function () {
        window.clearTimeout(timeout);
        // Let the catalogue's DOMContentLoaded listener finish mounting first.
        window.setTimeout(showRetry, 0);
      }, { once: true });
    })();
  </script>
  <div class="template cart-page cart-page--flat" data-catalog-grid="{:htmlspecialchars(json_encode($__grid), ENT_QUOTES, 'UTF-8')}" hidden>
    <el-container>
      <aside-menu @getruleslist="getRule"></aside-menu>
      <el-container>
        <top-menu ref="topMenu" :cart-page-name="cartPageName"></top-menu>
        <el-main class="cl-catalog-main">
          <!-- 自己的东西 -->
          <div class="main-card">
            <header class="cl-catalog-header">
              <div class="main-title" data-cui-reveal>{{ cartPageName }}</div>
              {php}if ($__browseAssets !== '') echo '<div class="cgs-heading" data-cra1-catalog-switch>'.\CRA1\Theme\Presentation\OfficialCart::switcherButton().'</div>';{/php}
              <div class="cl-stock-action" ref="stockEntrySlot"></div>
            </header>
            <div v-if="topDescriptionMode === 'none' && commonData.cart_instruction == 1 && commonData.cart_instruction_content" class="cart-des"
              v-html="commonData.cart_instruction_content"></div>
            <div class="main-subtitle" data-cui-reveal v-if="pageSubtitle">{{ pageSubtitle }}</div>
            <section v-cart-description:catalog="select_first_obj.id" class="cra1-cart-top-description cra1-content-document"
              aria-label="商品列表说明" data-cra1-cart-list-description hidden></section>
            <div class="cl-catalog-layout" :class="{'has-categories': !catalogSwitcherReady && !isMobileCart && first_group_list.length}">
              <nav v-if="!catalogSwitcherReady && !isMobileCart && first_group_list.length" class="cl-category-sidebar" :aria-label="navFirstLabel || '商品分类'">
                <ul class="cl-category-list">
                  <li v-for="parent in first_group_list" :key="parent.id" class="cl-category-group">
                    <button type="button" class="cl-nav-item-first"
                      :aria-expanded="String(expandedCategoryId === Number(parent.id))"
                      :aria-controls="expandedCategoryId === Number(parent.id) ? 'cl-subcategories-' + parent.id : null"
                      :disabled="parent.disabled || selectionConfirmPending" @click="toggleCatalogGroup(parent.id)">
                      <span>{{ parent.name }}</span><i class="el-icon-arrow-right" aria-hidden="true"></i>
                    </button>
                    <div v-if="expandedCategoryId === Number(parent.id)" class="cl-category-children"
                      :id="'cl-subcategories-' + parent.id" role="group" :aria-label="navSecondLabel || '二级分类'">
                      <span v-if="browsePending || (secondLoading && Number(parent.id) === Number(select_first_obj.id))"
                        class="cl-category-status" role="status">正在读取分类…</span>
                      <span v-else-if="browseFailed" class="cl-category-status" role="status">
                        {{ navSecondLabel || lang.second_level || '二级分类' }}暂时无法读取。<button type="button" @click="browseFirstGroup(parent.id)">重试</button>
                      </span>
                      <template v-else-if="displayedChildren.length">
                        <button v-for="child in displayedChildren" :key="child.id" type="button" class="cl-nav-item-sub"
                          :aria-pressed="String(Number(select_first_obj.id) === Number(parent.id) && Number(select_second_obj.id) === Number(child.id))"
                          :disabled="child.disabled || selectionConfirmPending" @click="selectSecondType(child.id)">{{ child.name }}</button>
                      </template>
                      <span v-else class="cl-category-status" role="status">这个分类下暂无{{ navSecondLabel || lang.second_level || '二级分类' }}。</span>
                    </div>
                  </li>
                </ul>
              </nav>
            <div class="main-content-box">
              <div class="cl-shop">
                <div class="cl-shop-main">
                  <div v-if="catalogError" class="cui-alert cui-alert--error cra1-cart-read-error" role="alert">
                    <span>{{ catalogError }}</span>
                    <el-button size="small" @click="retryCatalog">重新加载</el-button>
                  </div>
                  <div v-if="productLinkNotice" class="cui-alert cra1-cart-read-error" role="status">
                    <span>{{ productLinkNotice }}</span>
                    <el-button v-if="productLinkRetry" size="small" @click="initData">重试此商品</el-button>
                  </div>
                  <div class="cl-shop-nav" v-if="isMobileCart && first_group_list.length && (isNormal || !catalogSwitcherReady)">
                    <div v-if="isNormal" class="cl-nav-search">
                      <el-input :placeholder="lang.goods_search_placeholder" clearable
                        v-model="catalogKeyword" @clear="searchGoods" @keyup.enter.native="searchGoods"></el-input>
                      <el-button type="primary" class="cl-nav-search-btn" @click="searchGoods"
                        :loading="searchLoading">{{lang.search}}</el-button>
                    </div>
                    <div v-if="!catalogSwitcherReady" class="cl-catalog-filters" role="group" aria-label="商品分类">
                      <button type="button" v-for="(filter, kind) in catalogFilters" :key="kind" class="cl-catalog-trigger"
                        :data-catalog-level="kind" :disabled="filter.disabled || selectionConfirmPending"
                        aria-haspopup="dialog" aria-controls="cra1-cart-picker"
                        :aria-expanded="String(cartPickerOpen && cartPickerKind === kind)" @click="openCartPicker(kind, $event)">
                        <cra1-cart-heading-icon :label="filter.label" :icon-id="filter.icon"></cra1-cart-heading-icon>
                        <span class="cl-catalog-field">
                          <span class="cl-catalog-label">{{ filter.label }}</span>
                          <strong class="cl-catalog-value" :title="filter.current && filter.current.name">
                            {{ filter.current ? filter.current.name : filter.placeholder }}
                          </strong>
                        </span>
                        <i class="el-icon-arrow-down" aria-hidden="true"></i>
                      </button>
                    </div>
                  </div>
                  <section v-if="showGroupDesc" v-cart-description:group="select_second_obj.id"
                    class="cra1-cart-top-description cra1-content-document" aria-label="分组说明" data-cra1-cart-group-description hidden></section>
                  <div class="second-desc" v-if="showGroupDesc && groupDescriptionMode === 'none' && select_second_obj.description">
                    <scroll-text mode="loop">{{ select_second_obj.description }}</scroll-text>
                  </div>
                  <div v-if="!isMobileCart && select_second_obj.id" class="cl-catalog-toolbar">
                    <div class="cl-catalog-scope" aria-live="polite">
                      <span v-if="isNormal && cardTitle" class="cl-catalog-label-text">
                        <cra1-cart-heading-icon label="产品型号" icon-id="product_model"></cra1-cart-heading-icon>{{ cardTitle }}
                      </span>
                      <span>{{ catalogFilters.first.current && catalogFilters.first.current.name }}</span>
                      <span aria-hidden="true">/</span>
                      <h2>{{ catalogFilters.second.current && catalogFilters.second.current.name }}</h2>
                      <span v-if="isNormal && catalogCountText" class="cl-catalog-count">{{ catalogCountText }}</span>
                    </div>
                    <form v-if="isNormal" class="cl-scope-search" role="search" @submit.prevent="searchGoods">
                      <el-input v-model="catalogKeyword" clearable aria-label="搜索当前分类的商品" placeholder="搜索当前分类的商品"
                        @clear="searchGoods"></el-input>
                      <button type="submit" :aria-label="lang.search || '搜索'" :title="lang.search || '搜索'">
                        <i class="el-icon-search" aria-hidden="true"></i>
                      </button>
                    </form>
                  </div>
                <div v-if="isNormal" class="shopping-box"
                  v-loading="!isMobileCart && goodSLoading && goodsList.length > 0">
                <!-- 普通商品列表 -->
                  <section class="cl-products-section" :aria-label="cardTitle || '产品型号'">
                    <div class="cl-sec-tit" v-if="isMobileCart && (cardTitle || featuredProduct)">
                      <template v-if="cardTitle">
                        <cra1-cart-heading-icon label="产品型号" icon-id="product_model"></cra1-cart-heading-icon>
                        <span class="cl-sec-tit-text">{{ cardTitle }}</span>
                      </template>
                      <a v-if="featuredProduct && !entryCartEdit && !embedDirty" class="cl-featured-product"
                        :href="catalogProductHref(featuredProduct.id)">默认商品 · {{ featuredProduct.name }}</a>
                    </div>
                    <div v-if="goodSLoading && !catalogCards.length" class="cl-skeleton" :style="gridStyle" aria-hidden="true">
                      <div class="cl-skel-card" v-for="n in Math.min(limitFromGrid, currentColumns * 2)" :key="'sk'+n">
                        <div class="cl-skel-media"></div>
                        <div class="cl-skel-line cl-skel-title"></div>
                        <div class="cl-skel-line cl-skel-price"></div>
                      </div>
                    </div>
                    <div v-else-if="!catalogCards.length && !catalogError" class="no-goods">
                      <el-empty :description="goodsParmas.keywords ? (isMobileCart ? '没有匹配的商品' : '当前分类没有匹配的商品') : lang.no_goods">
                        <button v-if="goodsParmas.keywords" type="button" class="cl-search-reset"
                          @click="clearGoodsSearch">清除搜索</button>
                      </el-empty>
                    </div>
                    <div v-else-if="catalogCards.length" class="cl-goods-grid" ref="productGrid" :style="gridStyle">
                      <cra1-catalog-card v-for="item in catalogCards" :key="item.id"
                        :configure-href="!embedDirty && !entryCartEdit ? catalogProductHref(item.id) : ''" :item="item" :sections="orderedSections" :currency="commonData"
                        :selected="Number(selectedProductId) === Number(item.id)"
                        @choose="selectProduct"></cra1-catalog-card>
                    </div>
                    <p v-if="goodSLoading && !catalogError && goodsList.length"
                      class="cl-loadtip" role="status">{{lang.goods_loading}}</p>
                    <cra1-catalog-pager v-if="usesCatalogPages" :page="catalogPage" :pages="catalogPages" :busy="goodSLoading || selectionConfirmPending"
                      :count-error="catalogCountError" @choose="goCatalogPage" @retry="getProductGoodList"></cra1-catalog-pager>
                    <button v-if="manualCatalogPage && !catalogError" type="button"
                      class="cl-catalog-more" :disabled="goodSLoading" @click="loadMoreProducts">加载更多商品</button>
                  </section>
                  {php}if ($__preview) {readfile(IDCSMART_ROOT.'public/cart/template/pc/cra1/partials/product-quote.html');readfile(IDCSMART_ROOT.'public/cart/template/pc/cra1/partials/product-quote-trigger.html');}{/php}
                </div>
              </div>
            </div>
                <!-- 域名展示 -->
                <template v-if="isDomain && !productLinkNotice">
                  <div class="domain-box">
                    <div class="register-type">
                      <button type="button" class="reg-ridio" :class="regType === '1' ? 'isActice' : ''"
                        :aria-pressed="regType === '1' ? 'true' : 'false'" @click="regType = '1'">{{lang.template_text93}}</button>
                      <template v-if="domainConfig.batch_search_domain === 1">
                        <el-divider direction="vertical"></el-divider>
                        <button type="button" class="reg-ridio" :class="regType === '2' ? 'isActice' : ''"
                          :aria-pressed="regType === '2' ? 'true' : 'false'" @click="regType = '2'">{{lang.template_text94}}</button>
                      </template>
                    </div>
                    <div class="domain-search" v-if="regType === '1'">
                      <el-input :placeholder="lang.template_text92" v-model="domainInput" clearable
                        @keyup.enter.native="handelDomainSearch">
                        <div class="suffix-box" slot="append" @click="isShowSuffixBox = !isShowSuffixBox">
                          {{selectSuffix}}
                          <i class="el-icon-arrow-down select-btn"></i>
                        </div>
                      </el-input>
                      <el-button class="search-button" @click="handelDomainSearch"
                        :loading="isSearching">{{lang.template_text95}}</el-button>
                      <div class="suffix-list" v-show="isShowSuffixBox">
                        <div class="suffix-item" @click="handelSelectSuffix(item.suffix)"
                          :class="selectSuffix === item.suffix ? 'suffix-active' : ''" v-for="item in suffixList"
                          :key="item.suffix">{{item.suffix}}</div>
                      </div>
                    </div>
                    <div class="batch-search-box" v-if="regType === '2'">
                      <div class="batch-tips" v-loading="batchLoading">
                        <el-input v-model="textarea2" resize="none" class="input-batch" type="textarea"
                          :placeholder="`${lang.template_text106}\n${lang.template_text107}${domainBatchLimit}${lang.template_text108}${domainBatchLimit}${lang.template_text109}\n${lang.template_text110}\n${lang.template_text111}`">
                        </el-input>
                      </div>
                      <div class="batch-btn">
                        <button type="button" ref="domainUploadTrigger" class="upload-btn" aria-haspopup="dialog"
                          @click="isShowUpload = true">
                          <svg t="1750672276335" class="icon" viewBox="0 0 1024 1024" version="1.1"
                            xmlns="http://www.w3.org/2000/svg" p-id="10857" width="16" height="16">
                            <path
                              d="M938.855808 638.776382l0 270.299169c0 27.41028-22.210861 49.634444-49.621141 49.634444l-754.442728 0c-27.41028 0-49.647747-22.224164-49.647747-49.634444L85.144192 638.776382c0-27.41028 22.224164-49.634444 49.634444-49.634444s49.634444 22.224164 49.634444 49.634444l0 220.664725 655.17384 0L839.58692 638.776382c0-27.41028 22.224164-49.634444 49.634444-49.634444S938.855808 611.366102 938.855808 638.776382zM349.445764 351.817788l112.918769-115.288746 0 429.77837c0 27.411303 22.224164 49.634444 49.634444 49.634444 27.41028 0 49.634444-22.223141 49.634444-49.634444L561.633421 236.534158 674.547073 351.812671c9.722432 9.927093 22.591531 14.904455 35.470863 14.904455 12.524245 0 25.071002-4.716418 34.725896-14.172791 19.583011-19.184945 19.913539-50.608631 0.733711-70.190619L547.478026 80.195483c-9.335622-9.535167-22.116717-14.905478-35.46063-14.905478-13.338796 0-26.120914 5.370311-35.456536 14.900362L278.542924 282.3486c-19.184945 19.588127-18.86465 51.010791 0.722454 70.190619C298.847365 371.724163 330.271052 371.394658 349.445764 351.817788z"
                              p-id="10858" fill="var(--color-primary)"></path>
                          </svg>
                          {{lang.template_text132}}
                        </button>
                        <el-button @click="batchSearchDomain" type="primary"
                          :loading="batchLoading">{{lang.template_text112}}</el-button>
                      </div>
                    </div>
                    <div class="domain-content">
                      <div class="domain-left">
                        <div class="domain-one" v-if="regType === '1'">
                          <div class="domain-one-list" v-if="domainList.length !==0" v-loading="isSearching">
                            <div class="search-title">
                              <span>{{lang.template_text96}}</span>
                              <span class="search-fillter is_select" @click="openFilter"><i
                                  class="el-icon-search"></i>{{isShowFilrer ? lang.wx_tip15: lang.wx_tip14}}</span>
                            </div>
                            <div class="fillter-list" v-if="isShowFilrer && fillterDomainSuffix.length > 0">
                              <div class="fillter-item" :class="{'is_select':selectFilterSuffix.includes(item)}"
                                v-for="item in fillterDomainSuffix" :key="item" @click="handelFilterSuffix(item)">
                                {{item}}
                              </div>
                            </div>
                            <div class="domain-list">
                              <div class="domain-item" v-for="(item,index) in calcDomainList" :key="index">
                                <div class="item-left">
                                  <span class="domain-name">{{item.name}}</span>
                                  <span class="domain-status" v-if="item.avail === 0">{{lang.template_text97}}</span>
                                  <span class="domain-status"
                                    v-if="(item.avail === 1 || item.avail === -2) && item.description">{{item.description}}</span>
                                </div>
                                <div class="item-right">
                                  <div class="premium-type" v-if="item.type && item.type === 'premium'">
                                    {{lang.template_text98}}
                                  </div>
                                  <el-popover placement="bottom" trigger="hover" popper-class="cra1-domain-price-popover" v-if="item.avail === 1 && item.priceArr.length">
                                    <div class="pirce-box" slot="reference" v-loading="item.priceLoading">
                                      <span class="now-price">{{commonData.currency_prefix}}<span
                                          style="font-size: 0.18rem;  color: var(--color-price-text);">{{item.showPrice}}{{commonData.currency_suffix}}
                                        </span><span style="color: #485169;">/{{lang.common_cloud_text112}}</span>
                                      </span>
                                      <i style="margin-left: 0.1rem;color: #F6F7FB;" class="el-icon-arrow-down"></i>
                                    </div>
                                    <div class="price-list">
                                      <div class="price-item">
                                        <div class="price-year"></div>
                                        <div class="price-new">{{lang.template_text99}}</div>
                                        <div class="price-renew">{{lang.template_text100}}</div>
                                      </div>
                                      <div class="price-item" v-for="items in item.priceArr" :key="items.buyyear">
                                        <div class="price-year">{{items.buyyear}}{{lang.template_text101}}</div>
                                        <div class="price-new">{{commonData.currency_prefix}}{{items.buyprice}}{{commonData.currency_suffix}}</div>
                                        <div class="price-renew">{{commonData.currency_prefix}}{{items.renewprice}}{{commonData.currency_suffix}}
                                        </div>
                                      </div>
                                    </div>
                                  </el-popover>
                                  <el-button v-if="item.avail === 1 && !item.priceLoading && !item.priceArr.length" type="text" @click="retryDomainResult(item)">重新报价</el-button>
                                  <el-button class="add-btn" type="primary" :plain="isAddCart(item)"
                                    :disabled="isAddCart(item) || item.priceLoading || !item.priceArr.length || !!domainCartError || domainCartSaving || isCarLoading" v-if="item.avail === 1 "
                                    @click="addCart(item)">{{lang.template_text102}}
                                  </el-button>
                                  <div class="whois-box" v-if="item.avail === 0" @click="goWhois(item)">
                                    {{lang.template_text103}}
                                  </div>
                                  <div v-if="item.avail === -1">{{lang.template_text104}}</div>
                                </div>
                              </div>
                            </div>
                          </div>
                          <template v-else>
                            <div class="search-title">{{lang.template_text93}}</div>
                            <div class="start-search" v-loading="isSearching">
                              <img src="/{$template_catalog}/template/{$themes}/img/goodsList/search_domain.png" alt="">
                              <p>{{lang.template_text105}}</p>
                            </div>
                          </template>
                        </div>
                        <div class="batch-box" v-else>
                          <div class="batch-main">
                            <template
                              v-if="availList.length !== 0 || unavailList.length !==0 || faillList.length !== 0">
                              <div class="search-title">{{lang.template_text113}}({{availList.length}})</div>
                              <div class="avail-list" v-loading="batchLoading">
                                <!-- 可注册域名 -->
                                <el-checkbox-group v-model="batchCheckGroup" @change="handleBatchChange">
                                  <div class="batch-item" v-for="(item,index) in availList" :key="index">
                                    <div class="item-left">
                                      <el-checkbox :label="item.name">
                                        <span class="domain-name">{{item.name}}</span>
                                      </el-checkbox>
                                      <span class="domain-status"
                                        v-if="item.avail === 0">{{lang.template_text114}}</span>
                                      <span class="domain-status"
                                        v-if="(item.avail === 1 || item.avail === -2) && item.description">{{item.description}}</span>
                                    </div>
                                    <div class="item-right">
                                      <div class="premium-type" v-if="item.type && item.type === 'premium'">
                                        {{lang.template_text115}}
                                      </div>
                                      <el-popover placement="bottom" trigger="hover" popper-class="cra1-domain-price-popover" v-if="item.avail === 1 && item.priceArr.length">
                                        <div class="pirce-box" slot="reference" v-loading="item.priceLoading">
                                          <span class="now-price">{{commonData.currency_prefix}}<span
                                              style="font-size: 0.18rem;  color: var(--color-price-text);">{{item.showPrice}}{{commonData.currency_suffix}}
                                            </span><span style="color: #485169;">/{{lang.common_cloud_text112}}</span>
                                          </span>
                                          <i style="margin-left: 0.1rem;color: #F6F7FB;" class="el-icon-arrow-down"></i>
                                        </div>
                                        <div class="price-list">
                                          <div class="price-item">
                                            <div class="price-year"></div>
                                            <div class="price-new">{{lang.template_text99}}</div>
                                            <div class="price-renew">{{lang.template_text100}}</div>
                                          </div>
                                          <div class="price-item" v-for="items in item.priceArr" :key="items.buyyear">
                                            <div class="price-year">{{items.buyyear}}{{lang.template_text101}}</div>
                                            <div class="price-new">{{commonData.currency_prefix}}{{items.buyprice}}{{commonData.currency_suffix}}
                                            </div>
                                            <div class="price-renew">
                                              {{commonData.currency_prefix}}{{items.renewprice}}{{commonData.currency_suffix}}
                                            </div>
                                          </div>
                                        </div>
                                      </el-popover>
                                      <el-button v-if="item.avail === 1 && !item.priceLoading && !item.priceArr.length" type="text" @click="retryDomainResult(item)">重新报价</el-button>
                                  <el-button class="add-btn" type="primary" :plain="isAddCart(item)"
                                        :disabled="isAddCart(item) || item.priceLoading || !item.priceArr.length || !!domainCartError || domainCartSaving || isCarLoading" v-if="item.avail === 1 "
                                        @click="addCart(item)">{{lang.template_text102}}</el-button>
                                    </div>
                                  </div>
                                </el-checkbox-group>
                              </div>
                              <div class="all-check" v-if="availList.length > 0">
                                <el-checkbox :indeterminate="isBatchIndeterminate" v-model="isBatchAllCheck"
                                  @change="handleBatchCheckAllChange">{{lang.template_text116}}</el-checkbox>
                                <el-button @click="addAllCart" type="primary"
                                  :disabled="!batchCanAdd || domainCartSaving || isCarLoading || !!domainCartError" :loading="addAllLoading">{{lang.template_text117}}
                                </el-button>
                              </div>
                              <el-collapse v-model="activeNames" v-loading="batchLoading">
                                <el-collapse-item name="1" style="margin-top: 0.6rem;" v-show="unavailList.length > 0">
                                  <template slot="title">
                                    <div class="unavail-title">
                                      <span>{{lang.template_text118}}({{unavailList.length}})</span>
                                      <span class="open-text"
                                        v-if="activeNames.includes('1')">{{lang.template_text119}}</span>
                                      <span class="open-text" v-else>{{lang.template_text120}}</span>
                                    </div>
                                  </template>
                                  <div class="unavail-list">
                                    <div class="unavail-item" v-for="(item,index) in unavailList" :key="index">
                                      <span class="unavail-name">{{item.name}}</span>
                                      <span class="unavail-reason">{{item.reason}}</span>
                                    </div>
                                  </div>
                                </el-collapse-item>
                                <el-collapse-item name="2" style="margin-top: 0.4rem;" v-show="faillList.length > 0">
                                  <template slot="title">
                                    <div class="unavail-title">
                                      <span>{{lang.template_text121}}({{faillList.length}})</span>
                                      <span class="open-text"
                                        v-if="activeNames.includes('2')">{{lang.template_text119}}</span>
                                      <span class="open-text" v-else>{{lang.template_text120}}</span>
                                    </div>
                                  </template>
                                  <div class="unavail-list">
                                    <div class="unavail-item" v-for="(item,index) in faillList" :key="index">
                                      <span class="unavail-name">{{item.name}}</span>
                                      <span class="unavail-reason">{{item.reason}}</span>
                                    </div>
                                  </div>
                                </el-collapse-item>
                              </el-collapse>
                            </template>
                            <template v-else>
                              <div class="search-title">{{lang.template_text94}}</div>
                              <div class="batch-search" v-loading="batchLoading">
                                <img src="/{$template_catalog}/template/{$themes}/img/goodsList/search_domain.png"
                                  alt="">
                                <p>{{lang.template_text122}}</p>
                              </div>
                            </template>
                          </div>
                        </div>
                      </div>
                      <div class="domain-right">
                        <div class="car-top">
                          <span>
                            {{lang.template_text123}}
                          </span>
                          <span class="clear-car" @click="deleteClearCart()">
                            <svg t="1750669572885" class="icon" viewBox="0 0 1024 1024" version="1.1"
                              xmlns="http://www.w3.org/2000/svg" p-id="9781" width="16" height="16">
                              <path
                                d="M895.398771 267.822944 671.950695 267.822944 671.950695 100.238145c0-46.261745-37.501958-83.792903-83.790889-83.792903l-167.583792 0c-46.287924 0-83.79391 37.531157-83.79391 83.792903l0 167.584799-223.445056 0c-61.698102 0-111.723535 50.024426-111.723535 111.723535l0 55.860257c0 41.398553 22.522722 77.540227 55.981082 96.841965 0.190299 56.371748-0.120825 280.654522-0.120825 377.979786 3.818059 112.787799 111.723535 111.723535 111.723535 111.723535l307.238966 0 0-0.872958 20.968111 0c2.225187 0.568883 4.557103 0.872958 6.961514 0.872958s4.736326-0.304075 6.961514-0.872958l181.59341 0c2.225187 0.568883 4.557103 0.872958 6.961514 0.872958s4.735319-0.304075 6.960507-0.872958l132.69366 0c0 0 107.902455 1.066278 111.721521-111.532229 0-97.144027-0.310117-320.985791-0.119818-377.298133 33.45836-19.301738 55.983096-55.443412 55.983096-96.842972L1007.1213 379.546479C1007.122306 317.84737 957.096873 267.822944 895.398771 267.822944zM811.604862 965.328556l-83.790889 0L727.813973 742.644695c0-15.43837-12.494276-27.929625-27.930632-27.929625-15.43837 0-27.932646 12.491255-27.932646 27.929625l0 222.683861-139.65316 0L532.297535 742.644695c0-15.43837-12.491255-27.929625-27.930632-27.929625-15.43837 0-27.929625 12.491255-27.929625 27.929625l0 223.44707c0 0-69.151976 0-139.654167 0L336.783111 742.644695c0-15.43837-12.491255-27.929625-27.930632-27.929625-15.43837 0-27.929625 12.491255-27.929625 27.929625l0 223.44707-83.79391 0c-47.459923 0-84.064758-31.259351-83.790889-83.792903 0.351398-71.180823 0.136935-263.033253 0.040275-335.168591l781.981174 0c-0.097667 72.050761-0.311123 263.506483 0.040275 334.540303C895.670627 934.122569 859.066799 965.328556 811.604862 965.328556zM951.260036 435.406736c0 30.849554-25.01171 55.860257-55.860257 55.860257L113.337047 491.266993c-30.849554 0-55.862271-25.01171-55.862271-55.860257L57.474777 379.546479c0-30.849554 25.013724-55.863278 55.862271-55.863278l279.308334 0 0-167.583792c0-46.259732 37.502965-83.792903 83.790889-83.792903l55.860257 0c46.287924 0 83.792903 37.533171 83.792903 83.792903l0 167.583792 279.308334 0c30.849554 0 55.860257 25.013724 55.860257 55.863278L951.258022 435.406736z"
                                p-id="9782"></path>
                            </svg>
                            {{lang.template_text124}}</span>
                        </div>
                        <div class="car-box" v-loading="isCarLoading || domainCartSaving">
                          <div class="car-no" v-if="domainCartError" role="status">{{domainCartError}}
                            <el-button type="text" @click="getCarList()">重新读取</el-button>
                          </div>
                          <div class="car-no" v-else-if="isCarLoading">正在读取域名购物车…</div>
                          <div class="car-no" v-else-if="carList.length === 0">
                            {{lang.template_text125}}
                            <span v-show="carList.length === 0">{{lang.template_text126}}</span>
                            <button v-if="!isLogin" type="button" class="blue-a-text" @click="goLogin">{{lang.template_text127}}</button>
                          </div>
                          <div class="car-list" v-else>
                            <el-checkbox-group v-model="checkList" @change="handleCheckedCitiesChange">
                              <div class="car-item" v-for="item in carList" :key="item.positions" :data-domain-position="item.positions">
                                <div class="caritem-top">
                                  <div class="car-name">
                                    <el-checkbox :label="item.positions" :disabled="!!item.domainIssue">
                                      <span class="shop-name">{{item.config_options.domain}}</span>
                                    </el-checkbox>
                                    <div class="car-del" @click="deleteCart(item)">
                                      <svg t="1750669572885" class="icon" viewBox="0 0 1024 1024" version="1.1"
                                        xmlns="http://www.w3.org/2000/svg" p-id="9781" width="16" height="16">
                                        <path
                                          d="M895.398771 267.822944 671.950695 267.822944 671.950695 100.238145c0-46.261745-37.501958-83.792903-83.790889-83.792903l-167.583792 0c-46.287924 0-83.79391 37.531157-83.79391 83.792903l0 167.584799-223.445056 0c-61.698102 0-111.723535 50.024426-111.723535 111.723535l0 55.860257c0 41.398553 22.522722 77.540227 55.981082 96.841965 0.190299 56.371748-0.120825 280.654522-0.120825 377.979786 3.818059 112.787799 111.723535 111.723535 111.723535 111.723535l307.238966 0 0-0.872958 20.968111 0c2.225187 0.568883 4.557103 0.872958 6.961514 0.872958s4.736326-0.304075 6.961514-0.872958l181.59341 0c2.225187 0.568883 4.557103 0.872958 6.961514 0.872958s4.735319-0.304075 6.960507-0.872958l132.69366 0c0 0 107.902455 1.066278 111.721521-111.532229 0-97.144027-0.310117-320.985791-0.119818-377.298133 33.45836-19.301738 55.983096-55.443412 55.983096-96.842972L1007.1213 379.546479C1007.122306 317.84737 957.096873 267.822944 895.398771 267.822944zM811.604862 965.328556l-83.790889 0L727.813973 742.644695c0-15.43837-12.494276-27.929625-27.930632-27.929625-15.43837 0-27.932646 12.491255-27.932646 27.929625l0 222.683861-139.65316 0L532.297535 742.644695c0-15.43837-12.491255-27.929625-27.930632-27.929625-15.43837 0-27.929625 12.491255-27.929625 27.929625l0 223.44707c0 0-69.151976 0-139.654167 0L336.783111 742.644695c0-15.43837-12.491255-27.929625-27.930632-27.929625-15.43837 0-27.929625 12.491255-27.929625 27.929625l0 223.44707-83.79391 0c-47.459923 0-84.064758-31.259351-83.790889-83.792903 0.351398-71.180823 0.136935-263.033253 0.040275-335.168591l781.981174 0c-0.097667 72.050761-0.311123 263.506483 0.040275 334.540303C895.670627 934.122569 859.066799 965.328556 811.604862 965.328556zM951.260036 435.406736c0 30.849554-25.01171 55.860257-55.860257 55.860257L113.337047 491.266993c-30.849554 0-55.862271-25.01171-55.862271-55.860257L57.474777 379.546479c0-30.849554 25.013724-55.863278 55.862271-55.863278l279.308334 0 0-167.583792c0-46.259732 37.502965-83.792903 83.790889-83.792903l55.860257 0c46.287924 0 83.792903 37.533171 83.792903 83.792903l0 167.583792 279.308334 0c30.849554 0 55.860257 25.013724 55.860257 55.863278L951.258022 435.406736z"
                                          p-id="9782"></path>
                                      </svg>
                                      {{lang.template_text128}}
                                    </div>
                                  </div>
                                  <div class="car-year">
                                    <el-select :value="item.selectYear" :disabled="domainCartSaving || !item.priceArr.length" popper-class="cra1-domain-year-options" @change="(val)=>changeCart(val,item)">
                                      <el-option v-for="items in item.priceArr" :key="items.buyyear"
                                        :label="items.buyyear + lang.template_text101" :value="items.buyyear">
                                      </el-option>
                                    </el-select>
                                  </div>
                                </div>
                                <div v-if="item.domainIssue" role="status">
                                  {{item.domainIssue}}
                                  <el-button v-if="item.repeatedName" type="text" :disabled="domainCartSaving || isCarLoading" @click="deleteCart(item)">移除这一条</el-button>
                                  <el-button v-if="Number(item.qty) !== 1" type="text" :disabled="domainCartSaving || isCarLoading" @click="keepOneDomain(item)">保留 1 份</el-button>
                                </div>
                                <div class="car-bottom">
                                  <span>{{lang.template_text87}}：</span>
                                  <div v-loading="item.priceLoading" class="car-price">
                                    <span v-if="priceCalc(item) !== null">{{commonData.currency_prefix}}{{priceCalc(item)}}{{commonData.currency_suffix}}</span>
                                    <span v-else>价格待确认 <el-button v-if="item.priceState === 'error'" type="text" @click="quoteDomainRow(item)">重新报价</el-button></span>
                                  </div>
                                </div>
                              </div>
                            </el-checkbox-group>
                          </div>
                        </div>
                        <div class="car-money">
                          <el-checkbox :indeterminate="isIndeterminate" v-model="isAllCheck"
                            @change="handleCheckAllChange">{{lang.template_text129}}</el-checkbox>
                          <div class="mon-right">
                            <p class="now-price">
                              {{lang.template_text87}}:
                              <span v-if="totalMoneyCalc === null || domainCartError || isCarLoading" class="money-text">价格待确认</span>
                              <span v-else class="money-text">{{commonData.currency_prefix}}<span
                                  style="font-size: 0.24rem;">{{totalMoneyCalc.toFixed(2)}}{{commonData.currency_suffix}}</span>
                              </span>
                            </p>
                            <p class="original-price" v-if="showOriginal">
                              <span class="hide">{{lang.template_text87}}:{{commonData.currency_prefix}}</span>
                              {{originalPrice}}{{commonData.currency_suffix}}
                            </p>
                          </div>
                        </div>
                        <div class="car-settle">
                          <el-button type="primary" class="settle-btn" data-cui-button-glow="primary"
                            :disabled="!domainCanContinue" @click="goBuyDomain">{{lang.template_text130}}</el-button>
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
                <!-- SSL展示 -->
                <template v-else-if="isSsl && !productLinkNotice">
                  <div class="ssl-box">
                    <!-- 左右布局 -->
                    <div class="ssl-content">
                      <!-- 左侧：产品列表 -->
                      <div class="ssl-left">
                        <!-- 筛选区 -->
                        <div class="ssl-filter">
                          <!-- 域名类型 -->
                          <div class="filter-item">
                            <span class="filter-label">{{lang.ssl_domain_type}}</span>
                            <el-radio-group v-model="sslDomainType" @input="getSslProducts">
                              <el-radio-button :label="item.value" v-for="(item,index) in domainTypeOptions"
                                :key="index">
                                {{item.label}}
                              </el-radio-button>
                            </el-radio-group>
                          </div>
                          <!-- 证书类型 -->
                          <div class="filter-item">
                            <span class="filter-label">{{lang.ssl_cert_type}}</span>
                            <el-radio-group v-model="sslCertType" @input="getSslProducts">
                              <el-radio-button :label="item.value" v-for="(item,index) in certTypeOptions" :key="index">
                                {{item.label}}
                              </el-radio-button>
                            </el-radio-group>
                          </div>
                          <!-- 证书品牌 -->
                          <div class="filter-item">
                            <span class="filter-label">{{lang.ssl_brand}}</span>
                            <el-radio-group v-model="sslBrandId" @input="getSslProducts">
                              <el-radio-button :label="item.id" v-for="(item,index) in sslBrands" :key="index">
                                {{item.name}}
                              </el-radio-button>
                            </el-radio-group>
                          </div>
                        </div>
                        <el-table :data="sslProducts" v-loading="sslLoading" highlight-current-row
                          @row-click="selectSslProduct" style="width: 100%">
                          <el-table-column width="55">
                            <template slot-scope="scope">
                              <el-radio v-model="sslSelectedProductId" :label="scope.row.id">&nbsp;</el-radio>
                            </template>
                          </el-table-column>
                          <el-table-column prop="name" :label="lang.ssl_product_name" min-width="150"></el-table-column>
                          <el-table-column :label="lang.ssl_product_info" min-width="200">
                            <template slot-scope="scope">
                              <span>{{scope.row.brand_name}} {{scope.row.cert_type}} {{lang.ssl_cert}}</span>
                            </template>
                          </el-table-column>
                          <el-table-column :label="lang.ssl_price" width="180">
                            <template slot-scope="scope">
                              <span>{{commonData.currency_prefix}}{{scope.row.prices && scope.row.prices[0]?.base_price}}{{commonData.currency_suffix}}</span>
                            </template>
                          </el-table-column>
                          <el-table-column :label="lang.ssl_wildcard_multi" width="200">
                            <template slot-scope="scope">
                              <span>{{scope.row.support_wildcard === 1 ? lang.ssl_wildcard_multi_yes : lang.ssl_wildcard_multi_no}}/{{scope.row.support_san
                                === 1 ? lang.ssl_wildcard_multi_yes : lang.ssl_wildcard_multi_no}}</span>
                            </template>
                          </el-table-column>
                        </el-table>
                      </div>
                      <!-- 右侧：配置区 -->
                      <div class="ssl-right" v-if="sslSelectedProduct">
                        <div class="right-title">{{lang.ssl_config_preview}}</div>
                        <div class="right-content">
                          <!-- 多域名数量 -->
                          <div class="config-item"
                            v-if="sslSelectedProduct.support_standard === 1 && sslSelectedProduct?.support_san === 1 && sslSelectedProduct?.max_domain > 0">
                            <span class="config-label">{{lang.ssl_san_count}}</span>
                            <el-input-number v-model="sslSanCount"
                              :min="sslSelectedProduct?.support_wildcard === 1 ? 0 : (sslSelectedProduct?.min_san_count || 0)"
                              :max="sslSelectedProduct?.max_domain || 0" size="small" @change="handleSanChange">
                            </el-input-number>
                          </div>
                          <!-- 通配符数量 -->
                          <div class="config-item"
                            v-if="sslSelectedProduct?.support_wildcard === 1 && sslSelectedProduct?.max_domain > 0">
                            <span class="config-label">{{lang.ssl_wildcard_count}}</span>
                            <el-input-number v-model="sslWildcardCount"
                              :min="sslSelectedProduct?.support_standard === 1 && sslSelectedProduct?.support_san === 1 ? 0 : (sslSelectedProduct?.min_san_count || 0)"
                              :max="sslSelectedProduct?.max_domain || 0" size="small" @change="handleWildcardChange">
                            </el-input-number>
                          </div>
                          <!-- 标准|通配符域名数 -->
                          <div class="config-item" v-if="sslSelectedProduct?.domain_num > 0">
                            <span
                              class="config-label">{{sslSelectedProduct.default_type === 'wildcard' ? lang.ssl_wildcard_domain_count : lang.ssl_standard_count}}</span>
                            <el-input-number :value="sslSelectedProduct?.domain_num" size="small" :controls="false"
                              disabled>
                            </el-input-number>
                          </div>
                          <!-- 订购时长 -->
                          <div class="config-item">
                            <span class="config-label">{{lang.ssl_years}}</span>
                            <el-select v-model="sslYears" size="small" style="width: 120px;"
                              @change="handleSslYearsChange">
                              <el-option v-for="item in (sslSelectedProduct?.prices || [])" :key="item.years"
                                :label="item.years + '年'" :value="item.years"></el-option>
                            </el-select>
                          </div>
                          <!-- 订购数量 -->
                          <div class="config-item">
                            <span class="config-label">{{lang.ssl_qty}}</span>
                            <el-input-number v-model="sslQty" :min="1" :max="999" size="small"
                              @change="handleSslQtyChange">
                            </el-input-number>
                          </div>
                        </div>
                        <div class="right-footer" v-loading="sslLoadingPrice">
                          <!-- 配置信息 -->
                          <el-popover placement="top" width="400" trigger="hover"
                            popper-class="ssl-config-detail-popover" v-if="sslPreview.length > 0">
                            <div class="content">
                              <div class="tit">{{lang.ssl_config_detail}}</div>
                              <div class="con">
                                <p class="c-item" v-for="(item, index) in sslPreview" :key="index">
                                  <span class="l-txt">{{item.name}}：{{item.value}}</span>
                                  <span class="price">{{commonData.currency_prefix}}{{item.price}}{{commonData.currency_suffix}}</span>
                                </p>
                              </div>
                            </div>
                            <a class="config-info-link" slot="reference">{{lang.ssl_config_detail}}</a>
                          </el-popover>
                          <!-- 价格区域 -->
                          <div class="config-item price-area">
                            <span class="config-label" style="width: auto;min-width: auto;">{{lang.ssl_total}}</span>
                            <div class="price-display">
                              <div class="price-main" v-if="sslQuoteReady">
                                <template v-if="sslDiscount > 0 || sslLevelNum > 0 || sslEventDiscount > 0">
                                  <span class="currency">{{commonData.currency_prefix}}</span>
                                  <span class="amount">{{sslCalcTotalPrice.toFixed(2)}}{{commonData.currency_suffix}}</span>
                                  <span class="discount-info">
                                    <el-popover placement="top" width="200" trigger="hover" popper-class="level-pup">
                                      <div class="show-config-list">
                                        <p v-if="sslLevelNum > 0">
                                          {{lang.shoppingCar_tip_text2}}：{{commonData.currency_prefix}}{{(sslLevelNum *
                                          1).toFixed(2)}}{{commonData.currency_suffix}}
                                        </p>
                                        <p v-if="sslDiscount > 0">
                                          {{lang.shoppingCar_tip_text4}}：{{commonData.currency_prefix}}{{(sslDiscount *
                                          1).toFixed(2)}}{{commonData.currency_suffix}}
                                        </p>
                                        <p v-if="sslEventDiscount > 0">
                                          {{lang.goods_text4}}：{{commonData.currency_prefix}}{{(sslEventDiscount *
                                          1).toFixed(2)}}{{commonData.currency_suffix}}
                                        </p>
                                      </div>
                                      <i class="el-icon-warning-outline total-icon" slot="reference"></i>
                                    </el-popover>
                                  </span>
                                </template>
                                <template v-else>
                                  <span class="currency">{{commonData.currency_prefix}}</span>
                                  <span class="amount">{{sslCalcTotalPrice.toFixed(2)}}{{commonData.currency_suffix}}</span>
                                </template>
                              </div>
                              <p v-else role="status" class="cra1-cart-read-error-text">{{sslQuoteError || '正在计算配置费用…'}} <el-button v-if="sslQuoteError" type="text" @click="calcSslPrice">重试</el-button></p>
                              <div class="promo-actions">
                                <span v-if="sslDiscount > 0 || sslLevelNum > 0 || sslEventDiscount > 0"
                                  class="original-price">
                                  {{commonData.currency_prefix}}{{sslTotalPrice.toFixed(2)}}{{commonData.currency_suffix}}
                                </span>
                                <!-- 优惠码组件 -->
                                <discount-code v-if="hasDiscount" @get-discount="sslGetDiscount(arguments)"
                                  @remove-discount="sslRemoveDiscountCode" scene='new' :qty="sslQty"
                                  :product_id="product_id" :amount="sslTotalPrice" :billing_cycle_time="sslYears">
                                </discount-code>
                                <!-- 活动插件 -->
                                <event-code v-if="isShowFull" :product_id="product_id" :qty="sslQty"
                                  :amount="sslTotalPrice" :billing_cycle_time="sslYears" @change="sslEventChange">
                                </event-code>
                              </div>
                            </div>
                          </div>
                          <!-- 购买按钮 -->
                          <div class="config-item buy-area">
                            <el-button type="primary" class="buy-btn" data-cui-button-glow="primary" :disabled="!sslQuoteReady || sslLoadingPrice || sslLoading || sslQuoteSelection !== sslSelectionKey()"
                              @click="goBuySsl">{{lang.buy_now}}</el-button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
              </div>
        <div class="up-dialog cra1-domain-upload">
          <el-dialog width="6.8rem" custom-class="cra1-domain-upload-dialog" :title="lang.template_text131"
            :visible.sync="isShowUpload" :show-close="false" :close-on-click-modal="true"
            @close="resetUploadFile" @opened="focusDomainUpload('domainUploadChoose')"
            @closed="focusDomainUpload('domainUploadTrigger')">
            <div class="dia-title">{{lang.template_text131}}</div>
            <div class="dia-concent">
              <p class="up-tips">{{lang.template_text132}}</p>
              <div class="file-box">
                <input accept="text/plain,.txt" type="file" ref="domainUploadFile" hidden @change="readUploadFile">
                <input class="file-name" :placeholder="lang.template_text133" :aria-label="lang.template_text133"
                  tabindex="-1" readonly :value="fileName">
                <button type="button" ref="domainUploadChoose" class="file-btn" @click="$refs.domainUploadFile.click()">
                  {{lang.template_text134}}
                </button>
              </div>
              <p v-show="fileReading || fileError" class="file-status" :class="{'is-error': fileError}" role="status">
                {{fileError || lang.goods_loading || '正在读取文件…'}}
              </p>
            </div>
            <div class="dia-foter">
              <el-button class="confim-btn" :disabled="!fileDomains.length" @click="confirmUpload">{{lang.template_text135}}</el-button>
              <el-button class="cancel-btn" @click="isShowUpload = false">{{lang.template_text136}}</el-button>
            </div>
          </el-dialog>
            </div>
            </div>
          </div>
        </el-main>
      </el-container>
    </el-container>
    <el-drawer v-if="isMobileCart && !catalogSwitcherReady && first_group_list.length" id="cra1-cart-picker" :visible.sync="cartPickerOpen"
      custom-class="cl-picker-sheet cl-catalog-sheet"
      :title="cartPickerTitle" direction="btt" size="auto" destroy-on-close
      :show-close="false" :wrapper-closable="!selectionConfirmPending" :close-on-press-escape="!selectionConfirmPending"
      @opened="focusCartPicker" @keydown.native="keepCartPickerFocus">
      <template v-slot:title>
        <h2 id="cra1-cart-picker-title">{{ cartPickerTitle }}</h2>
        <button type="button" ref="cartPickerClose" class="cl-picker-close"
          aria-label="关闭分类选择"
          :disabled="selectionConfirmPending" @click="cartPickerOpen = false"><i class="el-icon-close" aria-hidden="true"></i></button>
      </template>
      <template v-if="activeCatalogFilter">
        <p v-if="cartPickerKind === 'second' && catalogFilters.first.current" class="cl-catalog-parent">
          <span>{{ catalogFilters.first.label }}</span>
          <i class="el-icon-arrow-right" aria-hidden="true"></i>
          <strong>{{ catalogFilters.first.current.name }}</strong>
        </p>
        <div ref="catalogOptions" class="cl-catalog-options" role="group" :aria-label="activeCatalogFilter.label">
          <button type="button" v-for="item in activeCatalogFilter.options" :key="item.id" class="cl-catalog-option"
            :disabled="item.disabled" :aria-disabled="selectionConfirmPending ? 'true' : null"
            :aria-pressed="String(item === activeCatalogFilter.current)" @click="chooseCatalogGroup(item)">
            <span>{{ item.name }}</span><i class="el-icon-check" aria-hidden="true"></i>
          </button>
        </div>
      </template>
    </el-drawer>
  </div>
  <script type="text/x-template" id="cra1-catalog-pager">
    <div class="cl-pager-wrap">
      <p v-if="countError" class="cl-pager-status" role="status">暂时无法读取总页数。<button type="button" @click="$emit('retry')">重试</button></p>
      <nav v-else-if="pages > 1" class="cl-catalog-pager" aria-label="商品列表分页">
        <div class="cl-pager-steps">
          <button type="button" aria-label="上一页" :disabled="busy || page === 1" @click="$emit('choose', page - 1)"><i class="el-icon-arrow-left" aria-hidden="true"></i></button>
          <button v-for="n in numbers" :key="n" type="button" :aria-label="'第 ' + n + ' 页'" :aria-current="n === page ? 'page' : null"
            :disabled="busy" @click="$emit('choose', n)">{{ n }}</button>
          <button type="button" aria-label="下一页" :disabled="busy || page >= pages" @click="$emit('choose', page + 1)"><i class="el-icon-arrow-right" aria-hidden="true"></i></button>
        </div>
        <form v-if="pages > 3" class="cl-pager-jump" @submit.prevent="submit">
          <span>共 {{ pages }} 页</span>
          <input type="number" inputmode="numeric" v-model="jump" required min="1" :max="pages" step="1" aria-label="跳转页码" :disabled="busy">
          <button type="submit" :disabled="busy">跳转</button>
        </form>
      </nav>
    </div>
  </script>
  <script type="text/x-template" id="cra1-catalog-card">
    <div class="cl-goods-card cl-list-card" :class="{'is-sold-out': !sellable, 'is-selected': selected}">
      <span v-if="Number(item.recommend) === 1 && item.recommend_text" class="cl-card-ribbon"
        :style="{'--cl-ribbon-color': item.recommend_color || 'var(--primary)'}">{{ item.recommend_text }}</span>
      <div class="cui-card__clip">
        <div class="cl-card-head">
          <span class="cl-card-head-name" :title="item.name">{{ item.name }}</span>
        </div>
        <div class="cl-card-body">
          <template v-for="section in displaySections">
            <div class="cl-card-desc" v-if="section === 'desc' && item.safeDescription">
              <div class="cl-card-desc-inner" v-html="item.safeDescription"></div>
            </div>
            <div class="cl-card-tags" v-else-if="section === 'tags' && ((item.pay_ontrial && item.pay_ontrial.status === 1) || item.aodun_firewall_product || item.client_level_name)">
              <span class="cl-tag" v-if="item.client_level_name">{{lang.shoppingCar_tip_text15}}</span>
              <span class="cl-tag" v-if="item.pay_ontrial && item.pay_ontrial.status === 1">{{lang.support_trial}}</span>
              <span class="cl-tag" v-if="item.aodun_firewall_product">{{lang.firewall_text1}}</span>
            </div>
            <div class="cl-card-active" v-else-if="section === 'promo' && (item.addon_coin === 1 || (item.activeList && item.activeList.length))">
              <span class="cl-active-name" v-if="item.addon_coin === 1">{{lang.coin_text10}}{{item.addon_coin_name}}</span>
              <el-popover v-for="(active, index) in item.activeList" :key="active.id || index" placement="top-start" trigger="hover">
                <div class="active-item">
                  <span v-if="active.type === 'percent'">{{lang.goods_text1}} {{active.value}}%</span>
                  <span v-if="active.type === 'reduce'">{{lang.goods_text2}} {{active.full}} {{lang.goods_text3}} {{active.value}}</span>
                </div>
                <span class="cl-active-name" slot="reference">{{active.name}}</span>
              </el-popover>
            </div>
            <div class="cl-card-foot" v-else-if="section === 'price' || section === 'configure'">
              <div v-if="section === 'price'" class="cl-card-price">
                <span class="cl-price" v-if="priceKnown">
                  <span class="cl-price-prefix">{{currency.currency_prefix}}</span><span
                    class="cl-price-num">{{priceAmount}}{{currency.currency_suffix}}</span><span
                    class="cl-price-cycle" v-if="item.cycle">/{{item.cycle}}</span>
                </span>
                <span class="cl-price-pending" v-else>选择配置后报价</span>
                <span class="cl-price-origin"
                  v-if="priceKnown && item.price_discounted != null && item.price_discounted !== '' && item.price != item.price_discounted">
                  <span class="cl-price-prefix">{{currency.currency_prefix}}</span>{{item.price}}{{currency.currency_suffix}}
                </span>
              </div>
              <div class="cl-card-actions">
                <span v-if="showStock" class="cl-card-qty">{{ lang.stock }} {{ sellable ? item.qty : 0 }}</span>
                <a v-if="sellable && configureHref" class="cl-configure" :href="configureHref"
                  :aria-label="'去选配，' + item.name">去选配<i class="el-icon-arrow-right" aria-hidden="true"></i></a>
                <button v-else type="button" class="cl-configure" :disabled="!sellable"
                  :aria-label="(sellable ? '去选配，' : '已售罄，') + item.name" @click="$emit('choose', item)">
                  {{ sellable ? '去选配' : '已售罄' }}<i v-if="sellable" class="el-icon-arrow-right" aria-hidden="true"></i>
                </button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </script>
  <!-- =======页面独有======= -->
  <script src="/{$template_catalog}/template/{$themes}/components/scrollText/scrollText.js"></script>
  <script src="/{$template_catalog}/template/{$themes}/components/discountCode/discountCode.js"></script>
  <script src="{:cra1_theme_asset_url('native', 'components/cra1EventCode/eventCode.js', '/clientarea/template/pc/cra1/components/cra1EventCode/eventCode.js')}"></script>
  <script src="{:cra1_theme_asset_url('cart', '20261013-security-snapshot-v1/js/cart-config.js', '/cart/template/pc/cra1/releases/20261013-security-snapshot-v1/js/cart-config.js')}"></script>
<script src="{:cra1_theme_asset_url('cart', '20261012-cart-entry-v1/js/module-policy.js', '/cart/template/pc/cra1/releases/20261012-cart-entry-v1/js/module-policy.js')}"></script>
<script src="{:cra1_theme_asset_url('cart', '20261012-icon-suite-v1/js/cart-headings.js', '/cart/template/pc/cra1/releases/20261012-icon-suite-v1/js/cart-headings.js')}"></script>
  <script src="/{$template_catalog_cart}/template/{$themes_cart}/api/product.js?v={:filemtime(IDCSMART_ROOT . 'public/cart/template/pc/cra1/api/product.js')}"></script>
