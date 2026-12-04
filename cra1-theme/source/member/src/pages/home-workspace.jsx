import { useEffect, useRef, useState } from 'react'
import { Bookmark, CalendarDays, GripVertical, LayoutDashboard, Server, Wallet, Activity, Link2 } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card'
import { Button } from '../ui/button'
import { Select } from '../ui/select'
import { Checkbox, Input } from '../ui/input'
import { Alert } from '../ui/feedback'
import { useAccess } from '../ui/access'
import { api, formatDate, formatMoney } from '../lib'
import { loadHomeProducts } from '../lib/home-products'
import { memberProductCategories } from '../lib/member-navigation'
import { articleSource } from '../lib/article-timeline'
import { defaultPolicy, widgets, useMemberWorkspace, filterUrl } from '../lib/member-workspace'

const ticketRule='addon\\idcsmart_ticket\\controller\\clientarea\\TicketController::ticketList'
const flowRule='server\\mf_cloud\\controller\\home\\CloudController::flowDetail'
const titles={pins:Server,renew:CalendarDays,finance:Wallet,links:Link2,usage:Activity,views:Bookmark}
const panel=h=>'/productdetail.htm?id='+encodeURIComponent(h.id)
const name=h=>[h.product_name,h.name].filter(Boolean).join(' · ') || '产品 #'+h.id
const equalRows=(a,b)=>a.length===b.length && a.every((row,i)=>['id','width','style'].every(key=>row[key]===b[i][key]))
const canOpen=url=>window.CRA1Shared?.Access?.canUrl(url)

export function ProductLink({host,children,...props}) {
  const {can}=useAccess()
  const href=panel(host)
  return can('Host::index') && canOpen(href) ? <a href={href} {...props}>{children}</a> : <span {...props}>{children}</span>
}

function useResource(enabled, load, key) {
  const [state,set]=useState(null)
  const [retry,setRetry]=useState(0)
  const token=window.CRA1Shared?.Request?.getToken()
  useEffect(()=>{
    if(!enabled){set(null);return}
    const c=new AbortController()
    const owner={key,token,retry}
    async function read(){
      try {
        const value=await load(c.signal)
        if(!c.signal.aborted)set({...owner,status:'ready',value})
      } catch {
        if(!c.signal.aborted)set({...owner,status:'error'})
      }
    }
    read()
    return ()=>c.abort()
  },[enabled,key,token,retry])
  const current=enabled && state && state.key===key && state.token===token && state.retry===retry
  return {status:current?state.status:'loading',value:current?state.value:null,retry:()=>setRetry(n=>n+1)}
}
function Resource({data,children}) {
  if(data.status==='error')return <p role="status">数据暂时无法读取。 <Button size="sm" variant="ghost" onClick={data.retry}>重新加载</Button></p>
  if(data.status==='loading')return <p role="status">正在读取…</p>
  return children(data.value)
}
function resourceList(result) {
  const list=result.data?.list
  if(list==null)return []
  if(!Array.isArray(list))throw new Error('列表格式无效')
  return list
}
function RenewalList({hosts}) {
  const [limit, setLimit] = useState(12)
  if (!hosts.length) return <p>此时间范围内没有待续费产品。</p>
  return <>
    <ul className="workspace-list workspace-renewals" aria-label="到期产品">{hosts.slice(0,limit).map(h=>
      <li key={h.id}><ProductLink host={h}><span className="workspace-renewal-name">{name(h)}</span><small>{formatDate(h.due_time)}</small></ProductLink></li>
    )}</ul>
    {hosts.length>limit && <Button size="sm" variant="ghost" onClick={()=>setLimit(n=>n+12)}>
      显示更多产品（还有 {hosts.length-limit} 个）
    </Button>}
  </>
}
function Calendar({hosts,style}) {
  const [month,setMonth]=useState(()=>{const now=new Date();return new Date(now.getFullYear(),now.getMonth(),1)})
  const [day,setDay]=useState(null)
  const upcoming=hosts.filter(h=>h.due_time>0 && !['free','onetime','on_demand'].includes(h.billing_cycle)).sort((a,b)=>a.due_time-b.due_time)
  if (style!=='calendar') return <RenewalList key="list" hosts={upcoming}/>
  const dates=new Map()
  for (const h of upcoming) {
    const date=new Date(h.due_time*1000)
    if (date.getFullYear()!==month.getFullYear() || date.getMonth()!==month.getMonth()) continue
    if (!dates.has(date.getDate())) dates.set(date.getDate(),[])
    dates.get(date.getDate()).push(h)
  }
  function changeMonth(offset) {
    setMonth(current=>new Date(current.getFullYear(),current.getMonth()+offset,1))
    setDay(null)
  }
  return <div className="workspace-calendar"><div className="workspace-month">
    <Button size="sm" variant="ghost" aria-label="上个月" onClick={()=>changeMonth(-1)}>上月</Button>
    <b aria-live="polite">{month.getFullYear()} 年 {month.getMonth()+1} 月</b><Button size="sm" variant="ghost" aria-label="下个月" onClick={()=>changeMonth(1)}>下月</Button></div>
    <div className="workspace-days">{'一二三四五六日'.split('').map(d=><small key={d}>{d}</small>)}{Array.from({length:(month.getDay()+6)%7},(_,i)=><span key={'s'+i}/>)}{Array.from({length:new Date(month.getFullYear(),month.getMonth()+1,0).getDate()},(_,i)=><button type="button" key={i} disabled={!dates.has(i+1)} aria-pressed={day===i+1} aria-label={(i+1)+'日，'+(dates.get(i+1)?.length||0)+'个产品到期'} onClick={()=>setDay(day===i+1?null:i+1)}>{i+1}</button>)}</div>
    {day!==null && <div className="workspace-date-filter">
      <span role="status">显示 {month.getMonth()+1} 月 {day} 日到期的产品</span>
      <Button size="sm" variant="ghost" onClick={()=>setDay(null)}>查看整月</Button>
    </div>}
    <RenewalList key={month.getTime()+'-'+day} hosts={day===null?[...dates.values()].flat():dates.get(day)||[]}/>
  </div>
}
function WorkspaceChoices({options, selection, limit, label, emptyText, disabled, onChange}) {
  const [query,setQuery]=useState('')
  const term=query.trim()
  const matches=term ? options.filter(option=>window.CRA1Shared.SearchMatch.score(option.label,term,{description:option.description})) : options
  const available=new Set(options.map(option=>option.id))
  const availableSelection=selection.filter(id=>available.has(id))
  const unavailable=selection.length-availableSelection.length
  function toggle(id) {
    if(selection.includes(id)) onChange(selection.filter(value=>value!==id))
    else if(selection.length<limit) onChange([...selection,id])
  }
  return <div className="workspace-choice-picker">
    {options.length>0 && <Input type="search" aria-label={label} placeholder={label} value={query} onChange={event=>setQuery(event.target.value)}/>}
    <div className="workspace-choice-summary"><small aria-live="polite">已选 {selection.length} / {limit}{unavailable>0 && `，其中 ${unavailable} 项暂不可用`}</small>
      {unavailable>0 && <Button size="sm" variant="ghost" disabled={disabled} onClick={()=>onChange(availableSelection)}>移除暂不可用项</Button>}
    </div>
    {matches.length ? <div className="workspace-checks">{matches.map(option=><label key={option.id}>
      <Checkbox checked={selection.includes(option.id)} disabled={disabled||!selection.includes(option.id)&&selection.length>=limit} onChange={()=>toggle(option.id)}/>
      <span>{option.label}</span>
    </label>)}</div> : <p role="status">{options.length ? '没有匹配项。' : emptyText}</p>}
  </div>
}
function Usage({host,style}) {
  const {access}=useAccess()
  const flow=useResource(true,async signal=>(await api('/cra1-theme/module/mf_cloud/'+host.id+'/flow',{signal})).data,access)
  return <li><ProductLink host={host}>{name(host)}</ProductLink><Resource data={flow}>{value=>{
    const number=v=>typeof v==='number'||(typeof v==='string'&&v.trim()) ? Number(v) : NaN
    const used=number(value?.used_num),cap=number(value?.total_num)
    if(!Number.isFinite(used)||!Number.isFinite(cap)||used<0||cap<0)return <small>此产品暂无用量数据</small>
    return <><small>{used.toFixed(2)} GB / {cap===0?'不限流量':cap+' GB'}</small>{cap>0&&style==='bars'&&<progress aria-label={name(host)+'流量用量'} value={Math.min(used,cap)} max={cap}/>}</>
  }}</Resource></li>
}
export default function HomeWorkspace({config,quickLinks,account,renderLegacy,renderWidget}) {
  const {access,can}=useAccess(),personal=useMemberWorkspace()
  const [draft,setDraft]=useState(null),[previews,setPreviews]=useState(false),[resetIntent,setResetIntent]=useState(false)
  const [notice,setNotice]=useState(''),[drag,setDrag]=useState(null)
  const editRevision=useRef(null)
  useEffect(()=>{
    if(draft && !personal.busy && editRevision.current!==personal.data?.layoutRevision){setDraft(null);setNotice('布局已在其他窗口更新，请重新打开自定义首页。')}
  },[draft,personal.busy,personal.data?.layoutRevision])
  const rules=config?.home_layout?.modules||defaultPolicy
  const customAllowed=!!config && Number(config.home_layout?.enabled??1)===1
  const financeItems=[
    ['余额',account?.credit==null?'—':formatMoney(account.credit),'/finance.htm?tab=credit','Account::creditList'],
    ['本月消费',account?.this_month_consume==null?'—':formatMoney(account.this_month_consume),'/finance.htm?tab=transactions','Transaction::list'],
    ['待付订单',account?.unpaid_order??'—','/finance.htm?tab=orders','Order::list'],
  ].filter(([, ,url,rule])=>can(rule)&&canOpen(url))
  const available=id=>{
    if(id==='hosts')return can('Host::homeHostList')
    if(id==='renew')return !!window.__CRA1_RUNTIME__?.features?.renew && can('Host::homeHostList')
    if(id==='pins'||id==='views')return can('Host::list') && canOpen('/productList.htm')
    if(id==='usage')return window.__CRA1_RUNTIME__?.usage_modules?.includes('mf_cloud') && can('Host::homeHostList')&&can('Host::index')&&can(flowRule)
    if(id==='finance')return financeItems.length>0
    if(id==='tickets')return !!window.__CRA1_RUNTIME__?.features?.ticket && can(ticketRule)
    if(id==='news' && !window.__CRA1_RUNTIME__?.features?.[articleSource(config?.home_news?.source)])return false
    if(id==='quick')return !!quickLinks?.length
    const section={banner:'home_banner',todo:'home_todo',news:'home_news',security:'home_security'}[id]
    if(section && config?.[section] && !Number(config[section].enabled))return false
    return true
  }
  const choices=rules.filter(w=>widgets.has(w.id)&&Number(w.allowed)&&available(w.id))
  const allowed=new Set(choices.map(w=>w.id))
  const defaults=rules.filter(w=>Number(w.allowed)&&Number(w.visible))
  const personalLayout=customAllowed?personal.data?.layout:null
  const waitingForLayout=customAllowed&&!window.__THEME_PREVIEW__&&!!window.CRA1Shared?.Request?.getToken()&&!personal.data&&!personal.error
  const current=personalLayout||{rows:defaults,links:[],hosts:[]}
  const active=draft||current
  const savedViews=personal.data?.filters?.filter(f=>f.home)||[]
  const rows=active.rows.filter(w=>allowed.has(w.id)&&(w.id!=='views'||savedViews.length>0||draft&&!previews))
  const displaying=id=>!waitingForLayout&&rows.some(w=>w.id===id)
  const useLegacy=!draft&&!personalLayout&&!savedViews.length&&equalRows(defaults,defaultPolicy.filter(w=>w.visible))&&rules.every(w=>Number(w.allowed))
  const needHosts=displaying('hosts')||displaying('renew')||(customAllowed&&displaying('usage'))
  const hosts=useResource(needHosts,signal=>loadHomeProducts((url,params)=>api(url,{params,signal}),()=>signal.aborted),access)
  const navigation=useResource(displaying('hosts'),memberProductCategories,access)
  const products={inventory:hosts,navigation}
  const links=useResource(customAllowed&&displaying('links'),()=>window.CRA1Shared.MemberSearchPages.list(),access)
  const pins=useResource(displaying('pins'),async signal=>resourceList(await api('/cra1-theme/member/product-list',{params:{tab:'all',only_pinned:1,page:1,limit:50},signal})),access)
  const orderDetails=!waitingForLayout && financeItems.some(([, , ,rule])=>rule==='Order::list') && rows.some(w=>w.id==='finance'&&w.style==='orders')
  const orders=useResource(orderDetails,async signal=>resourceList(await api('/order',{params:{status:'Unpaid',limit:5,page:1},signal})),access)
  function modify(value){if(!personal.busy){setResetIntent(false);setDraft(value)}}
  function move(id,offset,other) {
    const next=active.rows.filter(w=>allowed.has(w.id)),i=next.findIndex(w=>w.id===id),j=other?next.findIndex(w=>w.id===other):i+offset
    if(i<0||j<0||j>=next.length)return
    next.splice(j,0,next.splice(i,1)[0])
    let position=0
    modify({...active,rows:active.rows.map(row=>allowed.has(row.id)?next[position++]:row)})
  }
  function show(w) {
    if(!titles[w.id])return renderWidget(w.id,w.style,products)
    const Icon=titles[w.id]
    let body
    if(w.id==='pins')body=<Resource data={pins}>{list=>list.length?<ul className={'workspace-list '+(w.style==='cards'?'workspace-tiles':'')}>{list.map(h=><li key={h.id}><ProductLink host={h}>{name(h)}{w.style==='cards'&&<small>{h.status_name||({Active:'使用中',Suspended:'已暂停',Pending:'开通中',Unpaid:'待付款',Failed:'开通失败',Grace:'宽限期',Keep:'保留期'}[h.status])||h.status}{h.due_time>0?' · '+formatDate(h.due_time)+' 到期':''}</small>}</ProductLink></li>)}</ul>:<a href="/productList.htm">在产品列表置顶常用产品</a>}</Resource>
    if(w.id==='renew')body=<Resource data={hosts}>{result=><>
      {result.renewalError&&<p role="status">部分产品的续费资格暂时无法确认。 <Button size="sm" variant="ghost" onClick={hosts.retry}>重新加载</Button></p>}
      {(!result.renewalError||result.rows.length>0)&&<Calendar hosts={result.rows} style={w.style}/>}</>}</Resource>
    if(w.id==='finance')body=<><div className="workspace-metrics">
      {financeItems.map(([label,value,url])=><a key={label} href={url}><small>{label}</small><strong>{value}</strong></a>)}</div>{orderDetails&&<Resource data={orders}>{list=>list.length?<ul className="workspace-list">{list.map(o=>{
        const url='/orderDetail.htm?id='+o.id
        const summary=<>{o.order_number||'订单 #'+o.id}<small>{formatMoney(o.amount)}</small></>
        return <li key={o.id}>{can('Order::index')&&canOpen(url)?<a href={url}>{summary}</a>:<span>{summary}</span>}</li>
      })}</ul>:<p>暂无待付订单。</p>}</Resource>}</>
    if(w.id==='links')body=!customAllowed?<p>当前未设置个人快捷入口。</p>:<Resource data={links}>{list=>{
      const all=list.filter(l=>canOpen(l.url)), selected=all.filter(l=>active.links.includes(l.url))
      if(draft&&!previews)return <WorkspaceChoices label="搜索可添加的页面" options={all.map(l=>({id:l.url,label:l.title,description:l.description}))}
        selection={active.links} limit={16} disabled={personal.busy} emptyText="当前账号暂无可添加的页面。" onChange={links=>modify({...active,links})}/>
      if(!all.length)return <p>当前账号暂无可添加的页面。</p>
      return selected.length?<ul className={'workspace-list '+(w.style==='tiles'?'workspace-tiles':'')}>{selected.map(l=><li key={l.url}><a href={l.url}>{w.style==='tiles'&&<Link2 size={16}/>} {l.title}</a></li>)}</ul>:<p>自定义首页时可选择常用页面。</p>
    }}</Resource>
    if(w.id==='usage')body=!customAllowed?<><p>当前未选择用量产品。</p>{can('Host::list')&&canOpen('/productList.htm')&&<a href="/productList.htm">查看产品列表</a>}</>:<Resource data={hosts}>{result=>{
      const candidates=result.rows.filter(h=>h.module==='mf_cloud'), selected=candidates.filter(h=>active.hosts.includes(Number(h.id)))
      if(draft&&!previews)return <WorkspaceChoices label="搜索产品名称、标识或编号" options={candidates.map(h=>({id:Number(h.id),label:name(h),description:String(h.id)}))}
        selection={active.hosts} limit={6} disabled={personal.busy} emptyText="暂无提供流量用量的产品。" onChange={hosts=>modify({...active,hosts})}/>
      if(!candidates.length)return <p>暂无提供流量用量的产品。</p>
      return selected.length?<ul className="workspace-list">{selected.map(h=><Usage key={h.id} host={h} style={w.style}/>)}</ul>:<p>自定义首页时可选择提供流量用量的产品。</p>
    }}</Resource>
    if(w.id==='views')body=savedViews.length?<ul className={'workspace-list '+(w.style==='cards'?'workspace-tiles':'')}>{savedViews.map(f=><li key={f.id}><a href={filterUrl(f)}>{f.name}{w.style==='cards'&&<small>{f.keywords||'全部关键词'}{f.pinned?' · 仅置顶':''}</small>}</a></li>)}</ul>:<p>在产品列表的「我的筛选」中勾选「在会员首页显示」后，筛选会出现在这里。</p>
    return <Card><CardHeader><CardTitle className="flex items-center gap-2"><Icon size={16}/>{widgets.get(w.id).label}</CardTitle></CardHeader><CardContent>{body}</CardContent></Card>
  }
  return <div className="space-y-4">
    {customAllowed&&!window.__THEME_PREVIEW__&&<div className="workspace-toolbar">{draft?<><Button size="sm" variant="outline" disabled={personal.busy} onClick={()=>{setResetIntent(true);setDraft({rows:defaults.filter(w=>allowed.has(w.id)),hosts:[],links:[]});setPreviews(true)}}>恢复站点默认</Button>
      <Button size="sm" variant="outline" disabled={personal.busy} onClick={()=>setPreviews(!previews)}>{previews?'继续编辑':'预览'}</Button><Button size="sm" variant="ghost" disabled={personal.busy} onClick={()=>setDraft(null)}>取消</Button>
      <Button size="sm" disabled={personal.busy} onClick={async()=>{if(await personal.save('layout',{layout:resetIntent?null:draft})){setDraft(null);setNotice('首页布局已保存')}}}>{personal.busy?'正在保存…':'保存布局'}</Button></>:<Button size="sm" variant="outline" disabled={!personal.data} onClick={()=>{editRevision.current=personal.data.layoutRevision;setNotice('');setResetIntent(false);setPreviews(false);setDraft(current)}}><LayoutDashboard size={15}/>自定义首页</Button>}</div>}
    {personal.error&&<Alert tone="warning">{personal.error} <Button size="sm" variant="ghost" onClick={personal.read}>重新读取</Button></Alert>}
    {notice&&!draft&&<p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {draft&&!previews&&<section className="workspace-picker" aria-label="可选模块"><b>可选模块</b><div>{choices.map(w=><label key={w.id}><Checkbox disabled={personal.busy} checked={active.rows.some(v=>v.id===w.id)} onChange={e=>modify({...active,rows:e.target.checked?[...active.rows,w]:active.rows.filter(v=>v.id!==w.id)})}/>{widgets.get(w.id).label}</label>)}</div></section>}
    {waitingForLayout?<p role="status" className="text-sm text-muted-foreground">正在读取首页布局…</p>:useLegacy?renderLegacy(products):<div className="workspace-grid">{rows.map(w=>{
      const index=rows.indexOf(w)
      return <div className="workspace-cell" data-width={w.width} key={w.id} onDragOver={e=>{if(drag)e.preventDefault()}} onDrop={e=>{if(drag){e.preventDefault();move(drag,0,w.id);setDrag(null)}}}>
        {draft&&!previews&&<div className="workspace-edit-row"><span draggable={!personal.busy} onDragStart={e=>{e.dataTransfer.setData('text/plain',w.id);setDrag(w.id)}} onDragEnd={()=>setDrag(null)} title="拖动排序"><GripVertical size={18}/></span><b>{widgets.get(w.id).label}</b>
          <Button size="sm" variant="ghost" disabled={personal.busy||!index} onClick={()=>move(w.id,-1)}>上移</Button><Button size="sm" variant="ghost" disabled={personal.busy||index===rows.length-1} onClick={()=>move(w.id,1)}>下移</Button>
          {[['width',{half:'半宽',full:'整行'}],['style',widgets.get(w.id).styles]].filter(([,opts])=>Object.keys(opts).length>1).map(([key,opts])=><Select key={key} disabled={personal.busy} size="sm" aria-label={widgets.get(w.id).label+(key==='width'?'宽度':'样式')} value={w[key]} onChange={e=>modify({...active,rows:active.rows.map(v=>v.id===w.id?{...v,[key]:e.target.value}:v)})}>{Object.entries(opts).map(([id,label])=><option key={id} value={id}>{label}</option>)}</Select>)}</div>}
        {show(w)}</div>
    })}</div>}
    {!waitingForLayout&&!useLegacy&&!rows.length&&!draft&&<p className="text-sm text-muted-foreground">当前首页暂无可显示的模块。</p>}
  </div>
}
