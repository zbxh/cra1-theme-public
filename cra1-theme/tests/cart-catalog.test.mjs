import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {test} from 'node:test'
const code=fs.readFileSync(new URL('../source/legacy-assets/cart/20261017-compat-v3/js/goodsList.js',import.meta.url),'utf8')
const policy=fs.readFileSync(new URL('../source/legacy-assets/cart/20261012-cart-entry-v1/js/module-policy.js',import.meta.url),'utf8')
const response=data=>({data:{status:200,data}})
const later=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
const tick=()=>new Promise(r=>setTimeout(r,0))
function fixture({preview=false,initialCatalog=false,initialQuery,firstReply}={}){
 let page,options
 const reads=[],handlers={first:()=>response({list:[]}),detail:()=>response({product:null}),second:()=>response({list:[]}),products:()=>response({list:[]}),config:()=>response({module:'vendor_custom',content:'<div>native module</div>'})}
 if(firstReply)handlers.first=()=>firstReply
 let location
 const navigate=[]
 function setLocation(address){
  location=new URL(address,location)
  location.assign=url=>navigate.push({mode:'assign',url})
  location.replace=url=>navigate.push({mode:'replace',url})
 }
 setLocation('https://fixture.invalid/cart/goodsList.htm'+(initialQuery??'?product_id=7&fpg_id=1&spg_id=2&config=kept'))
 const read=(type,...args)=>{reads.push({type,args});return Promise.resolve(handlers[type](...args))}
 const window={Axios:{},__THEME_PREVIEW__:preview,innerWidth:390,apiProductDetail:p=>read('detail',p),get location(){return location},history:{state:null,replaceState(s,t,url){this.state=s;setLocation(url)},pushState(s,t,url){this.state=s;setLocation(url)}}}
 vm.runInNewContext(policy,{window,URL})
 function Vue(o){options=o;page=this;Object.assign(this,o.data());this.$data=this;this.$refs={};this.$nextTick=fn=>fn?fn():Promise.resolve();for(const[k,f]of Object.entries(o.methods))this[k]=f.bind(this);for(const[k,f]of Object.entries(o.computed))Object.defineProperty(this,k,{get:()=>f.call(this)});this.$mount=()=>this}
 Vue.prototype={}
 vm.runInNewContext(code,{Vue,window,navigator:{userAgent:'fixture'},document:{currentScript:{hasAttribute:name=>initialCatalog && name==="data-cra1-catalog-entry"},querySelector:()=>({})},lang:{},asideMenu:{},topMenu:{},scrollText:{},discountCode:{},eventCode:{},sessionStorage:{removeItem(){}},URL,URLSearchParams,AbortController,setTimeout,clearTimeout,clearInterval,
 productGroupFirst:()=>read('first'),apiProductDetail:window.apiProductDetail,productGroupSecond:id=>read('second',id),productGoods:p=>read('products',p),getOrederConfig:p=>read('config',p)})
 page.sanitizeHtml=v=>v||'';page.needScroll=()=>{};page.cartConfigReady=false
 return {page,options,reads,handlers,window,navigate}
}
test('only consecutive valid quotes for the same billing terms produce a difference', t=>{
 const {page}=fixture({preview:true})
 t.after(()=>page.clearQuoteDifference())
 page.doSelectProduct({id:7,module:'idcsmart_common'},'auto')
 page.commonData={currency_prefix:'¥',currency_suffix:'',currency_code:'CNY'}
 const period={id:0,cycleId:'91',name:'月付'}
 function apply(amount,extra={}){
  page.applyRailData({availability:'ready',price:{calcText:amount},preview:[],durations:[period],current:period.id,
   qty:{cur:1},couponApplied:'',...extra})
 }
 apply('10.00')
 apply('',{availability:'loading'})
 apply('13.25')
 assert.equal(page.railDifference,'本次 +¥3.25 / 月付')
 period.id=1
 apply('12.50')
 assert.equal(page.railDifference,'本次 −¥0.75 / 月付')
 apply('90.00',{qty:{cur:2}})
 assert.equal(page.railDifference,'')
 apply('85.00',{qty:{cur:2},couponApplied:'SAMPLE'})
 assert.equal(page.railDifference,'')
 apply('',{availability:'error'})
 apply('0.00');assert.equal(page.railDifference,'')
 page.doSelectProduct({id:8,module:'mf_dcim'},'auto')
 apply('105.00');assert.equal(page.railDifference,'')
})

test('requotes keep confirmed fields mounted, update changed detail rows, and discard invalid or unrelated quotes', t => {
 const {page} = fixture({preview:true})
 t.after(() => page.clearQuoteDifference())
 page.doSelectProduct({id:7,module:'mf_dcim'},'auto')
 page.$data.__viewportW=1440
 const row=(name,value,price='0.00')=>({name,value,price})
 const rows=[row('型号','A'),row('硬盘','120 GB'),row('硬盘','240 GB'),row('IP','1'),row('镜像','Linux'),row('线路','BGP'),row('带宽','20 Mbps')]
 const snap=(availability,preview,extra={})=>({availability,durations:[{id:1,name:'月'}],current:1,qty:{cur:1,allow:true},
   price:{calcText:'100.00',hasDiscount:true},preview,...extra})
 page.railState="bridged"; page.applyRailData(snap('ready',rows))
 const original=page.railPreview, duration=page.railDurations, qty=page.railQty, price=page.railPrice
 assert.equal(page.railPreview.length,7)
 assert.equal(page.desktopRailPeriod,true)
 page.requestRailQuote('rail-requote')
 page.applyRailData(snap('loading',[],{current:null,durations:[],qty:{allow:false},price:{}}))
 assert.equal(page.railPreview,original);assert.equal(page.railDurations,duration);assert.equal(page.railPrice,price)
 assert.equal(page.railPrice.calcText,'');assert.equal(page.railPrice.hasDiscount,true);assert.equal(page.railQty.allow,true)
 assert.equal(page.quotePurchasable,false)
 page.applyRailData(snap('ready',rows.map(r=>({...r}))))
 assert.equal(page.railPreview,original);assert.equal(page.railDurations,duration);assert.equal(page.railQty,qty)
 page.applyRailData(snap('ready',[rows[3],rows[0],rows[1],row('硬盘','480 GB'),rows[4]]))
 assert.equal(page.railPreview[0],original[3]);assert.equal(page.railPreview[2],original[1])
 assert.equal(page.railPreview[3].key,original[2].key);assert.notEqual(page.railPreview[3],original[2])
 assert.equal(page.railPreview.length,5);assert.equal(new Set(page.railPreview.map(r=>r.key)).size,5)
 page.applyRailData(snap('error',[]));assert.equal(page.railPreview.length,0)
 page.applyRailData(snap('ready',rows));page.applyRailData(snap('ready',[]));assert.equal(page.railPreview.length,0)
 page.applyRailData(snap('ready',rows));page.doSelectProduct({id:8,module:'mf_cloud'},'auto')
 page.applyRailData(snap('loading',[]));assert.equal(page.railPreview.length,0);assert.equal(page.desktopRailPeriod,false)
})

test('deep-link reads overlap and respect validated product category ownership',async()=>{
 const f=fixture(),a=later(),b=later(),c=later();f.page.fpg_id=1;f.page.spg_id=2;f.page.urlProductId=7
 f.handlers.first=()=>a.promise;f.handlers.detail=()=>b.promise;f.handlers.second=()=>c.promise
 const p=f.page.initData();assert.deepEqual(f.reads.map(x=>x.type),['first','detail','second'])
 a.resolve(response({list:[{id:1}]}));b.resolve(response({product:{id:7,product_group_id:2,product_group_id_first:1}}));await tick()
 assert.equal(f.reads.filter(x=>x.type==='products').length,0)
 c.resolve(response({list:[{id:2,type:'normal'}]}));await p
 assert.equal(f.reads.filter(x=>x.type==='second').length,1)
 assert.equal(f.reads.find(x=>x.type==='products').args[0].id,2)
 assert.equal(f.window.location.searchParams.get('product_id'),'7')
})
test('group normalisation preserves the selected product and entry configuration',()=>{
 const f=fixture();f.page.selectedProductId=7;f.page.selectedProduct={id:7}
 f.options.watch['select_first_obj.id'].call(f.page,1);f.options.watch['select_second_obj.id'].call(f.page,2)
 assert.equal(f.page.selectedProductId,7);assert.equal(f.window.location.searchParams.get('product_id'),'7');assert.equal(f.window.location.searchParams.get('config'),'kept')
})
test('stale initial reads cannot replace a newly selected category',async()=>{
 const f=fixture(),a=later();f.handlers.first=()=>a.promise
 const p=f.page.initData();f.page.secondGroupRequestId++;f.page.select_first_obj.id=99
 a.resolve(response({list:[{id:1}]}));await p
 assert.equal(f.page.select_first_obj.id,99);assert.equal(f.page.first_group_list.length,0);assert.equal(f.reads.some(x=>x.type==='products'),false)
})
test('a stale category hint is checked instead of trusted over product ownership',async()=>{
 const f=fixture();f.page.fpg_id=1;f.page.spg_id=2;f.page.urlProductId=7
 f.handlers.first=()=>response({list:[{id:1},{id:3}]});f.handlers.detail=()=>response({product:{id:7,product_group_id:4,product_group_id_first:3}})
 f.handlers.second=id=>response({list:[{id:id===1?2:4,type:'normal'}]})
 await f.page.initData();assert.equal(f.page.select_first_obj.id,3);assert.equal(f.page.select_second_obj.id,4);assert.equal(f.reads.find(x=>x.type==='products').args[0].id,4)
})
test('failed deep-link details remain retryable rather than choosing another product',async()=>{
 const f=fixture();f.page.urlProductId=7;f.handlers.detail=()=>Promise.reject(new Error('private backend'))
 f.handlers.first=()=>response({list:[{id:1}]});f.handlers.second=()=>response({list:[{id:2,type:'normal'}]})
 f.handlers.products=()=>response({list:[{id:8,module:'mf_cloud'}]});f.page.cartConfigReady=true
 await f.page.initData();assert.match(f.page.productLinkNotice,/重试/);assert.equal(f.page.catalogError,'')
 assert.equal(f.page.urlProductId,7);assert.equal(f.page.selectedProductId,0);assert.equal(f.page.goodsList[0].id,8)
})
test('an unavailable deep link never selects a different sellable product',async()=>{
 for(const explicit of [null,{id:7,module:'mf_cloud',stock_control:'1',qty:0}]){
  const f=fixture();f.page.urlProductId=7;f.page.cartConfigReady=true
  f.page.select_second_obj={id:2,type:'normal'}
  const products=[{id:8,module:'mf_cloud'},...(explicit?[explicit]:[])]
  await f.page.applyDefaultSelection(products)
  assert.equal(f.page.selectedProductId,0)
  assert.equal(f.window.location.searchParams.get('product_id'),'7')
  assert.match(f.page.productLinkNotice,explicit?/售罄/:/不可选购/)
  await f.page.selectProduct(products[0])
  assert.equal(f.page.selectedProductId,0);assert.equal(new URL(f.navigate[0].url,f.window.location).searchParams.get('id'),'8')
 }
})
test('clearing catalogue search restores the active category without changing selection',async()=>{
 const f=fixture();f.page.select_second_obj={id:2,type:'normal'};f.page.selectedProductId=7
 f.page.catalogKeyword='other'
 await f.page.searchGoods()
 f.page.catalogKeyword=''
 await f.page.searchGoods()
 assert.deepEqual(f.reads.map(read=>[read.args[0].id,read.args[0].keywords]),[['','other'],[2,'']])
 assert.equal(f.page.selectedProductId,7)
})
test('desktop parent browsing shares pending reads and never changes the applied product list', async () => {
  const {page, window, handlers, reads} = fixture()
  page.$data.__viewportW = 1440
  page.select_first_obj.id = 1
  page.select_second_obj.id = 2
  page.goodsParmas.keywords = page.catalogKeyword = '云'
  const list = page.goodsList = [{id: 7, name: '云'}]
  const address = window.location.href
  const older = later(), newer = later()
  handlers.second = id => id === 8 ? older.promise : newer.promise
  const first = page.browseFirstGroup(8)
  const second = page.browseFirstGroup(9)
  const again = page.browseFirstGroup(8)
  newer.resolve(response({list: [{id: 91}]}))
  await second
  assert.equal(page.browsePending, true)
  older.resolve(response({list: [{id: 81}]}))
  await Promise.all([first, again])
  assert.deepEqual(reads.map(row => row.type), ['second', 'second'])
  assert.equal(page.displayedChildren[0].id, 81)
  assert.equal(page.select_second_obj.id, 2)
  assert.equal(page.goodsList, list)
  assert.equal(page.catalogKeyword, '云')
  assert.equal(window.location.href, address)
})
test('folding a desktop category keeps its products, address and cached children', async () => {
  const {page, window, handlers, reads} = fixture()
  page.$data.__viewportW = 1440
  page.select_first_obj.id = 1
  page.select_second_obj.id = 2
  const list = page.goodsList = [{id: 7}]
  const address = window.location.href
  handlers.second = () => response({list: [{id: 81}]})
  assert.equal(page.expandedCategoryId, 1)
  await page.toggleCatalogGroup(8)
  assert.equal(page.expandedCategoryId, 8)
  await page.toggleCatalogGroup(8)
  assert.equal(page.expandedCategoryId, 0)
  await page.toggleCatalogGroup(8)
  assert.equal(page.displayedChildren[0].id, 81)
  assert.equal(page.expandedCategoryId, 8)
  assert.deepEqual(reads.map(row => row.type), ['second'])
  assert.equal(page.select_second_obj.id, 2)
  assert.equal(page.goodsList, list)
  assert.equal(window.location.href, address)
})
test('desktop category failure is retryable and an empty parent retains the visible listing', async () => {
  const {page, handlers} = fixture()
  page.$data.__viewportW = 1440
  page.select_first_obj.id = 1
  const list = page.goodsList = [{id: 7}]
  handlers.second = () => Promise.reject(new Error('offline'))
  await page.browseFirstGroup(8)
  assert.equal(page.browseFailed, true)
  assert.equal(page.catalogError, '')
  handlers.second = () => response({list: []})
  await page.browseFirstGroup(8)
  assert.equal(page.browseFailed, false)
  assert.equal(page.displayedChildren.length, 0)
  assert.equal(page.goodsList, list)
})
test('desktop commits both groups together, scopes searches, and delays every module read until configuration', async () => {
  const {page, handlers, window, reads, navigate} = fixture()
  page.$data.__viewportW = 1440
  page.cartConfigReady = true
  page.defaultProductId = 999
  page.select_first_obj.id = 1
  page.select_second_obj.id = 2
  handlers.second = () => response({list: [{id: 31, type: 'normal'}]})
  handlers.products = () => response({list: [{id: 88, module: 'mf_cloud'}], count: 1})
  await page.browseFirstGroup(3)
  await page.selectSecondType(31)
  await page.selectSecondType(31)
  assert.equal(page.selectedProductId, 0)
  assert.equal(page.embedSrc, '')
  assert.deepEqual(reads.map(r => r.type), ['second', 'products'])
  assert.equal(window.history.state.cra1CartPosition, 1)
  assert.equal(window.location.searchParams.get('fpg_id'), '3')
  assert.equal(window.location.searchParams.get('spg_id'), '31')
  page.catalogKeyword = '  亚洲  '
  await page.searchGoods()
  assert.equal(reads.at(-1).args[0].id, 31)
  assert.equal(reads.at(-1).args[0].keywords, '亚洲')
  assert.equal(window.history.state.cra1CartFilter.keyword, '亚洲')
  const before = reads.length
  await page.selectProduct({id: 88}) // A plugin's list hook need not provide a module name.
  assert.equal(reads.length, before)
  assert.equal(navigate[0].url, '/cart/goods.htm?id=88')
})
test('desktop edit links retain the chosen product’s parameters on the native configuration page', async () => {
  const {page, window, reads, navigate} = fixture()
  page.$data.__viewportW = 1440
  page.entryProductId = 7
  window.history.replaceState({}, '', '/cart/goodsList.htm?product_id=7&fpg_id=1&change=true&name=A%20B&config=%7B%7D&from=shop#options')
  await page.doSelectProduct({id: 7}, 'replace')
  assert.deepEqual(reads, [])
  assert.equal(navigate[0].mode, 'replace')
  const url = new URL(navigate[0].url, window.location)
  assert.deepEqual(Object.fromEntries(url.searchParams), {change: 'true', name: 'A B', config: '{}', from: 'shop', id: '7'})
  assert.equal(url.hash, '#options')
  assert.deepEqual(Object.fromEntries(new URL(page.catalogProductHref(8), window.location).searchParams), {from: 'shop', id: '8'})
})
test('a fresh catalogue document restores searches after returning from configuration and visiting another group', async () => {
  const {page, window, handlers} = fixture()
  window.history.replaceState({cra1CartFilter: {id: 2, keyword: '云'}, cra1CartFilters: {2: '云', 4: '证书'}}, '', '?fpg_id=1&spg_id=2')
  page.$data.__viewportW = 1440
  page.select_first_obj.id = 1
  page.select_second_obj.id = 2
  page.second_group_list = [{id: 2}, {id: 3}, {id: 4}]
  handlers.products = () => response({list: []})
  page.restoreDesktopFilter(2)
  await page.selectSecondType(3)
  assert.equal(page.catalogKeyword, '')
  await page.selectSecondType(4)
  assert.equal(page.catalogKeyword, '证书')
  await page.selectSecondType(2)
  assert.equal(page.catalogKeyword, '云')
  assert.equal(window.history.state.cra1CartFilters[4], '证书')
})
test('a mobile default outside the page has a shortcut and never changes the result count', async () => {
 const {page, handlers} = fixture()
 const linked = {id: 7, module: 'mf_cloud'}
 page.select_second_obj = {id: 2, type: 'normal'}
 page.defaultProductId = linked.id
 page.cartConfigReady = true
 page.goodsList = [{id: 8, module: 'mf_cloud'}]
 handlers.products = params => response({list: params['product_ids[0]'] === linked.id ? [linked] : []})

 await page.applyDefaultSelection(page.goodsList)
 assert.equal(page.selectedProductId, 0)
 assert.equal(page.featuredProduct.id, linked.id)
 assert.equal(page.embedSrc, '')
 assert.deepEqual(Array.from(page.catalogCards, card => card.id), [8])

 page.goodsParmas.keywords = 'different model'
 assert.deepEqual(Array.from(page.catalogCards, card => card.id), [8])

 page.goodsParmas.keywords = ''
 page.goodsList.push({...linked, id: '7'})
 assert.deepEqual(Array.from(page.catalogCards, card => Number(card.id)), [8, 7])
})
test('domain and SSL product IDs stay independent of list descriptions through category changes and retries', async () => {
 for (const type of ['domain', 'ssl']) {
  const { page, handlers } = fixture()
  page.getSuffix = () => {}
  page.getSslBrands = () => {}
  page.select_first_obj.id = 1
  page.select_second_obj = { id: 2, type }
  page.second_group_list = [{ id: 2, type }, { id: 3, type }]
  page.goodsParmas.id = 2
  handlers.products = () => response({ list: [{ id: 7 }] })
  await page.getProductGoodList()
  assert.equal(page.select_second_obj.id, 2)
  assert.equal(page.product_id, 7)

  const oldRequest = later()
  const newRequest = later()
  handlers.products = params => params.id === 2 ? oldRequest.promise : newRequest.promise
  const beforeSwitch = page.getProductGoodList()
  const afterSwitch = page.selectSecondType(3)
  assert.equal(page.select_second_obj.id, 3)
  assert.equal(page.product_id, 7, 'description does not reset the native business field')
  oldRequest.resolve(response({ list: [{ id: 11 }] }))
  await beforeSwitch
  assert.equal(page.select_second_obj.id, 3)
  newRequest.resolve(response({ list: [] }))
  await afterSwitch
  assert.equal(page.select_second_obj.id, 3)

  handlers.products = () => Promise.reject(new Error('Catalogue unavailable'))
  await page.getProductGoodList()
  assert.equal(page.catalogRetry, 'products')
  assert.equal(page.select_second_obj.id, 3)
  handlers.products = () => response({ list: [{ id: 15 }] })
  await page.retryCatalog()
  assert.equal(page.select_second_obj.id, 3)
  assert.equal(page.product_id, 15)
 }
})
test('description directives select only their position and cancel work when removed', () => {
 const {window, options, page} = fixture()
 const calls = []
 window.CRA1Shared = {CartDescription:{mount(el, position, onMode) {
  return {select(id) {calls.push([position, id]); onMode(id ? 'custom' : 'none')}, stop() {calls.push([position, 'stop'])}}
 }}}
 const directive = options.directives.cartDescription
 const top = {}, group = {}, product = {}
 directive.inserted(top, {arg:'catalog', value:1}, {context:page})
 directive.inserted(group, {arg:'group', value:2}, {context:page})
 directive.inserted(product, {arg:'product', value:7}, {context:page})
 directive.update(top, {value:1, oldValue:1})
 directive.update(group, {value:0, oldValue:2})
 directive.unbind(group)
 assert.deepEqual(calls, [['catalog', 1], ['group', 2], ['product', 7], ['group', 0], ['group', 'stop']])
 assert.equal(page.topDescriptionMode, 'custom')
 assert.equal(page.groupDescriptionMode, 'none')
})
test('catalog zero placeholders differ from explicit free products and zero discounts',()=>{
 const {priceKnown,priceAmount}=fixture().options.components['cra1-catalog-card'].computed
 for(const module of [{module:'mf_cloud'},{module:null,res_module:'cloud_service'}]){
  assert.equal(priceKnown.call({item:{...module,price:'0.00',pay_type:'recurring_prepayment'}}),false)
 }
 assert.equal(priceKnown.call({item:{res_module:'cloud_service',pay_type:'free',price:'0.00'}}),true)
 assert.equal(priceKnown.call({item:{res_module:'cloud_service',price:'41.00'}}),true)
 const discounted={module:'mf_cloud',price:'41.00',price_discounted:0}
 assert.equal(priceKnown.call({item:discounted}),true)
 assert.equal(priceAmount.call({item:discounted}),0)
 for(const price of ['',null,undefined,'bad',-1])assert.equal(priceKnown.call({item:{price}}),false)
})
test('a mobile default link uses the live product and disappears after it sells out or during search',()=>{
 const {page}=fixture()
 page.featuredCatalogItem={id:6,stock_control:1,qty:1}
 const live={id:'6',stock_control:1,qty:9}
 page.goodsList=[live]
 assert.equal(page.featuredProduct,live)
 live.qty=0
 assert.equal(page.featuredProduct,null)
 live.qty=9
 page.goodsParmas.keywords='other'
 assert.equal(page.featuredProduct,null)
})
test('only integrated products create a configuration frame regardless of viewport',()=>{
 const f=fixture();f.page.selectedProductId=7;f.page.selectedProduct={id:7,module:'mf_cloud'};f.page.configState='loading';f.page.embedNonce='test-frame'
 f.page.$data.__viewportW=390
 assert.equal(f.page.isMobileCart,true);assert.match(f.page.embedSrc,/goods_embed\.htm/);assert.match(f.page.embedSrc,/embed_nonce=test-frame/)
 assert.equal(f.options.methods.loadMobileConfig,undefined)
 f.page.$data.__viewportW=900;assert.equal(f.page.isMobileCart,true)
 f.page.$data.__viewportW=1440;assert.equal(f.page.isMobileCart,false)
 f.page.selectedProduct={id:7,mode:'only_api',res_module:'cloud_service'};assert.equal(f.page.embedSrc,'')
})
test('third-party selection uses the native page without creating a calculator or frame',()=>{
 const f=fixture();f.page.entryProductId=7
 f.page.doSelectProduct({id:7,module1:'direct_admin'})
 assert.equal(f.navigate.length,1);assert.equal(f.navigate[0].mode,'assign');assert.match(f.navigate[0].url,/\/cart\/goods\.htm\?/)
 assert.equal(f.page.selectedProductId,0);assert.equal(f.page.configState,'idle')
})
test('a third-party deep link replaces the intermediate list and retains edit context',()=>{
 const f=fixture();f.page.entryProductId=7
 f.page.doSelectProduct({id:7,mode:'only_api',res_module:'cloud_service'},'replace')
 assert.equal(f.navigate[0].mode,'replace');const target=new URL(f.navigate[0].url,f.window.location)
 assert.equal(target.searchParams.get('id'),'7');assert.equal(target.searchParams.get('config'),'kept')
})
test('the mobile list follows V10 sale order across modules without reading a configuration', async () => {
 const thirdParty = {id: 7, module: 'direct_admin'}
 const soldOut = {id: 9, module: 'mf_cloud', stock_control: '1', qty: 0}
 const cloud = {id: 8, module: 'mf_cloud'}
 const dcim = {id: 6, module: 'mf_dcim'}
 for (const list of [
  [thirdParty, soldOut, cloud, dcim],
  [soldOut, dcim, thirdParty, cloud],
 ]) {
  const {page, window, navigate} = fixture()
  window.history.replaceState({}, '', '/cart/goodsList.htm?fpg_id=1&spg_id=2')
  page.cartConfigReady = true
  page.select_second_obj = {id: 2, type: 'normal'}
  page.goodsList = list

  await page.applyDefaultSelection(list)

  assert.equal(page.featuredProduct, null)
  assert.equal(page.selectedProduct, null)
  assert.equal(page.embedSrc, '')
  assert.equal(page.catalogCards, list)
  assert.deepEqual(navigate, [])
  assert.equal(window.location.searchParams.has('product_id'), false)
 }
})
test('a sellable default can feature any module without reading configuration', async () => {
 const first = {id: 8, module: 'mf_cloud'}
 const integrated = {id: 6, module: 'mf_dcim'}
 const soldOut = {id: 9, module: 'mf_cloud', stock_control: '1', qty: 0}
 const thirdParty = {id: 7, module: 'direct_admin'}
 for (const [preferred, expected] of [[integrated, integrated], [soldOut, null], [thirdParty, thirdParty]]) {
  const {page, handlers, reads, navigate} = fixture()
  page.cartConfigReady = true
  page.select_second_obj = {id: 2, type: 'normal'}
  page.defaultProductId = preferred.id
  // The configured default may be on another page of the selected group.
  handlers.products = () => response({list: [preferred]})

  page.goodsList = [first]
  await page.applyDefaultSelection(page.goodsList)

  assert.equal(page.featuredProduct, expected)
  assert.equal(page.selectedProductId, 0)
  assert.equal(reads[0].args[0].id, 2)
  assert.equal(reads[0].args[0]['product_ids[0]'], preferred.id)
  assert.deepEqual(navigate, [])
 }
})
test('an ordinary category listing does not auto-open its first third-party card',async()=>{
 const f=fixture();f.page.cartConfigReady=true;f.page.urlProductId=0;f.page.select_second_obj={id:2,type:'normal'}
 const item={id:7,module:'direct_admin',stock_control:0}
 f.page.defaultProductId=item.id
 await f.page.applyDefaultSelection([item])
 assert.equal(f.navigate.length,0);assert.equal(f.page.selectedProductId,0);assert.equal(f.page.configState,'idle')
 f.page.urlProductId=item.id
 await f.page.applyDefaultSelection([item])
 assert.equal(f.navigate[0].mode,'replace')
 assert.equal(new URL(f.navigate[0].url,f.window.location).searchParams.get('id'),'7')
})
test('browsing a mobile category reads no module until a visitor chooses a product', async () => {
 const {page, reads, navigate, window} = fixture()
 page.cartConfigReady = true
 page.select_second_obj = {id: 2, type: 'normal'}
 page.goodsList = [{id: 8, module: 'mf_cloud'}]
 await page.applyDefaultSelection(page.goodsList)
 assert.equal(page.embedSrc, '')
 assert.deepEqual(navigate, [])
 assert.deepEqual(reads, [])
 await page.selectProduct(page.goodsList[0])
 assert.equal(new URL(navigate[0].url,window.location).searchParams.get('id'), '8')
 assert.deepEqual(reads, [])
})
test('a native response to the automatic preview advances to the next eligible model', async () => {
 const {page, window, handlers, reads, navigate} = fixture({preview:true})
 const hinted = {id: 8, module: 'mf_cloud'}
 const next = {id: 6, module: 'mf_dcim'}
 window.history.replaceState({}, '', '/cart/goodsList.htm?fpg_id=1&spg_id=2')
 page.cartConfigReady = true
 page.goodSLoading = false
 page.select_second_obj = {id: 2, type: 'normal'}
 page.defaultProductId = hinted.id
 page.goodsList = [{id: 7, module: 'direct_admin'}, next]
 handlers.products = () => response({list: [hinted]})
 await page.applyDefaultSelection(page.goodsList)
 assert.equal(page.selectedProductId, hinted.id)
 const source = {}
 page.$refs.configPanel = {querySelector: () => ({contentWindow: source})}
 const message = {origin: window.location.origin, source, data: {
  v: 1, type: 'config-native', productId: hinted.id, nonce: page.embedNonce,
 }}

 page.handleEmbedMessage(message)
 page.handleEmbedMessage(message)

 assert.equal(page.selectedProductId, next.id)
 assert.notEqual(page.embedNonce, message.data.nonce)
 assert.deepEqual(reads.map(read => read.type), ['products'])
 assert.deepEqual(navigate, [])
 assert.equal(window.location.searchParams.has('product_id'), false)
})
test('an explicit selection confirmed as third-party routes with the original edit context',async()=>{
 const f=fixture(),item={id:7,module:'mf_cloud'},source={}
 f.page.entryProductId=7
 f.window.history.replaceState({},'', '/cart/goodsList.htm?product_id=7&change=true&config=kept#network')
 f.page.doSelectProduct(item,'replace')
 f.page.$refs.configPanel={querySelector:()=>({contentWindow:source})}
 f.page.handleEmbedMessage({origin:f.window.location.origin,source,data:{v:1,type:'config-native',productId:7,nonce:f.page.embedNonce}})
 const target=new URL(f.navigate[0].url,f.window.location)
 assert.equal(f.navigate[0].mode,'replace');assert.equal(target.pathname,'/cart/goods.htm')
 assert.equal(target.searchParams.get('id'),'7');assert.equal(target.searchParams.get('change'),'true')
 assert.equal(target.searchParams.get('config'),'kept');assert.equal(target.hash,'#network')
})
test('clicking the current editor sample keeps its frame and the preview address',async()=>{
 const f=fixture({preview:true}),item={id:8,module:'mf_cloud'},source={}
 f.window.history.replaceState({},'', '/cart/goodsList.htm?fpg_id=1&spg_id=2')
 f.page.cartConfigReady=true;f.page.select_second_obj={id:2,type:'normal'}
 await f.page.applyDefaultSelection([item])
 const nonce=f.page.embedNonce
 await f.page.selectProduct(item)
 assert.equal(f.page.embedNonce,nonce);assert.equal(f.window.location.searchParams.has('product_id'),false)
 f.page.$refs.configPanel={querySelector:()=>({contentWindow:source})}
 f.page.handleEmbedMessage({origin:f.window.location.origin,source,data:{v:1,type:'config-native',productId:8,nonce}})
 assert.deepEqual(f.navigate,[]);assert.equal(f.page.selectedProductId,0)
})
test('standalone configuration receives products of every module and has sole responsibility for reading their options', async () => {
 for (const width of [390, 1025]) {
  for (const item of [{id:7},{id:7,module:'vendor_custom'},{id:7,module:'mf_cloud'},{id:7,mode:'only_api',res_module:'mf_dcim'}]) {
   const {page,window,navigate,reads} = fixture()
   page.$data.__viewportW = width
   page.entryProductId = 7
   await page.doSelectProduct(item, 'replace')
   const target = new URL(navigate[0].url,window.location)
   assert.deepEqual([navigate[0].mode, target.pathname, target.searchParams.get('id'), target.searchParams.get('config')], ['replace','/cart/goods.htm','7','kept'])
   assert.deepEqual(reads, [])
   assert.equal(page.embedSrc, '')
  }
 }
})
test('returning to a legacy history entry preserves a cancelled draft and opens the accepted product',async()=>{
 const {page,window,navigate}=fixture()
 const first={id:7,module:'mf_cloud'},second={id:8,module:'mf_dcim'}
 page.goodsList=[first,second]
 page.select_first_obj.id=1
 page.select_second_obj.id=2
 page.__cartPopSequence=0
 page.recordCartEntry('replace','/cart/goodsList.htm?fpg_id=1&spg_id=2&product_id=7')
 const previous={...page.__cartEntry}
 page.recordCartEntry('push','/cart/goodsList.htm?fpg_id=1&spg_id=2&product_id=8')
 page.selectedProduct=second
 page.selectedProductId=second.id
 const current={...page.__cartEntry},nonce=page.embedNonce
 page.embedDirty=true
 page.railPrice.calcText='28.00'
 let prompts=0,offset
 page.$confirm=()=>{prompts++;return Promise.reject(new Error('取消'))}
 window.history.go=delta=>{offset=delta;window.history.replaceState({cra1CartPosition:current.position},'',current.url)}
 const back=()=>{window.history.replaceState({cra1CartPosition:previous.position},'',previous.url);return page.handlePopState()}
 await back()
 assert.equal(offset,1)
 assert.equal(window.location.href,current.url)
 assert.equal(page.selectedProductId,8)
 assert.equal(page.embedNonce,nonce)
 assert.equal(page.railPrice.calcText,'28.00')
 await page.handlePopState()
 assert.equal(prompts,1)
 page.$confirm=()=>{prompts++;return Promise.resolve()}
 await back()
 assert.equal(prompts,2)
 assert.equal(navigate.at(-1).mode,'replace')
 const destination=new URL(navigate.at(-1).url,window.location)
 assert.equal(destination.pathname,'/cart/goods.htm')
 assert.equal(destination.searchParams.get('id'),'7')
 assert.equal(window.location.href,previous.url)
 assert.equal(window.history.state.cra1CartPosition,previous.position)
})

test('catalogue consumes full pages regardless of a declining count and merges overlapping IDs in display order', async () => {
  const {page, handlers, reads} = fixture()
  page.gridConf = {mobile_columns: 1, rows_per_load: 3}
  page.select_second_obj = {id: 2, type: 'normal'}
  page.goodsParmas.id = 2
  const pages = [[1, 2, 3], ['3', 4, 5], [3, 4, 5], [6]]
  handlers.products = ({page: n}) => response({list: pages[n - 1].map(id => ({id})), count: n === 1 ? 6 : 0})
  await page.getProductGoodList()
  await page.loadMoreProducts()
  assert.equal(page.scrollDisabled, false)
  await page.loadMoreProducts()
  assert.equal(page.manualCatalogPage, true)
  assert.equal(page.scrollDisabled, false)
  await page.loadMoreProducts()
  assert.equal(page.scrollDisabled, true)
  await page.loadMoreProducts()
  assert.equal(reads.filter(r => r.type === 'products').length, 4)
  assert.deepEqual(Array.from(page.goodsList, x => x.id), [1, 2, 3, 4, 5, 6])
})

test('a slow snapshot cannot block products, overwrite a newer category or change the size of page two', async () => {
  const {page, handlers, reads} = fixture()
  const stale = later()
  page.gridConf = {desktop_columns: 4, rows_per_load: 6}
  page.$data.__viewportW = 1440
  handlers.products = ({id, limit, page}) => id === 2 ? stale.promise
    : response({list: Array.from({length: page === 1 ? limit : 0}, (_, i) => ({id: i + 1})), count: 28})
  page.goodsParmas.id = 2
  const first = page.getProductGoodList()
  page.resetGoodsListState()
  page.goodsParmas.id = 3
  await page.getProductGoodList()
  assert.equal(page.goodsList.length, 24)
  page.gridConf = {mobile_columns: 2, rows_per_load: 3}
  page.$data.__viewportW = 390
  await page.loadMoreProducts()
  stale.resolve(response({list:[{id:99}], count:1}))
  await first
  assert.deepEqual(reads.filter(r => r.type === 'products').map(r => [r.args[0].id,r.args[0].page,r.args[0].limit]), [[2,1,24],[3,1,24],[3,2,24]])
  assert.equal(page.scrollDisabled, true)
  assert.equal(page.goodsList.length, 24)
  assert.ok(!page.goodsList.some(item => item.id === 99))
})

test('a phone category visit records both groups and Back restores the previous list', async () => {
  const {page, window, handlers} = fixture()
  page.$data.__viewportW = 390
  page.$el = {querySelector: () => null}
  page.cartConfigReady = true
  page.first_group_list = [{id:1}, {id:5}]
  page.select_first_obj = {id:1}
  page.select_second_obj = {id:2,type:'normal'}
  page.second_group_list = [{id:2,type:'normal'}]
  handlers.second = id => response({list:[{id:id === 5 ? 6 : 2,type:'normal'}]})
  window.history.replaceState({}, '', '?fpg_id=1&spg_id=2')
  page.recordCartEntry('replace', window.location.href)
  const initial = {...window.history.state}
  await page.showCatalogGroup(5, 6)
  assert.equal(window.location.search, '?fpg_id=5&spg_id=6')
  assert.equal(window.history.state.cra1CartPosition, 1)
  window.history.replaceState(initial, '', '?fpg_id=1&spg_id=2')
  page.__cartPopSequence = 0
  await page.handlePopState()
  assert.equal(Number(page.select_first_obj.id), 1)
  assert.equal(Number(page.goodsParmas.id), 2)
  assert.equal(window.history.state.cra1CartPosition, 0)
})

test('the initial list reads its linked parent and children before mounting and consumes each response once',async()=>{
 const f=fixture({initialCatalog:true})
 assert.deepEqual(f.reads.map(r=>[r.type,...r.args]),[['first'],['second',1]])
 f.page.fpg_id=1
 await f.page.initData()
 assert.equal(f.reads.filter(r=>r.type==='first').length,1)
 assert.equal(f.reads.filter(r=>r.type==='second').length,1)
 assert.equal(fixture({initialCatalog:true,preview:true}).reads.length,0)
})

const initialReadCode=fs.readFileSync(new URL('../../public/cra1-shared/src/cart-initial-read.js',import.meta.url),'utf8')
function initialReadClient(){
 const storage=new Map(),timers=new Set(),requests=[]
 const record=(...args)=>{const task=later();requests.push({args,task});return task.promise}
 const window={localStorage:{getItem:key=>storage.get(key)},Axios:{get:record},getOrederConfig:record,getCommon:record,
  setTimeout:fn=>{timers.add(fn);return fn},clearTimeout:fn=>timers.delete(fn)}
 window.window=window
 vm.runInNewContext(initialReadCode,window)
 return {window,storage,requests,api:window.CRA1CartInitialRead,expire:()=>{for(const fn of timers)fn()}}
}
test('the early cart read shares exactly one normal request with the native loader',async()=>{
 const {window,api,requests}=initialReadClient()
 api.warmConfiguration('22')
 assert.equal(requests.length,1)
 assert.equal(requests[0].args[0].id,'22')
 assert.equal(requests[0].args[0].flag,false)
 assert.equal(window.getOrederConfig({id:22,flag:false}),requests[0].task.promise)
 requests[0].task.resolve(response({module:'vendor'}))
 window.getOrederConfig({id:'22',flag:false})
 assert.equal(requests.length,2)
})
test('the original cart loader handles preview, invalid IDs, changed session or locale, and different or expired reads',()=>{
 for(const reason of ['invalid','preview','account','locale','product','flags','extra','expired']){
  const {window,storage,api,requests,expire}=initialReadClient()
  window.__THEME_PREVIEW__=reason==='preview'
  api.warmConfiguration(reason==='invalid'?'0':'501')
  if(reason==='invalid'||reason==='preview'){assert.equal(requests.length,0);continue}
  if(reason==='account')storage.set('jwt','another-fixture-user')
  if(reason==='locale')storage.set('lang','en')
  if(reason==='expired')expire()
  const args={id:reason==='product'?'502':'501',flag:reason==='flags',...(reason==='extra'?{variant:'other'}:{})}
  assert.notEqual(window.getOrederConfig(args),requests[0].task.promise)
  assert.equal(requests.length,2,reason)
 }
})
test('failed cart configuration and detail reads can be retried; detail consumers receive independent data',async()=>{
 const {window,api,requests}=initialReadClient()
 api.warmConfiguration('4')
 requests[0].task.reject(Error('temporary'))
 await assert.rejects(window.getOrederConfig({id:'4',flag:false}))
 window.getOrederConfig({id:'4',flag:false})
 assert.equal(requests.length,2)
 const stop=api.shareProductDetail(window.Axios,'4')
 const one=window.Axios.get('/product/4')
 const two=window.Axios.get('/product/4',{params:{id:4}})
 assert.equal(requests.length,3)
 requests[2].task.resolve(response({product:{name:'original'}}))
 const [first,second]=await Promise.all([one,two])
 first.data.data.product.name='changed'
 assert.equal(second.data.data.product.name,'original')
 window.Axios.get('/product/4',{params:{id:4,scene:'different'}})
 assert.equal(requests.length,4)
 stop()
 const next=window.Axios.get('/product/4')
 assert.equal(requests.length,5)
 requests[4].task.reject(Error('offline'))
 await assert.rejects(next)
})

test('pagination finds the visible total even when V10 counts only a batch', async () => {
  for (const [total, reported] of [[0,20], [1,20], [9,0], [27,800], [28,9], [100,20]]) {
    const {page,handlers,reads} = fixture()
    page.$data.__viewportW = 1440
    page.select_second_obj = {id:14,type:'normal'}
    page.goodsParmas.id = 14
    page.gridConf = {loading_mode:'pagination',rows_per_load:3,desktop_columns:3}
    const data = Array.from({length:total}, (_, i) => ({id:i+1,name:'商品' + (i+1)}))
    handlers.products = p => response({list:data.slice((p.page-1)*p.limit, p.page*p.limit),count:reported})
    await page.getProductGoodList()
    assert.equal(page.catalogTotal,total)
    assert.equal(page.catalogPages,Math.ceil(total/9))
    const page1Reads = reads.length
    assert.ok(page1Reads <= 12)
    await page.loadMoreProducts()
    assert.equal(reads.length,page1Reads)
    if (page.catalogPages > 1) {
      await page.goCatalogPage(page.catalogPages)
      assert.deepEqual(Array.from(page.catalogCards,x=>x.id),data.slice((page.catalogPages-1)*9).map(x=>x.id))
      assert.equal(page.catalogCountText,total+' 款商品')
      await page.goCatalogPage(1)
      assert.equal(page.catalogCards[0].id,1)
      assert.equal(reads.length,page1Reads+2)
    }
  }
})

test('late and failed count probes preserve the current filtered list and can be retried', async () => {
  const {page,handlers} = fixture()
  page.gridConf = {loading_mode:'pagination',rows_per_load:1,mobile_columns:1}
  const pending = later()
  handlers.products = p => p.page===1 ? response({list:[{id:1}],count:2}) : pending.promise
  const old = page.getProductGoodList()
  await tick()
  page.resetGoodsListState()
  page.goodsParmas.keywords='新商品'
  let fails=true
  handlers.products = p => {
    assert.equal(p.keywords,'新商品')
    if (p.page===1) return response({list:[{id:2}],count:0})
    if (fails) return Promise.reject(Error('offline'))
    return response({list:[],count:0})
  }
  await page.getProductGoodList()
  assert.equal(page.catalogCountError,true)
  assert.equal(page.goodsList[0].id,2)
  pending.resolve(response({list:[],count:0}))
  await old
  assert.equal(page.catalogTotal,null)
  fails=false
  await page.getProductGoodList()
  assert.equal(page.catalogCountError,false)
  assert.equal(page.catalogTotal,1)
})

test('page size is independent of column count and breakpoint changes cancel earlier pages in both modes', async () => {
  for (const mode of ['ajax','pagination']) {
    const {page, options, handlers} = fixture()
    const pending = later()
    page.gridConf = {loading_mode:mode, desktop_columns:3, tablet_columns:2, mobile_columns:2, desktop_page_size:12, mobile_page_size:7}
    page.goodsParmas.id = 2
    page.select_second_obj = {id:2,type:'normal'}
    page.secondLoading = false
    page.$data.__viewportW = 1440
    const desktop = page.catalogLayout
    assert.equal(desktop.size,12)
    page.gridConf.desktop_columns = 4
    assert.equal(page.limitFromGrid,12)
    handlers.products = ({limit}) => limit === 12 ? pending.promise : response({list:[{id:8}], count:1})
    const old = page.getProductGoodList()
    page.$data.__viewportW = 390
    options.watch.catalogLayout.call(page,page.catalogLayout,desktop)
    await tick()
    pending.resolve(response({list:[{id:99}],count:1}))
    await old
    assert.deepEqual(Array.from(page.goodsList, p => p.id), [8])
    assert.equal(page.goodsParmas.limit,7)
    page.$data.__viewportW = 320
    assert.equal(page.currentColumns,1)
    assert.equal(page.limitFromGrid,7)
  }
})

function productShell(module, preview = false) {
  const reads = [], storage = new Map(), events = new Map(), frame = {}
  const window = {
    __THEME_PREVIEW__: preview,
    CRA1Shared: {Request: {}},
    Axios: {get(url, options) {
      const task = later()
      reads.push({url, options, task})
      return task.promise
    }},
    addEventListener(name, fn) { events.set(name, fn) },
    removeEventListener(name) { events.delete(name) },
    setTimeout(fn) { events.set('timeout', fn); return 1 },
    clearTimeout() { events.delete('timeout') },
  }
  const document = {
    readyState:'loading', addEventListener() {},
    currentScript:{hasAttribute: name => name === 'data-cra1-product-entry'},
    querySelector(selector) {
      if (selector === '[data-cra1-config-product]') return {dataset:{cra1ConfigProduct:'7', module}}
      if (selector === '.cq-page iframe[data-cra1-cart-catalog]') return {contentWindow:frame}
    },
  }
  vm.runInNewContext(code, {window, document, localStorage:{getItem: key => storage.get(key)}})
  return {window, frame, storage, reads, events}
}

test('only the selected product frame can take its initial native reads once', async () => {
  const shell = productShell('mf_cloud')
  assert.deepEqual(shell.reads.map(r => r.url), ['/product/7/config_option','/product/7'])
  assert.equal(shell.reads[0].options.params.flag, false)
  assert.equal(shell.window.CRA1TakeProductRead({}, '7'), undefined)
  assert.equal(shell.window.CRA1TakeProductRead(shell.frame, '8'), undefined)
  const started = shell.window.CRA1TakeProductRead(shell.frame, '7')
  assert.equal(shell.window.CRA1TakeProductRead, undefined)
  const child = initialReadClient()
  child.api.warmConfiguration('7', null, started.config)
  child.api.shareProductDetail(child.window.Axios, '7', started.detail)
  const config = child.window.getOrederConfig({id:7,flag:false})
  const detail = child.window.Axios.get('/product/7', {params:{id:7}})
  assert.equal(child.requests.length, 0)
  assert.equal(config, shell.reads[0].task.promise)
  shell.reads[1].task.resolve(response({product:{id:7}}))
  assert.equal((await detail).data.data.product.id, 7)
})

test('product warm reads expire with the page, identity or locale and use each module’s native reads', () => {
  assert.deepEqual(productShell('remf_cloud').reads.map(r => r.url), ['/product/7/config_option','/product/7'])
  assert.deepEqual(productShell('mf_dcim').reads.map(r => r.url), ['/product/7/config_option'])
  assert.equal(productShell('mf_cloud', true).reads.length, 0)
  for (const key of ['jwt','lang']) {
    const first = productShell('mf_cloud')
    first.storage.set(key, 'changed')
    assert.equal(first.window.CRA1TakeProductRead(first.frame, '7'), undefined)
    const second = productShell('mf_cloud')
    const alreadyTaken = second.window.CRA1TakeProductRead(second.frame, '7')
    second.storage.set(key, 'changed')
    assert.equal(alreadyTaken.detail(), null)
  }
  for (const event of ['pagehide','timeout']) {
    const shell = productShell('mf_cloud')
    shell.events.get(event)()
    assert.equal(shell.window.CRA1TakeProductRead, undefined)
  }
})

test('the unfiltered initial catalogue starts its actual first child list once', async () => {
 const first=later()
 const f=fixture({initialCatalog:true,initialQuery:'',firstReply:first.promise})
 assert.deepEqual(f.reads.map(r=>r.type),['first'])
 first.resolve(response({list:[{id:13}]}));await tick()
 assert.deepEqual(f.reads.map(r=>[r.type,...r.args]),[['first'],['second',13]])
 await f.page.initData()
 assert.equal(f.reads.filter(r=>r.type==='second').length,1)
 const linked=fixture({initialCatalog:true,initialQuery:'?product_id=7',firstReply:response({list:[{id:13}]})})
 const failed=fixture({initialCatalog:true,initialQuery:'',firstReply:{data:{status:503}}})
 await tick()
 assert.deepEqual(linked.reads.map(r=>r.type),['first'])
 assert.deepEqual(failed.reads.map(r=>r.type),['first'])
})

test('native modules share only simultaneous plain detail reads', async () => {
 const {window,api,requests}=initialReadClient(),get=()=>window.Axios.get('/product/4')
 const original=window.Axios.get
 api.shareProductDetail(window.Axios,'4',null,true)
 const a=get(),b=get()
 const separate=window.Axios.get('/product/4',{params:{id:4}})
 assert.equal(requests.length,2)
 requests[0].task.resolve(response({product:{name:'original'}}))
 requests[1].task.resolve(response({product:{name:'distinct'}}))
 const [left,right,other]=await Promise.all([a,b,separate]);left.data.data.product.name='edited'
 assert.equal(right.data.data.product.name,'original');assert.equal(other.data.data.product.name,'distinct')
 assert.equal(window.Axios.get,original)
 api.shareProductDetail(window.Axios,'4',null,true)
 const bad=get(),again=get()
 requests[2].task.reject(Error('unavailable'))
 await Promise.all([assert.rejects(bad),assert.rejects(again)])
 assert.equal(window.Axios.get,original)
 const retry=get();requests[3].task.resolve(response({product:{name:'updated'}}))
 assert.equal((await retry).data.data.product.name,'updated')
})

const cloudBootCode = fs.readFileSync(new URL('../source/legacy-assets/cart/20261017-compat-v3/js/cloud-start.js',import.meta.url),'utf8')
function firstCloud({query='?id=81',saved=false,module='mf_cloud',script='mf_cloud',preview=false,empty=false}={}) {
 const reads=[],identity={token:'',lang:'zh-cn'},timers=[]
 const scriptTag={localName:'script',getAttribute:()=>'/plugins/server/'+script+'/template/clientarea/pc/default/js/'+script+'.js'}
 const window={__THEME_PREVIEW__:preview,location:new URL('https://fixture.invalid/cart/goods.htm'+query),
   document:{currentScript:{dataset:{cloudProduct:'81'}},createElement:()=>({content:{querySelectorAll:()=>[scriptTag]}})},
   Element:class {},URL,URLSearchParams,AbortController,sessionStorage:{getItem:()=>saved?'saved':null},
   addEventListener(){},setTimeout:fn=>{timers.push(fn);return fn},clearTimeout(){},
   CRA1Shared:{Request:{getToken:()=>identity.token,headers:()=>({language:identity.lang})}},
   Axios:{get(url,options){reads.push([url,options])
     const city=name=>({name,area:[{recommend_config:[{id:63,line_id:25}]}]})
     const value=url.endsWith('config_option')?{module,content:'template'}:url==='/product/81'?{product:{pay_type:'on_demand'}}:
       url.endsWith('order_page')?{data_center:empty?[]:[{id:9,name:'地区',city:[city('甲城'),city('乙城')]}]}:
       url.endsWith('image')?{list:[{image:[{id:98}]}]}:{}
     return Promise.resolve(response(value))
   }}
 }
 window.window=window
 vm.runInNewContext(cloudBootCode,window)
 return {state:window.CRA1CloudStart,reads,identity,expire:()=>timers.forEach(fn=>fn())}
}
test('fresh cloud reads use actual package, image and billing settings once and expire with the visit',async()=>{
 const {state,reads,identity,expire}=firstCloud()
 const rows=await state.regions;await tick()
 assert.deepEqual(Array.from(rows,row=>row.label),['地区 · 甲城','地区 · 乙城'])
 const base='/product/81/mf_cloud/'
 assert.deepEqual(reads.map(([url])=>url),['/product/81/config_option','/product/81',base+'order_page',base+'line/25',base+'image',base+'app_preset'])
 assert.equal(reads[2][1].params.billing_cycle,'on_demand')
 assert.equal(reads[5][1].params.image_id,98)
 assert.equal(state.take(base+'image',{params:{id:81,is_market:0,recommend_config_id:64}}),undefined)
 assert.equal(state.take(base+'line/25',{signal:new AbortController().signal}),undefined)
 assert.equal(state.take(base+'line/25',{headers:{}}),undefined)
 assert.equal(state.take(base+'line/25',{params:{value:[1]}}),undefined)
 assert.ok(state.take(base+'line/25'));assert.equal(state.take(base+'line/25'),undefined)
 identity.lang='en-us';assert.equal(state.current(),false)
 identity.lang='zh-cn';identity.token='changed';assert.equal(state.current(),false)
 identity.token='';expire();await state.ended;assert.equal(state.current(),false)
})
test('cart edits, cached cart input, previews, other native modules and blank custom-only catalogs keep their native reads',async()=>{
 for(const opts of [{query:'?id=81&change=1'},{query:'?id=81&config=x'},{query:'?id=81&iframe_token=x'},{saved:true},{preview:true}]){
   const f=firstCloud(opts);assert.equal(f.state,undefined);assert.equal(f.reads.length,0)
 }
 for(const opts of [{module:'third_party'},{script:'other'},{empty:true}]){
   const f=firstCloud(opts);assert.equal((await f.state.regions).length,0);await tick()
   assert.equal(f.reads.length,opts.empty?3:2)
 }
})
test('a failed early GET retries through the native client without sharing later changes or writes',async()=>{
 const {window,api,requests}=initialReadClient(),path='/product/7/mf_cloud/order_page'
 const first=later(),originalPost=()=>{},cloud={take:()=>first.promise,current:()=>true}
 window.Axios.post=originalPost
 api.shareProductDetail(window.Axios,'7',null,false,cloud)
 const retry=window.Axios.get(path,{params:{id:7}});first.reject(Error('early read failed'));await tick()
 assert.equal(requests.length,1);assert.equal(requests[0].args[0],path)
 requests[0].task.resolve(response({data_center:[]}));assert.equal((await retry).data.status,200)
 window.Axios.get('/product/8/mf_cloud/order_page');assert.equal(requests.length,2)
 assert.equal(window.Axios.post,originalPost)
})
