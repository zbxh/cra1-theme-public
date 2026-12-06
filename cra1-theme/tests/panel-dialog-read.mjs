/** Real React/Radix dialogs with isolated responses. No V10 or business writes. */
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import http from 'node:http'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { checkNatPanel } from './panel-nat-cases.mjs'

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')
const member = path.join(root, 'cra1-theme/source/member')
const require = createRequire(path.join(member, 'package.json'))
const { buildSync } = require('esbuild')
const { chromium } = process.env.CRA1_PLAYWRIGHT_MODULE ? await import(process.env.CRA1_PLAYWRIGHT_MODULE) : require('playwright')
const out = process.env.CRA1_BROWSER_OUT
if (!out || path.resolve(out).startsWith(root + path.sep)) throw Error('Set CRA1_BROWSER_OUT outside the repository')
fs.mkdirSync(out, { recursive: true })
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cra1-dialog-read-'))
const entry = path.join(temp, 'entry.jsx')
fs.writeFileSync(entry, `
import React, {useState} from ${JSON.stringify(path.join(member, 'node_modules/react/index.js'))};
import {createRoot} from ${JSON.stringify(path.join(member, 'node_modules/react-dom/client.js'))};
import {ServerPanelDialogs} from ${JSON.stringify(path.join(member, 'src/pages/serverPanel/dialogs.jsx'))};
import ServerPanel from ${JSON.stringify(path.join(member, 'src/pages/serverPanel/index.jsx'))};
import {AccessProvider} from ${JSON.stringify(path.join(member, 'src/ui/access.jsx'))};
import AutoRenewControl from ${JSON.stringify(path.join(member, 'src/pages/serverPanel/auto-renew-control.jsx'))};
import AppPresetTasks,{useReinstallPreset} from ${JSON.stringify(path.join(member, 'src/pages/serverPanel/app-presets.jsx'))};
import {useDialogRead} from ${JSON.stringify(path.join(member, 'src/pages/serverPanel/use-dialog-read.js'))};
const fixture=window.fixture={fail:true,empty:false,reads:[],writes:0,late:[],resolvers:{}};
fixture.conversions=[];
fixture.imageAttempts=0;
const disks=[{id:1,name:'示例数据盘',size:30,type2:'data',status:0}];
const rules=[{id:3,name:'示例安全组'}];
async function read(name){
 fixture.reads.push(name);
 if(fixture.fail)throw Error('SQLSTATE[HY000] /www/private/trace.php 魔方云 token=fixture-secret');
 if(name==='renewPage')return {status:200,data:fixture.renewData};
 if(name==='demandToPrepaymentPrice') return {data:{duration:fixture.empty?[]:[{id:8,name_show:'月付',price:fixture.price}]}};
 if(name==='durationToDemandPrice') return {data:{on_demand_price:fixture.price}};
 if(name==='orderPage')return {status:200,data:{data_disk:fixture.empty?[]:[{min_value:10,max_value:100,other_config:{disk_type:'SSD'}}],config:{disk_limit_num:8},backup_config:fixture.empty?[]:[{num:2,price:1}],snap_config:fixture.empty?[]:[{num:2,price:1}]}};
 if(['diskPrice','diskResizePrice','backupConfig'].includes(name))return {status:200,data:{price:1,renew_price:2}};
 return {status:200,data:{list:fixture.empty?[]:name==='diskList'?disks:name==='securityGroupList'?rules:name==='space'?[{id:4,name:'示例备份空间',size:100,used_size:0}]:[{id:2,name:'示例网络',ips:'10.0.0.0/24'}]}};
}
const names=['orderPage','diskList','diskPrice','diskResizePrice','backupConfig','securityGroupList','vpcNetworkList','usableVpcNetwork','demandToPrepaymentPrice','durationToDemandPrice','renewPage'];
const api=new Proxy(Object.fromEntries(names.map(n=>[n,()=>read(n)])),{get:(target,key)=>key in target?target[key]:()=>{fixture.writes++;throw Error('Unexpected business write')}});
api.withSignal=()=>api;
api.renewAutoStatus=async()=>{fixture.autoReads++;if(fixture.autoFails)throw Error('temporary read failure');return {status:200,data:{status:fixture.autoState}}};
api.renewAutoSet=async({status})=>{fixture.autoWrites++;fixture.autoState=status;fixture.autoFails=true;return {status:200}};
api.renew=async body=>{
 fixture.renewals.push(body);
 if(fixture.renewResult.reject)throw Object.assign(Error('当前周期不支持续费'),fixture.renewResult.reject);
 return fixture.renewResult;
};
api.image=async()=>({data:{list:[{id:4,name:'付费示例镜像'}]}});
api.imageCheck=async()=>({data:{price:fixture.price}});
api.imageOrder=async()=>{fixture.imageAttempts++;return {data:{id:fixture.imageOrderId}}};
for(const method of ['demandToPrepayment','durationToDemand','cancelDurationToDemand']) api[method]=async args=>{fixture.conversions.push({method,args});return {status:200,data:{}}};
Object.assign(window.CRA1Shared,{Request:{request:()=>read('space'),getToken:()=> 'fixture.'+btoa(JSON.stringify({info:{id:1}}))+'.fixture'},Runtime:{common:()=>({currency_prefix:'¥',currency_suffix:'元'})},UI:{toast:(text,tone)=>{fixture.late.push({text,tone})}}});
window.CRA1Shared.Request.request=async(path,options={})=>{
 if(!path.startsWith('/mf_cloud/1/app_preset'))return read('space');
 if(path.endsWith('_task')){if(fixture.taskFail)throw Error('temporary');return {data:{list:[],total:0}}}
 if(path.endsWith('/check')){fixture.presetReads++;return {data:{price:fixture.presetPrice}}}
 if(path.endsWith('/order')){fixture.presetOrders++;return {data:{id:fixture.presetOrderId}}}
 return {data:[{id:7,name:'示例应用'}]}
};
window.CRA1Shared.Runtime.error=(failure,context)=>window.CRA1Shared.Errors.message(failure,context);
function Preset(){
 const preset=useReinstallPreset({hostId:1,imageId:4,enabled:true});
 return <>{preset.view}{preset.cashier}<button disabled={!preset.ready} onClick={()=>preset.verify().then(value=>fixture.verifiedPreset=value).catch(()=>fixture.verifiedPreset=null)}>确认选项</button></>
}
function Race({resource,enabled}){
 const value=useDialogRead(()=>new Promise(resolve=>fixture.resolvers[resource]=resolve),[resource],enabled);
 return <><output>{JSON.stringify(value)}</output><button onClick={value.retry}>重试读取</button></>;
}
function App(){const [options,setOptions]=useState(null);window.renderFixture=setOptions;
 if(!options)return <p>请选择测试</p>;
 if(options.type==='natPanel')return <AccessProvider key={options.key}><ServerPanel hostId={1}
   initialHost={{id:1,product_id:1,name:'测试实例',product_name:'云服务器',status:options.status}}
   initialDetected={{module:options.module,detail:{nat_acl_limit:options.acl,nat_web_limit:options.web,config:{manual_manage:options.manual}}}}/></AccessProvider>;
 if(options.type==='autoRenew')return <AutoRenewControl api={api}/>;
 if(options.type==='preset')return <Preset key={options.key}/>;
 if(options.type==='presetTasks')return <AppPresetTasks hostId={1} onInstall={()=>{throw Error('unexpected installation')}}/>;
 if(options.race)return <Race resource={options.resource} enabled={options.enabled!==false}/>;
 return <ServerPanelDialogs key={options.key} dlg={{type:options.type,isBackup:true}} setDlg={()=>setOptions(null)} api={api} host={{id:1,product_id:1,billing_cycle:'monthly',...options.host}} cloud={{id:1,backup_mode:options.space?'space':'local',backup_num:1,snap_num:1}} caps={{}} module="mf_cloud" onOpenPay={id=>{fixture.openedOrder=id}}/>;
}
createRoot(document.getElementById('root')).render(<App/>);
`)
buildSync({ entryPoints: [entry], outfile: path.join(temp, 'fixture.js'), bundle: true, format: 'iife', jsx: 'automatic', nodePaths: [path.join(member, 'node_modules')], define: { 'import.meta.env': '{}' }, logLevel: 'silent' })
const css = process.env.CRA1_MEMBER_CSS, sharedCss = process.env.CRA1_SHARED_CSS
const server = http.createServer((req, res) => {
  const file = req.url === '/fixture.js' ? path.join(temp, 'fixture.js') : req.url === '/member.css' ? css : req.url === '/shared.css' ? sharedCss : null
  if (file) { res.setHeader('Content-Type', file.endsWith('.css') ? 'text/css' : 'text/javascript'); return res.end(fs.readFileSync(file)) }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end('<!doctype html><html data-cra1-theme="member"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + (css ? '<link rel="stylesheet" href="/member.css">' : '') + (sharedCss ? '<link rel="stylesheet" href="/shared.css">' : '') + '<body><div id="root"></div><script>window.CRA1Shared={UI:{},Request:{}};</script><script src="/errors.js"></script><script src="/fixture.js"></script></body></html>')
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
const browser = await chromium.launch({ args: ['--no-sandbox'] })
const report = { status: 'running', checks: [], errors: [], real_business_writes: 0 }
let key = 0
const unsafe = /SQLSTATE|fixture-secret|\/www\/|魔方云|插件未安装|后台点击|检查兼容性|同步暂时失败|正在重试/
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) throw Error('Unexpected external request')
    if (url.pathname === '/errors.js') return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'public/cra1-shared/src/errors.js'), 'utf8') })
    return route.continue()
  })
  page.on('pageerror', error => report.errors.push(error.message))
  await page.goto(origin)
  await page.waitForFunction(() => typeof window.renderFixture === 'function')
  await checkNatPanel(page, report)
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 960 })
    await page.goto(origin)
    await page.waitForFunction(() => typeof window.renderFixture === 'function')
    for (const [type, options, submit] of [
      ['securityGroup', {}, '绑定'], ['diskOrder', {}, '提交订单'], ['diskResize', {}, '提交扩容'],
      ['bsConfig', {}, '提交调整'], ['bsCreate', {}, '创建'], ['bsCreate', { space: true }, '创建'],
      ['vpc', {}, '创建 VPC 网络'],
    ]) {
      const id = `${type}${options.space ? '-space' : ''}-${width}`
      await page.evaluate(options => { fixture.fail = true; fixture.empty = false; renderFixture(options) }, { type, ...options, key: ++key })
      const dialog = page.getByRole('dialog')
      const retryRead = dialog.getByRole('button', { name: '重新加载', exact: true })
      await retryRead.waitFor()
      assert.match(await dialog.getByRole('alert').innerText(), /暂时无法读取/)
      assert.equal(unsafe.test(await dialog.innerText()), false, id + ' hides diagnostic details')
      assert.equal(await dialog.getByText(/暂无|未加入任何|未开放|未配置可调整/).count(), 0, id + ' is not a false empty state')
      const button = dialog.getByRole('button', { name: submit, exact: true })
      assert.equal(await button.count() === 0 || await button.isDisabled(), true, id + ' cannot submit before read')
      await page.screenshot({ path: path.join(out, id + '-failure.png'), fullPage: true })
      const reads = await page.evaluate(() => { fixture.fail = false; return fixture.reads.length })
      await retryRead.click()
      await page.waitForFunction(previous => fixture.reads.length > previous, reads)
      await dialog.getByRole('alert').filter({hasText:'暂时无法读取'}).waitFor({state:'detached'})
      assert.equal(await dialog.getByRole('button', { name: '重新加载', exact: true }).count(), 0, id + ' retry clears the failure')
      assert.equal(unsafe.test(await dialog.innerText()), false, id + ' recovered copy is safe')
      await page.screenshot({ path: path.join(out, id + '-recovered.png'), fullPage: true })
      await page.keyboard.press('Escape')
      assert.equal(await page.getByRole('dialog').count(), 0, id + ' can cancel')
      await page.evaluate(options => { fixture.empty = true; renderFixture(options) }, { type, ...options, key: ++key })
      await page.waitForTimeout(250)
      assert.equal(await page.getByRole('dialog').getByRole('button', { name: '重新加载', exact: true }).count(), 0, id + ' genuine empty is not failure')
      await page.keyboard.press('Escape')
      report.checks.push(id + ': read failure, in-place retry, empty, cancel')
    }
  }
  await page.evaluate(() => {
    Object.assign(fixture,{autoReads:0,autoWrites:0,autoFails:true,autoState:0})
    renderFixture({type:'autoRenew'})
  })
  const checkAuto = page.getByRole('button',{name:'重新查询自动续费状态'})
  await checkAuto.waitFor()
  assert.ok(await checkAuto.isEnabled())
  await page.evaluate(() => {fixture.autoFails=false})
  await checkAuto.click()
  const autoSwitch = page.getByRole('switch',{name:'自动续费'})
  await autoSwitch.waitFor()
  assert.equal(await autoSwitch.getAttribute('aria-checked'),'false')
  assert.equal(await page.evaluate(()=>fixture.autoWrites),0)
  await autoSwitch.click()
  await checkAuto.waitFor()
  await page.evaluate(() => {fixture.autoFails=false})
  await checkAuto.click()
  await autoSwitch.waitFor()
  assert.equal(await autoSwitch.getAttribute('aria-checked'),'true')
  assert.deepEqual(await page.evaluate(()=>[fixture.autoReads,fixture.autoWrites]),[4,1])
  report.checks.push('auto-renew read retry is available and confirms a submitted setting without a second write')
  await page.evaluate(()=>{fixture.taskFail=true;renderFixture({type:'presetTasks'})})
  await page.getByText('暂时无法读取应用安装记录。',{exact:true}).waitFor()
  assert.equal(await page.getByText('暂无安装任务',{exact:true}).count(),0)
  await page.evaluate(()=>{fixture.taskFail=false})
  await page.getByRole('button',{name:'重新加载安装记录'}).click()
  await page.getByText('暂无安装任务',{exact:true}).waitFor()
  await page.evaluate(()=>{Object.assign(fixture,{presetPrice:' ',presetReads:0,presetOrders:0,presetOrderId:null});renderFixture({type:'preset',key:1})})
  await page.locator('#reinstall-preset').selectOption('7')
  const presetRetry=page.getByRole('button',{name:'重新询价',exact:true})
  await presetRetry.waitFor()
  assert.ok(await page.getByRole('button',{name:'确认选项'}).isDisabled())
  await page.evaluate(()=>{fixture.presetPrice=null})
  await presetRetry.click(); await page.waitForFunction(()=>fixture.presetReads===2)
  await presetRetry.waitFor()
  assert.ok(await page.getByRole('button',{name:'确认选项'}).isDisabled())
  await page.evaluate(()=>{fixture.presetPrice='0.00'})
  await presetRetry.click();await page.getByRole('button',{name:'确认选项'}).click()
  await page.waitForFunction(()=>fixture.verifiedPreset===7)
  await page.evaluate(()=>{fixture.presetPrice=null})
  await page.getByRole('button',{name:'确认选项'}).click()
  await presetRetry.waitFor();assert.equal(await page.evaluate(()=>fixture.verifiedPreset),null)
  await page.evaluate(()=>{fixture.presetPrice=8})
  await presetRetry.click();await page.getByRole('button',{name:'购买应用'}).click()
  await page.getByText(/暂时无法确认应用订单是否已创建/).waitFor()
  assert.equal(await page.evaluate(()=>fixture.presetOrders),1)
  await page.evaluate(()=>renderFixture({type:'preset',key:2}));await page.locator('#reinstall-preset').selectOption('7')
  await page.getByRole('button',{name:'已确认未下单，重新询价'}).waitFor()
  assert.equal(await page.getByRole('button',{name:'购买应用'}).count(),0)
  await page.getByRole('button',{name:'已确认未下单，重新询价'}).click()
  await page.evaluate(()=>{fixture.presetOrderId=75;window.CRA1Shared.Payments={navigate:({orderId})=>fixture.presetPayment=orderId}})
  await page.getByRole('button',{name:'购买应用'}).click();await page.waitForFunction(()=>fixture.presetPayment===75)
  await page.evaluate(()=>renderFixture({type:'preset',key:3}));await page.locator('#reinstall-preset').selectOption('7')
  await page.getByRole('button',{name:'继续支付'}).click()
  assert.equal(await page.evaluate(()=>fixture.presetOrders),2)
  report.checks.push('app task read retries and clears a real empty list; an app quote requires a real amount, preserves the selected app and resumes its order without duplicate purchases')
  const monthlyRenew = {billing_cycle:'monthly',name_show:'月付',max_renew:'0',price:'39.00'};
  const yearlyRenew = {billing_cycle:'annually',name_show:'年付',max_renew:'1',price:0};
  async function openRenew(data, result, fail = false) {
    await page.evaluate(({data,result,fail,key})=>{
      Object.assign(fixture,{fail,renewData:data,renewResult:result,renewals:[],openedOrder:null});
      renderFixture({type:'renew',key});
    },{data,result,fail,key:++key});
    return page.getByRole('dialog');
  }
  let renewDialog = await openRenew({}, {}, true);
  const reloadCycles = renewDialog.getByRole('button',{name:'重新加载周期'});
  await reloadCycles.waitFor();
  assert.ok(await renewDialog.getByRole('button',{name:'提交续费'}).isDisabled());
  await page.evaluate(()=>{fixture.fail=false;fixture.renewData={host:[]}});
  await reloadCycles.click();
  await renewDialog.getByText('该实例暂不可续费',{exact:true}).waitFor();
  await page.keyboard.press('Escape');
  renewDialog=await openRenew({renew_forbidden:'1'}, {});
  await renewDialog.getByText(/该实例当前不支持续费/).waitFor();
  assert.ok(await renewDialog.getByRole('button',{name:'提交续费'}).isDisabled());
  await page.keyboard.press('Escape');
  renewDialog=await openRenew({host:[{...monthlyRenew,price:' '}]}, {});
  await reloadCycles.waitFor();
  await page.evaluate(({monthly,yearly})=>{fixture.renewData={host:[monthly,yearly,{billing_cycle:'weekly',price:null}]}},{monthly:monthlyRenew,yearly:yearlyRenew});
  await reloadCycles.click();
  await renewDialog.getByText(/部分周期的价格暂时无法显示/).waitFor();
  assert.equal(await renewDialog.getByRole('button',{name:/weekly/}).count(),0);
  await renewDialog.getByRole('button',{name:'提交续费'}).click();
  await renewDialog.getByText(/暂时无法确认续费结果/).waitFor();
  assert.ok(await renewDialog.getByRole('button',{name:'提交续费'}).isDisabled());
  assert.deepEqual(await page.evaluate(()=>fixture.renewals),[{billing_cycle:'annually'}]);
  await page.keyboard.press('Escape');
  renewDialog=await openRenew({host:[monthlyRenew]},{reject:{code:'API_ERROR',status:400,data:{status:400}}});
  await renewDialog.getByRole('button',{name:/月付/}).waitFor();
  await renewDialog.getByRole('button',{name:'提交续费'}).click();
  await page.waitForFunction(()=>fixture.renewals.length===1);
  assert.ok(await renewDialog.getByRole('button',{name:'提交续费'}).isEnabled());
  await page.evaluate(()=>{fixture.renewResult={reject:{uncertain:true}}});
  await renewDialog.getByRole('button',{name:'提交续费'}).click();
  await renewDialog.getByText(/暂时无法确认续费结果/).waitFor();
  assert.ok(await renewDialog.getByRole('button',{name:'提交续费'}).isDisabled());
  await page.keyboard.press('Escape');
  for (const [result,payment] of [[{status:200,code:'Paid'},null],[{status:200,code:'Unpaid',data:{id:71}},71]]) {
    renewDialog=await openRenew({host:[monthlyRenew]},result);
    await renewDialog.getByRole('button',{name:/月付/}).waitFor();
    await renewDialog.getByRole('button',{name:'提交续费'}).click();
    await renewDialog.waitFor({state:'detached'});
    assert.equal(await page.evaluate(()=>fixture.openedOrder),payment);
  }
  report.checks.push('renewal distinguishes failed, missing, empty, forbidden and zero-price cycles and paid, payable and unconfirmed submissions');
  const openConversion = async (host, price, fail = false, empty = false) => {
    await page.evaluate(({host,price,fail,empty,key}) => {
      Object.assign(fixture,{price,fail,empty,reads:[]});
      renderFixture({type:'billingConvert',host,key});
    }, {host,price,fail,empty,key:++key})
    return page.getByRole('dialog');
  }
  const demand={billing_cycle:'on_demand',product_on_demand:{on_demand_to_duration:1}};
  const monthly={billing_cycle:'monthly',product_on_demand:{duration_to_on_demand:1}};
  for(const [host, method, args] of [[demand,'demandToPrepayment',{duration_id:8}],[monthly,'durationToDemand',{}]]){
    const dialog=await openConversion(host,0,true);
    await dialog.getByRole('button',{name:'重新查询价格'}).waitFor();
    assert.ok(await dialog.getByRole('button',{name:'确认转换'}).isDisabled());
    await page.evaluate(()=>{fixture.fail=false;fixture.price=' '});
    await dialog.getByRole('button',{name:'重新查询价格'}).click();
    await page.waitForFunction(()=>fixture.reads.length===2);
    await dialog.getByRole('button',{name:'重新查询价格'}).waitFor();
    assert.ok(await dialog.getByRole('button',{name:'确认转换'}).isDisabled());
    await page.evaluate(()=>{fixture.price='0.00'});
    await dialog.getByRole('button',{name:'重新查询价格'}).click();
    await dialog.getByRole('button',{name:'确认转换'}).click();
    await page.getByRole('dialog').waitFor({state:'hidden'});
    assert.deepEqual(await page.evaluate(()=>fixture.conversions.at(-1)),{method,args});
  }
  const empty=await openConversion(demand,0,false,true);
  await empty.getByText('这台服务器目前没有可转换的周期').waitFor();
  assert.ok(await empty.getByRole('button',{name:'确认转换'}).isDisabled());
  const pending=await openConversion({...monthly,change_billing_cycle_id:42},0);
  await pending.getByRole('button',{name:'取消转按需'}).click();
  assert.deepEqual(await page.evaluate(()=>fixture.reads),[]);
  assert.equal(await page.evaluate(()=>fixture.conversions.at(-1).method),'cancelDurationToDemand');
  const disabled=await openConversion({billing_cycle:'on_demand'},0);
  await disabled.getByText(/暂不支持转为包年包月/).waitFor();
  assert.deepEqual(await page.evaluate(()=>fixture.reads),[]);
  report.checks.push('billing conversion isolates failed, malformed, empty and zero quotes in both directions; cancellation needs no price');
  const openImage=async price=>{
    await page.evaluate(({key,price})=>{fixture.price=price;renderFixture({key,type:'reinstall'})},{key:++key,price});
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('button',{name:/付费示例镜像/}).click();
    return dialog;
  };
  const image=await openImage(' ');
  await image.getByText(/镜像费用暂时无法确认/).waitFor();
  assert.equal(await image.getByText(/无需额外付费/).count(),0);
  await page.evaluate(()=>fixture.price=9);
  await image.getByRole('button',{name:'重新确认',exact:true}).click();
  await image.getByRole('button',{name:'购买镜像',exact:true}).click();
  await image.getByText(/暂时无法确认镜像订单是否已创建/).waitFor();
  assert.equal(await page.evaluate(()=>fixture.imageAttempts),1);
  await page.reload();await page.waitForFunction(()=>typeof window.renderFixture==='function');
  const reopened=await openImage(9);
  await reopened.getByText(/暂时无法确认镜像订单是否已创建/).waitFor();
  assert.equal(await reopened.getByRole('button',{name:'购买镜像',exact:true}).count(),0);
  await reopened.getByRole('button',{name:'已核实未下单，重新询价'}).click();
  await page.evaluate(()=>{fixture.imageOrderId=42;window.CRA1Shared.Payments={navigate:({orderId})=>fixture.lastOrder=orderId}});
  await reopened.getByRole('button',{name:'购买镜像',exact:true}).click();
  await page.waitForFunction(()=>fixture.lastOrder===42);
  assert.equal(await page.evaluate(()=>fixture.imageAttempts),1);
  await page.reload();await page.waitForFunction(()=>typeof window.renderFixture==='function');
  const knownOrder=await openImage(9);
  await knownOrder.getByRole('button',{name:'继续支付当前订单'}).waitFor();
  assert.equal(await knownOrder.getByRole('button',{name:'购买镜像',exact:true}).count(),0);
  await page.evaluate(()=>window.CRA1Shared.Payments={navigate:({orderId})=>fixture.lastOrder=orderId});
  await knownOrder.getByRole('button',{name:'继续支付当前订单'}).click();
  await page.waitForFunction(()=>fixture.lastOrder===42);
  assert.equal(await page.evaluate(()=>fixture.imageAttempts),0);
  report.checks.push('image purchase refuses invalid price and keeps unconfirmed or created orders across reloads without another order');
  await page.evaluate(() => { fixture.resolvers = {}; renderFixture({ race: true, resource: 'old' }) })
  await page.waitForFunction(() => Boolean(fixture.resolvers.old))
  await page.evaluate(() => renderFixture({ race: true, resource: 'new' }))
  await page.waitForFunction(() => Boolean(fixture.resolvers.new))
  await page.evaluate(() => fixture.resolvers.new('current-result'))
  await page.waitForFunction(() => document.querySelector('output').textContent.includes('current-result'))
  await page.evaluate(() => fixture.resolvers.old('stale-result'))
  assert.match(await page.locator('output').innerText(), /current-result/)
  assert.doesNotMatch(await page.locator('output').innerText(), /stale-result/)
  report.checks.push('late response never replaces a newer resource')
  await page.evaluate(() => renderFixture({ race: true, resource: 'disabled', enabled: false }))
  await page.waitForTimeout(50)
  assert.equal(await page.evaluate(() => Boolean(fixture.resolvers.disabled)), false)
  report.checks.push('disabled capability never loads its data')
  assert.equal(await page.evaluate(() => fixture.writes), 0)
  assert.deepEqual(report.errors, [])
  report.status = 'passed'
  fs.writeFileSync(path.join(out, 'panel-dialog-read.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ status: report.status, checks: report.checks.length, real_business_writes: 0 }))
} finally {
  await browser.close()
  await new Promise(resolve => server.close(resolve))
  fs.rmSync(temp, { recursive: true, force: true })
}
