import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Button } from '@ui/button'
import { Checkbox, Input } from '@ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@ui/dialog'
import { Alert } from '@ui/feedback'
import { globalTarget, indexCatalog, isConfigured, ruleAt, bindingAt, targetKey } from './cart-description-rules'
import { api } from '../lib/api'

export function useCartCatalog(enabled) {
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    setError('')
    api('api.cart.descriptions.catalog', {}, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return
      if (result.status !== 200) throw new Error(result.msg || 'V10 商品目录暂时无法读取')
      setCatalog(result.data)
    }).catch(error => { if (!controller.signal.aborted) setError(error.message) })
    return () => controller.abort()
  }, [enabled, attempt])
  const index = useMemo(() => indexCatalog(catalog), [catalog])
  return { catalog, index, error, onRetry: () => setAttempt(value => value + 1) }
}

function searchTerms(value) {
  return value.normalize('NFKC').trim().toLowerCase().split(/\s+/u).filter(Boolean)
}

const pageSize = 48

function DirectoryPage({ rows, label, children, className }) {
  const [requested, setRequested] = useState(1)
  const pages = Math.ceil(rows.length / pageSize)
  const page = Math.max(1, Math.min(pages, requested))
  function jump(input) {
    const value = Number(input.value)
    if (Number.isInteger(value) && value >= 1 && value <= pages) setRequested(value)
    else input.value = page
  }
  return <div className={className}>
    {pages > 1 && <div className="cart-desc-pages" role="group" aria-label={label + '分页'}>
      <Button type="button" variant="ghost" size="sm" disabled={page === 1} onClick={() => setRequested(page - 1)}>上一页</Button>
      <input key={page} aria-label={label + '页码'} type="number" min="1" max={pages} defaultValue={page}
        onBlur={event => jump(event.currentTarget)} onKeyDown={event => { if (event.key === 'Enter') {
          event.preventDefault(); jump(event.currentTarget)
        } }} /><span> / {pages}</span>
      <Button type="button" variant="ghost" size="sm" disabled={page === pages} onClick={() => setRequested(page + 1)}>下一页</Button>
    </div>}
    <ul>{rows.slice((page - 1) * pageSize, page * pageSize).map(children)}</ul>
  </div>
}

function previewBranches(rows, allowed) {
  return rows.flatMap(row => {
    if (!row.children) return allowed(row) ? [row] : []
    const children = previewBranches(row.children, allowed)
    return children.length ? [{ ...row, children }] : []
  })
}

export function CatalogRows({ catalog, index, rules, orphans = [], query, current, onChoose,
  checked, onCheck, productsOnly = false, allowProduct, error, onRetry, renderBadge }) {
  const [expanded, setExpanded] = useState({})
  const search = query.trim().normalize('NFKC').toLowerCase()
  const terms = useMemo(() => searchTerms(search), [search])
  const matches = row => {
    const text = (row.path + ' #' + row.id).normalize('NFKC').toLowerCase()
    return terms.every(term => text.includes(term))
  }
  const rows = useMemo(() => {
    if (!terms.length) return productsOnly && allowProduct ? previewBranches(index.roots, allowProduct) : index.roots
    const result = []
    for (const row of index.targets.values()) {
      if (row.scope === 'global') continue
      if (productsOnly && (row.scope !== 'product' || (allowProduct && !allowProduct(row)))) continue
      if (matches(row)) result.push(row)
    }
    return result
  }, [index, terms, productsOnly, allowProduct])
  const missing = orphans.filter(matches)
  const activeKey = targetKey(current)
  const bulk = Boolean(onCheck)

  function render(row) {
    const key = targetKey(row)
    const active = key === activeKey
    const folder = productsOnly && !!row.children
    const branch = !search && !!row.children?.length
    const open = Boolean(expanded[key])
    const toggle = () => setExpanded(items => ({ ...items, [key]: !items[key] }))
    const rule = ruleAt(rules, row)
    const binding = bindingAt(rules, row)
    const status = rule.mode === 'hide' ? '隐藏' : binding?.ref ? '共用' : isConfigured(binding) ? '自定义' : ''
    const labels = <><span className="cart-desc-name" title={row.path}>{search ? row.path : row.name}</span>
      {row.hidden && <small title="V10 未公开">未公开</small>}
      {!folder && (renderBadge ? renderBadge(row) : status && <small>{status}</small>)}
      {active && bulk && <small>当前编辑</small>}</>
    return <li key={key}>
      <div className="cart-desc-row">
        {branch ? <Button type="button" size="icon" variant="ghost" className="cart-desc-branch-toggle"
          aria-expanded={open} aria-label={(open ? '收起' : '展开') + row.name} onClick={toggle}>
          <ChevronRight size={15} aria-hidden="true" />
        </Button> : <span className="cart-desc-branch-space" aria-hidden="true" />}
        {folder ? (branch ? <button type="button" className="cart-desc-item" aria-expanded={open}
          aria-label={'目录：' + row.path} onClick={toggle}>{labels}</button>
          : <span className="cart-desc-item cart-desc-heading">{labels}</span>) : bulk ? <label className="cart-desc-item">
          <Checkbox checked={active || checked.has(key)} onChange={event => onCheck(key, event.target.checked)}
            disabled={active} aria-label={row.path} />{labels}
        </label> : <button type="button" className="cart-desc-item" aria-current={active ? 'true' : undefined}
          aria-label={row.path} onClick={() => onChoose(row)}>{labels}</button>}
      </div>
      {open && branch && <DirectoryPage className="cart-desc-children" label={row.path} rows={row.children}>{render}</DirectoryPage>}
    </li>
  }

  return <div className="cart-desc-directory" aria-label="V10 商品与分组">
    {error && <div className="space-y-2"><Alert tone="error">{error}</Alert>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>重新读取商品</Button></div>}
    {!catalog && !error && <p className="cart-desc-note" role="status">正在读取 V10 商品目录…</p>}
    {catalog && !rows.length && <p className="cart-desc-note" role="status">{search ? '没有匹配的商品或分组' : '此范围暂无可选商品或分组'}</p>}
    <DirectoryPage key={search} label={search ? '搜索结果' : '商品目录'} rows={rows}>{render}</DirectoryPage>
    {missing.length > 0 && <div className="cart-desc-missing">
      <p className="cart-desc-note">未匹配的已保存规则</p>
      <DirectoryPage key={search} label="未匹配规则" rows={missing}>{render}</DirectoryPage>
    </div>}
  </div>
}

export function TargetPicker({ title, description, current, onChoose, productsOnly, showDefault = true, ...props }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const input = useRef(null)
  const trigger = useRef(null)
  const choose = row => { onChoose(row); setOpen(false) }
  const defaultTarget = productsOnly ? null : globalTarget
  const hint = productsOnly ? '搜索范围内的商品' : '搜索分组、商品或完整分类路径'
  return <Dialog open={open} onOpenChange={next => { setOpen(next); if (next) setQuery('') }}>
    <DialogTrigger asChild>
      <Button ref={trigger} type="button" variant="outline" className="cart-desc-trigger" title={current.path}
        aria-label={title + '，当前为' + current.path}>
        <span>{current.path}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </Button>
    </DialogTrigger>
    <DialogContent className="cart-desc-dialog" onOpenAutoFocus={event => { event.preventDefault(); input.current?.focus() }}
      onCloseAutoFocus={event => { if (trigger.current) { event.preventDefault(); trigger.current.focus() } }}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <div className="cart-desc-dialog-body">
        <Input ref={input} type="search" value={query} onChange={event => setQuery(event.target.value)}
          aria-label={hint} placeholder={hint} />
        {showDefault && <Button type="button" variant="ghost" className="cart-desc-default"
          aria-current={productsOnly ? (current.scope === 'product' ? undefined : 'true')
            : (current.scope === 'global' ? 'true' : undefined)} onClick={() => choose(defaultTarget)}>
          {productsOnly ? '按当前对象预览' : '全局说明'}
        </Button>}
        <CatalogRows {...props} query={query} current={current} productsOnly={productsOnly} onChoose={choose} />
      </div>
    </DialogContent>
  </Dialog>
}
