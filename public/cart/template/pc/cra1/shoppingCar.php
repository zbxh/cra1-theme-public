{php}require_once IDCSMART_ROOT.'public/cra1-shared/cart-runtime.php';cra1_cart_runtime((string)($themes??''));{/php}
<!-- 页面独有样式 -->
<link rel="stylesheet" href="{:cra1_theme_asset_url('cart', '20261011-titanium-v1/css/shoppingCar.css', '/cart/template/pc/cra1/releases/20261011-titanium-v1/css/shoppingCar.css')}">
<link rel="stylesheet" href="{:cra1_theme_asset_url('cart', '20261017-compat-v3/css/purchase-theme.css', '/cart/template/pc/cra1/releases/20261011-titanium-v1/css/cart-theme.css')}">
</head>

<body>
  <!-- mounted之前显示 -->
  <div id="mainLoading">
    <div class="ddr ddr1"></div>
    <div class="ddr ddr2"></div>
    <div class="ddr ddr3"></div>
    <div class="ddr ddr4"></div>
    <div class="ddr ddr5"></div>
  </div>
  <div class="template cart-page cra1-basket-page">
    <el-container>
      <aside-menu></aside-menu>
      <el-container>
        <top-menu ref="topMenu"></top-menu>
        <el-main>
          <!-- 自己的东西 -->
          <div class="main-card">
            <div class="cra1-basket-header">
              <div class="main-title" data-cui-reveal>{{lang.shoppingCar_title}}</div>
              <div class="search-box">
                <el-input :placeholder="lang.shoppingCar_tip_text" suffix-icon="el-icon-search" @input="searchValChange"
                  v-model="searchVal">
                </el-input>
              </div>
            </div>
            <div class="goods-box" v-loading="listLoding">
              <div v-if="listError" class="cui-alert cui-alert--error cra1-cart-read-error" role="alert">
                <p>{{listError}}</p>
                <el-button size="small" @click="getCartList()" :loading="listLoding">重新加载</el-button>
              </div>
              <template v-else-if="showList.length !== 0 || listLoding">
              <div v-if="!listLoding && nowList.length === 0" class="cl-empty-box cl-filter-empty" role="status">
                <el-empty description="没有找到匹配的商品">
                  <p class="cl-empty-desc">换个关键词试试，或清空搜索查看全部商品。</p>
                  <el-button @click="searchVal = ''; searchValChange('')">清空搜索</el-button>
                </el-empty>
              </div>
              <div class="goods-item cl-pc-cart">
                <el-checkbox-group v-model="checkedCities">
                  <div v-for="item in nowList" :key="listRequest + '-' + item.position" class="shopping-goods" v-loading="item.isLoading">
                    <div class="table-name">
                      <el-checkbox :label="item.position" v-if="item.info" :disabled="!canSelectRow(item)">
                        <span class="goods-name">{{item.name}}</span>
                      </el-checkbox>
                      <span class="goods-name mar-left-24" v-else>{{item.name}}</span>
                      <el-link type="primary" class="edit-goods" v-if="item.info"
                        @click="goGoods(item)">{{lang.shoppingCar_editGoods}}</el-link>
                    </div>
                    <div class="table-content">
                      <table class="goods-table">
                        <thead>
                          <th class="description-box">{{lang.shoppingCar_goodsInfo}}</th>
                          <th class="price-box">{{lang.shoppingCar_goodsPrice}}</th>
                          <th class="num-box">{{lang.shoppingCar_goodsNums}}</th>
                          <th class="total-box">{{lang.shoppingCar_goodsTotalPrice}}</th>
                          <th class="action-box">{{lang.shoppingCar_goodsAction}}</th>
                        </thead>
                        <tbody>
                          <tr v-if="item.info">
                            <td>
                              <div class="info-box">
                                <div class="goods-info" v-if="false">
                                  <span class="goodsInfo-type">
                                    <span class="goodsInfo-name">{{item.name}}</span>
                                    <span class="goodsInfo-val"></span>
                                  </span>
                                  <span
                                    class="goodsInfo-price">{{commonData.currency_prefix}}{{item.info.base_price}}{{commonData.currency_suffix}}</span>
                                </div>
                                <div v-for="(infoItem,value,index) in item.preview" :key="index" class="goods-info">
                                  <span class="goodsInfo-type">
                                    <span v-if="infoItem.name">{{infoItem.name}}：</span>
                                    <span class="goodsInfo-val">{{infoItem.value}}</span>
                                  </span>
                                  <span class="goodsInfo-price" v-if="(typeof infoItem.price === 'string' && infoItem.price.trim() !== '') || typeof infoItem.price === 'number'">{{commonData.currency_prefix}}{{infoItem.price}}{{commonData.currency_suffix}}</span>
                                </div>
                              </div>
                            </td>
                            <td class="item-price">
                              <template v-if="item.usageRates.length">
                                <span v-for="rate in item.usageRates" :key="rate.label" class="cra1-usage-rate">
                                  <span class="price">{{rate.display}}</span> <span class="default-color">{{rate.label}}</span>
                                </span>
                              </template>
                              <template v-else>
                                {{commonData.currency_prefix}}{{item.unitPrice | filterMoney}}{{commonData.currency_suffix}}
                                <span v-if="item.info.billing_cycle">/
                                  {{ item.info.customfield?.multi_language?.billing_cycle || item.info.billing_cycle}}</span>
                              </template>
                            </td>
                            <td>
                              <el-input-number v-model="item.qty" size="small"
                                @change="(currentValue,oldValue)=>handleChange(currentValue,oldValue,item)" :min="1"
                                :max="item.stock_control === 1 ? item.stock_qty : 99999"></el-input-number>
                              <p v-if="item.stock_control === 1" :class="item.stock_qty === 0 ? 'red-text':''"
                                class="qty-num">{{lang.shoppingCar_goods_tock_qty}}：{{ item.stock_qty }}</p>
                              <p v-if="item.isShowTips" class="qty-tips">{{lang.shoppingCar_tock_qty_tip}}</p>
                            </td>
                            <td class="item-total" v-loading="item.priceLoading">
                              <span v-if="item.priceLoading">正在核价</span><span v-else>{{commonData.currency_prefix}} {{item.calcItemPrice | filterMoney}}{{commonData.currency_suffix}}</span>
                              <el-popover placement="top-start" width="200" trigger="hover"
                                v-if="!item.priceLoading && item.calcItemPrice != item.price">
                                <div class="show-config-list">
                                  <p v-if="item.level_discount">
                                    {{lang.shoppingCar_tip_text2}}：{{commonData.currency_prefix}} {{
                                    item.level_discount  | filterMoney }}{{commonData.currency_suffix}}
                                  </p>
                                  <p v-if="item.code_discount">
                                    {{lang.shoppingCar_tip_text4}}：{{commonData.currency_prefix}} {{ item.code_discount
                                    | filterMoney }}{{commonData.currency_suffix}}
                                  </p>
                                  <p v-if="item.eventDiscount">{{lang.goods_text4}}：{{commonData.currency_prefix}} {{
                                    item.eventDiscount | filterMoney }}{{commonData.currency_suffix}}</p>
                                </div>
                                <i class="el-icon-warning-outline total-icon" slot="reference"></i>
                              </el-popover>
                              <p class="original-price" v-if="!item.priceLoading && item.calcItemPrice != item.price">
                                {{commonData.currency_prefix}} {{item.price | filterMoney}}{{commonData.currency_suffix}}
                              </p>
                              <div class="discount-box">
                                <discount-code v-if="item.customfield && isShowPromo" @cart-validation="(busy, applied) => setOfferValidation(item, 1, busy, applied)"
                                  @get-discount="(amount, code) => saveCartOffer(item, 'promo_code', code)" @remove-discount="saveCartOffer(item, 'promo_code', '')"
                                  :saved-code="item.customfield.promo_code" :saving-offer="!!item.offerPending"
                                  scene="new" :product_id="item.product_id" :qty="item.qty" :amount="item.price"
                                  :billing_cycle_time="item.info.duration" :shopping_index="item.position">
                                </discount-code>
                                <small v-if="item.offerMessage" role="status">{{item.offerMessage}}</small>
                                <event-code v-if="item.info && item.info.duration !=='' && isShowFull"
                                  :level_tip="false" :id="item.customfield.event_promotion"
                                  :product_id='item.product_id' :qty="item.qty" :amount="item.price"
                                  :billing_cycle_time="item.info.duration"
                                  @change="(price) => saveCartOffer(item, 'event_promotion', price.id)">
                                </event-code>
                              </div>

                            </td>
                            <td class="delete-btn">
                              <i class="el-icon-delete" @click="handelDeleteGoods(item)"></i>
                            </td>
                          </tr>
                          <tr v-else>
                            <td colspan="4" class="no-goods-td">
                              <span class="no-goods-tips" :class="{'cra1-cart-read-error-text': !!item.priceError}">{{item.isShowTips ? (item.stock_qty > 0 ? '购物车有 ' + item.savedQty + ' 件，当前只剩 ' + item.stock_qty + ' 件。' : '这款商品暂时售罄。') : item.priceError ? '暂时无法读取商品配置和价格，请重试。' : lang.shoppingCar_no_goods_tip}}</span>
                              <el-button v-if="item.priceError" size="small" @click="getConfigOption(item)" :loading="item.priceLoading">重试</el-button>
                              <el-button v-if="item.isShowTips && item.stock_qty > 0" size="small" :loading="item.quantityPending"
                                @click="handleChange(item.stock_qty,item.savedQty,item)">改为 {{item.stock_qty}} 件</el-button>
                              <el-button v-if="!item.priceError && !item.isShowTips" class="buy-again-btn"
                                @click="goGoods(item)">{{lang.shoppingCar_buy_again}}</el-button>
                            </td>
                            <td class="delete-btn">
                              <i class="el-icon-delete" @click="handelDeleteGoods(item)"></i>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </el-checkbox-group>
              </div>

              <!-- 移动端卡片式购物车（≤768 显示，PC 隐藏）：与 PC 表格共用同一份数据与方法 -->
              <div class="goods-item cl-mobile-cart">
                <el-checkbox-group v-model="checkedCities">
                  <div v-for="item in nowList" :key="'m' + listRequest + '-' + item.position" class="cl-m-cart-card" v-loading="item.isLoading">
                    <div class="cl-m-cart-head">
                      <el-checkbox :label="item.position" v-if="item.info" :disabled="!canSelectRow(item)">
                        <span class="cl-m-cart-name">{{item.name}}</span>
                      </el-checkbox>
                      <span class="cl-m-cart-name cl-m-cart-name-plain" v-else>{{item.name}}</span>
                      <el-link type="primary" class="cl-m-cart-edit" v-if="item.info"
                        @click="goGoods(item)">{{lang.shoppingCar_editGoods}}</el-link>
                    </div>

                    <template v-if="item.info">
                      <div class="cl-m-cart-body">
                        <div class="cl-m-cart-info">
                          <div v-for="(infoItem,value,index) in item.preview" :key="index" class="cl-m-cart-line">
                            <span class="cl-m-cart-line-name">
                              <span v-if="infoItem.name">{{infoItem.name}}：</span>
                              <span>{{infoItem.value}}</span>
                            </span>
                            <span class="cl-m-cart-line-price" v-if="(typeof infoItem.price === 'string' && infoItem.price.trim() !== '') || typeof infoItem.price === 'number'">{{commonData.currency_prefix}}{{infoItem.price}}{{commonData.currency_suffix}}</span>
                          </div>
                        </div>

                        <div class="cl-m-cart-row">
                          <span class="cl-m-cart-label">{{lang.shoppingCar_goodsPrice}}</span>
                          <span class="cl-m-cart-price">
                            <template v-if="item.usageRates.length">
                              <span v-for="rate in item.usageRates" :key="rate.label" class="cra1-usage-rate">
                                <span class="price">{{rate.display}}</span> <span class="default-color">{{rate.label}}</span>
                              </span>
                            </template>
                            <template v-else>
                              {{commonData.currency_prefix}}{{item.unitPrice | filterMoney}}{{commonData.currency_suffix}}
                              <span v-if="item.info.billing_cycle">/{{ item.info.customfield?.multi_language?.billing_cycle || item.info.billing_cycle}}</span>
                            </template>
                          </span>
                        </div>

                        <div class="cl-m-cart-row">
                          <span class="cl-m-cart-label">{{lang.shoppingCar_goodsNums}}</span>
                          <el-input-number v-model="item.qty" size="small"
                            @change="(currentValue,oldValue)=>handleChange(currentValue,oldValue,item)" :min="1"
                            :max="item.stock_control === 1 ? item.stock_qty : 99999"></el-input-number>
                        </div>
                        <p v-if="item.stock_control === 1" :class="item.stock_qty === 0 ? 'red-text':''"
                          class="qty-num cl-m-cart-stock">{{lang.shoppingCar_goods_tock_qty}}：{{ item.stock_qty }}</p>
                        <p v-if="item.isShowTips" class="qty-tips">{{lang.shoppingCar_tock_qty_tip}}</p>

                        <div class="cl-m-cart-row" v-if="item.customfield && (isShowPromo || isShowFull)">
                          <span class="cl-m-cart-label">{{lang.shoppingCar_tip_text4}}</span>
                          <div class="cl-m-cart-coupon">
                            <discount-code v-if="isShowPromo" @cart-validation="(busy, applied) => setOfferValidation(item, 2, busy, applied)"
                              @get-discount="(amount, code) => saveCartOffer(item, 'promo_code', code)" @remove-discount="saveCartOffer(item, 'promo_code', '')"
                              :saved-code="item.customfield.promo_code" :saving-offer="!!item.offerPending"
                              scene="new" :product_id="item.product_id" :qty="item.qty" :amount="item.price"
                              :billing_cycle_time="item.info.duration" :shopping_index="item.position">
                            </discount-code>
                            <small v-if="item.offerMessage" role="status">{{item.offerMessage}}</small>
                            <event-code v-if="item.info && item.info.duration !=='' && isShowFull"
                              :level_tip="false" :id="item.customfield.event_promotion"
                              :product_id='item.product_id' :qty="item.qty" :amount="item.price"
                              :billing_cycle_time="item.info.duration"
                              @change="(price) => saveCartOffer(item, 'event_promotion', price.id)">
                            </event-code>
                          </div>
                        </div>
                      </div>

                      <div class="cl-m-cart-foot">
                        <span class="cl-m-cart-total" v-loading="item.priceLoading">
                          <span class="cl-m-cart-total-label">{{lang.shoppingCar_goodsTotalPrice}}</span>
                          <span v-if="item.priceLoading" class="cl-m-cart-total-num">正在核价</span><span v-else class="cl-m-cart-total-num">{{commonData.currency_prefix}} {{item.calcItemPrice | filterMoney}}{{commonData.currency_suffix}}</span>
                          <el-popover placement="top-start" width="200" trigger="hover"
                            v-if="!item.priceLoading && item.calcItemPrice != item.price">
                            <div class="show-config-list">
                              <p v-if="item.level_discount">{{lang.shoppingCar_tip_text2}}：{{commonData.currency_prefix}} {{ item.level_discount | filterMoney }}{{commonData.currency_suffix}}</p>
                              <p v-if="item.code_discount">{{lang.shoppingCar_tip_text4}}：{{commonData.currency_prefix}} {{ item.code_discount | filterMoney }}{{commonData.currency_suffix}}</p>
                              <p v-if="item.eventDiscount">{{lang.goods_text4}}：{{commonData.currency_prefix}} {{ item.eventDiscount | filterMoney }}{{commonData.currency_suffix}}</p>
                            </div>
                            <i class="el-icon-warning-outline total-icon" slot="reference"></i>
                          </el-popover>
                          <p class="original-price cl-m-cart-origin" v-if="!item.priceLoading && item.calcItemPrice != item.price">
                            {{commonData.currency_prefix}} {{item.price | filterMoney}}{{commonData.currency_suffix}}
                          </p>
                        </span>
                        <i class="el-icon-delete cl-m-cart-del" @click="handelDeleteGoods(item)"></i>
                      </div>
                    </template>

                    <template v-else>
                      <div class="cl-m-cart-invalid">
                        <span class="no-goods-tips" :class="{'cra1-cart-read-error-text': !!item.priceError}">{{item.isShowTips ? (item.stock_qty > 0 ? '购物车有 ' + item.savedQty + ' 件，当前只剩 ' + item.stock_qty + ' 件。' : '这款商品暂时售罄。') : item.priceError ? '暂时无法读取商品配置和价格，请重试。' : lang.shoppingCar_no_goods_tip}}</span>
                        <el-button v-if="item.priceError" size="small" @click="getConfigOption(item)" :loading="item.priceLoading">重试</el-button>
                        <el-button v-if="item.isShowTips && item.stock_qty > 0" size="small" :loading="item.quantityPending"
                                @click="handleChange(item.stock_qty,item.savedQty,item)">改为 {{item.stock_qty}} 件</el-button>
                              <el-button v-if="!item.priceError && !item.isShowTips" class="buy-again-btn" @click="goGoods(item)">{{lang.shoppingCar_buy_again}}</el-button>
                        <i class="el-icon-delete cl-m-cart-del" @click="handelDeleteGoods(item)"></i>
                      </div>
                    </template>
                  </div>
                </el-checkbox-group>
              </div>
              </template>

              <div v-else>
                <div class="cl-empty-box">
                  <el-empty :description="emptyTitle || lang.shoppingCar_no_goods_text">
                    <template v-if="emptyDesc">
                      <p class="cl-empty-desc">{{ emptyDesc }}</p>
                    </template>
                    <template v-if="emptyBtn">
                      <el-button type="primary" @click="go(emptyTarget || '/cart/goodsList.htm')">{{ emptyBtn }}</el-button>
                    </template>
                  </el-empty>
                </div>
                <!-- 空态推荐位（后台 rows：真实商品，不可重复；接口取不到的商品跳过，不虚构） -->
                <div class="cl-hot" v-if="hotVisible.length || recommendationsFailed">
                  <p v-if="recommendationsFailed" role="status">部分推荐商品暂时无法读取。
                    <el-button type="text" :loading="recommendationsLoading" @click="loadEmptyCartRecommendations(true)">重新读取推荐</el-button>
                  </p>
                  <div class="cl-hot-title" v-if="hotTitle">{{ hotTitle }}</div>
                  <div class="cl-hot-grid">
                    <a v-for="item in hotVisible" :key="item.pid" data-cui-edge="hover" class="cl-hot-card"
                       :href="'/cart/goods.htm?id=' + item.pid">
                      <div class="cl-hot-name">{{ item.title }}</div>
                      <div class="cl-hot-desc" v-if="item.desc">{{ item.desc }}</div>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </el-main>
        <el-footer>
          <div class="footer-box">
            <div class="footer-left">
              <el-checkbox class="all-check" :value="checkAll" :disabled="!selectableRows.length"
                @change="handleCheckAllChange">{{lang.shoppingCar_select_all}}</el-checkbox>
              <span class="delect-btn">
                <el-link type="danger" class="delect-goods"
                  @click="deleteCheckGoods">{{lang.shoppingCar_delete_select}}</el-link>
              </span>
              <span>{{lang.shoppingCar_selected}}<span
                  class="text-red">{{checkedCities.length}}</span>{{lang.shoppingCar_goods_text}}</span>
            </div>
            <div class="footer-right">
              <p>{{lang.shoppingCar_tip_text3}}：<span
                  class="total-price"><template v-if="totalPrice !== null">{{commonData.currency_prefix}}{{totalPrice | filterMoney}}{{commonData.currency_suffix}}</template><template v-else>价格待确认</template></span></p>
              <el-button type="primary" class="buy-btn" data-cui-button-glow="primary" @click="goSettle"
                :loading="settleLoading" :disabled="checkoutBlocked">{{offerWaiting ? '正在确认优惠' : lang.shoppingCar_buy_text}}</el-button>
            </div>
          </div>
        </el-footer>
      </el-container>
    </el-container>
  </div>
  <!-- =======页面独有======= -->
  <script src="/{$template_catalog_cart}/template/{$themes_cart}/api/shopping.js"></script>
  <script src="/{$template_catalog_cart}/template/{$themes_cart}/api/product.js"></script>
  <script src="/{$template_catalog}/template/{$themes}/components/discountCode/discountCode.js"></script>
  <script src="{:cra1_theme_asset_url('native', 'components/cra1EventCode/eventCode.js', '/clientarea/template/pc/cra1/components/cra1EventCode/eventCode.js')}"></script>
  <script src="{:cra1_theme_asset_url('cart', '20261013-security-snapshot-v1/js/cart-config.js', '/cart/template/pc/cra1/releases/20261013-security-snapshot-v1/js/cart-config.js')}"></script>
<script src="{:cra1_theme_asset_url('cart', '20261012-cart-entry-v1/js/shoppingCar.js', '/cart/template/pc/cra1/releases/20261012-cart-entry-v1/js/shoppingCar.js')}"></script>
