import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import {test} from 'node:test'
const code=fs.readFileSync(new URL('../source/legacy-assets/cart/20261012-cart-entry-v1/js/shoppingCar.js',import.meta.url),'utf8')
const checkout=fs.readFileSync(new URL('../../public/cra1-shared/src/checkout.js',import.meta.url),'utf8')
const errorCode=fs.readFileSync(new URL('../../public/cra1-shared/src/errors.js',import.meta.url),'utf8')
const settle=()=>new Promise(resolve=>setTimeout(resolve,0))
function fixture(overrides={}){
 let instance,component,config,list;const submitted=[],warnings=[]
 const window={removeEventListener(){},CRA1Shared:{Runtime:{common:()=>({website_name:'fixture'})}}}
 vm.runInNewContext(errorCode,window)
 vm.runInNewContext(checkout,{window})
 function Vue(options){component=options;instance=this;Object.assign(this,options.data());Object.assign(this,{$forceUpdate(){},$message:{warning:v=>warnings.push(v),error:v=>warnings.push(v)}});for(const[k,fn]of Object.entries(options.methods))this[k]=fn.bind(this);for(const[k,fn]of Object.entries(options.computed))Object.defineProperty(this,k,{get:()=>fn.call(this)});this.$mount=()=>this}
 Vue.prototype={}
 const location={href:'/cart/shoppingCar.htm'}
 const Axios={get:async()=>{const r=await list();if(r?.data?.data)r.data.data.cra1_revision='a'.repeat(64);return r},request:overrides.write}
 const env={window,Vue,location,Axios,formatNuberFiexd:n=>Number(n).toFixed(2),localStorage:{getItem:()=>'{invalid'},document:{title:'',getElementsByClassName:()=>[{}]},lang:{},asideMenu:{},topMenu:{},discountCode:{},eventCode:{},sessionStorage:{},setTimeout:fn=>{submitted.push(fn);return 1},clearTimeout(){},configOption:(...args)=>config(...args),...overrides}
 vm.runInNewContext(code,env);window.onload()
 return{page:instance,location,submitted,warnings,config:fn=>{config=fn},list:fn=>{list=fn},
  create(snapshot){window.__CRA1_CART_SNAPSHOT_PROMISE__=Promise.resolve(snapshot);component.created.call(instance)},
  destroy(){component.beforeDestroy.call(instance);component.destroyed?.call(instance)}}
}
const quote={preview:[],price:'8.00',base_price:'8.00',price_total:'8.00'}
const item=()=>({position:0,product_id:4,qty:1,config_options:{},customfield:{},quoteRequest:0,priceLoading:false,info:null})

const recommendationSettings=(items,enabled=true)=>({content:{shoppingcar:{recommendations:{enabled,title:'热门商品',items}}}})
const cartResponse=list=>({data:{data:{list}}})
const productResponse=(id,fields={})=>({data:{data:{product:{id,name:'商品'+id,price:'9.90',cycle:'月',...fields}}}})

test('recommendations wait for a successful empty cart, independently of list filters and quote failures',async()=>{
 const reads=[],f=fixture({apiProductDetail:async({id})=>{reads.push(id);return productResponse(id)}})
 f.create(recommendationSettings([{product_id:21}]))
 f.config(async()=>{throw Error('quote unavailable')})
 let finishCart
 f.list(()=>new Promise(resolve=>{finishCart=resolve}))
 const loading=f.page.getCartList()
 await settle()
 assert.deepEqual(reads,[])
 finishCart(cartResponse([{...item(),name:'云主机'}]))
 await loading
 f.page.searchVal='无匹配结果'
 assert.equal(f.page.nowList.length,0)
 assert.deepEqual(reads,[])
 f.list(async()=>{throw Error('cart unavailable')})
 await f.page.getCartList()
 assert.ok(f.page.listError)
 assert.deepEqual(reads,[])
 f.list(async()=>({data:{status:403,data:{list:[]}}}))
 await f.page.getCartList()
 assert.ok(f.page.listError)
 assert.deepEqual(reads,[])
 f.list(async()=>cartResponse([]))
 await f.page.getCartList();await settle()
 assert.deepEqual(reads,[21])
 assert.equal(f.page.hotVisible[0].title,'商品21')
})
test('a delayed settings snapshot cannot fetch recommendations for a cart which has filled or closed',async()=>{
 for(const close of [false,true]){
  const reads=[],f=fixture({apiProductDetail:async({id})=>{reads.push(id);return productResponse(id)}})
  let settingsReady
  f.create(new Promise(resolve=>{settingsReady=resolve}))
  f.list(async()=>cartResponse([]));await f.page.getCartList()
  if(close){f.destroy()}else{
   f.list(async()=>cartResponse([{...item(),stock_control:1,stock_qty:0}]))
   await f.page.getCartList()
  }
  settingsReady(recommendationSettings([{product_id:32}]))
  await settle()
  assert.deepEqual(reads,[])
  assert.equal(f.page.hotVisible.length,0)
 }
})
test('only the latest cart read can trigger recommendations and linked domain rows follow the basket empty state',async()=>{
 const reads=[],f=fixture({apiProductDetail:async({id})=>{reads.push(id);return productResponse(id)}})
 f.create(recommendationSettings([{product_id:21}]))
 let finishOld
 f.list(()=>new Promise(resolve=>{finishOld=resolve}))
 const old=f.page.getCartList()
 f.list(async()=>cartResponse([{...item(),stock_control:1,stock_qty:0}]))
 await f.page.getCartList()
 finishOld(cartResponse([]));await old
 assert.deepEqual(reads,[])
 f.list(async()=>cartResponse([{...item(),customfield:{is_domain:'1'}}]))
 await f.page.getCartList();await settle()
 assert.deepEqual(reads,[21])
 assert.equal(f.page.hotVisible.length,1)
})
test('empty cart reads share recommendation requests and ignore late results for a different cart',async()=>{
 const reads=[],pending=new Map()
 const f=fixture({apiProductDetail:({id})=>{
  reads.push(id);return new Promise(resolve=>pending.set(id,resolve))
 }})
 f.create(recommendationSettings([{product_id:31,title_override:'精选主机',desc_override:'说明'},{product_id:32}]))
 f.list(async()=>cartResponse([]))
 await f.page.getCartList();await settle()
 await f.page.getCartList();await settle()
 assert.deepEqual(reads,[31,32])
 f.list(async()=>cartResponse([{...item(),stock_control:1,stock_qty:0}]))
 await f.page.getCartList()
 pending.get(32)(productResponse(32));pending.get(31)(productResponse(31));await settle()
 assert.equal(f.page.hotVisible.length,0)
 f.list(async()=>cartResponse([]));await f.page.getCartList();await settle()
 assert.deepEqual(reads,[31,32])
 assert.deepEqual(Array.from(f.page.hotVisible,r=>[r.pid,r.title,r.desc]),[[31,'精选主机','说明'],[32,'商品32','9.90/月']])
})
test('empty cart recommendations respect the switch, enabled rows and product availability',async()=>{
 for(const enabled of [false,true]){
  const reads=[],f=fixture({apiProductDetail:async({id})=>{
   reads.push(id)
   if(id===3)throw Error('unavailable')
   if(id===6)return {data:{...productResponse(id).data,status:403}}
   return productResponse(id===4?999:id,{hidden:id===2?1:0})
  }})
  f.create(recommendationSettings([{product_id:1},{product_id:2},{product_id:3},{product_id:4},{product_id:5,enabled:false},{product_id:6}],enabled))
  f.list(async()=>cartResponse([]));await f.page.getCartList();await settle()
  assert.deepEqual(reads,enabled?[1,2,3,4,6]:[])
  assert.deepEqual(Array.from(f.page.hotVisible,r=>r.pid),enabled?[1]:[])
  assert.equal(f.page.listError,'')
 }
})
test('cart first-load failure is a retryable outage, and a later successful list clears it',async()=>{
 const f=fixture();f.list(()=>Promise.reject(new Error('provider private')));f.page.getCartList();await settle()
 assert.equal(f.page.listLoding,false);assert.match(f.page.listError,/重新|重试/);assert.equal(f.page.checkoutBlocked,true)
 assert.equal(f.page.totalPrice,null)
 f.list(()=>Promise.resolve({data:{data:{list:[]}}}));f.page.getCartList();await settle()
 assert.equal(f.page.listError,'');assert.equal(f.page.showList.length,0)
 assert.equal(f.page.totalPrice,0)
})
test('failed quote cannot become zero currency or permit checkout; retry recovers valid free quotes too',async()=>{
 const f=fixture(),row=item();f.page.showList=[row];f.page.checkedCities=[0]
 f.config(()=>Promise.reject({data:{status:400,msg:'魔方云 /www/private.php'}}));f.page.getConfigOption(row);await settle()
 assert.equal(row.calcItemPrice,null);assert.equal(f.page.totalPrice,null);assert.equal(f.page.checkoutBlocked,true);assert.match(row.priceError,/重新加载|重试|客服/)
 f.page.goSettle();assert.equal(f.submitted.length,0);assert.equal(f.location.href,'/cart/shoppingCar.htm')
 f.config(()=>Promise.resolve({data:{status:200,data:{...quote,price:'0.00',price_total:'0.00'}}}));f.page.getConfigOption(row);await settle()
 assert.equal(row.priceError,'');assert.equal(f.page.totalPrice,0);assert.equal(f.page.checkoutBlocked,false)
})
test('large basket quotes stay bounded and unavailable stock is never quoted at zero',async()=>{
 const f=fixture(); let active=0, peak=0; const quoted=[]
 const records=Array.from({length:240},(_,i)=>({...item(),product_id:i+1,stock_control:'1',stock_qty:i===0?'0':i===1?'1':'20',qty:i===1?2:1}))
 f.list(async()=>({data:{data:{list:records}}}))
 f.config(async(id,params)=>{active++;peak=Math.max(peak,active);quoted.push([id,params.qty]);await settle();active--;return{data:{status:200,data:quote}}})
 await f.page.getCartList()
 assert.equal(quoted.length,238);assert.equal(peak,6);assert.ok(quoted.every(([id,n])=>id>2&&n===1))
 f.page.handleCheckAllChange(true);assert.equal(f.page.checkedCities.length,238)
 for(const row of f.page.showList.slice(0,2)){f.page.checkedCities=[row.position];assert.equal(f.page.checkoutBlocked,true);assert.equal(row.info,null)}
 const seen=[];f.page.handelEditGoodsNum=async(pos,n)=>seen.push([pos,n])
 const row=f.page.showList[1];f.page.handleChange(1,2,row);f.submitted.pop()();await f.page._cartWrites;await settle()
 assert.deepEqual(seen,[[1,1]]);assert.equal(row.savedQty,1);assert.equal(row.isShowTips,false);assert.equal(f.page.checkoutBlocked,false)
})
test('quantity writes accept the last unit, serialize rows, and roll back only to the last acknowledged count',async()=>{
 const f=fixture();f.config(async()=>({data:{status:200,data:quote}}));f.list(async()=>({data:{data:{list:[{...item(),stock_control:1,stock_qty:4},{...item(),stock_control:0,stock_qty:0}]}}}))
 await f.page.getCartList()
 const [a,b]=f.page.showList, pending=[], saved=[]
 f.page.handelEditGoodsNum=(pos,qty)=>new Promise((resolve,reject)=>{saved.push([pos,qty]);pending.push({resolve,reject})})
 const change=(row,n)=>{f.page.handleChange(n,row.qty,row);f.submitted.pop()()}
 change(a,2);await settle();change(a,3);change(a,4);change(b,9);await settle()
 assert.deepEqual(saved,[[0,2]]);pending.shift().resolve();await settle()
 assert.deepEqual(saved,[[0,2],[0,4]]);pending.shift().reject(new Error('private failure'));await settle()
 assert.equal(a.qty,2);assert.equal(a.savedQty,2);assert.deepEqual(saved,[[0,2],[0,4],[1,9]])
 pending.shift().resolve();await f.page._cartWrites;assert.equal(b.savedQty,9)
 assert.ok(f.warnings.length);assert.ok(!f.warnings.join('').includes('private failure'))
})
test('select all only checks visible quoted search matches, including after another quote settles',async()=>{
 const f=fixture(); f.config(async()=>({data:{status:200,data:quote}}))
 f.list(async()=>({data:{data:{list:['云一','独立服务器','云二','云三'].map((name,i)=>({...item(),name,stock_control:1,stock_qty:i===3?0:4}))}}}))
 await f.page.getCartList();f.page.searchVal='云';f.page.searchValChange()
 const later=f.page.showList[2];later.priceLoading=true;f.page.handleCheckAllChange(true)
 assert.deepEqual([...f.page.checkedCities],[0]);assert.equal(f.page.checkAll,true)
 later.priceLoading=false;assert.equal(f.page.checkAll,false);f.page.handleCheckAllChange(true)
 assert.deepEqual([...f.page.checkedCities],[0,2]);assert.equal(f.page.totalPrice,16)
 f.page.searchVal='没有匹配';f.page.searchValChange();f.page.handleCheckAllChange(true)
 assert.deepEqual([...f.page.checkedCities],[]);assert.equal(f.page.checkAll,false)
})
test('offers and quantity use confirmed data and the original basket position even with a hidden line',async()=>{
 const writes=[],waiters=[]
 const f=fixture({write:req=>new Promise(resolve=>{writes.push(req.data);waiters.push(resolve)})})
 f.config(async()=>({data:{status:200,data:quote}}));f.list(async()=>({data:{data:{list:[
   {...item(),customfield:{is_domain:'1'}},{...item(),customfield:{promo_code:'OLD',event_promotion:2},product_id:8}
 ]}}}));await f.page.getCartList()
 const [row]=f.page.showList;assert.equal(f.page.showList.length,1);assert.equal(row.position,1)
 f.page.checkedCities=[1];let finishQty
 f.page.handelEditGoodsNum=()=>new Promise(resolve=>{finishQty=resolve})
 f.page.handleChange(4,1,row);f.submitted.pop()();await settle()
 const remove=f.page.saveCartOffer(row,'promo_code',''), event=f.page.saveCartOffer(row,'event_promotion',6)
 assert.equal(f.page.checkoutBlocked,true);assert.equal(writes.length,0)
 finishQty();await settle();assert.equal(writes.length,1);assert.equal(writes[0].position,1)
 assert.equal(writes[0].qty,4);assert.equal(writes[0].customfield.event_promotion,2)
 waiters.shift()({data:{status:200,data:{cra1_revision:'b'.repeat(64),cra1_list:[f.page.shoppingList[0],writes[0]]}}});await remove;await settle()
 assert.equal(writes[1].customfield.promo_code,'');waiters.shift()({data:{status:400,msg:'private error'}})
 await event;await settle();assert.equal(row.customfield.event_promotion,2);assert.equal(row.customfield.promo_code,'')
 assert.ok(f.warnings.length);assert.ok(!f.warnings.join('').includes('private error'))
 assert.equal(row.offerPending,0);assert.equal(f.page.checkoutBlocked,false)
})
test('opening both layouts with empty activity settings never writes the shopping cart',async()=>{
 let writes=0
 const f=fixture({write:async()=>{writes++;throw Error('unexpected write')}})
 f.config(async()=>({data:{status:200,data:quote}}))
 f.list(async()=>({data:{data:{list:[undefined,null,0,'0','',7].map(value=>({...item(),customfield:{event_promotion:value}}))}}}))
 await f.page.getCartList()
 for(const row of f.page.showList){
   const value=row.customfield.event_promotion===7?'7':''
   await Promise.all([f.page.saveCartOffer(row,'event_promotion',value),f.page.saveCartOffer(row,'event_promotion',value)])
 }
 assert.equal(writes,0);assert.ok(f.page.showList.every(row=>row.offerPending===0))
})
test('failed removal keeps rows and selection; successful removal reindexes the remaining selected lines',async()=>{
 let fails=true
 const rows=[1,2,3].map(id=>({...item(),product_id:id}))
 const f=fixture({write:async req=>{assert.equal(req.url,'/cart/batch');if(fails)throw {data:{status:400,msg:'private'}};return {data:{status:200,data:{cra1_revision:'b'.repeat(64),cra1_list:rows.slice(1)}}}}})
 f.config(async()=>({data:{status:200,data:quote}}));f.list(async()=>cartResponse(rows));await f.page.getCartList()
 f.page.checkedCities=[2];f.page.$refs={topMenu:{getCartList(){}}}
 await f.page.handelDeleteGoods(f.page.showList[0]);assert.equal(f.page.showList.length,3);assert.deepEqual([...f.page.checkedCities],[2])
 fails=false
 await f.page.handelDeleteGoods(f.page.showList[0]);assert.deepEqual([...f.page.checkedCities],[1])
})

test('cart rejects an unpriced line or failed business response, including after a valid quote', async () => {
 const f = fixture(), row = item()
 f.page.showList = [row]
 f.page.checkedCities = [0]
 for (const field of ['price', 'price_total']) {
  for (const value of [null, undefined, '', '   ', false, [], {}, -2, 'invalid']) {
   f.config(async () => ({data:{status:200, data:{...quote, [field]:value}}}))
   await f.page.getConfigOption(row)
   assert.equal(f.page.totalPrice, null)
   assert.equal(row.calcItemPrice, null)
   assert.equal(f.page.checkoutBlocked, true)
  }
 }
 f.config(async () => ({data:{status:200, data:quote}}))
 await f.page.getConfigOption(row)
 assert.equal(f.page.totalPrice, 8)
 f.config(async () => ({data:{status:400, data:quote}}))
 await f.page.getConfigOption(row)
 assert.equal(row.info, null)
 assert.equal(f.page.totalPrice, null)
 assert.equal(f.page.checkoutBlocked, true)
})
test('late quote success or failure cannot overwrite a newer quote',async()=>{
 const pending=[],f=fixture(),row=item();f.page.showList=[row];f.page.checkedCities=[0]
 f.config(()=>new Promise((resolve,reject)=>pending.push({resolve,reject})))
 f.page.getConfigOption(row);f.page.getConfigOption(row);pending[1].resolve({data:{status:200,data:quote}});await settle();pending[0].reject(new Error('late'));await settle()
 assert.equal(row.priceError,'');assert.equal(row.calcItemPrice,8);assert.equal(f.page.checkoutBlocked,false)
})
test('common configuration comes from the filtered runtime, not malformed browser cache',()=>{
 const f=fixture();f.page.getCommonData();assert.equal(f.page.commonData.website_name,'fixture')
})

for (const [selected,expected] of [[[0,1,2],[0,1]], [[0,2],[1]], [[1,2],[1]], [[2],[1]]]) {
 test('server merges equal lines without increasing the selected quantity for '+selected.join(','),async()=>{
  const original = [item(),item(),{...item(),product_id:8}];
  original[0].customfield={promo_code:'SAVE'};
  const merged=[{...item(),qty:2,customfield:{promo_code:'SAVE'}}, {...item(),product_id:8}];
  const f=fixture({write:async request=>{
   assert.equal(request.headers['X-CRA1-Cart'],'a'.repeat(64));
   assert.equal(request.headers['X-CRA1-Cart-List'],'1');
   return {data:{status:200,data:{cra1_list:merged,cra1_revision:'b'.repeat(64)}}};
  }});
  f.config(async()=>({data:{status:200,data:quote}}));f.list(async()=>cartResponse(original));
  await f.page.getCartList();f.page.checkedCities=selected;
  await f.page.saveCartOffer(f.page.showList[1],'promo_code','SAVE');
  assert.equal(f.page.showList.length,2);assert.deepEqual([...f.page.checkedCities],expected);
  assert.equal(f.page.cartRevision,'b'.repeat(64));
 });
}
test('coupon validation only blocks a selected row, across both component instances',async()=>{
 const f=fixture();f.config(async()=>({data:{status:200,data:quote}}));f.list(async()=>cartResponse([item(),{...item(),product_id:8}]));
 await f.page.getCartList();const [a,b]=f.page.showList;f.page.checkedCities=[0];
 f.page.setOfferValidation(b,1,true,false);assert.equal(f.page.checkoutBlocked,false);
 f.page.setOfferValidation(a,1,true,false);f.page.setOfferValidation(a,2,true,false);
 f.page.setOfferValidation(a,1,false,false);assert.equal(f.page.checkoutBlocked,true);
 f.page.setOfferValidation(a,2,false,false);assert.equal(f.page.checkoutBlocked,false);assert.ok(a.offerMessage);
});
test('cart conflicts discard all stale positions and do not replay writes',async()=>{
 let writes=0, reads=0;
 const f=fixture({write:async()=>{writes++;throw {data:{status:409,msg:'购物车已更新'}}}});
 f.config(async()=>({data:{status:200,data:quote}}));
 f.list(async()=>cartResponse((++reads===1?[1,2,3]:[2,3]).map(id=>({...item(),product_id:id}))));
 await f.page.getCartList();f.page.checkedCities=[1,2];await f.page.deleteCheckGoods();
 assert.equal(writes,1);assert.deepEqual(Array.from(f.page.showList,r=>r.product_id),[2,3]);assert.deepEqual([...f.page.checkedCities],[]);
});

function catalogFixture(){
 let instance,first=()=>Promise.reject(new Error('private')),second=first,products=first
 function Vue(options){instance=this;Object.assign(this,options.data());this.$refs={};this.$data=this;for(const[k,fn]of Object.entries(options.methods))this[k]=fn.bind(this);for(const[k,fn]of Object.entries(options.computed))Object.defineProperty(this,k,{get:()=>fn.call(this)});this.$mount=()=>this;this.$nextTick=fn=>fn()}
 Vue.prototype={}
 const window={CRA1Shared:{}};vm.runInNewContext(checkout,{window});
 const env={window,Vue,clearTimeout(){},navigator:{userAgent:'fixture'},lang:{},asideMenu:{},topMenu:{},scrollText:{},discountCode:{},eventCode:{},document:{querySelector:()=>({}),documentElement:{scrollTop:0,clientHeight:500,scrollHeight:1000},body:{scrollTop:0}},localStorage:{},productGroupFirst:()=>first(),productGroupSecond:id=>second(id),productGoods:params=>products(params)}
 const source=fs.readFileSync(new URL('../source/legacy-assets/cart/20261017-compat-v3/js/goodsList.js',import.meta.url),'utf8')
 vm.runInNewContext(source,env)
 return{page:instance,env,first:fn=>{first=fn},second:fn=>{second=fn},products:fn=>{products=fn}}
}

test('cart titles follow the selected product or second group before the configured list title', () => {
  const {page,env} = catalogFixture();
  page.pageTitle = '商城';
  page.commonData.website_name = '演示站';
  assert.equal(page.cartDocumentTitle, '商城-演示站');
  page.second_group_list = [{id:'2',name:'云 & 网络'}, {id:3,name:'独立服务器'}];
  page.select_second_obj.id = 2;
  assert.equal(page.cartDocumentTitle, '云 & 网络-演示站');
  page.selectedProduct = {id:21,name:'云主机 <A> (1)'};
  assert.equal(page.cartDocumentTitle, '云主机 <A> (1)-演示站');
  page.selectedProduct = null;
  page.select_second_obj.id = '3';
  assert.equal(page.cartPageName, '独立服务器');
  page.commonData.website_name = '';
  assert.equal(page.cartDocumentTitle, '独立服务器');
  env.window.CRA1Shared = {Runtime:{common:()=>({website_name:'独立服务器'})}};
  assert.equal(page.cartDocumentTitle, '独立服务器');
  page.select_second_obj.id = 0;
  assert.equal(page.cartDocumentTitle, '商城-独立服务器');
});

function addFixture(){
 const f=catalogFixture(),p=f.page,frame={contentWindow:{}};
 let successes=0,refreshes=0;const warnings=[];
 f.env.window.location={origin:'https://example.test'};
 f.env.clearTimeout=()=>{};
 p.selectedProductId=8;p.embedNonce='current';p.railSubmission={id:'attempt-1',type:'rail-add'};p.railAvailability='ready';p.railLoading=true;
 p.$refs={configPanel:{querySelector:()=>frame}};
 p.railConfirmAfterAdd=()=>successes++;p.refreshTopCart=()=>refreshes++;
 p.$message={warning:s=>warnings.push(s)};
 return{...f,warnings,successes:()=>successes,refreshes:()=>refreshes,
  receive:(data)=>p.handleEmbedMessage({origin:'https://example.test',source:frame.contentWindow,data:{v:1,productId:8,nonce:'current',type:'rail-added',requestId:'attempt-1',...data}})};
}
test('phone cycle comparisons never turn another term or an unfinished quantity into an amount due', () => {
 const {page} = catalogFixture();
 page.$data.__viewportW = 390;
 page.railState = 'bridged';
 page.configState = 'ready';
 page.applyRailData({editSequence:0,availability:'ready',durationRequired:true,current:1,
   durations:[{id:1,name:'季度',months:3},{id:2,name:'年付',months:12,monthlyReference:'8.00'},{id:3,name:'按小时'}],
   price:{currency:'$',suffix:' USD',calcText:'120.00'},qty:{allow:true,cur:2,min:1,max:5},
   preview:Array.from({length:18},(_,i)=>({name:'配置 '+i,value:'0'})),couponApplied:'EXAMPLE'});
 assert.equal(page.phoneCycleRows[0].monthly,'$20.00 USD');
 assert.equal(page.phoneCycleRows[0].payable,'$120.00 USD');
 assert.equal(page.phoneCycleRows[1].monthly,'$8.00 USD');
 assert.equal(page.phoneCycleRows[1].payable,'');
 assert.equal(page.phoneCycleRows[2].monthly,'');
 assert.equal(page.railPreview.length,18);
 assert.equal(page.desktopRailPeriod,false);
 assert.equal(page.railCoupon,'EXAMPLE');
 const edits=[];
 page.railPost=(type,data)=>edits.push(data.value);
 for(const invalid of ['','0','6','1.5','-1','2e0']){
   page.editPhoneQty(invalid);
   page.commitPhoneQty();
   assert.equal(page.quotePurchasable,false);
   assert.equal(page.phoneCycleRows[0].payable,'');
 }
 assert.equal(edits.length,0);
 page.phoneQtyDraft='3';page.commitPhoneQty();
 assert.deepEqual(edits,[3]);
 assert.equal(page.phoneAmountText,'正在计算…');
 page.applyRailData({editSequence:0,availability:'ready',price:{calcText:'120.00'}});
 assert.equal(page.quotePurchasable,false);
 page.applyRailData({editSequence:1,availability:'ready',current:1,price:{currency:'$',suffix:' USD',calcText:'180.00'},qty:{cur:3,allow:true,max:5}});
 assert.equal(page.phoneAmountText,'$180.00 USD');
 assert.equal(page.quotePurchasable,true);
});
test('period and quantity edits ignore older rail snapshots until the last native quote returns', () => {
 const {page} = catalogFixture();
 const edits = [];
 page.railPost = (type, payload) => edits.push({type, ...payload});
 const snapshot = (editSequence, price, original) => ({
   editSequence, availability:'ready', price:{calcText:price,originText:original},
   current:2, durations:[{id:2,name:'年付'}], qty:{cur:2,allow:true}, preview:[],
 });
 page.applyRailData(snapshot(0,'800.25','1,000.50'));
 assert.equal(page.railDiscountText,'200.25');
 page.railSetDuration(2);
 page.railSetQty(2);
 assert.deepEqual(edits.map(edit=>edit.editSequence),[1,2]);
 page.applyRailData(snapshot(1,'800.25','1,000.50'));
 assert.equal(page.railAvailability,'loading');
 assert.equal(page.railLoading,true);
 assert.equal(page.railPrice.calcText,'');
 assert.equal(page.railDiscountText,'');
 page.applyRailData(snapshot(2,'0.00','1,000.50'));
 assert.equal(page.railLoading,false);
 assert.equal(page.railDiscountText,'1,000.50');
 page.quoteOpen=true;
 page.resetRail();
 assert.equal(page.quoteOpen,false);
 // Older frames and the first quote from the next product still work.
 page.applyRailData(snapshot(undefined,'5.00',''));
 assert.equal(page.railPrice.calcText,'5.00');
 assert.equal(page.railDiscountText,'');
});
test('rejected native add never becomes a cart success, while remaining retryable',()=>{
 const f=addFixture();f.receive({failed:true,success:false,reason:'rejected'});
 assert.equal(f.successes(),0);assert.equal(f.refreshes(),0);assert.equal(f.page.railLoading,false);
 assert.equal(f.page.railSubmission,null);assert.equal(f.warnings.length,0);
});
test('only a confirmed result from the current operation opens one success prompt',()=>{
 const f=addFixture();f.receive({success:true,failed:false});f.receive({success:true,failed:false});
 assert.equal(f.successes(),1);assert.equal(f.refreshes(),1);assert.equal(f.page.railLoading,false);
});
test('missing, contradictory and timed-out results never report success',()=>{
 for(const data of [{},{success:true,failed:true},{success:false,failed:true,reason:'timeout'}]){
  const f=addFixture();f.receive(data);assert.equal(f.successes(),0);assert.equal(f.page.railLoading,false);
  assert.equal(f.warnings.length,data.reason==='timeout'?1:0);
 }
});
test('old operations, old products and old frames cannot finish the pending add',()=>{
 for(const data of [{requestId:'attempt-0',success:true},{nonce:'old',success:true},{productId:9,success:true}]){
  const f=addFixture();f.receive(data);assert.equal(f.successes(),0);assert.equal(f.page.railSubmission.id,'attempt-1');
 }
});
test('a quote refresh cannot release the pending add or permit a duplicate submission',()=>{
 const f=addFixture();f.receive({type:'rail-updated',payload:{availability:'ready',durations:[]}});
 assert.equal(f.page.railLoading,true);let submissions=0;f.page.railPost=()=>submissions++;
 f.page.railAddCart();assert.equal(submissions,0);
});
test('an action rejected after the quote expires stays disabled until new pricing arrives',()=>{
 const f=addFixture();f.receive({type:'rail-updated',payload:{availability:'error'}});
 f.receive({failed:true,success:false,reason:'quote'});
 assert.equal(f.page.railSubmission,null);assert.equal(f.page.railLoading,true);assert.equal(f.warnings.length,0);
 f.receive({type:'rail-updated',payload:{availability:'ready'}});
 assert.equal(f.page.railLoading,false);
});
test('buy and edit failures unlock the controls and never display an add confirmation',()=>{
 for(const type of ['rail-buy','rail-save']){
  const f=addFixture();f.page.railSubmission.type=type;
  f.receive({type:'rail-updated',payload:{availability:'ready'}});
  assert.equal(f.page.railLoading,true);
  f.receive({type:'rail-action-result',success:false,failed:true,reason:'rejected'});
  assert.equal(f.page.railLoading,false);assert.equal(f.successes(),0);
 }
});
test('catalog outage exits loading without claiming no products; retry clears the failure',async()=>{
 const f=catalogFixture();await f.page.initData()
 assert.match(f.page.catalogError,/暂时无法读取商品分类/);assert.equal(f.page.goodSLoading,false);assert.equal(f.page.scrollDisabled,true)
 f.first(()=>Promise.resolve({data:{data:{list:[]}}}));await f.page.retryCatalog()
 assert.equal(f.page.catalogError,'');assert.equal(f.page.goodSLoading,false)
})
test('catalog pagination failure preserves loaded products and retries the failed page',async()=>{
 const f=catalogFixture();f.page.goodsList=[{id:3}];f.page.goodsParmas.page=2;f.page.cartConfigReady=false
 const requested=[];f.products(params=>{requested.push(params.page);return Promise.reject(new Error('private'))})
 await f.page.getProductGoodList();assert.equal(f.page.goodsList[0].id,3);assert.equal(f.page.goodSLoading,false);assert.equal(f.page.searchLoading,false);assert.match(f.page.catalogError,/暂时无法读取商品/)
 f.products(params=>{requested.push(params.page);return Promise.resolve({data:{data:{list:[]}}})});await f.page.retryCatalog()
 assert.deepEqual(requested,[2,2]);assert.equal(f.page.goodsList.length,1);assert.equal(f.page.catalogError,'')
})
test('an old category failure cannot replace a newer category result',async()=>{
 const f=catalogFixture(),pending=[];f.second(()=>new Promise((resolve,reject)=>pending.push({resolve,reject})))
 f.page.select_first_obj.id=1;const older=f.page.getProductGroup_second(1)
 f.page.select_first_obj.id=2;const newer=f.page.getProductGroup_second(2)
 pending[1].resolve({data:{data:{list:[]}}});await newer;pending[0].reject(new Error('late private'));await older
 assert.equal(f.page.catalogError,'');assert.equal(f.page.select_first_obj.id,2);assert.equal(f.page.secondLoading,false)
})
test('a full catalog page settles loading while more products may remain',async()=>{
 const f=catalogFixture();f.page.cartConfigReady=false;f.page.gridConf={desktop_columns:1,rows_per_load:1}
 f.page.sanitizeHtml=value=>value;f.page.applyDescMeta=()=>{}
 let resolve;f.products(()=>new Promise(done=>{resolve=done}))
 const task=f.page.getProductGoodList();assert.equal(f.page.goodSLoading,true)
 resolve({data:{data:{list:[{id:3,name:'fixture',description:''}]}}});await task
 assert.equal(f.page.goodSLoading,false);assert.equal(f.page.scrollDisabled,false);assert.equal(f.page.goodsList.length,1)
})
test('scrolling after a failed catalog read cannot start uncontrolled retries',()=>{
 const f=catalogFixture();let reads=0;f.page.catalogError='暂时无法读取商品';f.page.scrollDisabled=false
 f.page.getProductGoodList=()=>{reads++};f.page.goodsParmas.page=1
 f.env.document.documentElement.scrollTop=500
 f.page.scrollBottom();f.page.needScroll()
 assert.equal(reads,0);assert.equal(f.page.goodsParmas.page,1)
})

test('SSL quote failures preserve selection but block checkout until an explicit successful retry',async()=>{
 const f=catalogFixture(),p=f.page;
 p.sslSelectedProduct={id:5,max_domain:0};p.product_id=8;
 f.env.calcPrice=()=>Promise.reject({data:{msg:'private provider exception'}});
 await p.calcSslPrice();assert.equal(p.sslQuoteReady,false);assert.equal(p.sslLoadingPrice,false);
 assert.match(p.sslQuoteError,/重试/);p.goBuySsl();
 f.env.calcPrice=()=>Promise.resolve({data:{status:200,data:{price:10,price_total:20,preview:[]}}});
 p.sslQty=2;await p.calcSslPrice();assert.equal(p.sslQuoteReady,true);assert.equal(p.sslCalcTotalPrice,20);
 assert.equal(p.sslQuoteError,'');p.sslQty=3;p.goBuySsl();
 assert.notEqual(p.sslQuoteSelection,p.sslSelectionKey());
});
test('SSL older responses cannot replace a more recent selection or free quote',async()=>{
 const f=catalogFixture(),p=f.page,pending=[];
 p.sslSelectedProduct={id:5,max_domain:0};p.product_id=8;
 f.env.calcPrice=()=>new Promise((resolve,reject)=>pending.push({resolve,reject}));
 p.sslQty=2;const older=p.calcSslPrice();p.sslQty=3;const newer=p.calcSslPrice();
 pending[1].resolve({data:{status:200,data:{price:0,price_total:0,preview:[]}}});await newer;
 pending[0].resolve({data:{status:200,data:{price:10,price_total:20,preview:[]}}});await older;
 assert.equal(p.sslQuoteReady,true);assert.equal(p.sslCalcTotalPrice,0);assert.equal(p.sslQty,3);
 assert.equal(p.sslQuoteSelection,p.sslSelectionKey());
});

test('confirmed zero SSL prices buy even after discounts; blank and malformed quotes cannot buy',async()=>{
 for(const [base,net,allowed] of [[0,0,true],['0.00','0.00',true],[42,'0.00',true],[null,0,false],[' ',0,false],[false,0,false],[4,-1,false],[4,'',false]]) {
  const f=catalogFixture(),p=f.page;let saved;
  p.sslSelectedProduct={id:5,max_domain:0};p.product_id=8
  f.env.calcPrice=async()=>({data:{status:200,data:{price:base,price_total:net,preview:[]}}})
  f.env.sessionStorage={setItem:(key,value)=>{saved=JSON.parse(value)}};f.env.location={}
  await p.calcSslPrice();p.goBuySsl()
  assert.equal(p.sslQuoteReady,allowed);assert.equal(!!saved,allowed)
 }
})

test('a cart merge resumes undispatched prices without restarting active or completed quotes', async () => {
  const f=fixture(), waiting=[], calls=new Map();
  let active=0, peak=0;
  f.config(async (id,params)=>{
    const model=params.config_options.model;
    calls.set(model,(calls.get(model)||0)+1);
    active++;
    peak=Math.max(peak,active);
    if (model>=2 && model<=7) await new Promise(resolve=>waiting.push(resolve));
    active--;
    return {data:{status:200,data:{preview:[],price:'0.00',price_total:'0.00'}}};
  });
  const rows=Array.from({length:16},(_,model)=>({...item(),config_options:{model}}));
  f.list(async()=>cartResponse(rows));
  const original=f.page.getCartList();
  await settle();
  assert.equal(waiting.length,6);
  f.page.shoppingList[1].config_options={model:0};
  const merged=[{...item(),config_options:{model:0},qty:2},...rows.slice(2).map(row=>({...item(),config_options:row.config_options}))];
  const refresh=f.page.getCartList({list:merged,cra1_revision:'b'.repeat(64)},'merge');
  await settle();
  waiting.splice(0).forEach(resolve=>resolve());
  await Promise.all([original,refresh]);
  assert.equal(peak,6);
  assert.equal(f.page.selectableRows.length,15);
  assert.equal(calls.get(0),2);
  assert.ok(Array.from({length:15},(_,i)=>calls.get(i+1)).every(count=>count===1));
});

test('a quantity edit during a coupon merge follows the combined row and acknowledged revision',async()=>{
 const original=[{...item(),customfield:{promo_code:'SAVE'}},item(),{...item(),product_id:9}];
 const merged=[{...item(),qty:2,customfield:{promo_code:'SAVE'}},{...item(),product_id:9}];
 let release;
 const pending=new Promise(resolve=>{release=resolve});
 const writes=[];
 const f=fixture({write:async request=>{
   writes.push([request.url,request.data.qty,request.headers['X-CRA1-Cart'][0]]);
   if(request.url.endsWith('/qty'))return {data:{status:200,data:{cra1_revision:'c'.repeat(64)}}};
   await pending;
   return {data:{status:200,data:{cra1_list:merged,cra1_revision:'b'.repeat(64)}}};
 }});
 f.config(async()=>({data:{status:200,data:quote}}));f.list(async()=>cartResponse(original));await f.page.getCartList();
 const [a,b]=f.page.showList;const applying=f.page.saveCartOffer(b,'promo_code','SAVE');await settle();
 f.page.handleChange(2,1,a);a.flushQuantity();
 release();await applying;await f.page._cartWrites;
 assert.deepEqual(writes,[['/cart/1',1,'a'],['/cart/0/qty',3,'b']]);
 assert.deepEqual(Array.from(f.page.showList,row=>row.savedQty),[3,1]);
});
