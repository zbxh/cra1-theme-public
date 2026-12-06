import assert from 'node:assert/strict'

/** Exercise the instance tab through the same React panel and request adapter as the member page. */
export async function checkNatPanel(page, report) {
  await page.evaluate(() => {
    const s = window.natFixture = {
      reads: [], writes: [], aclError: true, rejectWrite: false, access: { all: true },
      acl: [
        { id: 4, name: '管理连接', ip: '192.0.2.8:22080', int_port: 22, protocol: 1 },
        { id: 19, name: '应用服务', ip: '192.0.2.8:24080', int_port: 8080, protocol: 3 },
      ],
      web: [{ id: 6, domain: 'app.example.com', ext_port: 80, int_port: 8081 }],
    }
    const shared = window.CRA1Shared
    shared.Access = { read: async () => s.access }
    shared.UI.copy = async value => { s.copied = value; return true }
    shared.Runtime.memberSnapshot = async () => ({})
    shared.Request.request = async (path, { method = 'GET', params, body } = {}) => {
      const kind = /^\/mf_cloud\/1\/nat_(acl|web)$/.exec(path)?.[1]
      if (!kind) {
        if (method !== 'GET') throw Error('Unexpected fixture write')
        return { status: 200, data: { list: [], count: 0 } }
      }
      if (method === 'GET') {
        s.reads.push(kind)
        if (kind === 'acl' && s.aclError) throw Error('Read failed')
        return { status: 200, data: { list: structuredClone(s[kind]), count: s[kind].length } }
      }
      s.writes.push({ kind, method, params, body })
      if (s.rejectWrite) { s.rejectWrite = false; throw Error('Fixture write failed') }
      if (method === 'POST') s[kind].push({ id: 30, ...body, ...(kind === 'acl' ? { ip: '192.0.2.8:40000' } : { ext_port: 80 }) })
      if (method === 'DELETE') s[kind] = s[kind].filter(row => row.id !== params['nat_' + kind + '_id'])
      return { status: 200, data: {} }
    }
  })
  let key = 0
  const mount = async (overrides = {}) => {
    await page.evaluate(options => {
      natFixture.access = { all: options.control !== false, actions: { control: options.control !== false } }
      natFixture.reads.length = 0
      renderFixture(options)
    }, { status: 'Active', module: 'mf_cloud', acl: 3, web: 2, manual: 0, ...overrides, type: 'natPanel', key: ++key })
    await page.getByRole('tab', { name: '概览' }).waitFor()
  }
  const tab = page.getByRole('tab', { name: /^NAT / })
  const acl = page.getByRole('region', { name: '端口转发', exact: true })
  const web = page.getByRole('region', { name: 'Web 建站', exact: true })
  const addAcl = acl.getByRole('button', { name: '添加转发规则' })
  const addWeb = web.getByRole('button', { name: '添加建站规则' })
  const dialog = page.getByRole('dialog')
  const submit = dialog.getByRole('button', { name: '确认添加' })
  const writes = () => page.evaluate(() => natFixture.writes.map(({ kind, method, params, body }) => [kind, method, params ?? null, body ?? null]))
  await mount()
  assert.equal(await tab.innerText(), 'NAT 转发与建站')
  assert.deepEqual(await page.evaluate(() => natFixture.reads), [])
  await tab.click()
  await acl.getByRole('alert').waitFor()
  await web.getByText('app.example.com').waitFor()
  assert.equal(await dialog.count(), 0)
  assert.equal(await addAcl.isDisabled(), true)
  assert.equal(await addWeb.isEnabled(), true)
  await page.evaluate(() => { natFixture.aclError = false })
  await acl.getByRole('button', { name: '重新加载' }).click()
  const retained = acl.getByRole('row').filter({ hasText: '管理连接' })
  await retained.getByText('默认规则').waitFor()
  assert.equal(await retained.getByRole('button', { name: '删除' }).count(), 0)
  await retained.getByRole('button', { name: '192.0.2.8:22080' }).click()
  assert.equal(await page.evaluate(() => natFixture.copied), '192.0.2.8:22080')
  report.checks.push('NAT 不在概览读取。两块规则独立加载和重试，公网地址可复制，默认规则受保护')

  await addAcl.click()
  await dialog.getByLabel('规则名称').fill('新转发')
  await dialog.getByLabel('内部端口').fill('9000')
  await dialog.getByLabel('外部端口').fill('22')
  await submit.click()
  await dialog.getByText(/避开保留端口/).waitFor()
  assert.deepEqual(await writes(), [])
  await dialog.getByLabel('外部端口').fill('')
  await dialog.getByRole('combobox').click()
  await page.getByRole('option', { name: 'UDP', exact: true }).click()
  await page.evaluate(() => { natFixture.rejectWrite = true })
  await submit.click()
  await dialog.getByRole('alert').waitFor()
  assert.equal(await dialog.getByLabel('内部端口').inputValue(), '9000')
  await submit.evaluate(button => { button.click(); button.click() })
  await acl.getByText('已达上限').waitFor()
  const createAcl = ['acl', 'POST', null, { name: '新转发', int_port: 9000, protocol: 2 }]
  assert.deepEqual(await writes(), [createAcl, createAcl])
  await acl.getByRole('row').filter({ hasText: '新转发' }).getByRole('button', { name: '删除' }).click()
  await page.keyboard.press('Escape')
  assert.equal((await writes()).length, 2)
  await acl.getByRole('row').filter({ hasText: '新转发' }).getByRole('button', { name: '删除' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '确认删除' }).click()
  await addAcl.waitFor()
  assert.deepEqual((await writes()).at(-1), ['acl', 'DELETE', { nat_acl_id: 30 }, null])
  await addWeb.click()
  assert.equal(await dialog.getByLabel('外部端口').inputValue(), '80')
  await dialog.getByLabel('域名').fill('https://bad.example.com')
  await dialog.getByLabel('内部端口').fill('8090')
  await submit.click()
  await dialog.getByText(/域名只能/).waitFor()
  await dialog.getByLabel('域名').fill('new.example.com')
  await submit.click()
  await web.getByText('已达上限').waitFor()
  assert.deepEqual((await writes()).at(-1), ['web', 'POST', null, { domain: 'new.example.com', int_port: 8090 }])
  await web.getByRole('row').filter({ hasText: 'new.example.com' }).getByRole('button', { name: '删除' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '确认删除' }).click()
  await addWeb.waitFor()
  assert.deepEqual((await writes()).at(-1), ['web', 'DELETE', { nat_web_id: 30 }, null])
  report.checks.push('转发与建站的增删、取消、配额上限、端口与域名校验、失败保留输入和防重复提交')

  for (const [options, label] of [[{ web: 0 }, 'NAT 转发'], [{ acl: 0, status: 'Grace' }, 'NAT 建站']]) {
    await mount(options)
    await page.getByRole('tab', { name: label, exact: true }).click()
    await (options.web === 0 ? retained : web.getByText('app.example.com')).waitFor()
    assert.deepEqual(await page.evaluate(() => natFixture.reads), [options.web === 0 ? 'acl' : 'web'])
  }
  for (const options of [{ acl: 0, web: 0 }, { manual: '1' }, { status: 'Suspended' }, { control: false }, { module: 'mf_dcim' }]) {
    await mount(options)
    assert.equal(await tab.count(), 0)
    assert.deepEqual(await page.evaluate(() => natFixture.reads), [])
  }
  await page.evaluate(() => { natFixture.acl = []; natFixture.web = [] })
  await mount()
  await tab.click()
  await acl.getByText('暂无端口转发规则').waitFor()
  await web.getByText('暂无Web 建站规则').waitFor()
  report.checks.push('分别覆盖两种单能力、空数据、零配额、宽限期、暂停、人工管理、子账号权限及其他模块')
}
