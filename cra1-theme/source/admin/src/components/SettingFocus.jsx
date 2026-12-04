import { useEffect, useState } from 'react'

export default function SettingFocus({target,visit,scope}) {
  const [hint,setHint]=useState('')
  useEffect(()=>{
    setHint('')
    if(!target)return
    let marker, observer, frame
    function locate(){
      const dialog=document.querySelector('[role="dialog"]')
      if(dialog?.querySelector('[cmdk-root]'))return false
      const area=dialog||scope.current
      if(!area)return false
      const candidates=target.startsWith('#')?[document.getElementById(target.slice(1))]:[...area.querySelectorAll('[aria-label]')].filter(el=>el.getAttribute('aria-label')===target)
      let el=candidates.find(el=>el && area.contains(el) && el.getClientRects().length)
      let waiting=false
      if(!el || el.disabled && el.dataset.settingGate){
        const gate=el?.dataset.settingGate || (target==='推荐位标题'?'启用推荐位':['文章时间轴前台标题','文章时间轴补充说明','文章时间轴内容来源','显示的分类'].includes(target)?'启用文章时间轴':'')
        const toggle=gate && [...area.querySelectorAll('[role=switch][aria-checked=false],input[type=checkbox]:not(:checked)')].find(e=>e.getAttribute('aria-label')===gate)
        if(!toggle)return false
        setHint('开启「'+gate+'」后可编辑「'+target+'」。')
        el=toggle
        waiting=true
      } else {
        setHint('')
      }
      if(marker===el)return !waiting
      marker?.classList.remove('setting-search-hit')
      marker=el
      el.classList.add('setting-search-hit')
      el.scrollIntoView({block:'center',behavior:'instant'})
      if(!el.disabled)el.focus({preventScroll:true})
      return !waiting
    }
    function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(locate())observer?.disconnect()})}
    observer=new MutationObserver(schedule)
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','aria-checked']})
    schedule()
    const end=setTimeout(()=>{if(!marker)observer.disconnect()},12000)
    return ()=>{clearTimeout(end);cancelAnimationFrame(frame);observer.disconnect();marker?.classList.remove('setting-search-hit')}
  },[target,visit,scope])
  return hint?<p role="status" className="text-sm text-muted-foreground">{hint}</p>:null
}
