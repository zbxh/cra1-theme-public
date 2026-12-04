import { useEffect, useRef, useState } from 'react'
import { get, put, post, commonData } from '../lib'
import { profilePatch, validateFields, safeReturn } from '../compat'
import { optionalPluginUnavailable } from '../optional-plugin'
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '../ui/card'
import { Field, Input, Select, Textarea } from '../ui/input'
import { Button } from '../ui/button'
import { Alert } from '../ui/feedback'
import { useRead } from '../lib/use-read'
import CustomFields from '../ui/custom-fields'
import { useToast } from '../ui/toast'

export default function ProfileEditor({ account, onSaved }) {
  const toast=useToast(), lock=useRef(false), runtime=window.__CRA1_RUNTIME__ || {}
  const [form,setForm]=useState(()=>({...profilePatch(account),notes:account.client_notes ?? account.notes ?? ''}))
  const [fields,setFields]=useState([]),[values,setValues]=useState({}),[countries,setCountries]=useState([])
  const [ready,setReady]=useState(!runtime.client_custom_fields),[error,setError]=useState(''),[saving,setSaving]=useState(false)
  const [customFieldsAvailable,setCustomFieldsAvailable]=useState(!!runtime.client_custom_fields),[fieldError,setFieldError]=useState(''),[fieldAttempt,retryFields]=useState(0)
  const beforeSettle=new URLSearchParams(location.search).has('complete_checkout')
  const restrictions=commonData().prohibit_user_information_changes || []
  const set=key=>e=>setForm(f=>({...f,[key]:e.target.value}))
  useEffect(()=>{get('/country').then(r=>setCountries(r.data?.list || [])).catch(()=>{})},[])
  useEffect(()=>{
    if(!runtime.client_custom_fields)return
    let alive=true;setReady(false);setFieldError('')
    get('/client_custom_field_value').then(r=>{
      if(!alive)return
      const list=r.data?.list
      if(!Array.isArray(list))throw new Error('补充资料返回无效')
      setFields(list);setValues(Object.fromEntries(list.map(f=>[f.id,f.value ?? ''])));setCustomFieldsAvailable(true);setReady(true)
    }).catch(error=>{
      if(!alive)return
      if(optionalPluginUnavailable(error)){
        setFields([]);setValues({});setCustomFieldsAvailable(false);setReady(true)
      }else setFieldError('补充资料暂时无法读取，请重试')
    })
    return()=>{alive=false}
  },[account.id,runtime.client_custom_fields,fieldAttempt])
  async function submit(e){
    e.preventDefault();if(lock.current||!ready)return
    const validation=validateFields(fields,values,beforeSettle);if(validation)return setError(validation)
    lock.current=true;setSaving(true);setError('')
    try{
      await put('/account',profilePatch(account,form,customFieldsAvailable?values:undefined))
      if(form.language){localStorage.setItem('lang',form.language);sessionStorage.setItem('brow_lang',form.language)}
      toast('资料已保存','success');onSaved?.()
      if(beforeSettle){const target=safeReturn(sessionStorage.getItem('cra1:checkout-return'),'/cart/settlement.htm');sessionStorage.removeItem('cra1:checkout-return');location.href=target}
    }catch(e){setError(e.message)}finally{lock.current=false;setSaving(false)}
  }
  return <div className="space-y-4"><form onSubmit={submit} className="space-y-4">
    {error&&<Alert tone="error">{error}</Alert>}
    <Card><CardHeader><CardTitle>基本资料</CardTitle></CardHeader><CardContent><fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
      <Field label="用户名" htmlFor="profile-name"><Input id="profile-name" value={form.username||''} onChange={set('username')} maxLength={20}/></Field>
      <Field label="公司" htmlFor="profile-company"><Input id="profile-company" value={form.company||''} onChange={set('company')} maxLength={255}/></Field>
      <Field label="邮箱" htmlFor="profile-email" hint={<a href="/account.htm?tab=security">前往安全设置修改</a>}><Input id="profile-email" value={account.email||''} disabled/></Field>
      <Field label="手机号" htmlFor="profile-phone"><Input id="profile-phone" value={account.phone?`+${account.phone_code} ${account.phone}`:''} disabled/></Field>
      <Field label="国家或地区" htmlFor="profile-country"><Select id="profile-country" value={form.country_id||''} onChange={set('country_id')}><option value="">请选择</option>{countries.map(c=><option key={c.id} value={c.id}>{c.name_zh||c.name}</option>)}</Select></Field>
      <Field label="地址" htmlFor="profile-address"><Input id="profile-address" value={form.address||''} onChange={set('address')} maxLength={255}/></Field>
      {runtime.locale?.choices?.length>0&&<Field label="显示语言" htmlFor="profile-language"><Select id="profile-language" value={form.language} onChange={set('language')}>{runtime.locale.choices.map(l=><option key={l.display_lang} value={l.display_lang}>{l.display_name || l.name || l.display_lang}</option>)}</Select></Field>}
      <Field label="备注" htmlFor="profile-notes"><Textarea id="profile-notes" value={form.notes||''} onChange={set('notes')} maxLength={1000}/></Field>
    </fieldset>
    {fieldError&&<Alert tone="error" className="mt-4"><p>{fieldError}</p><Button className="mt-2" variant="outline" disabled={saving} onClick={()=>retryFields(n=>n+1)}>重新加载补充资料</Button></Alert>}
    {!ready&&!fieldError&&<p role="status" className="mt-4 text-sm text-muted">正在读取补充资料…</p>}
    {fields.length>0&&<fieldset disabled={saving} className="mt-4"><CustomFields fields={fields} values={values} onChange={setValues} disabled={saving} restricted={restrictions} beforeSettle={beforeSettle}/></fieldset>}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>通知偏好</CardTitle></CardHeader><CardContent><fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2"><Field label="接收通知" htmlFor="notice-open"><Select id="notice-open" value={form.notice_open} onChange={set('notice_open')}><option value="1">接收通知</option><option value="0">关闭通知</option></Select></Field><Field label="通知方式" htmlFor="notice-method"><Select id="notice-method" value={form.notice_method} onChange={set('notice_method')} disabled={Number(form.notice_open)!==1}><option value="all">邮件和短信</option><option value="email">邮件</option><option value="sms">短信</option></Select></Field></fieldset></CardContent><CardFooter><Button type="submit" disabled={saving||!ready}>{saving?'保存中…':'保存资料'}</Button></CardFooter></Card>
  </form><ReminderSettings account={account}/></div>
}
function ReminderSettings({account}){
  const toast=useToast(),[busy,setBusy]=useState(false)
  const [credit,setCredit]=useState({credit_remind:Number(account.credit_remind||0),credit_remind_amount:account.credit_remind_amount||'0'})
  const [error,setError]=useState('')
  const balanceAvailable=Number(commonData().balance_notice_show)===1
  const modules=window.__CRA1_RUNTIME__?.traffic_modules || []
  if(!balanceAvailable && modules.length===0)return null
  return <Card><CardHeader><CardTitle>余额与流量提醒</CardTitle></CardHeader><CardContent className="space-y-4">{error&&<Alert tone="error">{error}</Alert>}
    {balanceAvailable&&<div className="flex flex-wrap items-end gap-3"><Field label="余额提醒" htmlFor="credit-remind"><Select id="credit-remind" value={credit.credit_remind} disabled={busy} onChange={e=>setCredit(c=>({...c,credit_remind:Number(e.target.value)}))}><option value="0">关闭</option><option value="1">开启</option></Select></Field>{credit.credit_remind===1&&<Field label="低于此金额提醒" htmlFor="credit-threshold"><Input id="credit-threshold" type="number" min="0" value={credit.credit_remind_amount} onChange={e=>setCredit(c=>({...c,credit_remind_amount:e.target.value}))} disabled={busy}/></Field>}<Button disabled={busy} onClick={async()=>{setBusy(true);try{await post('/account/credit/remind',credit);toast('余额提醒已保存','success')}catch(e){setError(e.message)}finally{setBusy(false)}}}>保存余额提醒</Button></div>}
    {modules.map(module=><TrafficReminder key={module} module={module} busy={busy} setBusy={setBusy} />)}
  </CardContent></Card>
}

function TrafficReminder({ module, busy, setBusy }) {
  const toast = useToast()
  const label = module === 'mf_cloud' ? '云服务器流量提醒' : '服务器流量提醒'
  const [draft, setDraft] = useState(null)
  const settings = useRead(async () => {
    const { data } = await get('/account/traffic_warning', { module })
    if (![0, 1, '0', '1'].includes(data?.warning_switch) ||
        (Number(data.warning_switch) === 1 && ![5,10,15,20].includes(Number(data.leave_percent)))) throw new Error('暂时无法读取流量提醒')
    return data
  }, [module])
  if (settings.loading) return <p role="status">正在读取{label}…</p>
  if (settings.error) return <Alert tone="error">暂时无法读取{label}。<Button size="sm" variant="outline" className="ml-2" onClick={settings.retry}>重新加载</Button></Alert>
  const percent = draft ?? (Number(settings.data.warning_switch) === 1 ? Number(settings.data.leave_percent) : 0)
  async function save() {
    setBusy(true)
    try {
      await put('/account/traffic_warning', { module, warning_switch: percent ? 1 : 0, leave_percent: percent })
      toast('流量提醒已保存', 'success')
    } catch (e) { toast(e.message, 'error') }
    finally { setBusy(false) }
  }
  return <div className="flex flex-wrap items-end gap-3">
    <Field label={label} htmlFor={`traffic-${module}`}>
      <Select id={`traffic-${module}`} value={percent} disabled={busy} onChange={e => setDraft(Number(e.target.value))}>
        <option value="0">关闭</option>
        {[5, 10, 15, 20].map(n => <option key={n} value={n}>剩余 {n}% 时提醒</option>)}
      </Select>
    </Field>
    <Button disabled={busy} onClick={save}>保存流量提醒</Button>
  </div>
}
