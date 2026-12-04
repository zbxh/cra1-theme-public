import { useState } from 'react'
import { Button } from '../ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog'
import { Alert } from '../ui/feedback'
import { Checkbox, Input } from '../ui/input'

function FilterForm({ original, current, describe, workspace, onSaved, onCancel }) {
  const [name, setName] = useState(original?.name || '')
  const [home, setHome] = useState(original?.home ?? true)
  const [replace, setReplace] = useState(false)
  const conditions = original && !replace ? original : current
  const locked = !workspace.data || workspace.busy

  async function submit(event) {
    event.preventDefault()
    const filter = { ...conditions, name: name.trim(), home }
    if (await workspace.save('filter', { id: original?.id || '', filter })) {
      setName('')
      setHome(true)
      onSaved(original ? '筛选已更新' : '筛选已保存')
    }
  }

  return <form className="grid min-w-0 gap-3" onSubmit={submit}>
    <label>筛选名称<Input className="block w-full" value={name} maxLength={40} required autoFocus={!!original}
      placeholder="例如：香港生产机" disabled={locked} onChange={e=>setName(e.target.value)} /></label>
    {original && <label className="flex items-center gap-2"><Checkbox checked={replace} disabled={locked}
      onChange={e=>setReplace(e.target.checked)} />使用产品列表当前条件</label>}
    <p className="break-words text-sm text-muted-foreground" aria-live="polite">{describe(conditions)}</p>
    <label className="flex items-center gap-2"><Checkbox checked={home} disabled={locked}
      onChange={e=>setHome(e.target.checked)} />在会员首页显示</label>
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={locked || !name.trim()}>{original ? '保存修改' : '保存当前筛选'}</Button>
      {original && <Button type="button" variant="outline" disabled={workspace.busy} onClick={onCancel}>取消编辑</Button>}
    </div>
  </form>
}

export default function SavedProductFilters({ workspace, current, describe, onApply, onDelete }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirm, setConfirm] = useState('')
  const [notice, setNotice] = useState('')
  const filters = workspace.data?.filters || []
  // Re-reading after a conflict invalidates the copy the form was editing.
  const original = editing?.revision === workspace.data?.filterRevision
    ? filters.find(f=>f.id === editing?.id) : null

  function reset(message = '') {
    setEditing(null)
    setConfirm('')
    setNotice(message)
  }
  function changeOpen(value) {
    reset()
    setOpen(value)
  }
  async function remove(id) {
    if (confirm !== id) {
      setNotice('')
      setConfirm(id)
      return
    }
    setConfirm('')
    if (await workspace.save('delete', { id })) {
      onDelete(id)
      reset('筛选已删除')
    }
  }

  return <div className="flex flex-wrap items-center gap-2">
    <Button size="sm" variant="outline" onClick={()=>changeOpen(true)}>我的筛选{filters.length ? ' ('+filters.length+')' : ''}</Button>
    <Dialog open={open} onOpenChange={changeOpen}><DialogContent>
      <DialogHeader><DialogTitle>{original ? '编辑产品筛选' : '我的产品筛选'}</DialogTitle>
        <DialogDescription>{original ? '可修改名称和首页入口，或用当前列表条件替换已保存的条件。' : '保存当前分类、状态、关键词和置顶条件。'}</DialogDescription></DialogHeader>
      {workspace.error && <Alert tone="warning">{workspace.error} <Button size="sm" variant="ghost" disabled={workspace.busy}
        onClick={()=>{reset();workspace.read()}}>重新读取</Button></Alert>}
      {open && <FilterForm key={original?.id || 'new'} original={original} current={current} describe={describe}
        workspace={workspace} onSaved={reset} onCancel={()=>reset()} />}
      {!original && filters.length > 0 && <ul aria-label="已保存的筛选" className="max-h-60 overflow-y-auto divide-y">
        {filters.map(f=><li key={f.id} className="grid min-w-0 gap-1 py-2">
          <Button variant="ghost" size="sm" className="max-w-full justify-self-start" disabled={workspace.busy}
            onClick={()=>{onApply(f);changeOpen(false)}}><span className="truncate">{f.name}</span></Button>
          <p className="break-words text-xs text-muted-foreground">{describe(f)}</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-sm"><Checkbox checked={f.home} disabled={workspace.busy}
              onChange={e=>{reset();workspace.save('filter',{id:f.id,filter:{...f,home:e.target.checked}})}}/> 首页显示</label>
            <Button size="sm" variant="outline" disabled={workspace.busy} onClick={()=>{reset();setEditing({id:f.id,revision:workspace.data.filterRevision})}}>编辑</Button>
            <Button size="sm" variant="ghost" disabled={workspace.busy} onClick={()=>remove(f.id)}>{confirm === f.id ? '确认删除' : '删除'}</Button>
          </div>
        </li>)}
      </ul>}
      {notice && <p role="status">{notice}</p>}
    </DialogContent></Dialog>
  </div>
}
