import { useEffect, useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@ui/button'
import { Alert } from '@ui/feedback'
import { Input, Select, Textarea } from '@ui/input'
import { api } from '../lib/api'

const modes = {styled:'酷锐A1样式适配', cra1:'酷锐A1外壳', official:'完整官方页面', native:'V10 默认加载流程'}
const pendingDevice = '设备待确认'
const issues = ['选配显示','数量与周期','报价计算','提交订单','控制面板','移动端布局','加载异常','其他']

// Keep the listener on the module list so late replies still reach a collapsed row.
export function useVerificationVisits() {
  const [visits, setVisits] = useState([])
  useEffect(() => {
    function received(event) {
      if (event.key !== 'cra1.module.observation' || !event.newValue) return
      let item
      try { item = JSON.parse(event.newValue) } catch { return }
      if (!item || !Object.prototype.hasOwnProperty.call(modes, item.mode) ||
          !Number.isSafeInteger(item.product) || item.product < 1 || typeof item.mobile !== 'boolean') return
      setVisits(existing => {
        const run = existing.find(row => row.id === item.visit && row.key === item.key && row.surface === item.surface)
        if (!run || (run.productId && run.productId !== item.product)) return existing
        return existing.map(row => row !== run ? row : {
          ...row, productId:item.product, productName:row.productName || (typeof item.productName === 'string' ? item.productName : ''),
          mode:item.mode, device:item.mobile ? '手机' : '电脑'
        })
      })
    }
    window.addEventListener('storage', received)
    return () => window.removeEventListener('storage', received)
  }, [])
  function start(details) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2,'0')).join('')
    setVisits(existing => [...existing, {...details, id, device:pendingDevice, issue:details.surface === 'cart' ? '选配显示' : '控制面板'}])
    return id
  }
  function edit(id, field, value) {
    setVisits(existing => existing.map(row => row.id === id && (field !== 'device' || !row.mode) ? {...row, [field]:value} : row))
  }
  return {visits, start, edit}
}

export default function ModuleVerification({ module, changed, cartLabel, panelLabel, history }) {
  const moduleKey = module.key
  const [choice, setChoice] = useState('')
  const [manual, setManual] = useState({device:pendingDevice, issue:'选配显示'})
  const [copied, setCopied] = useState(null)
  const reportRef = useRef(null)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [host, setHost] = useState('')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    setLoading(true)
    api('api.release.modules.verify.get', { key: moduleKey, search, page }, { reauth:false, signal:controller.signal })
      .then(response => {
        if (controller.signal.aborted) return
        if (response.status !== 200) throw new Error(response.msg || '模块商品目录暂时无法读取')
        setData(response.data)
      })
      .catch(failure => { if (!controller.signal.aborted) { setData(null); setError(failure.message || '模块商品目录暂时无法读取，请重试。') } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [moduleKey, search, page, retry])

  const visits = history.visits.filter(row => row.key === moduleKey)
  const run = visits.find(row => row.id === choice) || visits[visits.length - 1]
  const { device, issue } = run || manual
  const productName = run?.productName || data?.products?.find(product => product.id === run?.productId)?.name || ''
  const summary = [
    '模块 '+(run?.label || data?.module?.label || module.label)+' · '+moduleKey+' · '+(run?.version || data?.module?.version || module.version || '版本未登记'),
    '商品 '+(run?.productId ? (productName ? productName+' ' : '')+'#'+run.productId : '待核对'),
    (run?.surface === 'panel' ? '控制面板' : '购物车')+' · '+device+' · '+(run?.mode ? modes[run.mode] : '实际模式未确认（已保存 '+(run?.savedLabel || cartLabel)+'）'),
    '问题分类 '+issue
  ].join('\n')
  function begin(event, surface, product) {
    if (event.type === 'auxclick' && event.button !== 1) return
    const anchor = event.currentTarget
    const original = anchor.getAttribute('href')
    const link = new URL(anchor.href)
    const id = history.start({
      key:moduleKey, surface, productId:product ? Number(product.id) : null, productName:product?.name || '',
      instance:surface === 'panel' ? host.trim() : '', label:data?.module?.label || module.label,
      version:data?.module?.version || module.version, savedLabel:surface === 'cart' ? cartLabel : panelLabel
    })
    link.searchParams.set('cra1_verify_visit', id)
    anchor.href = link.href
    // Keep the native new-tab action. The reusable link itself belongs to no visit.
    setTimeout(() => { if (anchor.href === link.href) anchor.setAttribute('href', original) }, 0)
    setChoice(id)
    setCopied(null)
  }
  function editFeedback(field, value) {
    if (run) history.edit(run.id, field, value)
    else setManual(current => ({...current, [field]:value}))
    setCopied(null)
  }
  async function copy() {
    let message = '反馈已复制'
    try { await navigator.clipboard.writeText(summary) }
    catch {
      if (reportRef.current?.value !== summary) return
      reportRef.current.focus()
      reportRef.current.select()
      message = '已选中反馈，可直接复制'
    }
    setCopied({id:run?.id, summary, message})
  }
  const hostId = host.trim()
  const panelUrl = /^[1-9]\d{0,14}$/.test(hostId) ? '/productdetail.htm?' + new URLSearchParams({ id: hostId, cra1_verify_module: moduleKey }) : ''
  return <section className="space-y-4 border-t border-line px-3 pb-4 pt-4" aria-label="模块快速验证">
    <p className="text-sm">已保存的设置 · 购物车：{cartLabel} · 产品控制面板：{panelLabel}</p>
    {changed && <Alert tone="warning">有未保存的展示设置，下面的入口使用已保存的设置。</Alert>}
    <section className="space-y-2" aria-label="验证购物车">
      <h3 className="text-sm font-medium">验证购物车选配</h3>
      <form className="flex flex-wrap items-center gap-2" onSubmit={event => {
        event.preventDefault()
        setSearch(query.trim())
        setPage(1)
        if (page === 1 && search === query.trim()) setRetry(value => value + 1)
      }}>
        <Input className="w-full max-w-xs" aria-label="关联商品名称或编号" placeholder="输入商品名称或编号" value={query} maxLength={70} onChange={event => setQuery(event.target.value)} />
        <Button variant="outline" type="submit" disabled={loading}>查询</Button>
      </form>
      {loading ? <p role="status" className="text-sm text-muted-foreground">正在读取关联商品…</p> : error ? <Alert tone="warning">{error} <Button variant="ghost" size="sm" onClick={() => setRetry(value => value + 1)}>重试</Button></Alert> : data && <>
        {!data.enabled && <Alert tone="warning">V10 中未启用此模块。启用后可验证对应购物车入口。</Alert>}
        {data.products.length ? <ul className="divide-y divide-line rounded-md border border-line">
          {data.products.map(product => <li key={product.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="min-w-0"><p className="break-words text-sm font-medium">{product.name}</p><p className="break-words text-xs text-muted-foreground">#{product.id} { [product.parent, product.group].filter(Boolean).join(' / ') }</p></div>
            {product.url ? <Button asChild variant="outline" size="sm"><a onClick={e=>begin(e,'cart',product)} onAuxClick={e=>begin(e,'cart',product)} href={product.url+'&cra1_verify_module='+encodeURIComponent(moduleKey)} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />打开选配页</a></Button>
              : <span className="text-xs text-muted-foreground">{product.hidden ? '商品或分组已隐藏' : '模块未启用'}</span>}
          </li>)}
        </ul> : <p className="text-sm text-muted-foreground">{search ? '没有匹配的关联商品。' : '此模块暂无关联商品。'}</p>}
        {data.pages > 1 && <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>上一页</Button>
          <span>第 {data.page} / {data.pages} 页，共 {data.total} 项</span>
          <Button size="sm" variant="outline" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>下一页</Button>
        </div>}
      </>}
    </section>
    <section className="space-y-2" aria-label="验证产品控制面板">
      <h3 className="text-sm font-medium">验证产品控制面板</h3>
      <p className="text-sm text-muted-foreground">请先在当前浏览器登录测试会员，再输入该会员的实例编号。打开面板后核对实际模块、展示方式和手机回退。</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input className="w-full max-w-xs" aria-label="测试会员的实例编号" placeholder="输入实例编号" inputMode="numeric" value={host} maxLength={15} onChange={event => setHost(event.target.value)} />
        {panelUrl ? <Button asChild size="sm" variant="outline"><a onClick={e=>begin(e,'panel',null)} onAuxClick={e=>begin(e,'panel',null)} href={panelUrl} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />打开面板验证</a></Button>
          : <Button size="sm" variant="outline" disabled>打开面板验证</Button>}
      </div>
      {hostId && !panelUrl && <p className="text-sm text-muted-foreground">请输入有效的数字编号。</p>}
    </section>
    <section className="space-y-2" aria-label="兼容反馈"><h3 className="text-sm font-medium">兼容反馈</h3>
      {!run && <p className="text-xs text-muted-foreground">打开商品选配页或控制面板后，可在这里核对设备和实际展示模式。</p>}
      {visits.length > 1 && <label className="grid min-w-0 gap-1 text-sm">验证记录
        <Select className="min-w-0 w-full" aria-label="验证记录" value={run.id} onChange={e=>{setChoice(e.target.value);setCopied(null)}}>
          {visits.map((v,index) => {
            const target = v.surface === 'panel' ? '控制面板 · 实例 #'+v.instance : '购物车 · '+v.productName+' #'+v.productId
            return <option key={v.id} value={v.id}>{(index+1)+'. '+target+' · '+v.device}</option>
          })}
        </Select>
      </label>}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">验证设备
          <Select className="min-w-0 w-full" aria-label="验证设备" disabled={!!run?.mode} value={device} onChange={e=>editFeedback('device',e.target.value)}>
            {[pendingDevice,'电脑','手机'].map(d=><option key={d}>{d}</option>)}
          </Select>
        </label>
        <label className="grid min-w-0 gap-1 text-sm">问题分类
          <Select className="min-w-0 w-full" aria-label="问题分类" value={issue} onChange={e=>editFeedback('issue',e.target.value)}>
            {issues.map(v=><option key={v}>{v}</option>)}
          </Select>
        </label>
      </div>
      <Textarea className="h-44 [field-sizing:content] supports-[field-sizing:content]:h-auto sm:h-auto" aria-label="兼容反馈内容" readOnly ref={reportRef} value={summary} rows={4}/>
      <Button type="button" size="sm" variant="outline" disabled={!run && !data} onClick={copy}>复制反馈</Button> <span role="status" className="text-xs">{copied?.summary === summary && copied.id === run?.id ? copied.message : ''}</span>
    </section>
  </section>
}

