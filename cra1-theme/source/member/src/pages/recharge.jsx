import { definiteOrderRejection } from './serverPanel/order-guard'
import { useRead } from '../lib/use-read'
import {useAccess} from '../ui/access'
import { PaymentLogo } from '../ui/payment-logo'
import { sharedReady } from '../shared'
import { useState, useEffect, useRef } from 'react'
import { Wallet, ShieldCheck, ArrowRight, RefreshCw, Check } from 'lucide-react'
import { PageHeader, Card, CardContent } from '../ui/card'
import { Button } from '../ui/button'
import { Input, Field } from '../ui/input'
import { Alert, EmptyState, Skeleton } from '../ui/feedback'
import { useToast } from '../ui/toast'
import { cn } from '../ui/utils'
import { get, api, formatMoney, featureFlags, featureFlagsReady, pluginLink } from '../lib'

/**
 * 余额充值（/recharge.htm，专门页面）· 大厂费用中心式双栏布局
 *
 * 左栏（主操作）：
 *   - 充值金额：预设金额大卡（100/500/1000/5000）+ 自定义金额输入；
 *     选中态品牌描边 + 角标对勾（阿里云/腾讯云充值页式样）
 *   - 支付方式：卡片单选（图标 + 名称 + 选中对勾），不用下拉框
 * 右栏（订单摘要，桌面 sticky）：应付金额大字 + 支付方式回显 + 立即充值
 *
 * 后台限制（数据源 = 主题后台快照 features 投影，服务端二次校验）：
 *   recharge_open 总开关 / recharge_min,max 单笔限额 / 充值需实名（插件钩子）
 *   / recharge_money_notice 充值说明富文本
 */

const PRESET_AMOUNTS = [100, 500, 1000, 5000]

export default function RechargePage() {
  const toast = useToast()
  const {can} = useAccess()
  const permitted=can('Pay::recharge')
  const [feat, setFeat] = useState(() => featureFlags())
  const submitLock=useRef(false)
  const [selectedGateway, setGateway] = useState('')
  const [amount, setAmount] = useState('')
  const [orderId, setOrderId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [creationUnknown, setCreationUnknown] = useState(false)

  useEffect(() => {
    let alive = true
    featureFlagsReady().then(() => { if (alive) setFeat({ ...featureFlags() }) })
    return () => { alive = false }
  }, [])

  const open = permitted && feat.ready && !!feat.recharge_open
  const accountPath = can('Account::index') ? '/account' : '/index'
  const balance = useRead(async () => {
    const reply = await get(accountPath)
    const credit = reply.data?.account?.credit
    if (credit == null || String(credit).trim() === '' || !Number.isFinite(Number(credit))) throw new Error('余额暂时无法显示')
    return credit
  }, [accountPath], open)
  const methods = useRead(async () => {
    const reply = await get('/gateway')
    if (!Array.isArray(reply.data?.list)) throw new Error('支付方式暂时无法加载')
    return reply.data.list.filter(item => item?.name && item.name !== 'credit')
  }, [], open)
  const gateways = methods.data || []
  const selGateway = gateways.find(item => item.name === selectedGateway) || gateways[0]
  const gateway = selGateway?.name || ''
  const needCertRule = Number(feat.certification?.recharge_need) === 1
  const certification = useRead(async () => {
    const reply = await get('/certification/info')
    const value = reply.data?.is_certification
    if (![true, false, 1, 0, '1', '0'].includes(value)) throw new Error('暂时无法确认你的实名状态')
    return Number(value) === 1
  }, [], open && needCertRule)
  const needCert = needCertRule && certification.data === false
  const certChecking = needCertRule && !certification.error && certification.data === null
  const certLink = pluginLink('certification')
  const certUrl = certLink && window.CRA1Shared?.Access?.canUrl(certLink) ? certLink : ''
  const canCheckOrders = can('Order::list')
  const canPay = can('Pay::pay') && can('Order::index')

  const min = Number(feat.recharge_min) || 0
  const max = Number(feat.recharge_max) || 0
  const payAmount = Number(amount) || 0
  const limitHint = min && max ? `每次可充值 ${formatMoney(min)} 至 ${formatMoney(max)}`
    : min ? `每次至少充值 ${formatMoney(min)}` : max ? `每次最多充值 ${formatMoney(max)}` : ''

  function pickPreset(v) {
    setAmount(String(v))
  }

  async function submit() {
    if (!open || !canPay) return
    if(orderId){try{(await sharedReady()).Payments.navigate({orderId,operation:'recharge',gateway})}catch(e){toast('收银台暂时无法打开，请再点一次「继续支付当前订单」。','warning')}return}
    if (submitLock.current || busy || creationUnknown || methods.error || certification.error || certChecking || needCert) return
    const amt = Number(amount)
    if (!Number.isFinite(amt) || amt <= 0 || !/^\d+(?:\.\d{1,2})?$/.test(amount.trim())) return toast('请输入正确的充值金额', 'error')
    if (min && amt < min) return toast(`单笔最低充值 ${formatMoney(min)}`, 'error')
    if (max && amt > max) return toast(`单笔最高充值 ${formatMoney(max)}`, 'error')
    if (!gateway) return toast('请选择支付方式', 'error')
    submitLock.current=true;setBusy(true)
    let created = false
    try {
      const res = await api('/recharge', { method: 'POST', body: { amount: amt, gateway }, orderCreation: true })
      const id = res.data?.id
      if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) throw new Error('暂时无法确认充值订单是否已创建')
      setOrderId(id)
      created = true
      ;(await sharedReady()).Payments.navigate({orderId:id,operation:'recharge',gateway})
    } catch (err) {
      if(!created && !definiteOrderRejection(err))setCreationUnknown(true)
      else toast(created ? '充值订单已创建，请继续支付当前订单' : err.message, 'error')
    } finally {
      submitLock.current=false;setBusy(false)
    }
  }

  if(!permitted)return <EmptyState title="当前账号没有充值权限"/>
  return (
    <div className="space-y-4">
      {orderId&&<Alert>充值订单已创建。若未打开收银台，可点击下方按钮继续支付。</Alert>}
      {creationUnknown && <Alert tone="warning">
        {canCheckOrders ? '暂时无法确认充值订单是否已创建。请先查看订单，避免重复充值。' : '暂时无法确认充值订单是否已创建。请联系主账号或客服核对，避免重复充值。'}
        {canCheckOrders && <Button variant="link" onClick={() => location.assign('/finance.htm?tab=orders')}>查看订单</Button>}
      </Alert>}
      <PageHeader
        title="余额充值"
        description="为账户余额充值，可用于支付订单与续费"
      />

      {!feat.ready ? (
        <Card><CardContent className="p-5 space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-8 w-full" />)}
        </CardContent></Card>
      ) : !feat.recharge_open ? (
        <Card>
          <CardContent className="p-5">
            <EmptyState
              icon={Wallet}
              title={feat.unavailable ? '充值页面暂时无法打开，请刷新重试' : '当前暂不支持余额充值'}
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {!canPay && <Alert tone="warning">当前账号没有完成付款所需的权限。如需充值，请联系主账号。</Alert>}
          {needCertRule && certification.error && <Alert tone="warning">
            暂时无法确认你的实名状态。<Button size="sm" variant="link" onClick={certification.retry}>重新核对实名状态</Button>
          </Alert>}
          {needCert && (
            <Alert tone="warning">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
                <span>充值前需要完成实名认证。{!certUrl && '如需帮助，请联系客服。'}</span>
                {certUrl && <Button size="sm" variant="outline" onClick={() => location.assign(certUrl)}>
                  去实名认证<ArrowRight className="size-3.5" />
                </Button>}
              </div>
            </Alert>
          )}
          {certChecking && (
            <Alert tone="default">
              <span className="inline-flex items-center gap-2">
                <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />正在核对你的实名状态…
              </span>
            </Alert>
          )}

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
              {/* 左栏：金额 + 支付方式 */}
              <div className="space-y-4">
                <Card>
                  <CardContent className="p-5">
                    <p className="text-[14px] font-semibold text-ink">充值金额</p>
                    {limitHint && <p className="mt-1 text-xs text-muted-foreground">{limitHint}</p>}

                    {/* 预设金额大卡（选中态品牌描边 + 角标对勾） */}
                    <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {PRESET_AMOUNTS.map((v) => {
                        const inRange = (!min || v >= min) && (!max || v <= max)
                        const active = amount === String(v)
                        return (
                          <button key={v} type="button" disabled={needCert || certChecking || !inRange}
                                  onClick={() => pickPreset(v)}
                                  aria-pressed={active}
                                  className={cn(
                                    'relative rounded-xl border px-4 py-3.5 text-left transition-all duration-150',
                                    'disabled:cursor-not-allowed disabled:opacity-40',
                                    active
                                      ? 'border-brand bg-brand/5 shadow-[0_0_0_1px_var(--brand)]'
                                      : 'border-line bg-surface'
                                  )}>
                            <span className={cn('text-lg font-semibold tabular-nums', active ? 'text-brand' : 'text-ink')}>
                              {formatMoney(v)}
                            </span>
                            {active && (
                              <span className="absolute right-1.5 top-1.5 flex size-4.5 items-center justify-center rounded-xs bg-brand text-white"
                                    aria-hidden="true">
                                <Check className="size-3" strokeWidth={3} />
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>

                    {/* 自定义金额 */}
                    <div className="mt-3 max-w-sm">
                      <Field label="自定义金额" required
                             hint={undefined}>
                        <Input value={amount} inputMode="decimal"
                               placeholder={`请输入金额（${formatMoney(min || 0.01)} 起）`}
                               disabled={needCert || certChecking}
                               onChange={(e) => setAmount(e.target.value)} />
                      </Field>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5">
                    <p className="text-[14px] font-semibold text-ink">支付方式</p>
                    {methods.error ? (
                      <Alert tone="warning" className="mt-3"><span>支付方式暂时无法加载。</span>
                        <Button size="sm" variant="link" onClick={methods.retry}>重新加载支付方式</Button>
                      </Alert>
                    ) : methods.data === null ? (
                      <p role="status" className="mt-3 text-[13px] text-muted-foreground">正在加载支付方式…</p>
                    ) : gateways.length === 0 ? (
                      <p role="status" className="mt-3 text-[13px] text-muted-foreground">当前没有可用的充值方式，请稍后再来或联系客服。</p>
                    ) : (
                      <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label="支付方式">
                        {gateways.map((g) => {
                          const active = gateway === g.name
                          return (
                            <button key={g.name} type="button" role="radio" aria-checked={active}
                                    disabled={needCert || certChecking}
                                    onClick={() => setGateway(g.name)}
                                    className={cn(
                                      'flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-all duration-150',
                                      'disabled:cursor-not-allowed disabled:opacity-40',
                                      active
                                        ? 'border-brand bg-brand/5 shadow-[0_0_0_1px_var(--brand)]'
                                        : 'border-line bg-surface'
                                    )}>
                              <span className={cn(
                                'flex size-9 shrink-0 items-center justify-center rounded-lg',
                                active ? 'bg-brand/10 text-brand' : 'bg-surface-alt text-body'
                              )} aria-hidden="true">
                                <PaymentLogo gateway={g} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={cn('block truncate text-[13.5px] font-medium', active ? 'text-brand' : 'text-ink')}>
                                  {g.title || g.name}
                                </span>
                                {g.name === 'UserCustom' && (
                                  <span className="block truncate text-xs text-muted-foreground">提交后按平台指引付款</span>
                                )}
                              </span>
                              <span className={cn(
                                'flex size-4.5 shrink-0 items-center justify-center rounded-full border transition-colors duration-150',
                                active ? 'border-brand bg-brand text-white' : 'border-line'
                              )} aria-hidden="true">
                                {active && <Check className="size-3" strokeWidth={3} />}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* 右栏：订单摘要（桌面 sticky） */}
              <div>
                <Card className="lg:sticky lg:top-4">
                  <CardContent className="p-5">
                    <p className="text-[14px] font-semibold text-ink">充值信息</p>
                    <dl className="mt-4 space-y-3 text-[13px]">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">当前余额</dt>
                        <dd className="font-medium tabular-nums text-ink">{balance.data === null ? '—' : formatMoney(balance.data)}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">支付方式</dt>
                        <dd className={cn('max-w-[60%] truncate text-right font-medium', selGateway ? 'text-ink' : 'text-muted-foreground')}>
                          {selGateway ? (selGateway.title || selGateway.name) : '未选择'}
                        </dd>
                      </div>
                      <div className="border-t border-line pt-3">
                        <div className="flex items-end justify-between gap-3">
                          <dt className="text-muted-foreground">应付金额</dt>
                          <dd className="text-2xl font-semibold tabular-nums tracking-tight text-brand">
                            {formatMoney(payAmount)}
                          </dd>
                        </div>
                      </div>
                    </dl>
                    {balance.error && <p role="status" className="mt-3 text-xs text-muted-foreground">
                      余额暂时无法显示。<Button size="sm" variant="link" onClick={balance.retry}>重新加载余额</Button>
                    </p>}
                    <Button data-cui-button-glow="primary" className="mt-4 w-full" permission="Pay::recharge" disabled={busy || creationUnknown || !canPay || (!orderId && (needCert || certChecking || !!certification.error || !payAmount || !gateway))}
                            onClick={submit}>
                      {busy ? '创建中…' : orderId ? '继续支付当前订单' : (needCert ? '实名认证后可充值' : '立即充值')}
                    </Button>
                    <p className="mt-3 text-xs leading-5 text-muted-foreground">
                      {can('Account::creditList') ? '付款后可在财务中心查看余额明细。' : '付款后可查看账户余额。'}遇到付款问题，可联系客服核对。
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>

          {/* 后台提示文案（系统设置→货币与充值 的富文本） */}
          {feat.recharge_money_notice ? (
            <Card>
              <CardContent className="p-5">
                <p className="mb-2 text-[13px] font-medium text-ink">充值说明</p>
                <div className="cra1-rich-text text-[13px]"
                     dangerouslySetInnerHTML={{ __html: feat.recharge_money_notice }} />
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  )
}

/* 支付步骤：网关 HTML（二维码/自动提交表单）+ 状态轮询（完成自动刷新） */
