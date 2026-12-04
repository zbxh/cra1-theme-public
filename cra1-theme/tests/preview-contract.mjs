/** The preview sandbox must never send a business request or expose real storage. */
import fs from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'

const source = fs.readFileSync(new URL('../../public/cra1-shared/preview-runtime.js', import.meta.url), 'utf8')
let checks = 0
const cases = [
  ['website', 'home'], ['member', 'home'], ['member','products'], ['cart', 'home'],
  ['cart', 'settlement', true], ['cart', 'settlement', false],
]
for (const [domain, editorId, settlementMounts] of cases) {
  const network = [], messages = [], listeners = {}, styles = []
  const loading = { style: {} }
  let settlementMounted = false
  const document = {
    documentElement: {}, cookie: 'real-session=must-not-be-readable',
    head: { appendChild(node) { styles.push(node) } },
    createElement() { return {} },
    addEventListener(name, fn) { (listeners[name] ||= []).push(fn) },
    querySelector(selector) {
      return selector === '.cra1-confirm-page:not([v-cloak])' && settlementMounted ? {} : null
    },
    getElementById(id) { return id === 'mainLoading' ? loading : null },
  }
  const window = {
    __THEME_PREVIEW__: { domain, editorId, snapshot: { custom_code: { css_enabled: true, css: 'body{color:#35383c}', js_enabled: false, js: 'throw Error("disabled script executed")' } }, common: { website_name: '示例站点' }, nonce: 'fixture-message-nonce', parent_origin: 'https://fixture.invalid', resource_origin: 'https://fixture.invalid' },
    location: { href: 'https://fixture.invalid/admin/index.php?r=preview' },
    localStorage: { jwt: 'real-member-token' }, sessionStorage: { secret: 'real-private-value' },
    fetch(input) { network.push(input); return Promise.resolve(new Response('')) },
    addEventListener(name, fn) { (listeners[name] ||= []).push(fn) },
    parent: { postMessage(message, origin) { messages.push({ message, origin }) } },
  }
  const context = vm.createContext({ window, document, location: window.location, navigator: {}, URL, Response, Proxy, Promise, Object, String, setTimeout, clearTimeout, console, MutationObserver: class { observe() {} disconnect() {} } })
  vm.runInContext(source, context)
  assert.equal(window.localStorage.getItem('jwt'), 'preview-demo-token'); checks++
  assert.equal(window.sessionStorage.getItem('secret'), null); checks++
  assert.equal(document.cookie, ''); checks++
  assert.equal(window.__CRA1_RUNTIME__.error, undefined); checks++
  const access = await (await window.fetch('/cra1-shared/compat.php?target=access')).json()
  assert.equal(access.data.all, true); checks++
  const memberAccess = await (await window.fetch('/cra1-shared/compat.php?target=%2Faccess')).json()
  assert.equal(memberAccess.data.all, true); checks++
  if (editorId === 'products') {
    for (const [query,count] of [['tab=current',1],['tab=using',1],['tab=deleted',0],['only_pinned=1',0],['keywords=不存在',0],['product_id[0]=7&product_id[1]=1',1]]) {
      const products = await (await window.fetch('/console/v1/cra1-theme/member/product-list?'+query)).json()
      assert.equal(products.data.list.length,count);assert.equal(products.data.count,count);checks+=2
    }
    const notes = await (await window.fetch('/console/v1/cra1-theme/member/product-list?keywords=示例数据')).json()
    assert.equal(notes.data.count,1); assert.equal(notes.data.pins_available,true); checks+=2
    const workspace = await (await window.fetch('/console/v1/cra1-theme/member/workspace')).json()
    assert.equal(workspace.data.filters[0].name,'示例产品筛选'); checks++
    const renewal = '/cra1-shared/instance.php?target=%2Fhost%2F1%2Frenew'
    const quote = await (await window.fetch(renewal)).json()
    assert.equal(quote.data.host[0].price,39); checks++
    assert.notEqual((await (await window.fetch(renewal,{method:'POST'})).json()).status,200); checks++
  }
  for (const [url, method] of [['/console/v1/order', 'POST'], ['/console/v1/host/1', 'DELETE'], ['/console/v1/mf_cloud/1/reboot', 'POST'], ['/console/v1/ticket', 'POST'], ['/console/v1/pay', 'POST']]) {
    const result = await (await window.fetch(url, { method })).json()
    assert.notEqual(result.status, 200); checks++
  }
  const quote = await (await window.fetch('/console/v1/product/1/config_option', { method: 'POST' })).json()
  assert.equal(quote.data.price_total, 39); checks++
  const xhr = new window.XMLHttpRequest()
  xhr.open('POST', '/console/v1/order')
  const loaded = new Promise(resolve => xhr.addEventListener('loadend', resolve))
  xhr.send('must-not-leave-the-frame'); await loaded
  assert.notEqual(JSON.parse(xhr.responseText).status, 200); checks++
  for (const callback of listeners.DOMContentLoaded || []) callback()
  assert.equal(styles.length, 1); checks++
  if (editorId === 'settlement') {
    assert.equal(messages.length, 0); checks++
    for (const callback of listeners.load || []) callback()
    settlementMounted = settlementMounts
    await new Promise(resolve => setTimeout(resolve, 0))
    assert.equal(loading.style.display, settlementMounts ? undefined : 'none'); checks++
  }
  assert.equal(messages.length, 1); checks++
  assert.equal(messages[0].message.state, settlementMounts === false ? 'error' : 'ready'); checks++
  assert.equal(messages[0].message.nonce, 'fixture-message-nonce'); checks++
  assert.equal(network.length, 0); checks++
}
console.log(JSON.stringify({ status: 'passed', checks, production_requests: 0 }))
