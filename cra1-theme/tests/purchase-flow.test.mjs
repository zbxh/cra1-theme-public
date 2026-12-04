import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
const code=fs.readFileSync(new URL('../source/legacy-assets/cart/20261017-compat-v3/js/settlement.js',import.meta.url),'utf8')
const checkout=fs.readFileSync(new URL('../../public/cra1-shared/src/checkout.js',import.meta.url),'utf8')
const drain=async()=>{for(let i=0;i<30;i++)await Promise.resolve()}
function fixture(rows=[{product_id:42,qty:1,config_options:{cpu:2},customfield:{}}], positions=[0]){
 let readQuote=async()=>{throw Error('unexpected quote')}
 let readCart=async()=>({status:200,data:{list:rows,cra1_revision:'a'.repeat(64)}}), cartReads=0
 const intent='visit'
 let instance,settle=()=>Promise.resolve({data:{status:200,data:{order_id:7}}}),navigate=()=>{}
 const calls=[],messages=[]
 function Vue(options){instance=this;Object.assign(this,options.data(),{$message:{error:v=>messages.push(v),warning:v=>messages.push(v)}});for(const[k,f]of Object.entries(options.methods))this[k]=f.bind(this);for(const[k,f]of Object.entries(options.computed))Object.defineProperty(this,k,{get:()=>f.call(this)});this.$mount=()=>this;this.$destroy=()=>options.beforeDestroy?.call(this)}
 Vue.prototype={}
 const records=new Map(),token='header.'+Buffer.from(JSON.stringify({info:{id:2}})).toString('base64')+'.sig'
 const window={setTimeout,atob,localStorage:{getItem:k=>records.get(k)||null,setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)},navigator:{locks:{request:(_key,run)=>run()}},CRA1Shared:{CheckoutHash:value=>createHash('sha256').update(value).digest('hex'),Request:{getToken:()=>token,request:async path=>{
   if(path==='/theme/access')return {status:200,data:{all:true}}
   if(path!=='/cart')return {status:200,data:{}}
   cartReads++
   return readCart()
 }},Access:{read:async()=>({all:true}),can:(data,rule)=>data.all===true || data.rules.includes(rule)},
 Payments:{navigate:options=>{calls.push(['navigate',options.orderId]);navigate(options)}}}}
 vm.runInNewContext(fs.readFileSync(new URL('../../public/cra1-shared/src/errors.js',import.meta.url),'utf8'),{window});
 vm.runInNewContext(checkout,{window});
 const send=params=>{calls.push(['settle',params]);return settle(params)}
 vm.runInNewContext(code,{window,Vue,document:{getElementsByClassName:()=>[{}]},location:{pathname:'/cart/settlement.htm',search:'?cart=1'},localStorage:{},sessionStorage:{setItem(){}},asideMenu:{},topMenu:{},payDialog:{},eventCode:{},lang:{},productDetail:async()=>({data:{status:200,data:{product:{name:'测试商品'}}}}),configOption:(...args)=>readQuote(...args),formatNuberFiexd:value=>Number(value).toFixed(2),Axios:{post:(url,params,config)=>{assert.equal(url,'/cart/settle');assert.match(config.headers['X-CRA1-Cart'],/^[a-f0-9]{64}$/);return send(params)}},product_settle:send})
 window.onload();Object.assign(instance,{
   checked:true,checkoutIntent:intent,selectGoodsList:positions,orderPermission:'allowed',
   cartSelection:window.CRA1Shared.Checkout.cartSelection(rows,positions,intent),
   showGoodsList:positions.map(i=>({...rows[i],quoteReady:true})),
 })
 return{page:instance,calls,messages,window,records,setQuote:f=>readQuote=f,cartReads:()=>cartReads,setCartRead:f=>readCart=f,setSettle:f=>settle=f,setNavigate:f=>navigate=f}
}
test('checkout clicks share one submission, and retry after navigation failure uses the created order',async()=>{
 const f=fixture();let finish;f.setSettle(()=>new Promise(resolve=>finish=resolve));f.setNavigate(()=>{throw Error('asset unavailable')})
 f.page.goPay();f.page.goPay();await drain();assert.equal(f.calls.filter(c=>c[0]==='settle').length,1)
 finish({data:{status:200,data:{order_id:7}}});await drain();assert.equal(f.page.createdOrderId,7);assert.equal(f.page.subBtnLoading,false)
 await f.page.goPay();assert.equal(f.calls.filter(c=>c[0]==='settle').length,1);assert.equal(f.calls.filter(c=>c[0]==='navigate').length,2)
})
test('uncertain creation response cannot silently create a second order',async()=>{
 for(const response of [()=>Promise.reject(new Error('network')),()=>Promise.resolve({data:{status:200,data:{}}}),()=>Promise.reject({status:503})]){
  const f=fixture();f.setSettle(response);await f.page.goPay();await drain();assert.equal(f.page.submissionUncertain,true)
  await f.page.goPay();await drain();assert.equal(f.calls.filter(c=>c[0]==='settle').length,1);assert.equal(f.calls.some(c=>c[0]==='navigate'),false)
 }
})
test('a definite business validation failure remains correctable',async()=>{
 const f=fixture();f.setSettle(()=>Promise.resolve({data:{status:400,msg:'请填写必填资料'}}));await f.page.goPay();await drain()
 assert.equal(f.page.submissionUncertain,false);assert.equal(f.page.createdOrderId,null)
 f.setSettle(()=>Promise.resolve({data:{status:200,data:{order_id:8}}}));await f.page.goPay();await drain();assert.equal(f.page.createdOrderId,8)
})
test('failed quotes and missing agreement never submit an order',async()=>{
 const f=fixture();f.page.quoteError='价格读取失败';await f.page.goPay();assert.equal(f.calls.length,0)
 f.page.quoteError='';f.page.checked=false;await f.page.goPay();assert.equal(f.calls.length,0)
})
test('unavailable checkout permission keeps submission disabled, including for an existing order',async()=>{
 for(const grants of [async()=>{throw Error('service unavailable')},async()=>null,async()=>({}),async()=>({all:false,rules:[]})]){
  const f=fixture()
  f.window.CRA1Shared.Access.read=grants
  await f.page.getRule()
  assert.equal(f.page.orderPermission,'unavailable')
  assert.equal(f.page.canSettle,false)
  await f.page.goPay()
  f.page.createdOrderId=7
  await f.page.goPay()
  assert.deepEqual(f.calls,[])
 }
})
test('a confirmed checkout permission still requires the matching purchase type and payment grant',async()=>{
 for(const fromCart of [true,false]){
  const f=fixture()
  f.page.isFormShoppingCart=fromCart
  const own=fromCart?'Cart::settle':'Product::settle'
  const other=fromCart?'Product::settle':'Cart::settle'
  for(const rules of [[],[own],[other,'Pay::pay'],[own,'Pay::pay'],[own,'Pay::pay','Order::index']]){
   f.window.CRA1Shared.Access.read=async()=>({all:false,known:[own,other,'Pay::pay','Order::index'],rules})
   await f.page.getRule()
   const allowed=rules.includes(own)&&rules.includes('Pay::pay')&&rules.includes('Order::index')
   assert.equal(f.page.orderPermission,allowed?'allowed':'denied')
   assert.equal(f.page.canSettle,allowed)
   if(!allowed)await f.page.goPay()
  }
  assert.deepEqual(f.calls,[])
 }
})
test('the final permission check stops submission if access fails or was revoked',async()=>{
 for(const [response,expected] of [
  [async()=>{throw Error('service unavailable')},'unavailable'],
  [async()=>({status:200,data:{all:false,known:['Cart::settle'],rules:[]}}),'denied'],
 ]){
  const f=fixture()
  f.window.CRA1Shared.Request.request=response
  await f.page.goPay()
  assert.equal(f.page.orderPermission,expected)
  assert.equal(f.page.subBtnLoading,false)
  assert.equal(f.page.canSettle,false)
  assert.deepEqual(f.calls,[])
  assert.deepEqual(f.messages,[])
 }
})
test('an earlier permission read cannot overwrite the latest decision',async()=>{
 const f=fixture()
 let resolveEarlier
 f.window.CRA1Shared.Access.read=()=>new Promise(resolve=>{resolveEarlier=resolve})
 const earlier=f.page.getRule()
 f.window.CRA1Shared.Access.read=async()=>{throw Error('service unavailable')}
 await f.page.getRule()
 resolveEarlier({all:true})
 await earlier
 assert.equal(f.page.orderPermission,'unavailable')
})
test('reading an existing order can be retried on the settlement page without an uncertain-creation lock',async()=>{
 const f=fixture();await f.page.goPay();await drain();assert.equal(f.page.createdOrderId,7)
 f.page.createdOrderId=null
 const originalRequest=f.window.CRA1Shared.Request.request
 f.window.CRA1Shared.Request.request=async path=>{if(path.startsWith('/order/'))throw {status:503};return originalRequest(path)}
 await f.page.goPay();await drain()
 assert.equal(f.page.submissionUncertain,false);assert.equal(f.page.canSettle,true);assert.equal(f.calls.filter(c=>c[0]==='settle').length,1)
 assert.match(f.messages.at(-1),/读取原订单/)
 f.window.CRA1Shared.Request.request=async path=>path.startsWith('/order/')?{status:200,data:{order:{}}}:originalRequest(path)
 f.setSettle(()=>Promise.resolve({data:{status:200,data:{order_id:8}}}));await f.page.goPay();await drain()
 assert.equal(f.page.createdOrderId,8);assert.equal(f.calls.filter(c=>c[0]==='settle').length,2)
})

function cartRows() {
 return [41,42,42,43].map((id,i)=>({
  product_id:id,qty:1,config_options:{cpu:i+1,disks:[20,60]},
  customfield:{promo_code:'春季'},self_defined_field:{7:'区域甲'},
 }))
}
test('cart selection binds the account, position, quantity and native module data',()=>{
 const rows=cartRows(),f=fixture(rows,[1]),selection=f.window.CRA1Shared.Checkout.cartSelection
 const original=selection(rows,[1],'visit')
 assert.match(original,/^[a-f0-9]{64}$/)
 const same=structuredClone(rows);same[1]={...rows[1],qty:'1',product_id:'42',config_options:{disks:[20,60],cpu:2},stock_qty:0,name:'新名称'}
 assert.equal(selection(same,[1],'visit'),original)
 for(const change of [
  row=>row.config_options.disks.reverse(),row=>row.qty++,row=>row.product_id++,
  row=>{row.customfield.promo_code='B'},row=>{row.self_defined_field[7]='区域乙'},
 ]) {
  const changed=structuredClone(rows);change(changed[1]);assert.notEqual(selection(changed,[1],'visit'),original)
 }
 assert.notEqual(selection(rows,[1],'another visit'),original)
 for(const positions of [[],[1,1],[-1],[4],['1']])assert.equal(selection(rows,positions,'visit'),null)
 f.window.CRA1Shared.Request.getToken=()=>'h.'+Buffer.from(JSON.stringify({info:{id:2,sub_account_id:3}})).toString('base64')+'.s'
 assert.notEqual(selection(rows,[1],'visit'),original)
})
test('an earlier removal blocks the confirmation before any quote, including another variant of the same product',async()=>{
 const rows=cartRows(),f=fixture(rows,[1]);rows.shift()
 await f.page.getCartList()
 assert.match(f.page.contextError,/返回购物车重新核对/);assert.equal(f.page.showGoodsList.length,0)
 await f.page.goPay();assert.equal(f.calls.length,0);assert.equal(f.cartReads(),1)
})
test('a changed item in a multi-selection blocks submission and leaves no pending receipt',async()=>{
 const rows=cartRows(),f=fixture(rows,[1,3]);rows[3].qty++
 await f.page.goPay()
 assert.match(f.page.contextError,/购物车里的商品已变动/);assert.equal(f.page.canSettle,false)
 assert.equal(f.calls.length,0);assert.equal(f.cartReads(),1);assert.equal(f.records.size,0)
})
test('editing other items preserves the exact native positions payload',async()=>{
 const rows=cartRows(),f=fixture(rows,[1,2]);rows[0].config_options={other:true};rows.pop()
 await f.page.goPay()
 const submitted=f.calls.filter(c=>c[0]==='settle')
 assert.equal(submitted.length,1);assert.equal(JSON.stringify(submitted[0][1]),'{"positions":[1,2]}')
 assert.equal(f.cartReads(),1);assert.equal(f.page.createdOrderId,7)
})
test('a temporarily unreadable cart can be retried without creating or locking an order',async()=>{
 for(const response of [async()=>{throw Error('offline')},async()=>({status:503}),async()=>({status:200,data:{}})]){
  const rows=cartRows(),f=fixture(rows,[1]);f.setCartRead(response)
  await f.page.goPay()
  assert.equal(f.records.size,0);assert.equal(f.page.submissionUncertain,false);assert.equal(f.page.canSettle,true)
  assert.equal(f.calls.length,0);assert.match(f.messages.at(-1),/暂时无法核对购物车/)
  f.setCartRead(async()=>({status:200,data:{list:rows,cra1_revision:'a'.repeat(64)}}));await f.page.goPay()
  assert.equal(f.cartReads(),2);assert.equal(f.page.createdOrderId,7)
 }
})
test('an already-created order resumes without validating the now emptied cart',async()=>{
 const rows=cartRows(),f=fixture(rows,[1]);await f.page.goPay();f.page.createdOrderId=null
 rows.length=0;const originalRequest=f.window.CRA1Shared.Request.request
 f.window.CRA1Shared.Request.request=async path=>path==='/order/7'?{status:200,data:{order:{id:7,status:'Unpaid'}}}:originalRequest(path)
 await f.page.goPay()
 assert.equal(f.page.createdOrderId,7);assert.equal(f.cartReads(),1);assert.equal(f.calls.filter(c=>c[0]==='settle').length,1)
})
test('direct purchase keeps its native payload and never fetches the cart',async()=>{
 const f=fixture();f.page.isFormShoppingCart=false
 const product={product_id:42,config_options:{cpu:4},customfield:{},self_defined_field:{},qty:2}
 f.page.productObj=product;await f.page.goPay()
 assert.equal(f.cartReads(),0);assert.equal(f.page.createdOrderId,7)
 assert.equal(JSON.stringify(f.calls[0][1]),JSON.stringify(product))
})

const quoted = (price, total) => ({data:{status:200, data:{preview:[], price, price_total:total}}})

test('an incomplete quote blocks order creation for both direct and cart purchases', async () => {
 for (const basket of [true, false]) {
  const rows = cartRows(), f = fixture(rows, [0])
  f.page.isFormShoppingCart = basket
  f.page.productObj = rows[0]
  for (const field of ['price', 'price_total']) {
   for (const value of [null, undefined, '', '  ', false, [], {}, -1, '0x0', '无', Infinity, NaN]) {
    const response = quoted('20.00', '8.50')
    response.data.data[field] = value
    f.setQuote(async () => response)
    await f.page.getCartList()
    const [line] = f.page.showGoodsList
    assert.equal(line.price, null)
    assert.equal(line.calcItemPrice, null)
    assert.equal(f.page.finallyPrice, null)
    assert.equal(f.page.canSettle, false)
    await f.page.goPay()
    assert.equal(f.calls.length, 0)
   }
  }
 }
})

test('valid lines keep their unit and discounted subtotal while another line is pending or fails; retry unlocks checkout', async () => {
 const rows = cartRows().slice(0, 2)
 rows[0].qty = 3
 const f = fixture(rows, [0, 1])
 let failSecond
 f.setQuote(id => id === rows[0].product_id ? Promise.resolve(quoted('30', '24.30')) :
  new Promise((_, reject) => {failSecond = reject}))
 const reading = f.page.getCartList()
 await drain()
 const [priced, waiting] = f.page.showGoodsList
 assert.equal(priced.price / priced.qty, 10)
 assert.equal(priced.calcItemPrice, 24.30)
 assert.equal(priced.quoteReady, true)
 assert.equal(waiting.priceLoading, true)
 assert.equal(f.page.totalPrice, null)
 await f.page.getCartList()
 assert.equal(f.cartReads(), 1)
 await f.page.goPay()
 assert.equal(f.calls.length, 0)
 failSecond(new Error('/private/module.php'))
 await reading
 assert.doesNotMatch(f.page.quoteError, /private/)
 assert.equal(waiting.priceLoading, false)
 assert.equal(waiting.quoteReady, false)
 assert.equal(f.page.totalPrice, null)
 assert.equal(priced.calcItemPrice, 24.30)
 await f.page.goPay()
 assert.equal(f.calls.length, 0)
 f.setQuote(async id => id === rows[0].product_id ? quoted('30', '24.30') : quoted('8', '0.00'))
 await f.page.getCartList()
 assert.equal(f.page.finallyPrice, '24.30')
 assert.equal(f.page.quoteError, '')
 assert.equal(f.page.canSettle, true)
 await f.page.goPay()
 assert.equal(f.calls.filter(c => c[0] === 'settle').length, 1)
})

test('zero-price and fully discounted orders may submit when V10 confirms both amounts', async () => {
 for (const [price, total] of [[0, 0], ['0.00', '0.00'], ['19.90', 0]]) {
  const f = fixture()
  f.setQuote(async () => quoted(price, total))
  await f.page.getCartList()
  assert.equal(f.page.finallyPrice, '0.00')
  assert.equal(f.page.canSettle, true)
  await f.page.goPay()
  assert.equal(f.calls.filter(c => c[0] === 'settle').length, 1)
 }
})

test('on-demand rates preserve currency, precision and optional traffic pricing', () => {
 const rates = fixture().window.CRA1Shared.Checkout.usageRates
 const common = {currency_prefix:'HK$', currency_suffix:'元'}, labels = {demand_text1:'配置费', demand_text2:'小时'}
 const quote = {host_billing_cycle:'on_demand', base_price:0, base_renew_price:'0.7346', base_on_demand_flow_price:'0.0412'}
 const shown = data => Array.from(rates(data, common, labels), r => [r.display, r.label])
 assert.deepEqual(shown(quote), [['HK$0.00元','配置费'], ['HK$0.7346元','/小时'], ['HK$0.0412元','/GB']])
 for (const flow of [undefined, null, '0.0000', 0]) assert.equal(shown({...quote, base_on_demand_flow_price:flow}).length, 2)
 assert.equal(shown({...quote, base_renew_price:null})[1][0], '价格待确认')
 assert.deepEqual(shown({...quote, host_billing_cycle:'month'}), [])
})

function volumeCart(size) {
 return Array.from({length: size}, (_, position) => ({
  product_id: 42, qty: 1, config_options: {line: position}, customfield: {},
 }))
}

test('confirmation quotes at most six rows, refills the next slot immediately and retries without overlapping', async () => {
 const rows = volumeCart(120)
 const positions = rows.map((_, index) => index)
 const f = fixture(rows, positions)
 const held = new Map(), seen = []
 let active = 0, peak = 0, retry = false
 f.setQuote(async (_id, params) => {
  const line = params.config_options.line
  seen.push(line)
  active++
  peak = Math.max(peak, active)
  try {
   if (!retry && line < 6) await new Promise(resolve => held.set(line, resolve))
   else await new Promise(resolve => setImmediate(resolve))
   if (!retry && line === 61) throw Error('报价暂时不可用')
   return quoted('2.50', '2.50')
  } finally {
   active--
  }
 })
 const loading = f.page.getCartList()
 await drain()
 assert.deepEqual(seen, [0, 1, 2, 3, 4, 5])
 assert.equal(f.page.totalPriceLoading, true)
 assert.equal(f.page.canSettle, false)

 // Five requests are still on hold. Completing the sixth starts the seventh.
 held.get(5)()
 await drain()
 assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6])
 assert.equal(f.page.showGoodsList[5].calcItemPrice, 2.50)
 assert.equal(f.page.showGoodsList[0].quoteReady, false)
 assert.equal(f.page.totalPrice, null)
 await f.page.getCartList()
 await f.page.goPay()
 assert.equal(f.cartReads(), 1)
 assert.equal(f.calls.length, 0)

 for (const finish of held.values()) finish()
 await loading
 assert.equal(active, 0)
 assert.equal(peak, 6)
 assert.deepEqual(seen, positions)
 assert.deepEqual(Array.from(f.page.showGoodsList, item => item.config_options.line), positions)
 assert.equal(f.page.showGoodsList.filter(item => item.quoteReady).length, 119)
 assert.equal(f.page.showGoodsList[61].quoteReady, false)
 assert.equal(f.page.totalPrice, null)
 assert.equal(f.page.canSettle, false)

 retry = true
 peak = 0
 seen.length = 0
 await f.page.getCartList()
 assert.equal(peak, 6)
 assert.deepEqual(seen, positions)
 assert.equal(f.page.finallyPrice, '300.00')
 assert.equal(f.page.canSettle, true)
})

test('destroying the confirmation page stops dispatching queued quotes', async () => {
 const rows = volumeCart(18)
 const f = fixture(rows, rows.map((_, i) => i))
 const pending = []
 f.setQuote(() => new Promise(finish => pending.push(finish)))
 const loading = f.page.getCartList()
 await drain()
 assert.equal(pending.length, 6)
 f.page.$destroy()
 for (const finish of pending) finish(quoted('0.00', '0.00'))
 await loading
 await f.page.getCartList()
 assert.equal(pending.length, 6)
 assert.equal(f.cartReads(), 1)
 assert.equal(f.page.canSettle, false)
 assert.equal(f.calls.length, 0)
})

test('a quote adapter throwing before returning a promise does not stop the remaining items', async () => {
 const rows = volumeCart(14), attempts = []
 const f = fixture(rows, rows.map((_, i) => i))
 f.setQuote((_id, params) => {
  const line = params.config_options.line
  attempts.push(line)
  if (line === 2) throw Error('adapter unavailable')
  return Promise.resolve(quoted(1, 1))
 })
 await f.page.getCartList()
 assert.equal(attempts.length, 14)
 assert.equal(f.page.showGoodsList.filter(row => row.quoteReady).length, 13)
 assert.equal(f.page.totalPrice, null)
 assert.equal(f.page.canSettle, false)
 assert.equal(f.page.loadError, '')
})

test('a missing guarded revision is retryable and cannot reach the positional order API',async()=>{
 const f=fixture();f.setCartRead(async()=>({status:200,data:{list:[]}}))
 await f.page.goPay()
 assert.equal(f.page.submissionUncertain,false);assert.equal(f.calls.length,0)
 assert.match(f.messages.at(-1),/核对购物车/)
})
test('HTTP 200 carrying a business denial allows correction; a stale revision requires reselection',async()=>{
 const f=fixture();f.setSettle(()=>Promise.reject({status:200,data:{status:400,msg:'商品库存不足'}}))
 await f.page.goPay();assert.equal(f.page.canSettle,true);assert.match(f.messages.at(-1),/库存不足/)
 f.setSettle(()=>Promise.reject({status:409,data:{status:409,code:'CART_CHANGED'}}))
 await f.page.goPay();assert.equal(f.page.canSettle,false);assert.match(f.page.contextError,/重新核对/)
})
