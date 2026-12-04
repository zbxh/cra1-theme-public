import catalog from '../../../../backend/Storage/home-widgets.json'
import { Button } from '@ui/button'
import { Checkbox, Select } from '@ui/input'
import { Card, CardHeader, CardTitle, CardContent } from '@ui/card'
const types = new Map(catalog.map(w => [w.id,w]))
export default function HomeLayoutSettings({policy,onChange}) {
  const modules=(policy?.modules || catalog.map(w=>({...w,allowed:1,visible:Number(w.visible),style:Object.keys(w.styles)[0]}))).filter(w=>types.has(w.id))
  const write=rows=>onChange({enabled:policy?.enabled ?? 1,modules:rows})
  const patch=(id,key,value)=>write(modules.map(w=>w.id===id?{...w,[key]:value}:w))
  function move(index,to) {
    const rows=[...modules]
    rows.splice(to,0,rows.splice(index,1)[0])
    write(rows)
  }
  return <Card><CardHeader><CardTitle>首页布局与可选模块</CardTitle></CardHeader><CardContent className="space-y-4">
    <label className="flex items-center gap-2"><Checkbox aria-label="允许会员自定义首页" checked={Boolean(Number(policy?.enabled ?? 1))} onChange={e=>onChange({enabled:Number(e.target.checked),modules})}/>允许会员自定义首页</label>
    <p className="text-sm text-muted-foreground">默认显示决定会员首次进入和恢复默认时的布局。可选模块仍按会员权限和本站已启用的功能显示。</p>
    {modules.map((w,i)=>{
      const {label,styles}=types.get(w.id)
      return <div key={w.id} role="group" aria-label={label} className="home-layout-settings-row">
        <strong>{label}</strong>
        <div className="home-layout-checks">
          <label><Checkbox aria-label={label+'可用'} checked={!!Number(w.allowed)} onChange={e=>patch(w.id,'allowed',Number(e.target.checked))}/> 可用</label>
          <label><Checkbox aria-label={label+'默认显示'} data-setting-gate={label+'可用'} disabled={!Number(w.allowed)} checked={!!Number(w.visible)} onChange={e=>patch(w.id,'visible',Number(e.target.checked))}/> 默认显示</label>
        </div>
        <div className="home-layout-selects">
          <Select aria-label={label+'宽度'} value={w.width} onChange={e=>patch(w.id,'width',e.target.value)}><option value="half">半宽</option><option value="full">整行</option></Select>
          {Object.keys(styles).length>1&&<Select aria-label={label+'样式'} value={w.style} onChange={e=>patch(w.id,'style',e.target.value)}>{Object.entries(styles).map(([v,title])=><option value={v} key={v}>{title}</option>)}</Select>}
        </div>
        <div className="home-layout-order">
          <Button variant="ghost" size="sm" disabled={!i} aria-label={label+'上移'} onClick={()=>move(i,i-1)}>上移</Button>
          <Button variant="ghost" size="sm" disabled={i===modules.length-1} aria-label={label+'下移'} onClick={()=>move(i,i+1)}>下移</Button>
        </div>
      </div>
    })}
  </CardContent></Card>
}
