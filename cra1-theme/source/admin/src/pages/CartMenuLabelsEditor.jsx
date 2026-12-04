import { useState } from 'react'
import { Button } from '@ui/button'
import { Input, Label, Select } from '@ui/input'
import SwitchControl from '../ui/Switch'
import presets from '../../../../backend/Storage/cart-menu-label-presets.json'
import { TargetPicker } from './CartDescriptionTargets'
import { changeBindings, missingTargets, targetKey } from './cart-description-rules'
import '../../../../../public/cra1-shared/src/cart-menu-label.css'

function LabelBadge({ value }) {
  if (!value?.text) return null
  return <span className="cgs-menu-label" data-preset={value.preset} data-shine={value.shine || undefined}
    title={value.text}>{value.text}</span>
}

function LabelForm({ row, value, onChange }) {
  const [appearance, setAppearance] = useState({ preset: 'gold', shine: false })
  const rule = value || { ...appearance, text: '' }
  function update(patch) {
    const next = { ...rule, ...patch }
    setAppearance({ preset: next.preset, shine: next.shine })
    onChange(next.text ? next : null)
  }
  if (row.missing) return <div className="flex flex-wrap items-center gap-3">
    <p className="text-sm text-muted">该对象已从 V10 商品目录移除。</p>
    {value && <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)}>清除标签</Button>}
  </div>
  return <div className="grid gap-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor="cart-menu-label-text">标签文字</Label>
        <Input id="cart-menu-label-text" value={rule.text} placeholder="例如：热销、新品" onChange={event =>
          update({ text: Array.from(event.target.value).slice(0, 12).join('') })} />
        <p className="cart-desc-note">最多 12 个字符，留空即可移除。</p>
      </div>
      <div className="space-y-1.5"><Label htmlFor="cart-menu-label-preset">标签外观</Label>
        <Select id="cart-menu-label-preset" aria-label="标签外观" value={rule.preset} onChange={e => update({ preset: e.target.value })}>
          {Object.entries(presets).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </Select></div>
    </div>
    <div className="flex items-center gap-3"><SwitchControl label="标签扫光" checked={rule.shine}
      onCheckedChange={shine => update({ shine })} /><span className="text-sm">标签扫光</span></div>
    <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm" aria-label="菜单标签预览">
      <span className="break-all">{row.name}</span><LabelBadge value={rule} />
    </div>
    {row.hidden && <p className="cart-desc-note">该对象在 V10 中未公开，开放后顾客可看到标签。</p>}
  </div>
}

export default function CartMenuLabelsEditor({ directory, rules, onChange }) {
  const [key, setKey] = useState('')
  const orphans = directory.catalog ? missingTargets(rules, directory.index.targets) : []
  const row = directory.index.targets.get(key) || orphans.find(item => targetKey(item) === key)
  const current = row || { scope: '', id: 0, path: '选择分组或商品' }
  const label = item => rules[item.scope]?.[item.id]
  return <div className="cart-desc-editor">
    <p className="text-sm text-muted">标签显示在「切换商品」菜单的名称右侧，电脑和手机共用。</p>
    <div className="cart-desc-filter grid-cols-1">
      <TargetPicker {...directory} rules={rules} orphans={orphans} current={current} showDefault={false}
        title="选择标签对象" description="选择一级分组、二级分组或商品，分别设置菜单标签。"
        renderBadge={item => <LabelBadge value={label(item)} />} onChoose={item => setKey(targetKey(item))} />
    </div>
    {row && <LabelForm key={key} row={row} value={label(row)}
      onChange={next => onChange(changeBindings(rules, [row], next))} />}
  </div>
}
