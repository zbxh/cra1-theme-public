import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const root = new URL('../../', import.meta.url)
const source = file => fs.readFileSync(new URL(file, root), 'utf8')
const errorSource = source('public/cra1-shared/src/errors.js')
const requestSource = source('public/cra1-shared/src/request.js')
function errors() { const env={}; vm.runInNewContext(errorSource, env); return env.CRA1Shared.Errors.message }
const msg = errors()
test('operator instructions become customer actions without losing account or product validation',()=>{
  assert.equal(msg({data:{status:400,msg:'请联系管理员配置支付网关'}}),'当前支付方式暂不可用，请稍后再试或联系客服')
  assert.equal(msg('请在管理后台启用插件'),'这项服务暂时无法使用。如需帮助，请联系客服')
  for(const reason of ['请先配置安全组','请联系主账号管理员授权','API 密钥格式不正确','插件未启用']) assert.equal(msg(reason),reason)
})
for (const value of [
  '余额不足，请先充值', '验证码错误，请重新输入', '当前账号无权执行此操作',
  '密码必须包含大写字母、小写字母和数字，长度为 8 至 32 位',
  'IP 地址格式不正确', 'VPC 网络不支持此操作', '商品库存不足',
  '邮箱已被使用', '配置已变化，请重新确认', '操作密码错误',
]) test('preserves actionable business reason: '+value,()=>assert.equal(msg({data:{status:400,msg:value}}),value))

for (const value of [
  '魔方云返回：请求失败', '智简魔方内部错误', 'SQLSTATE[HY000]: failed',
  '数据库请求失败，表 host 不存在', 'PDOException: path /internal/private',
  '错误位于 /www/wwwroot/fixture/private.php', '服务错误 /etc/fixture.key',
  '错误 C:\\private\\fixture.php', '错误：internal.php:42',
  '上游地址 https://provider.invalid/private?token=secret 返回错误',
  '服务 192.0.2.1 暂不可用', '请求错误 password=fixture-secret',
  '<img src=x onerror=alert(1)>操作失败', '{"msg":"私有诊断"}',
  'TypeError: Cannot read properties of undefined', 'Network Error',
  '未知错误\nStack trace: fixture', '异常\u202ephp.private',
  '异常\u0000诊断', '长'.repeat(241), '', null, {}, [],
]) test('hides diagnostic: '+JSON.stringify(value).slice(0,65),()=>assert.equal(msg(value),'操作暂时无法完成，请稍后重试或联系客服'))

test('timeout, cancellation, HTTP failures and nested Axios errors have safe distinct messages',()=>{
 assert.match(msg({code:'TIMEOUT'},{method:'POST'}),/避免重复提交/)
 assert.match(msg({code:'ECONNABORTED'},{method:'GET'}),/超时/)
 assert.match(msg({code:'ERR_NETWORK'}),/检查网络/)
 assert.equal(msg({response:{data:{status:400,msg:'余额不足'}}}),'余额不足')
 assert.equal(msg({status:500,msg:'私有诊断'}),'服务暂时不可用，请稍后重试或联系客服')
 assert.equal(msg({status:401,msg:'私有诊断'}),'登录已失效，请重新登录')
 assert.equal(msg({status:429}),'操作过于频繁，请稍后重试')
 assert.equal(msg({name:'AbortError'}),'请求已取消')
})

function requestFixture(body, status=200) {
 const env={setTimeout,clearTimeout,AbortController,FormData,URLSearchParams,CustomEvent,
   fetch:async()=>({status,ok:status>=200&&status<300,text:async()=>JSON.stringify(body)}),
   location:{pathname:'/account.htm',href:'/account.htm',search:''},
   localStorage:{getItem:()=>'',removeItem(){}},sessionStorage:{setItem(){}},
   document:{dispatchEvent(){}},
 }
 env.window=env;env.self=env;env.top=env
 vm.runInNewContext(errorSource,env);vm.runInNewContext(requestSource,env)
 return env
}
for (const body of [null,[],42,'incorrect',{}, {data:{}}]) test('malformed API envelope is rejected: '+JSON.stringify(body),async()=>{
 const env=requestFixture(body)
 await assert.rejects(env.CRA1Shared.Request.request('/account'),e=>e.code==='BAD_RESPONSE')
})
test('diagnostics cannot survive in either shared error message or legacy data.msg',async()=>{
 const env=requestFixture({status:400,msg:'魔方云连接失败 /www/private.php',message:'SQLSTATE[HY000]'})
 await assert.rejects(env.CRA1Shared.Request.request('/account'),e=>{
   assert.equal(e.message,msg(null));assert.equal(e.data.msg,e.message);assert.equal(e.data.message,e.message);return true
 })
})
test('even malformed HTTP401 triggers login routing with safe legacy data.msg',async()=>{
 for(const body of [null,[],{msg:'私有诊断'}]){
  const env=requestFixture(body,401)
  await assert.rejects(env.CRA1Shared.Request.request('/account'),e=>e.status===401&&e.data.msg==='登录已失效，请重新登录')
  assert.equal(env.location.href,'/login.htm')
 }
})

function axiosFixture() {
 const interceptors={request:{use(f,r){this.fulfilled=f;this.rejected=r}},response:{use(f,r){this.fulfilled=f;this.rejected=r}}}
 const instance={defaults:{},interceptors};const redirects=[],stored=new Map()
 const env={URLSearchParams,axios:{create:()=>instance},localStorage:{setItem:(k,v)=>stored.set(k,v)}}
 env.window={location:{search:'',pathname:'/home.htm',href:'/home.htm'},CRA1Shared:{Request:{headers:()=>({}),getToken:()=>'fixture',unauthorized:o=>redirects.push(o)}}}
 vm.runInNewContext(errorSource,env.window)
 vm.runInNewContext(source('public/cra1-shared/src/v10-axios.js'),env)
 return{env,instance,redirects,stored,ok:interceptors.response.fulfilled,fail:interceptors.response.rejected}
}
function ticketFixture() {
 const f=axiosFixture(),created=[],card={children:[],replaceChildren(...nodes){this.children=nodes}}
 f.env.window.location.pathname='/plugin/27/ticketDetails.htm';f.env.window.location.search='?id=42'
 f.env.window.document={querySelector:()=>card,createElement(tag){const n={tag,style:{},children:[],setAttribute(){},append(...nodes){this.children.push(...nodes)}};created.push(n);return n}}
 return {...f,created,card}
}
test('native certification navigation outcomes reach their existing consumer only on its own read page',async()=>{
 const f=axiosFixture()
 f.env.window.location.pathname='/plugin/71/authentication_thrid.htm'
 f.env.window.document={documentElement:{getAttribute:()=>JSON.stringify([{id:71,name:'IdcsmartCertification'}])}}
 for(const [url,data] of [['/certification/auth',{code:10000}],['/console/v1/certification/auth',{code:10001}],['certification/status',{}]]){
  const response={status:200,config:{method:'get',url},data:{status:400,data}}
  assert.equal(await f.ok(response),response)
 }
 for(const [method,url,data] of [['post','/certification/auth',{code:10000}],['get','/certification/auth',{code:99999}],['get','/account',{code:10000}]]){
  await assert.rejects(f.ok({status:200,config:{method,url},data:{status:400,data}}))
 }
 f.env.window.location.pathname='/plugin/72/authentication_thrid.htm'
 await assert.rejects(f.ok({status:200,config:{method:'get',url:'/certification/auth'},data:{status:400,data:{code:10000}}}))
})
test('native missing ticket asks for a browser refresh without a retry button or active reply form',async()=>{
 const f=ticketFixture(),response={status:200,config:{method:'get',url:'/ticket/42'},data:{status:400,msg:'SQLSTATE[HY000] /private/secret'}}
 assert.equal(await f.ok(response),response)
 assert.equal(f.card.children.length,1)
 assert.equal(f.created.find(n=>n.tag==='h2').textContent,'工单内容暂时无法加载，请刷新重试')
 assert.equal(f.created.some(n=>n.tag==='button'),false)
 assert.equal(f.created.some(n=>n.textContent?.includes('SQLSTATE')),false)
 assert.equal(f.created.find(n=>n.tag==='a').href,'ticket.htm')
})
test('native ticket refresh failures keep valid content and writes still reject',async()=>{
 const f=ticketFixture(),config={method:'get',url:'/console/v1/ticket/42'}
 await f.ok({status:200,config,data:{status:200,data:{ticket:{id:42}}}})
 await f.ok({status:200,config,data:{status:400,msg:'暂不可用'}})
 assert.equal(f.card.children.length,0)
 await assert.rejects(f.ok({status:200,config:{method:'post',url:'/ticket/42'},data:{status:400,msg:'提交失败'}}))
 await assert.rejects(f.ok({status:200,config:{method:'get',url:'/ticket/43'},data:{status:400,msg:'读取失败'}}))
})
test('legacy network and business errors remain local with stable error.data.msg',async()=>{
 const f=axiosFixture()
 for(const status of [400,403,409,500,503]){
  await assert.rejects(f.ok({status:200,config:{},data:{status,msg:'SQLSTATE[HY000]'}}),e=>e.data.status===status&&e.message===e.data.msg&&!e.message.includes('SQLSTATE'))
 }
 await assert.rejects(f.fail({code:'ERR_NETWORK',message:'Network Error',config:{}}),e=>e.data.msg.includes('检查网络'))
 assert.equal(f.redirects.length,0);assert.equal(f.env.window.location.href,'/home.htm')
})
test('legacy401 retains unauthorized token; success and rule cache keep the original shape',async()=>{
 const f=axiosFixture(),res={status:200,config:{__cra1Token:'expired-fixture'},data:{status:401,msg:'private'}}
 await assert.rejects(f.ok(res));assert.equal(f.redirects[0].token,'expired-fixture')
 const ok={status:200,config:{},data:{status:200,rule:['fixture']}}
 assert.equal(await f.ok(ok),ok);assert.equal(f.stored.get('menuList'),'["fixture"]')
})
test('legacy security challenges are delegated before error normalization',async()=>{
 const f=axiosFixture(),challenge={status:400,data:{operate_password:1}},marker={status:'verified'}
 f.env.window.CRA1Shared.Security={setup:()=>false,challenge:r=>r.data?.operate_password===1,perform:async value=>{assert.equal(value,challenge);return marker}}
 assert.equal(await f.ok({status:200,data:challenge,config:{}}),marker)
})
test('native flat activity responses keep their contract only on the known product GET endpoint',async()=>{
 const f=axiosFixture(),data={list:[],addon_event_promotion_does_not_participate:'bottom'}
 const good={status:200,config:{url:'/event_promotion/product/4/event_promotion',method:'get'},data}
 assert.equal(await f.ok(good),good);assert.equal(good.data.status,undefined)
 for(const config of [{url:'/account',method:'get'},{url:'/event_promotion/product/4/event_promotion',method:'post'}]){
  await assert.rejects(f.ok({status:200,config,data:{...data}}))
 }
 await assert.rejects(f.ok({...good,data:{status:400,msg:'SQLSTATE[HY000]',...data}}))
 await assert.rejects(f.ok({...good,data:{list:null,addon_event_promotion_does_not_participate:'bottom'}}))
})

function websiteFixture(get) {
 const components={},listeners={}
 const document={title:'详情',addEventListener:(name,fn)=>{listeners[name]=fn}}
 const window={location:{search:'?id=9',pathname:'/news-details.html'},matchMedia:()=>({matches:true}),addEventListener(){},__CRA1_RUNTIME__:{features:{news:true,announcement:true,help:true}}}
 const env={document,window,API:{get},Alpine:{data:(name,factory)=>{components[name]=factory},store(){}},setTimeout,clearTimeout,setInterval,clearInterval,URLSearchParams}
 vm.runInNewContext(source('public/cra1-shared/theme-sources/website/app.js'),env);listeners['alpine:init']()
 window.cra1AnimateListIn=()=>{}
 return components
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,0))
test('news list distinguishes unavailable from empty, retries and ignores stale replies',async()=>{
 const pending=[],components=websiteFixture(()=>new Promise((resolve,reject)=>pending.push({resolve,reject})))
 const page=components.contentList();page.$nextTick=fn=>fn();page.$refs={}
 page.initEndpoint('/news');pending[0].reject(new Error('private'));await settle()
 assert.equal(page.loadFailed,true);assert.equal(page.loading,false)
 page.load();pending[1].resolve({list:[]});await settle();assert.equal(page.loadFailed,false)
 page.load();page.load();pending[3].resolve({list:[{id:2}],count:1});await settle();pending[2].reject(new Error('late'));await settle()
 assert.equal(page.items[0].id,2);assert.equal(page.loadFailed,false)
})
test('detail outages do not claim deletion; retry recovers and404 remains missing',async()=>{
 let action=()=>Promise.reject(new Error('private'))
 const page=websiteFixture(()=>action()).contentDetail()
 page.initEndpoint('/news','新闻详情');await settle();assert.equal(page.loadFailed,true);assert.equal(page.notFound,false)
 action=()=>Promise.resolve({news:{id:9,title:'fixture'}});page.retry();await settle();assert.equal(page.loadFailed,false);assert.equal(page.item.id,9)
 action=()=>Promise.reject({status:404});page.retry();await settle();assert.equal(page.notFound,true);assert.equal(page.loadFailed,false)
})

test('native read failures keep actionable Chinese reasons while writes retain business validation',async()=>{
 const f=axiosFixture()
 for(const error of [{code:'ERR_NETWORK',message:'Network Error'},{code:'ECONNABORTED',message:'timeout'}, {response:{status:503,data:{msg:'SQLSTATE[HY000]'}}}]){
  await assert.rejects(f.fail({...error,config:{method:'get',url:'/host/20/specific_info'}}),e=>e.data.msg===(error.code==='ERR_NETWORK'?'网络连接暂时中断，请检查网络后重试':error.code==='ECONNABORTED'?'等待响应超时，请稍后重试':'内容暂时无法加载，请刷新重试或联系客服'))
 }
 await assert.rejects(f.ok({status:200,config:{method:'get',url:'/host/20'},data:{status:400,msg:'读取失败'}}),e=>e.data.msg==='读取失败')
 await assert.rejects(f.ok({status:200,config:{method:'post',url:'/product/settle'},data:{status:400,msg:'商品库存不足'}}),e=>e.data.msg==='商品库存不足')
 for(const [status,message] of [[401,'登录已失效，请重新登录'],[403,'当前账号无权执行此操作'],[429,'操作过于频繁，请稍后重试']]){
  await assert.rejects(f.ok({status:200,config:{method:'get',url:'/account'},data:{status,msg:message}}),e=>e.data.msg===message)
 }
})


test('renewal, order and payment write timeouts never encourage duplicate submission',async()=>{
 for(const [path,needle]of[['/host/42/renew','续费'],['/product/settle','订单'],['/pay','付款']]){
  assert.match(msg({code:'TIMEOUT'},{method:'POST',path}),new RegExp(needle))
  assert.match(msg({code:'ERR_NETWORK'},{method:'POST',path}),/避免重复/)
  assert.match(msg({status:503},{method:'POST',path}),/尚未确认/)
 }
 assert.match(msg({status:503},{method:'GET',path:'/configoption/price'}),/重新报价/)
 assert.match(msg({status:503},{method:'GET',path:'/product/2/configoption'}),/商品配置/)
 for(const status of[403,404])assert.equal(msg({status},{path:'/order/42'}),'订单不存在或你无权查看，请到订单列表确认')
})
test('shared failed envelopes recursively remove diagnostics while retaining verification booleans',async()=>{
 const env=requestFixture({status:400,msg:'余额不足',data:{operate_password:1,verify_code:1,security_verification:{kind:'native_code',methods:[{value:'email_code',label:'邮箱验证码'}]},trace:'private',password:'fixture-secret',secret:'fixture-secret',private_key:'fixture-secret',note:'runtime/private.key',child:{debug:'private',note:'/runtime/private.key',error_detail:'private',msg:'SQLSTATE[HY000]'}}})
 await assert.rejects(env.CRA1Shared.Request.request('/host/42/renew',{method:'POST'}),e=>{
  const raw=JSON.stringify(e.data);assert.equal(e.data.msg,'余额不足');assert.equal(e.data.data.operate_password,1)
  assert.equal(e.data.data.security_verification.methods[0].value,'email_code');assert.doesNotMatch(raw,/private|fixture-secret|SQLSTATE/);return true
 })
})
test('native Axios errors scrub nested diagnostics and keep successful plugin HTML untouched',async()=>{
 const f=axiosFixture(),config={method:'post',url:'/host/42/renew'}
 await assert.rejects(f.ok({status:200,config,data:{status:503,msg:'SQLSTATE[HY000]',data:{trace:'private',password:'fixture-secret',description:'/runtime/security.sqlite'}}}),e=>{
  assert.match(e.data.msg,/尚未确认续费/);assert.doesNotMatch(JSON.stringify(e.data),/SQLSTATE|private|fixture-secret|security.sqlite/);return true
 })
 const response={status:200,config:{method:'post',url:'/pay'},data:{status:200,data:{html:'<script>window.paymentCallback()</script><form action="/pay"></form>'}}}
 assert.equal(await f.ok(response),response);assert.match(response.data.data.html,/<script>/)
})
