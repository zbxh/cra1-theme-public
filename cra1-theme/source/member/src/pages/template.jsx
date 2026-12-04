import { useState, useEffect } from 'react'
import { Palette, CheckCircle2, Info, LayoutDashboard } from 'lucide-react'
import { PageHeader, Card, CardContent, CardHeader, CardTitle, CardDescription } from '../ui/card'
import { Badge, Alert } from '../ui/feedback'
import { commonData } from '../lib'

/**
 * 主题信息（template.htm）
 *
 * 系统里 template.htm 只在后台上导航存在（idcsmart_nav.type = 'admin'），
 * 前台会员中心没有任何菜单指向它；官方 default 主题的 template.php 也是一个
 * 只显示「模板页面」四个字的占位。
 *
 * 与其保留空白，这里做成主题自检页：渲染当前主题的关键运行时信息，
 * 便于排查「页面样式不对 / 组件没加载」这类问题时有据可查。
 */
export default function TemplatePage() {
  const [info, setInfo] = useState(null)

  useEffect(() => {
    const c = commonData() || {}
    setInfo({
      website: c.website_name || '—',
      logo: c.system_logo || '',
      lang: c.lang_home || document.documentElement.lang || 'zh-cn',
      theme: document.documentElement.getAttribute('theme') || 'default',
      rootFontSize: window.getComputedStyle(document.documentElement).fontSize,
      viewport: `${window.innerWidth} × ${window.innerHeight}`,
      dpr: window.devicePixelRatio,
      shellReady: !!window.__CRA1_SHELL_READY__,
      jquery: typeof window.jQuery !== 'undefined',
      vue: typeof window.Vue !== 'undefined',
      element: typeof window.ELEMENT !== 'undefined' || !!window.Vue?.prototype?.$message,
      react: !!document.getElementById('cra1-content-slot')?.children.length,
    })
  }, [])

  return (
    <div className="space-y-4">
      <PageHeader title="主题信息" description="查看当前账户使用的界面与显示信息" />

      <Alert tone="info">
        如果页面显示异常，联系客服时可以附上界面语言和屏幕尺寸，方便客服了解你看到的页面。
      </Alert>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="size-4 text-brand" aria-hidden="true" />网站与界面
            </CardTitle>
            <CardDescription>当前使用的网站和界面语言</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3">
              <Row label="网站名称" value={info?.website} />
              <Row label="界面语言" value={info?.lang} mono />
              <Row label="配色方案" value={info?.theme} mono />
              <Row label="网站标识" value={info?.logo ? '图片' : '文字'} />
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LayoutDashboard className="size-4 text-brand" aria-hidden="true" />显示信息
            </CardTitle>
            <CardDescription>当前浏览器窗口的尺寸和显示比例</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3">
              <Row label="窗口尺寸" value={info?.viewport} mono />
              <Row label="根字号" value={info?.rootFontSize} mono />
              <Row label="像素比" value={info?.dpr} mono />
            </dl>
          </CardContent>
        </Card>
      </div>

      <details className="rounded-lg bg-surface p-4">
        <summary className="cursor-pointer text-sm font-medium">客服联系时可提供的页面信息</summary>
        <CardContent>
          <ul className="divide-y divide-line">
            <Dep label="Vue 运行时" ok={info?.vue} note="页面导航" />
            <Dep label="ElementUI" ok={info?.element} note="产品详情等页面控件" />
            <Dep label="jQuery" ok={info?.jquery} note="部分页面使用，需要时加载" />
            <Dep label="导航区域" ok={info?.shellReady} note="菜单和顶部栏" />
            <Dep label="主要内容" ok={info?.react} note="当前页面的内容区域" />
          </ul>
        </CardContent>
      </details>
    </div>
  )
}

function Row({ label, value, mono }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 truncate text-right text-[13px] text-ink ${mono ? 'font-mono' : ''}`}>
        {value ?? '—'}
      </dd>
    </div>
  )
}

function Dep({ label, ok, note }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span className={
        'flex size-7 shrink-0 items-center justify-center rounded-lg ' +
        (ok ? 'bg-success/10 text-success' : 'bg-surface-alt text-muted-foreground')
      }>
        {ok
          ? <CheckCircle2 className="size-4" aria-hidden="true" />
          : <Info className="size-4" aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
      </div>
      <Badge tone={ok ? 'success' : 'muted'}>{ok ? '已加载' : '未检测到'}</Badge>
    </li>
  )
}
