import { useEffect } from 'react'
import { FileText, ExternalLink, ArrowLeft, Calendar, Tag } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card'
import { Button } from '../ui/button'
import { Badge, Alert, EmptyState, Skeleton } from '../ui/feedback'
import { get, formatDateTime } from '../lib'
import { useRead } from '../lib/use-read'

/**
 * 协议 / 帮助文档详情（agreement.htm?id=）
 *
 * 系统里 agreement.htm 与帮助中心的文章详情共用一个数据源：
 *   GET /console/v1/help/:id          （插件 idcsmart_help 提供）
 *   返回 data.help.{id,title,content,keywords,attachment[],create_time,update_time,prev,next}
 *
 * 这个页面在官方主题里属于「免登录」页面（request.js 的 noNeedJwtUrlArr 里有
 * agreement.htm），但当前主题把它挂在外壳里以便阅读时仍能导航。
 *
 * 注意：这个接口是公开的，未登录也能调用，所以即使在登录态失效时页面也应能
 * 正常展示内容。插件以空对象表示未公开的文档。
 */
export default function AgreementPage() {
  const id = new URLSearchParams(location.search).get('id') || ''
  const { data: docs, loading, error, retry } = useRead(async () => {
    const { data } = await get(`/help/${encodeURIComponent(id)}`)
    const help = data?.help
    if (!help || typeof help !== 'object') throw new Error('暂时无法打开这篇文档。')
    if (!Object.keys(help).length) return null
    if (Array.isArray(help) || Number(help.id) !== Number(id)) throw new Error('暂时无法打开这篇文档。')
    return help
  }, [id], Boolean(id))
  const hasPreviousPage = window.history.length > 1 && document.referrer.startsWith(window.location.origin + '/')
  const returnLabel = hasPreviousPage ? '返回上一页' : '返回首页'
  function returnToSite() {
    if (hasPreviousPage) window.history.back()
    else window.location.href = '/'
  }

  useEffect(() => {
    const site = String(window.__CRA1_PAGE__?.website_name || '').trim()
    const title = !id ? '请选择要查看的文档'
      : loading ? '协议与文档'
      : error ? '文档加载失败'
      : docs?.id ? String(docs.title || '').trim() || '未命名文档'
      : '文档不存在或已下架'
    document.title = site && title !== site ? `${title}-${site}` : title
  }, [id, loading, error, docs])

  if (!id) {
    return (
      <EmptyWrapper>
        <EmptyState
          icon={FileText}
          title="请选择要查看的文档"
          description="可返回首页，从帮助文档、服务条款或隐私政策中选择。"
          action={<Button size="sm" onClick={() => { window.location.href = '/' }}>返回首页</Button>}
        />
      </EmptyWrapper>
    )
  }

  if (loading) {
    return (
      <EmptyWrapper>
        <Card>
          <CardContent className="space-y-3 p-6">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-40 w-full" />
          </CardContent>
        </Card>
      </EmptyWrapper>
    )
  }

  if (error) {
    return <EmptyWrapper><Alert tone="error">
      <p>暂时无法打开这篇文档。</p>
      <Button size="sm" variant="outline" className="mt-2" onClick={retry}>重新加载文档</Button>
    </Alert></EmptyWrapper>
  }

  if (!docs || !docs.id) {
    return (
      <EmptyWrapper>
        <EmptyState
          icon={FileText}
          title="文档不存在或已下架"
          description="该协议/帮助文档可能已被删除，或尚未对外公开。"
          action={<Button size="sm" onClick={returnToSite}>{returnLabel}</Button>}
        />
      </EmptyWrapper>
    )
  }

  const attachments = Array.isArray(docs.attachment) ? docs.attachment.filter(Boolean) : []
  const keywords = String(docs.keywords || '').split(/[,，]/).map((s) => s.trim()).filter(Boolean)

  return (
    <div className="mx-auto w-full max-w-[880px] py-6">
      <Card>
        <CardHeader className="border-b border-line">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <CardTitle className="text-[22px] leading-8">{docs.title || '未命名文档'}</CardTitle>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                {docs.update_time > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="size-3.5" aria-hidden="true" />
                    更新于 {formatDateTime(docs.update_time)}
                  </span>
                )}
                {keywords.length > 0 && (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Tag className="size-3.5" aria-hidden="true" />
                    {keywords.slice(0, 6).map((k) => <Badge key={k} tone="muted">{k}</Badge>)}
                  </span>
                )}
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={returnToSite}>
              <ArrowLeft className="size-3.5" />{returnLabel}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          {/* 内容来自富文本编辑器，属于后台可信录入；用 article 语义包裹并约束排版 */}
          <article
            className="cra1-rich-text"
            dangerouslySetInnerHTML={{ __html: decodeEntities(docs.content || '') }}
          />

          {attachments.length > 0 && (
            <div className="mt-8 border-t border-line pt-5">
              <h2 className="mb-3 text-[13px] font-medium text-title">相关附件</h2>
              <ul className="space-y-2">
                {attachments.map((url, i) => (
                  <li key={`${url}-${i}`}>
                    <a href={url} target="_blank" rel="noopener noreferrer"
                       className="inline-flex items-center gap-2 text-[13px] text-brand hover:underline">
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                      {fileName(url, i)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      {(docs.prev?.id || docs.next?.id) && (
        <nav className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="相邻文档">
          {docs.prev?.id ? (
            <a href={`/agreement.htm?id=${docs.prev.id}`} data-cui-edge="hover"
               className="rounded-xl border border-line bg-surface p-4 transition-colors duration-150 hover:bg-brand/4">
              <span className="text-xs text-muted-foreground">上一篇</span>
              <p className="mt-1 truncate text-[13px] font-medium text-ink">{docs.prev.title}</p>
            </a>
          ) : <span />}
          {docs.next?.id && (
            <a href={`/agreement.htm?id=${docs.next.id}`} data-cui-edge="hover"
               className="rounded-xl border border-line bg-surface p-4 text-right transition-colors duration-150 hover:bg-brand/4">
              <span className="text-xs text-muted-foreground">下一篇</span>
              <p className="mt-1 truncate text-[13px] font-medium text-ink">{docs.next.title}</p>
            </a>
          )}
        </nav>
      )}
    </div>
  )
}

function EmptyWrapper({ children }) {
  return <div className="mx-auto w-full max-w-[880px] py-10"><Card><CardContent className="p-6">{children}</CardContent></Card></div>
}

/** 富文本里常见 HTML 实体转义过度，官方主题也做了同样处理 */
function decodeEntities(html) {
  return String(html)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;lt;/g, '<')
    .replace(/&amp;gt;/g, '>')
    .replace(/&amp;quot;/g, '"')
    .replace(/&amp;amp;nbsp;/g, ' ')
    .replace(/&amp;#039;/g, "'")
    .replace(/&nbsp;/g, ' ')
}

function fileName(url, i) {
  try {
    const path = String(url).split('?')[0]
    const name = decodeURIComponent(path.split('/').pop() || '')
    return name || `附件 ${i + 1}`
  } catch {
    return `附件 ${i + 1}`
  }
}
