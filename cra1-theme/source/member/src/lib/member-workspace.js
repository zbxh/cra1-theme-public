import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib'
import catalog from '../../../../backend/Storage/home-widgets.json'

export const widgets = new Map(catalog.map(row => [row.id, row]))
export const defaultPolicy = catalog.map(w => ({ id:w.id, allowed:1, visible:Number(w.visible), width:w.width, style:Object.keys(w.styles)[0] }))
const endpoint = '/cra1-theme/member/workspace'
const sessionToken = () => window.CRA1Shared?.Request?.getToken()

export function useMemberWorkspace() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const controller = useRef(null)
  const pending = useRef(null)
  const read = useCallback(async () => {
    controller.current?.abort()
    const request = new AbortController()
    controller.current = request
    setError('')
    const token=sessionToken()
    if (!token) { setData(null); return }
    try {
      const result = await api(endpoint,{signal:request.signal})
      if (!request.signal.aborted && token===sessionToken()) setData(result.data)
    } catch (e) { if (!request.signal.aborted && token===sessionToken()) setError('个人设置读取失败，请重新加载。') }
  },[])
  useEffect(() => {
    read()
    const reset=e=>{if(e.key==='jwt'||e.key===null){
      pending.current?.abort();pending.current=null
      setBusy(false);setData(null);read()
    }}
    window.addEventListener('storage',reset)
    return ()=>{controller.current?.abort();pending.current?.abort();window.removeEventListener('storage',reset)}
  },[read])
  async function save(action, payload) {
    if (!data || pending.current) return false
    controller.current?.abort()
    const request = new AbortController()
    pending.current = request
    setBusy(true); setError('')
    const token = sessionToken()
    const current = () => !request.signal.aborted && token === sessionToken()
    try {
      const result = await api(endpoint,{method:'PUT',signal:request.signal,body:{action,revision:action==='layout'?data.layoutRevision:data.filterRevision,...payload}})
      if (!current()) return false
      setData(result.data)
      return true
    } catch (e) {
      if (!current()) return false
      if (e.data?.status===409 || e.status===409) await read()
      if (current()) setError(e.data?.msg || '个人设置未保存，请重试。')
      return false
    } finally { if (pending.current===request) { pending.current=null; if(!request.signal.aborted)setBusy(false) } }
  }
  return {data,busy,error,read,save}
}

export function filterUrl(filter) {
  return '/productList.htm?'+new URLSearchParams({view:filter.id})
}
