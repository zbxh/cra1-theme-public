/** Exercise the installed Element components with a module the theme has never seen. */
import assert from 'node:assert/strict'
import path from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const native = process.env.CRA1_NATIVE_ROOT || root
const assets = process.env.CRA1_FIELD_ASSETS || path.join(root, 'public/cra1-shared/src')
const vendor = path.join(native, 'public/clientarea/template/pc/default')
const require = createRequire(path.join(native, 'cra1-theme/scripts/package.json'))
const engine = process.env.CRA1_BROWSER_ENGINE || 'chromium'
const browser = await require('playwright')[engine].launch({args: engine === 'chromium' ? ['--no-sandbox'] : []})

const fields = `
  <el-table-column prop="name" label="资源用途" width="190"></el-table-column>
  <el-table-column :label="caption" key="level">
    <template slot-scope="s"><el-select v-model="s.row.kind" :popper-append-to-body="false" @change="quote">
      <el-option value="a" label="标准"></el-option><el-option value="b" label="增强"></el-option>
    </el-select></template>
  </el-table-column>
  <el-table-column label="资源大小" v-if="capacity" key="size">
    <template slot-scope="s"><el-input-number controls-position="right" :min="1" :max="8192" v-model="s.row.size" @change="quote"></el-input-number> GB</template>
  </el-table-column>`
const waitLayout = page => page.evaluate(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))))
const rowLabels = row => row.locator('td').evaluateAll(cells => cells.map(td => td.getAttribute('data-cra1-field-label')))

try {
  for (const mode of ['styled', 'shell', 'official']) {
    const page = await browser.newPage({viewport: {width: 320, height: 800}})
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const flags = mode === 'official' ? '' : 'data-cra1-native-cart' + (mode === 'styled' ? ' data-cra1-native-styled' : '')
    await page.setContent('<html ' + flags + '><body><div class="config-box"><div class="content"><div id="app"></div></div></div></body></html>')
    await page.addStyleTag({path: path.join(vendor, 'theme/default/element-ui.css')})
    await page.addStyleTag({content: '.vendor-form{max-width:550px}.vendor-form .el-table__row{height:32px}.vendor-form .el-select{width:180px}'})
    await page.addStyleTag({path: path.join(assets, 'native-module-style.css')})
    await page.addScriptTag({path: path.join(vendor, 'js/common/vue.js')})
    await page.addScriptTag({path: path.join(vendor, 'js/common/element.js')})
    await page.addScriptTag({path: path.join(assets, 'native-module-view.js')})
    await page.evaluate(fields => {
      window.quotes = []
      const sample = name => ({name, kind: 'a', size: 4096})
      window.sample = new Vue({
        el: '#app',
        template: '<div class="vendor-form"><el-table v-if="open" class="editor" :data="rows" row-key="name">' + fields +
          '</el-table><button id="add" @click="add">添加</button><button id="remove" @click="rows.shift()">移除</button>' +
          '<button id="rename" @click="caption=\'服务等级\'">切换语言</button>' +
          '<el-table class="list" :data="rows"><el-table-column label="名称" prop="name"></el-table-column></el-table>' +
          '<el-table class="fixed" :data="rows"><el-table-column prop="name" label="固定" fixed width="150"></el-table-column>' + fields + '</el-table>' +
          '<el-table class="sort" :data="rows"><el-table-column label="名称" prop="name" sortable></el-table-column>' + fields + '</el-table>' +
          '<el-table class="group" :data="rows"><el-table-column label="规格">' + fields + '</el-table-column></el-table></div>',
        data: {rows: [sample('甲')], caption: '服务类型', capacity: true, open: true},
        methods: {add() { this.rows.push(sample('乙')) }, quote() { window.quotes.push(this.rows.map(r => [r.kind, r.size])) }}
      })
    }, fields)
    const editor = page.locator('.editor')
    const rows = editor.locator('.el-table__body-wrapper tbody tr')
    await rows.first().waitFor()
    await waitLayout(page)
    if (mode !== 'styled') {
      assert.equal(await page.locator('[data-cra1-field-table],[data-cra1-field-label]').count(), 0, mode)
      assert.equal(await rows.first().evaluate(n => getComputedStyle(n).display), 'table-row')
    } else {
      assert.equal(await page.locator('[data-cra1-field-table]').count(), 1)
      assert.deepEqual(await rowLabels(rows.first()), ['资源用途', '服务类型', '资源大小'])
      const inputs = rows.first().locator('input.el-input__inner')
      const inside = await inputs.evaluateAll(items => items.every(input => {
        const r = input.getBoundingClientRect(), t = input.closest('.el-table').getBoundingClientRect()
        const c = input.closest('td').getBoundingClientRect()
        return r.width >= 80 && r.height >= 40 && r.left >= c.left && r.right <= c.right + 1 && r.top >= t.top && r.bottom <= t.bottom + 1 && t.right <= innerWidth
      }))
      assert(inside, 'the entire phone control must be visible inside the table')
      await inputs.first().click()
      await page.locator('.el-select-dropdown:visible').getByText('增强', {exact: true}).click()
      await rows.first().locator('.el-input-number__increase').click()
      assert.deepEqual(await page.evaluate(() => window.quotes), [[['b', 4096]], [['b', 4097]]])
      await page.locator('#add').click()
      await rows.nth(1).waitFor()
      await page.locator('#rename').click()
      await waitLayout(page)
      assert.deepEqual(await rowLabels(rows.nth(1)), ['资源用途', '服务等级', '资源大小'])
      await page.locator('#remove').click()
      await page.evaluate(() => { window.sample.capacity = false })
      await waitLayout(page)
      assert.equal(await rows.count(), 1)
      assert.deepEqual(await rowLabels(rows.first()), ['资源用途', '服务等级'])
      await page.setViewportSize({width: 1440, height: 900})
      await waitLayout(page)
      assert.equal(await page.locator('[data-cra1-field-table],[data-cra1-field-label]').count(), 0)
      assert.equal(await rows.first().evaluate(n => getComputedStyle(n).display), 'table-row')
      await page.setViewportSize({width: 390, height: 844})
      await page.evaluate(() => { window.sample.open = false })
      await waitLayout(page)
      await page.evaluate(() => { window.sample.open = true })
      await rows.first().waitFor()
      await waitLayout(page)
      assert.deepEqual(await rowLabels(rows.first()), ['资源用途', '服务等级'])
      assert.deepEqual(await page.evaluate(() => window.quotes), [[['b', 4096]], [['b', 4097]]])
    }
    assert.deepEqual(errors, [], mode)
    console.log(engine, mode, 'passed')
    await page.close()
  }
} finally {
  await browser.close()
}
