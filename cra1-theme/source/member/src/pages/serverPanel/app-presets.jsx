import {useEffect,useMemo,useRef,useState} from 'react'
import {useRead} from '../../lib/use-read'
import {appPresetOrderGuard,validQuoteAmount} from './order-guard'
import {get,post,api as request,formatMoney,formatDateTime,commonData} from '../../lib'
import {Card,CardHeader,CardTitle,CardContent} from '../../ui/card'
import {Button} from '../../ui/button'
import {Field,Select} from '../../ui/input'
import {Alert,EmptyState} from '../../ui/feedback'
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,ConfirmDialog} from '../../ui/dialog'
import Cashier from '../../ui/cashier'
import {copyToClipboard} from './clipboard'
import {useToast} from '../../ui/toast'
export function useReinstallPreset({hostId, imageId, enabled}) {
  const scope = hostId + ':' + imageId
  const [choice, setChoice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [payment, setPayment] = useState(null)
  const [, refreshReceipt] = useState(0)
  const localOrders = useRef(new Map()), lock = useRef(false), active = useRef(null)
  const selected = enabled && choice?.scope === scope ? choice.id : 0
  const token = window.CRA1Shared?.Request?.getToken?.() || ''
  const guard = useMemo(() => appPresetOrderGuard(token, hostId, imageId, selected, localOrders.current), [token, hostId, imageId, selected])
  const params = {image_id:imageId, app_preset_id:selected, action:'reinstall'}
  const base = '/mf_cloud/' + hostId + '/app_preset'
  const list = useRead(async () => {
    const {data} = await get(base, {image_id:imageId, action:'reinstall'})
    const rows = Array.isArray(data) ? data : data?.list
    if (!Array.isArray(rows)) throw new Error('暂时无法读取可选应用。')
    return {scope, rows}
  }, [enabled, hostId, imageId], Boolean(enabled && imageId))
  const options = list.data?.scope === scope ? list.data.rows : null
  async function readPrice() {
    const {data} = await get(base + '/check', params)
    if (!validQuoteAmount(data?.price)) throw new Error('暂时无法确认应用费用。')
    return Number(data.price)
  }
  const offer = useRead(async () => {
    const amount = await readPrice()
    return {key:guard.key, amount}
  }, [guard, enabled], Boolean(enabled && guard))
  const amount = guard && offer.data?.key === guard.key ? offer.data.amount : null
  useEffect(() => {
    active.current = guard
    setFeedback(''); setPayment(null)
    const sync = event => { if (guard && event.detail === guard.key) refreshReceipt(n => n + 1) }
    window.addEventListener('cra1:app-preset-order-updated', sync)
    return () => { active.current = null; window.removeEventListener('cra1:app-preset-order-updated', sync) }
  }, [guard])
  useEffect(() => {
    if (guard && amount === 0) { guard.clearAfterConfirmation(); refreshReceipt(n => n + 1) }
  }, [guard, amount])
  let receipt
  try { receipt = guard?.read() } catch { receipt = {state:'unknown'} }

  async function verify() {
    if (!enabled || !selected) return 0
    let price
    try { price = await readPrice() } catch (e) { offer.retry(); throw e }
    if (!guard || price !== 0 || active.current !== guard) {
      offer.retry()
      throw new Error('应用费用尚未确认，请重新核对后再继续。')
    }
    return selected
  }
  async function buy() {
    if (!guard || !(amount > 0) || receipt || lock.current) return
    lock.current = true; setBusy(true); setFeedback('')
    try {
      const latest = await readPrice()
      if (active.current !== guard) return
      if (latest !== amount) { offer.retry(); setFeedback('应用费用已更新，请核对新金额。'); return }
      const result = await guard.submit(() => request(base + '/order', {method:'POST',body:params,orderCreation:true}))
      if (active.current === guard && result?.state === 'created') setPayment(result.orderId)
    } catch (e) {
      if (active.current === guard) setFeedback(window.CRA1Shared?.Errors?.message(e, {fallback:'暂时无法购买应用，请先查看订单。'}) || '暂时无法购买应用，请先查看订单。')
    } finally { lock.current = false; setBusy(false) }
  }
  const ready = !enabled || Boolean(options && (!selected || amount === 0))
  const view = enabled && imageId ? <div className="mt-4 space-y-2">
    {list.error ? <Alert tone="error">暂时无法读取可选应用。 <Button size="sm" variant="outline" onClick={list.retry}>重新加载应用</Button></Alert>
      : !options ? <p role="status" className="text-sm text-muted-foreground">正在读取可选应用…</p>
      : options.length > 0 && <Field label="安装应用" htmlFor="reinstall-preset">
          <Select id="reinstall-preset" value={selected} disabled={busy} onChange={e => setChoice({scope, id:Number(e.target.value)})}>
            <option value="0">不安装应用</option>{options.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>}
    {selected > 0 && offer.error && <Alert tone="error">暂时无法确认应用费用。 <Button size="sm" variant="outline" onClick={offer.retry}>重新询价</Button></Alert>}
    {selected > 0 && offer.loading && <p role="status" className="text-sm text-muted-foreground">正在查询应用费用…</p>}
    {amount > 0 && <div className="flex flex-wrap items-center gap-2"><span>应用费用：{formatMoney(amount)}</span>
      {!receipt && <Button disabled={busy} onClick={buy}>购买应用</Button>}</div>}
    {receipt && amount !== 0 && <Alert tone="warning">
      {receipt.state === 'created' ? <>应用订单已创建。 <Button size="sm" variant="outline" onClick={() => setPayment(receipt.orderId)}>继续支付</Button></>
        : <>暂时无法确认应用订单是否已创建，请先查看订单或联系客服。 <Button size="sm" variant="link" permission="Order::list" onClick={() => window.open('/finance.htm?tab=orders','_blank','noopener')}>查看订单</Button></>}
      {!guard.sending() && <Button size="sm" variant="link" onClick={() => {guard.clearAfterConfirmation(); refreshReceipt(n=>n+1); offer.retry()}}>
        {receipt.state === 'created' ? '已确认原订单取消，重新询价' : '已确认未下单，重新询价'}
      </Button>}
    </Alert>}
    {feedback && <Alert tone="warning">{feedback}</Alert>}
  </div> : null
  return {ready, verify, payment, view, cashier:payment && <Cashier orderId={payment} hostId={hostId} operation="appPreset" context={{imageId}} onClose={()=>setPayment(null)}/>}
}
export default function AppPresetTasks({hostId,onInstall}){
 const [data,setData]=useState(null),[page,setPage]=useState(1),[attempt,retry]=useState(0),[error,setError]=useState(''),[detail,setDetail]=useState(null),[confirm,setConfirm]=useState(null),[busy,setBusy]=useState(false),generation=useRef(0),lock=useRef(false),toast=useToast()
 useEffect(() => {
   const controller = new AbortController()
   let timer
   setData(null); setError('')
   async function load() {
     if (document.hidden) { timer = setTimeout(load, 5000); return }
     try {
       const r = await request(`/mf_cloud/${hostId}/app_preset_task`, {params:{page,per_page:10},signal:controller.signal})
       if (controller.signal.aborted) return
       if (!Array.isArray(r.data?.list)) throw new Error('暂时无法读取应用安装记录。')
       setData(r.data); setError('')
       if (r.data.list.some(task => [0,1].includes(Number(task.status)))) timer = setTimeout(load, 4000)
     } catch {
       if (!controller.signal.aborted) { setData(null); setError('暂时无法读取应用安装记录。') }
     }
   }
   load()
   return () => { controller.abort(); clearTimeout(timer) }
 }, [hostId,page,attempt])
 useEffect(()=>{if(!detail)return;const expiry=Number(detail.data?.verification_expires_at);const t=setTimeout(()=>setDetail(null),detail.kind==='credential'?(expiry?Math.max(0,Math.min(60000,expiry*1000-Date.now())):60000):300000);const clear=()=>{if(document.hidden)setDetail(null)};document.addEventListener('visibilitychange',clear);return()=>{clearTimeout(t);document.removeEventListener('visibilitychange',clear)}},[detail])
 useEffect(()=>()=>{generation.current++},[hostId])
 async function read(task,kind){if(lock.current)return;lock.current=true;setBusy(true);const ticket=++generation.current;try{const r=await get(kind==='log'?`/theme/host/${hostId}/app-preset-task/${task.id}/log`:`/mf_cloud/${hostId}/app_preset_task/${task.id}/${kind}`);if(ticket===generation.current)setDetail({kind,task,data:r.data})}catch(e){toast(e.message,'error')}finally{lock.current=false;setBusy(false)}}
 async function submit(){if(lock.current||!confirm)return;lock.current=true;setBusy(true);try{await post(`/mf_cloud/${hostId}/${confirm.kind==='retry'?`app_preset_task/${confirm.task.id}/retry`:`app_preset_binding/${confirm.task.binding_id}/uninstall`}`,{});setConfirm(null);retry(n=>n+1);toast('请求已提交','success')}catch(e){toast(e.message,'error')}finally{lock.current=false;setBusy(false)}}
 const labels={0:'等待安装',1:'安装中',2:'已完成',3:'安装失败',4:'已终止'}
 return <Card><CardHeader className="flex-row items-center justify-between"><CardTitle>应用管理</CardTitle><div className="flex gap-2"><Button variant="outline" size="sm" onClick={()=>retry(n=>n+1)}>{error ? '重新加载安装记录' : '刷新'}</Button><Button permission="action:control" size="sm" onClick={()=>onInstall()}>安装应用</Button></div></CardHeader><CardContent className="space-y-3">{error&&<Alert tone="error">{error}</Alert>}{!data&&error?null:!data&&!error?<p role="status">正在读取安装任务…</p>:!data?.list?.length?<EmptyState title="暂无安装任务"/>:data.list.map(task=><div key={task.id} className="rounded-lg border border-line p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{task.preset_name}</strong><span className="text-xs">{labels[task.status] || '处理中'} {Number(task.status)===1?`${Number(task.progress)||0}%`:''}</span></div><p className="my-2 text-xs text-muted-foreground">{formatDateTime(task.create_time)}</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={()=>read(task,'log')}>查看日志</Button>{Number(task.status)===2&&<Button permission="action:control" size="sm" variant="outline" disabled={busy} onClick={()=>read(task,'credential')}>查看凭据</Button>}{Number(task.retryable)===1&&<Button permission="action:control" size="sm" disabled={busy} onClick={()=>setConfirm({task,kind:'retry'})}>重新安装</Button>}{Number(task.uninstallable)===1&&Number(task.is_current_binding)===1&&<Button permission="action:control" variant="danger" size="sm" disabled={busy} onClick={()=>setConfirm({task,kind:'uninstall'})}>卸载应用</Button>}</div></div>)}{Number(data?.total)>10&&<div className="flex items-center justify-center gap-3"><Button size="sm" variant="outline" disabled={page<=1} onClick={()=>setPage(n=>n-1)}>上一页</Button><span>{page}</span><Button size="sm" variant="outline" disabled={page*10>=Number(data.total)} onClick={()=>setPage(n=>n+1)}>下一页</Button></div>}
 <ConfirmDialog open={!!confirm} onCancel={()=>!busy&&setConfirm(null)} title={confirm?.kind==='retry'?'重新安装应用':'卸载应用'} description="请先确认业务数据已备份，再执行此操作。" onConfirm={submit} busy={busy}/>
 <Dialog open={!!detail} onOpenChange={v=>{if(!v){generation.current++;setDetail(null)}}}><DialogContent><DialogHeader><DialogTitle>{detail?.kind==='credential'?'应用凭据':'安装日志'}</DialogTitle><DialogDescription>{detail?.task.preset_name}</DialogDescription></DialogHeader>{detail?.kind==='credential'?Number(detail.data?.valid)===1?<dl className="space-y-3">{(detail.data.credentials||[]).map(f=><div key={f.key}><dt className="text-xs text-muted-foreground">{f.labels?.[commonData().lang_home]||f.labels?.['zh-cn']||f.key}</dt><dd className="flex items-start justify-between gap-3 whitespace-pre-wrap break-all text-sm">{String(f.value ?? '')}<Button size="sm" variant="ghost" onClick={async()=>toast(await copyToClipboard(String(f.value ?? ''))?'已复制':'复制失败')}>复制</Button></dd></div>)}</dl>:<p>凭据暂不可用，请稍后重新查看。</p>:<pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap text-xs">{window.CRA1Shared?.Runtime?.error({message:detail?.data?.full_log || (detail?.data?.logs||[]).map(l=>`${l.create_time} ${l.message}`).join('\n')})}</pre>}</DialogContent></Dialog>
 </CardContent></Card>
}
