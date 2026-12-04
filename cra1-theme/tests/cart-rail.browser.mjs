/** Real theme pages and Vue modules, with all product data and writes isolated in browser routes. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{chromium}=require(process.env.CRA1_PLAYWRIGHT_MODULE||'playwright');
const saveScreenshots=process.env.CRA1_CART_SCREENSHOTS !== '0';
const origin=process.env.CRA1_RAIL_TEST_ORIGIN,out=process.env.CRA1_RAIL_TEST_OUT,stage=process.env.CRA1_RAIL_TEST_STAGE;
if(!origin||!out)throw Error('Set a guest theme origin and external evidence directory. All product responses are mocked; no business writes are allowed.');
fs.mkdirSync(out,{recursive:true});
// The page renderer resolves public fixture IDs server-side. Use an installed
// integrated shell for the made-up IDs, while keeping all module data isolated.
const shellProduct = process.env.CRA1_RAIL_INTEGRATED_ID;
const release=stage?JSON.parse(fs.readFileSync(path.join(stage,'release.json'))).release:'';
const products=[501,502,503,504,505,506,507].map((id,i)=>({id,module:id===503?'vendor_custom':id===507?'mf_dcim':[502,504,505].includes(id)?'idcsmart_common':'mf_cloud',name:['云产品','通用周期产品','第三方产品','免费产品','一次性产品','延迟购买栏模块','DCIM 产品'][i],price:'12.00',cycle:'月',description:'<p>隔离示例配置</p>',product_group_id:301,product_group_id_first:300,hidden:0,stock_control:0}));
const report={status:'running',checks:[],errors:[],blocked:[],console:[],mockedQuotes:[]},browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const check=(ok,label)=>{assert.ok(ok,label);report.checks.push(label);fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2))};
let page;
const json=(route,data)=>route.fulfill({json:{status:200,msg:'操作成功',data}});
function moduleContent(id,mobile){
 const common=[502,504,505].includes(id),native=id===503;
 const styles='<style>.fixture-main{min-height:1100px;padding:16px;box-sizing:border-box}.fixture-module{font-size:14px}.fixture-module .f-order,.fixture-module .order-right{padding:16px;box-sizing:border-box}.fixture-module button{padding:10px}.fixture-module select{height:36px;max-width:100%}</style>';
 const controls='<p>原生价格与购买控件</p><button type="button" @click="bought++">原生订购 {{bought}}</button>';
 const choice='<el-select class="fixture-module-choice" v-model="fixtureChoice"><el-option label="配置 A" value="a"></el-option><el-option label="配置 B" value="b"></el-option></el-select>';
 const body=common?'<div class="common-config"><div class="common-box"><main class="fixture-main">通用配置'+choice+'</main><div class="order-right">'+controls+'</div></div></div>':'<main class="main-card fixture-main">商品配置'+choice+'</main>'+(id===506?'':'<div class="f-order">'+controls+'</div>');
 const conditional='<div class="el-form-item fixture-conditional" v-show="fixtureVisible">条件字段提示</div><label class="el-form-item__label fixture-conditional" v-show="fixtureVisible">条件标题</label><div class="image-box fixture-conditional" v-show="fixtureVisible">条件镜像</div><div class="image-ul fixture-conditional" v-show="fixtureVisible">条件镜像列表</div><div class="el-radio-group fixture-conditional" v-show="fixtureVisible"><label class="el-radio"><span class="el-radio__label">条件选项</span></label></div><table class="el-table__body"><tbody><tr class="el-table__row fixture-conditional" v-show="fixtureVisible"><td>条件型号</td></tr><tr class="el-table__row"><td class="fixture-conditional" v-show="fixtureVisible">条件列</td></tr></tbody></table>';
 return styles+'<div class="template fixture-module '+(native?'third-party-module':(mobile?(id===507?'m-dcim-m':'m-cloud-m'):''))+'" data-id="'+id+'">'+body+conditional+'</div><script src="/fixture/cart-rail-module.js"></scr'+'ipt>';
}
function moduleScript(){
 return '(()=>{const id=Number(document.getElementsByClassName("template")[0].dataset.id),common=[502,504,505].includes(id),native=id===503;const data=common?{custom_cycles:[],curCycle:0,pay_type:id===504?"free":id===505?"onetime":"recurring_prepayment",orderData:{qty:1},basicInfo:{allow_qty:1},totalPrice:id===504?0:id===505?99:12,original_price:12,dataLoading:false,bought:0}:{cycleList:[],params:{duration_id:""},qty:1,calcTotalPrice:0,totalPrice:0,loadingPrice:false,preview:[],bought:0};data.fixtureChoice="a";data.fixtureVisible=false;const methods=native?{}:common?{addCart(){this.bought++},buyNow(){this.bought++},async changeConfig(){const r=await Axios.post("/product/"+id+"/config_option",{qty:this.orderData.qty});this.totalPrice=r.data.data.price_total},changeCycle(c,i){this.curCycle=i;return this.changeConfig()}}:{handlerCart(){this.bought++},submitOrder(){this.bought++},changeCart(){this.bought++},changeDuration(){},changQty(){}};window.fixtureVM=new Vue({el:document.getElementsByClassName("template")[0],data,methods,watch:common?{custom_cycles(){if(this.custom_cycles.length)this.changeConfig()}}:{},mounted(){if(common&&this.pay_type!=="recurring_prepayment")this.changeConfig()}});})();';
}
try{
 for(const width of (process.env.CRA1_RAIL_TEST_WIDTHS||'1440,1025,1024,900,768,390,360,320').split(',').map(Number)){
  const mobile=width<=390;
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:1000},reducedMotion:'reduce',...(mobile?{isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'}:{})});
  let moduleReads = 0;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(['data:','blob:'].includes(u.protocol))return route.continue();
   if(u.origin!==origin)return route.abort();
   // These fixtures replace products, not unrelated installed add-on business data.

   if(shellProduct && p==='/cart/goods.htm' && /^50[1-7]$/.test(u.searchParams.get('id')) && u.searchParams.get('id')!=='503'){
    const product=products.find(item=>item.id===Number(u.searchParams.get('id')));
    const shell=new URL(u);shell.searchParams.set('id',shellProduct);
    const response=await route.fetch({url:shell.href});
    const markup=(await response.text()).replace(/data-cra1-config-product="\d+"/,'data-cra1-config-product="'+product.id+'"')
      .replace(/data-module="[^"]+"/,'data-module="'+product.module+'"').replace(/data-switch-products="1"/,'data-switch-products="0"');
    assert.ok(markup.includes('data-cra1-config-product="'+product.id+'"'));
    return route.fulfill({response,body:markup});
   }
   if(p==='/cra1-shared/snapshot.php')return json(route,{content:{goodslist:{config_panel:{default_open:true},default_selection:{product_id:0}}}});
   if(p==='/cra1-shared/announcements.php')return json(route,{items:[]});
   // Integrated common products become ready only after their native quote
   // method finishes. Complete that contract locally, never at the test site.
   if(req.method()==='POST'&&/^\/console\/v1\/product\/(502|504|505)\/config_option$/.test(p)){
    const id=Number(p.split('/')[4]);report.mockedQuotes.push({path:p,body:req.postDataJSON()});
    return json(route,{price_total:id===504?0:id===505?99:12,price:id===504?0:id===505?99:12});
   }
   if(!['GET','HEAD','OPTIONS'].includes(req.method())){report.blocked.push({path:p,method:req.method()});return route.fulfill({json:{status:400,msg:'隔离测试不提交业务操作'}})}
   // The official fallback header owns these reads as well as the product template.
   if(p==='/console/v1/common')return json(route,{website_name:'隔离演示',currency_prefix:'¥',currency_suffix:'',cart_change_product:0,custom_fields:{before_settle:0},lang_home_open:0});
   if(p==='/console/v1/account')return json(route,{account:{id:999,username:'隔离测试'},custom_fields:[]});
   if(p==='/console/v1/menu')return json(route,{list:[],menu:[]});
   if(p==='/console/v1/presale_consult/config')return json(route,{presale_consult:0,config:{}});
   if(p.includes('/event_promotion/'))return route.fulfill({json:{status:200,msg:'操作成功',list:[],data:{list:[],event_promotion:[],count:0}}});
   if(p==='/console/v1/product/group/first')return json(route,{list:[{id:300,name:'测试产品'}]});
   if(p==='/console/v1/product/group/second')return json(route,{list:[{id:301,name:'商品配置',type:'normal',description:''}]});
   if(p==='/console/v1/product')return json(route,{list:Number(u.searchParams.get('page')||1)>1?[]:products,count:products.length});
   const detail=/^\/console\/v1\/product\/(50[1-7])$/.exec(p);
   if(detail)return json(route,{product:products.find(x=>x.id===Number(detail[1]))});
   if(p==='/console/v1/cart')return json(route,{list:[],count:0});
   const config=/^\/console\/v1\/product\/(50[1-7])\/config_option$/.exec(p);
   if(config){moduleReads++;const id=Number(config[1]);return json(route,{module:id===503?'vendor_custom':id===507?'mf_dcim':[502,504,505].includes(id)?'idcsmart_common':'mf_cloud',content:moduleContent(id,mobile)});}
   if(p==='/fixture/cart-rail-module.js'||p==='/plugins/server/mf_cloud/template/clientarea/mobile/cloud/js/mf_cloud.js')return route.fulfill({contentType:'text/javascript',body:moduleScript()});
   if(stage&&/\.(?:js|css|woff2?|svg|png|webp)$/.test(p)){
    const file=path.join(stage,'public',p.replace(/\/releases\/[^/]+\//g,'/releases/'+release+'/'));
    if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   }
   return route.continue();
  });
  page=await context.newPage();page.setDefaultTimeout(20000);page.on('console',m=>{if(['error','warning'].includes(m.type()))report.console.push(m.text())});page.on('pageerror',e=>report.errors.push({message:e.message,stack:e.stack,url:page.url()}));
  if (width > 1024) {
   await page.goto(origin+'/cart/goodsList.htm?fpg_id=300&spg_id=301', {waitUntil:'domcontentloaded'});
   await page.locator('a.cl-configure').first().waitFor();
   check(moduleReads===0 && await page.locator('.cl-config-frame,.cq-summary').count()===0, 'desktop lists products before choosing any module '+width);
  if(width===1440){
   const links=await page.evaluate(origin=>{
    const html=document.querySelector('.template').__vue__.sanitizeHtml(`<p><a href="${origin}/description">介绍</a><img src="${origin}/description.png"><a href="javascript:alert(1)" onclick="alert(1)">无效链接</a></p>`);
    const template=document.createElement('template');template.innerHTML=html;
    return {href:template.content.querySelector('a').getAttribute('href'),src:template.content.querySelector('img').getAttribute('src'),unsafe:template.content.querySelectorAll('[onclick],a[href^="javascript:"]').length};
   },origin);
   check(links.href===origin+'/description'&&links.src===origin+'/description.png','ordinary HTTP product descriptions retain their image and link URLs');
   check(links.unsafe===0,'description URL compatibility still removes executable links and handlers');
  }
   for (const id of [501,502,507,503]) {
    await page.locator('a.cl-configure[href$="id='+id+'"]').click();
    await page.waitForURL(url => url.pathname==='/cart/goods.htm' && url.searchParams.get('id')===String(id));
    if (id===503) {
      await page.waitForFunction(()=>Boolean(window.fixtureVM));
      check(await page.locator('.cl-config-frame,.cq-summary').count()===0,'third-party standalone page owns its controls '+width);
      const action=page.getByRole('button',{name:'原生订购 0',exact:true});await action.click();
      check(await page.getByRole('button',{name:'原生订购 1',exact:true}).isVisible(),'native third-party action works '+width);
    } else {
      await page.locator('aside.cq-summary').waitFor();
      const module=page.frameLocator('.cq-frame');
      await module.locator('.fixture-main').waitFor();
      const right=await page.locator('.cq-summary').boundingBox(),left=await page.locator('.cq-options').boundingBox();
      check(right.x>=left.x+left.width && Math.abs(right.y-left.y)<2,'standalone calculator occupies a separate right column '+id+'/'+width);
      check(await page.locator('.cq-summary').count()===1,'one standalone calculator '+id+'/'+width);
    }
    await page.goBack();
    await page.locator('a.cl-configure').first().waitFor();
   }
   await context.close();
   continue;
  }
  await page.goto(origin+'/cart/goodsList.htm?fpg_id=300&spg_id=301',{waitUntil:'domcontentloaded',timeout:60000});
  const choose=async id=>{
    if(new URL(page.url()).pathname==='/cart/goods.htm')await page.goBack({waitUntil:'domcontentloaded'});
    await page.locator('.cl-goods-grid a.cl-configure[href$="id='+id+'"]').click();
    await page.waitForURL(url=>url.pathname==='/cart/goods.htm' && url.searchParams.get('id')===String(id));
  };
  await choose(501);
  const wait=async(id,availability)=>{
   await page.waitForFunction(({id,availability})=>{const v=document.querySelector('.template')?.__vue__;return v&&v.selectedProductId===id&&v.configState==='ready'&&v.railState==='bridged'&&v.railAvailability===availability},{id,availability});
  };
  const frame=()=>page.frames().find(f=>new URL(f.url()).pathname==='/cart/goods_embed.htm')||page.mainFrame();
  await wait(501,'loading');
  const conditions=frame().locator('.fixture-conditional');
  const allConditionsVisible=async expected=>{for(const control of await conditions.all()){if(await control.isVisible()!==expected)return false}return true};
  check(await allConditionsVisible(false),'native conditional fields, images, options and columns remain hidden '+width);
  await frame().evaluate(()=>{fixtureVM.fixtureVisible=true;return fixtureVM.$nextTick()});
  check(await allConditionsVisible(true),'native conditional controls can become visible '+width);
  await frame().evaluate(()=>{fixtureVM.fixtureVisible=false;return fixtureVM.$nextTick()});
  check(await allConditionsVisible(false),'native conditional controls hide again after settings change '+width);
  const rail=page.locator('.cq-summary');
  const phone=width<768, dock=page.locator('.cq-phone-dock');
  const primary=phone ? dock.locator('.cq-dock-buy') : rail.locator('.cq-primary');
  const add=phone ? dock.locator('.cq-phone-add') : rail.locator('.cq-actions .cq-secondary');
  const openQuote=async()=>{if(await page.locator('.cq-dock').count() && !await rail.isVisible()) await page.locator('.cq-trigger').click();};
  const closeQuote=async()=>{if(await rail.locator('.cq-close').isVisible()) await rail.locator('.cq-close').click();};
  await openQuote();
  await rail.waitFor({state:'visible'});
  check(await rail.isVisible(),'one calculator remains visible before periods '+width);
  check(await primary.isDisabled(),'pending periods disable purchase '+width);
  check((await rail.innerText()).includes('待计算')&&!(await rail.innerText()).includes('0.00'),'unconfirmed initial zero is not displayed '+width);
  check(await frame().evaluate(()=>getComputedStyle(document.querySelector('.f-order,.botton-buy-btn')).display==='none'),'native bottom bar stays hidden while the known module waits '+width);
  await frame().evaluate(()=>{fixtureVM.cycleList=[{id:1,name:'月付'},{id:2,name:'年付'}];fixtureVM.params.duration_id=1;fixtureVM.calcTotalPrice=76;fixtureVM.totalPrice=76;});
  await wait(501,'ready');check(await primary.isEnabled()&&/76(?:\.00)?/.test(await rail.innerText()),'late periods restore real price and purchase without reload '+width);
  {
   if(phone){
    await closeQuote();
    const cycle=dock.locator('.cq-phone-period'), quantity=dock.getByRole('textbox',{name:'购买数量'});
    const checkFormEnd = async label => {
      await page.waitForFunction(() => {
        window.scrollTo({top:document.scrollingElement.scrollHeight,behavior:'instant'});
        const frame=document.querySelector('iframe.cq-frame'), bar=document.querySelector('.cq-phone-dock');
        const form=frame.getBoundingClientRect(), dock=bar.getBoundingClientRect();
        return form.bottom<=dock.top && document.elementFromPoint(form.x+form.width/2,form.bottom-2)===frame;
      });
      check(true,label+' '+width);
    };
    await checkFormEnd('the bottom of the configuration is reachable above checkout');
    const listLink=page.locator('.cq-page-toolbar .cgs-list');
    check(await listLink.isVisible() && (await listLink.getAttribute('href')) === '/cart/goodsList.htm',
      'sticky toolbar retains the product list link '+width);
    await quantity.fill('0');
    await dock.getByRole('alert').waitFor();
    await checkFormEnd('the entire form remains reachable with a taller checkout validation message');
    await quantity.fill('1');
    await dock.getByRole('alert').waitFor({state:'hidden'});
    const before=await Promise.all([dock.boundingBox(),primary.boundingBox(),quantity.boundingBox()]);
    await cycle.click();
    const picker=page.getByRole('radiogroup',{name:'选择购买周期'});
    const after=await Promise.all([dock.boundingBox(),primary.boundingBox(),quantity.boundingBox()]);
    check((await picker.boundingBox()).y < before[0].y && before.every((box,i)=>box.y===after[i].y),'phone periods open upwards and preserve checkout position '+width);
    await picker.getByRole('radio',{name:/年付/}).check();
   }else{
   await rail.locator('.el-select').scrollIntoViewIfNeeded();
   const before=await Promise.all([rail.boundingBox(),rail.locator('.cq-primary').boundingBox(),rail.locator('.el-input-number').boundingBox()]);
   await rail.locator('.el-select').click();
   await page.locator('.cq-period-menu:visible').waitFor();
   const after=await Promise.all([rail.boundingBox(),rail.locator('.cq-primary').boundingBox(),rail.locator('.el-input-number').boundingBox()]);
   check(before.every((box,index)=>!box || (box.y===after[index].y && box.height===after[index].height)), 'period overlay does not move the calculator, quantity or purchase button '+width);
   await page.locator('.cq-period-menu:visible').getByText('年付',{exact:true}).click();
   }
   await page.waitForFunction(()=>document.querySelector('.cl-config-frame').contentWindow.fixtureVM.params.duration_id===2);check(true,'duration selection reaches the native module '+width);
  }
  check(await page.evaluate(()=>!window.fixtureVM&&!window.__cloudMobileVm),'module stays inside its own document '+width);
  if(width<=768){
   await closeQuote();
   await frame().locator('.fixture-module-choice').click();
   const dropdown=frame().locator('.el-select-dropdown:visible');await dropdown.waitFor();
   check(await frame().evaluate(()=>{const input=document.querySelector('.fixture-module-choice').getBoundingClientRect(),popup=[...document.querySelectorAll('.el-select-dropdown')].find(e=>getComputedStyle(e).display!=='none'),r=popup.getBoundingClientRect();return getComputedStyle(popup).position!=='fixed'&&Math.min(Math.abs(r.top-input.bottom),Math.abs(input.top-r.bottom))<24&&r.left>=-1&&r.right<=innerWidth+1}),'embedded configuration dropdown stays next to its control '+width);
   await dropdown.getByText('配置 B',{exact:true}).click();
   check(await frame().evaluate(()=>fixtureVM.fixtureChoice==='b'),'embedded configuration option is selectable '+width);
  }
  await openQuote();
  await frame().evaluate(()=>{fixtureVM.hasDiscount=true;fixtureVM.preview=[{name:'配置',value:'2 核 / 4 GB / 50 GB / 10 Mbps'}]});
  await rail.locator('.cq-coupon input').fill('EXAMPLE');
  check(await rail.locator('.cq-details').getByText('2 核 / 4 GB / 50 GB / 10 Mbps').isVisible(),'module breakdown is visible with coupon enabled '+width);
  if (saveScreenshots) await page.screenshot({path:path.join(out,'calculator-'+width+'.png')});
  await frame().evaluate(()=>{fixtureVM.cycleList=[];fixtureVM.params.duration_id='';});await wait(501,'loading');
  check(await primary.isDisabled() && await rail.locator('.cq-details').getByText('2 核 / 4 GB / 50 GB / 10 Mbps').isVisible(),
    'temporary period reload retains the previous details and disables purchase '+width);
  check(!/76(?:\.00)?/.test(await rail.innerText()),'pending periods withhold the previous price '+width);
  await wait(501,'unavailable');
  check(await page.evaluate(()=>{
    const vm=document.querySelector('.template').__vue__;
    return vm.railDurations.length===0 && vm.railDurationId==='' && vm.railPreview.length===0;
  }) && await primary.isDisabled(),'unavailable periods clear the previous selection and details and disable purchase '+width);
  await frame().evaluate(()=>{fixtureVM.cycleList=[{id:1,name:'月付'}];fixtureVM.params.duration_id=1;fixtureVM.calcTotalPrice=0;fixtureVM.totalPrice=0;});await wait(501,'ready');
  check(await primary.isEnabled()&&await page.evaluate(()=>Number(document.querySelector('.template').__vue__.railPrice.calcText)===0),'confirmed free quote works normally '+width);
  {
   await closeQuote();await choose(502);await wait(502,'loading');await openQuote();check(await rail.isVisible(),'common recurring module also retains its calculator while periods load '+width);
   await frame().evaluate(()=>{fixtureVM.custom_cycles=[{id:91,name:'月付'}];});await wait(502,'ready');check(await primary.isEnabled(),'common period index zero is selectable '+width);
   for(const id of [504,505]){await closeQuote();await choose(id);await wait(id,'ready');await openQuote();check(await rail.locator('.el-select').count()===0 && (!phone || await dock.locator('button.cq-phone-period').count()===0) && await primary.isEnabled(),'native '+(id===504?'free':'one-time')+' pricing does not need recurring periods '+width);}
  }
  await closeQuote();await choose(506);await wait(506,'loading');await openQuote();
  check(await rail.isVisible()&&await primary.isDisabled(),'conditional native order markup does not remove the waiting calculator '+width);
  await frame().evaluate(()=>{fixtureVM.cycleList=[{id:1,name:'月付'}];fixtureVM.params.duration_id=1;fixtureVM.calcTotalPrice=76;fixtureVM.totalPrice=76;});await wait(506,'ready');
  check(await primary.isEnabled(),'late periods restore a module without native order markup '+width);
  await closeQuote();await choose(507);await wait(507,'loading');await openQuote();
  check(await page.locator('.cl-config-frame').count()===1&&await rail.isVisible(),'DCIM retains the integrated configurator '+width);
  await frame().evaluate(()=>{fixtureVM.cycleList=[{id:1,name:'月付'}];fixtureVM.params.duration_id=1;fixtureVM.calcTotalPrice=88;fixtureVM.totalPrice=88;});await wait(507,'ready');
  check(await primary.isEnabled()&&/88(?:\.00)?/.test(await rail.innerText()),'DCIM quote and purchase controls stay available '+width);
  if(phone) await closeQuote();
  await add.click();
  await frame().waitForFunction(()=>fixtureVM.bought===1);
  check(true,'DCIM add-to-cart control reaches the original module '+width);
  await choose(503);await page.waitForURL('**/cart/goods.htm?id=503');
  await page.waitForFunction(()=>!!window.fixtureVM);
  check(await page.locator('.cq-summary,.cq-trigger').count()===0,'unknown module keeps its own purchase UI without a duplicate calculator '+width);
  const button=frame().getByRole('button',{name:'原生订购 0',exact:true});await button.click();check(await frame().getByRole('button',{name:'原生订购 1',exact:true}).isVisible(),'unknown native purchase control remains live in the fixture '+width);
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'catalog does not overflow horizontally '+width);
  await context.close();
 }
 check(report.errors.length===0,'no unhandled JavaScript errors');report.status='passed';
}catch(error){report.status='failed';report.error=error.stack;if(page&&!page.isClosed())report.diagnostics=await page.evaluate(()=>({viewport:innerWidth,events:window.__railEvents,classes:document.documentElement.className,htmlTheme:document.documentElement.dataset.cra1Theme,state:Object.fromEntries(['selectedProductId','configState','railState','railAvailability','first_group_list','select_second_obj','isNormal','viewportW','isMobileCart','cartConfigReady','goodSLoading','catalogError','configErrorText'].map(k=>[k,document.querySelector('.template')?.__vue__?.[k]])),elements:[...document.querySelectorAll('.cq-summary,.cq-trigger,.cl-shop,.cl-config-frame,.cq-layout')].map(e=>({tag:e.tagName,cls:e.className,style:e.getAttribute('style'),computed:{display:getComputedStyle(e).display,visibility:getComputedStyle(e).visibility,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height},parents:[e.parentElement,e.parentElement?.parentElement].filter(Boolean).map(a=>({cls:a.className,display:getComputedStyle(a).display}))})),styles:[...document.styleSheets].map(s=>s.href),resources:performance.getEntriesByType('resource').filter(r=>/\.(?:css|js)$/.test(r.name)).map(r=>({url:r.name,bytes:r.decodedBodySize}))})).catch(()=>({}));if(page&&!page.isClosed())if (saveScreenshots) await page.screenshot({path:path.join(out,'failure.png'),fullPage:true});process.exitCode=1;}
finally{fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));await browser.close();console.log(JSON.stringify({status:report.status,checks:report.checks.length,error:report.error}));}
