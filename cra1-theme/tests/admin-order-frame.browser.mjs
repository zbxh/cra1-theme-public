import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createRequire} from 'node:module'

const {chromium, firefox, webkit} = createRequire(new URL('../scripts/package.json', import.meta.url))('playwright')
const script = fs.readFileSync(new URL('../../public/cra1-shared/src/admin-order-frame.js', import.meta.url), 'utf8')
const origin = 'https://frame.test'
const engines = {chromium, firefox, webkit}
const engine = process.argv[2] || 'chromium'
const browser = await engines[engine].launch(engine === 'chromium' ? {args: ['--no-sandbox']} : {})

async function fixture({embedded = false, hiddenMenu = true, cached = false, fail = false} = {}) {
  const context = await browser.newContext({serviceWorkers: 'block'})
  const page = await context.newPage()
  const calls = [], errors = [], destinations = []
  page.on('pageerror', error => errors.push(error.message))
  await context.route(origin + '/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname === '/admin-order-frame.js') return route.fulfill({contentType: 'text/javascript', body: script})
    if (['/cart/goods.htm', '/cart/goodsList.htm'].includes(url.pathname)) {
      destinations.push({path: url.pathname, search: url.search, referer: route.request().headers().referer || ''})
      return route.fulfill({contentType: 'text/html', body: '<main>产品列表</main>'})
    }
    if (url.pathname === '/common') {
      calls.push('common')
      return route.fulfill({json: fail ? {status: 500} : {status: 200, data: {currency_prefix: '¥'}}})
    }
    const html = url.pathname === '/order'
      ? '<iframe src="/cart/goods_iframe.htm?id=7&admin_order_mobile=1"></iframe>'
      : `<head><meta charset="UTF-8"><script referrerpolicy="no-referrer" src="/admin-order-frame.js"></script></head>
          <body><div id="mainLoading">加载中</div><main class="goods"><aside-menu v-show="${hiddenMenu ? 'false' : 'showMenu'}"></aside-menu>
          <top-menu v-show="${hiddenMenu ? ' false ' : 'showMenu'}"></top-menu><section class="config-box"></section></main>
          <script>
          window.loads = 0;
          if (${cached}) localStorage.setItem('common_set_before', JSON.stringify({currency_prefix: '€'}));
          window.Axios = {get: async url => ({data: await (await fetch(url)).json()})};
          window.onload = function (event) {
            document.querySelector('.goods').__vue__ = {$forceUpdate: function () {
              document.getElementById('mainLoading').hidden = true;
              window.refreshes = (window.refreshes || 0) + 1;
            }};
            window.start = {currency: JSON.parse(localStorage.getItem('common_set_before') || '{}').currency_prefix,
              menus: document.querySelectorAll('aside-menu, top-menu').length, type: event.type, receiver: this === window};
            window.loads++;
          };
          </script></body>`
    return route.fulfill({contentType: 'text/html; charset=utf-8', body: '<!doctype html><html>' + html + '</html>'})
  })
  if (embedded) await page.goto(origin + '/order')
  return {context, page, calls, destinations, errors}
}

let cases = 0
try {
  for (const [query, expected] of [
    ['id=7&iframe_token=private-example&admin_order_mobile=1', '?id=7'],
    ['product_id=8', '?id=8'], ['id=4&product_id=8', '?id=4'],
    ['', ''], ['id=0', ''], ['id=4294967296', '']
  ]) {
    const {page, context, calls, destinations, errors} = await fixture()
    try {
      const path = expected ? '/cart/goods.htm' : '/cart/goodsList.htm'
      const arrived = page.waitForURL(url => url.pathname === path)
      await page.goto(origin + '/cart/goods_iframe.htm?' + query, {waitUntil: 'commit'})
      await arrived
      assert.deepEqual(destinations, [{path, search: expected, referer: ''}])
      assert.deepEqual(calls, [])
      assert.deepEqual(errors, [])
      cases++
    } finally { await context.close() }
  }
  for (const [options, menus, currency, refreshes] of [
    [{}, 0, '¥', 1], [{cached: true}, 0, '¥', 1],
    [{cached: true, fail: true}, 0, '€', 1], [{hiddenMenu: false, cached: true}, 2, '€', 0]
  ]) {
    const {page, context, calls, errors, destinations} = await fixture({...options, embedded: true})
    try {
      const frame = page.frames().find(f => f !== page.mainFrame())
      await frame.waitForFunction(() => window.loads > 0)
      assert.deepEqual(await frame.evaluate(() => ({...window.start, loads: window.loads})),
        {menus, currency, type: 'load', receiver: true, loads: 1})
      assert.equal(calls.length, refreshes)
      assert.deepEqual(await frame.evaluate(() => [document.getElementById('mainLoading').hidden, window.refreshes || 0]),
        [menus === 0, menus === 0 ? 1 : 0])
      assert.deepEqual(destinations, [])
      assert.deepEqual(errors, [])
      cases++
    } finally { await context.close() }
  }
  console.log(JSON.stringify({engine, status: 'passed', cases}))
} finally { await browser.close() }
