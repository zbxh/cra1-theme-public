import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../ui/card'
import { Alert, Badge, Skeleton } from '../../ui/feedback'
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../ui/dialog'
import { Input, Label } from '../../ui/input'
import { Select } from '../../ui/select'
import { useToast } from '../../ui/toast'
import { CopyText } from './manage'
import { usePanelResource } from './use-resource'

const protocols = { 1: 'TCP', 2: 'UDP', 3: 'TCP+UDP' }
const fieldClass = 'min-w-0 break-words text-sm md:px-3 md:py-3'
const mobileLabel = 'block text-xs text-muted-foreground md:hidden'

export default function NatTab({ api, aclLimit, webLimit, onChanged }) {
  return (
    <div role="tabpanel" id="server-nat-panel" aria-labelledby="server-nat-tab" className="space-y-4">
      {aclLimit > 0 && <RuleSection api={api} kind="acl" limit={aclLimit} onChanged={onChanged} />}
      {webLimit > 0 && <RuleSection api={api} kind="web" limit={webLimit} onChanged={onChanged} />}
    </div>
  )
}

function RuleSection({ api, kind, limit, onChanged }) {
  const forwarding = kind === 'acl'
  const title = forwarding ? '端口转发' : 'Web 建站'
  const addLabel = forwarding ? '添加转发规则' : '添加建站规则'
  const identityLabel = forwarding ? '规则名称' : '域名'
  const endpointLabel = forwarding ? '公网地址和端口' : '外部端口'
  const [action, setAction] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [submittedList, setSubmittedList] = useState(null)
  const lock = useRef(false)
  const toast = useToast()
  const { data, error: readError, load } = usePanelResource({
    id: forwarding ? 'natAcl' : 'natWeb', scope: api, interval: 0, readOnMount: true,
    fetch: async ({ signal }) => {
      const reader = api.withSignal(signal)
      const { data: result } = await (forwarding ? reader.natAcl() : reader.natWeb())
      if (!Array.isArray(result?.list)) throw new Error('规则读取失败')
      return { rows: result.list, count: Math.max(result.list.length, Number(result.count) || 0) }
    },
  })
  const ready = !!data && !readError && submittedList !== data
  const full = !!data && data.count >= limit
  // 魔方云保留 ID 最小的转发规则。供应商返回的行顺序可能不同。
  const defaultId = forwarding && data?.rows.length ? Math.min(...data.rows.map(row => Number(row.id))) : null
  const close = () => {
    if (!lock.current) { setAction(null); setError('') }
  }
  const mutate = async (request, success) => {
    if (!ready || lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await request()
      setSubmittedList(data)
      setAction(null)
      toast(success, 'success')
      load()
      onChanged?.()
    } catch (cause) {
      setError(window.CRA1Shared?.Errors?.message(cause) || '这次操作未完成，请稍后重试。')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const create = (event) => {
    event.preventDefault()
    if (!ready || full || lock.current) return
    const fields = new FormData(event.currentTarget)
    const identity = String(fields.get('identity') || '').trim()
    if (!identity) return setError(forwarding ? '请填写规则名称。' : '请填写要绑定的域名。')
    if (!forwarding && (!/^[a-z0-9.-]+$/i.test(identity) || /^[.-]|[.-]$/.test(identity))) {
      return setError('域名只能使用字母、数字、点和短横线，开头和结尾须为字母或数字。')
    }
    const internal = Number(fields.get('int_port'))
    if (!Number.isInteger(internal) || internal < 1 || internal > 65535) return setError('内部端口请输入 1 到 65535 之间的整数。')
    if (!forwarding) {
      return mutate(() => api.addNatWeb({ domain: identity, int_port: internal }), '建站规则已添加')
    }
    const external = Number(fields.get('ext_port'))
    if (event.currentTarget.elements.ext_port.validity.badInput || !Number.isInteger(external) ||
        external < 0 || external > 65535 || [22, 80, 443].includes(external)) {
      return setError('外部端口可留空自动分配。手动输入时请使用 1 到 65535 之间的整数，避开保留端口 22、80 和 443。')
    }
    const body = { name: identity, protocol: Number(fields.get('protocol')), int_port: internal }
    if (external) body.ext_port = external
    return mutate(() => api.addNatAcl(body), '转发规则已添加')
  }
  const remove = () => {
    const row = action?.row
    if (!row || Number(row.id) === defaultId || !data?.rows.some(item => item.id === row.id)) return
    return mutate(() => forwarding ? api.delNatAcl({ nat_acl_id: row.id }) : api.delNatWeb({ nat_web_id: row.id }), '规则已删除')
  }

  return (
    <section aria-label={title}>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CardTitle>{title}</CardTitle>
              {data && <Badge tone={full ? 'warning' : 'muted'}>已用 {data.count} / {limit}</Badge>}
            </div>
            {full ? <span className="text-xs text-muted-foreground">已达上限</span> : (
              <Button size="sm" variant="outline" disabled={!ready} onClick={() => setAction({ type: 'add' })}>
                <Plus className="size-3.5" aria-hidden="true" />{addLabel}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {readError && <Alert tone="error" role="alert">
            暂时无法读取{title}规则。<Button size="sm" variant="link" onClick={load}>重新加载</Button>
          </Alert>}
          {!data && !readError && <div role="status" aria-label={`正在读取${title}规则`}><Skeleton className="h-16 w-full" /></div>}
          {data?.rows.length === 0 && !readError && <p className="py-5 text-center text-sm text-muted-foreground">暂无{title}规则</p>}
          {!!data?.rows.length && (
            <table aria-label={`${title}规则`} className="block w-full text-left md:table md:table-fixed">
              <thead className="hidden border-b border-line bg-surface-alt text-xs text-muted-foreground md:table-header-group">
                <tr>{[identityLabel, endpointLabel, '内部端口', ...(forwarding ? ['协议'] : []), '操作'].map(label =>
                  <th key={label} scope="col" className="px-3 py-2.5 font-medium last:w-20 last:text-right">{label}</th>)}</tr>
              </thead>
              <tbody className="block divide-y divide-line md:table-row-group">
                {data.rows.map(row => {
                  const protocol = protocols[row.protocol] || row.protocol || '—'
                  const address = row.ip || (row.forward_ip && row.ext_port ? `${row.forward_ip}:${row.ext_port}` : row.forward_ip || row.ext_port)
                  return (
                    <tr key={row.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 py-3 text-ink md:table-row">
                      <th scope="row" className={`${fieldClass} text-left font-medium [overflow-wrap:anywhere]`}>
                        {(forwarding ? row.name : row.domain) || '—'}
                        <span className="block text-xs font-normal text-muted-foreground">ID {row.id}</span>
                      </th>
                      <td className={fieldClass}><span className={mobileLabel}>{endpointLabel}</span>
                        {forwarding ? <CopyText value={address} className="max-w-full font-mono [overflow-wrap:anywhere]" /> : row.ext_port ?? '—'}
                      </td>
                      <td className={fieldClass}><span className={mobileLabel}>内部端口{forwarding ? ' / 协议' : ''}</span>
                        {row.int_port ?? '—'}{forwarding && <span className="md:hidden"> / {protocol}</span>}
                      </td>
                      {forwarding && <td className={`${fieldClass} hidden md:table-cell`}>{protocol}</td>}
                      <td className="col-start-2 row-start-1 self-start text-right text-xs md:px-3 md:py-3">
                        {Number(row.id) === defaultId ? <span className="whitespace-nowrap text-muted-foreground">默认规则</span> :
                          <Button size="sm" variant="ghost" className="text-danger" disabled={!ready} onClick={() => setAction({ type: 'delete', row })}>删除</Button>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
      {action?.type === 'add' && (
        <Dialog open onOpenChange={open => { if (!open) close() }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{addLabel}</DialogTitle>
              <DialogDescription>{forwarding ? '将公网端口转发到实例的内部端口。' : '通过域名访问实例上的 Web 服务。'}</DialogDescription>
            </DialogHeader>
            <form onSubmit={create} noValidate className="space-y-3">
              <div><Label htmlFor="nat-identity">{identityLabel}</Label>
                <Input id="nat-identity" name="identity" required maxLength={forwarding ? 100 : 255} placeholder={forwarding ? '例如 Web 服务' : '例如 www.example.com'} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label htmlFor="nat-external">外部端口</Label>
                  {forwarding ? <Input id="nat-external" name="ext_port" type="number" min="0" max="65535" placeholder="自动分配" /> :
                    <Input id="nat-external" value="80" readOnly />}
                </div>
                <div><Label htmlFor="nat-internal">内部端口</Label>
                  <Input id="nat-internal" name="int_port" type="number" required min="1" max="65535" placeholder="1–65535" />
                </div>
              </div>
              {forwarding && <div><Label htmlFor="nat-protocol">协议</Label>
                <Select id="nat-protocol" name="protocol" defaultValue="1">
                  {Object.entries(protocols).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </Select>
              </div>}
              {error && <Alert tone="error" role="alert">{error}</Alert>}
              <DialogFooter>
                <Button variant="outline" onClick={close} disabled={busy}>取消</Button>
                <Button type="submit" disabled={busy || !ready || full}>{busy ? '正在添加…' : '确认添加'}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {action?.type === 'delete' && <ConfirmDialog open title={`删除${title}规则`} tone="danger" confirmText="确认删除"
        description={<>{`确定删除「${action.row.name || action.row.domain || action.row.id}」吗？`}{error && <span role="alert" className="mt-2 block text-danger">{error}</span>}</>}
        busy={busy || !ready} onCancel={close} onConfirm={remove} />}
    </section>
  )
}
