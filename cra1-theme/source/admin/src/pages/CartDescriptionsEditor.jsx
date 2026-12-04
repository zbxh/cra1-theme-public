import { Button } from '@ui/button'
import { Alert } from '@ui/feedback'
import ContentEditor from '../components/ContentEditor'
import CartDescriptionBulk from './CartDescriptionBulk'
import { TargetPicker } from './CartDescriptionTargets'
import {
  bindingAt, changeBindings, covers, globalTarget, isConfigured, missingTargets, previewRules,
  pruneShared, ruleAt, scopeNames, targetKey,
} from './cart-description-rules'

function selectionOf({ scope, id, name, path, selection, missing }) {
  return { scope, id, name, path, selection, missing }
}

export default function CartDescriptionsEditor({ directory, rules, onChange, selected, onSelect, showGroup }) {
  const { catalog, index } = directory
  const orphans = catalog ? missingTargets(rules, index.targets) : []
  const target = selected || globalTarget
  const activeKey = targetKey(target)
  const current = index.targets.get(activeKey) || { ...target, missing: Boolean(catalog) || target.missing }
  const binding = bindingAt(rules, current)
  const ref = binding?.ref
  const rule = ruleAt(rules, current)
  const linked = ref ? [...index.targets.values(), ...orphans].filter(row =>
    targetKey(row) !== activeKey && bindingAt(rules, row)?.ref === ref) : []
  const picker = { ...directory, rules }
  const previewProduct = selected?.previewProduct && index.targets.get(targetKey(selected.previewProduct))
  const previewTarget = previewProduct && covers(current, previewProduct) ? previewProduct : current
  const previewSelection = previewTarget.selection || {}
  const location = { global: '商品列表顶部', first: '商品列表顶部', second: '二级分组内', product: '商品选配页' }[current.scope]

  function update(patch) {
    const next = { ...rule, ...patch }
    if (ref) onChange({ ...rules, shared: { ...rules.shared, [ref]: next } })
    else onChange(changeBindings(rules, [current], next))
  }

  function replaceCurrent(value) {
    onChange(pruneShared(changeBindings(rules, [current], value)))
  }

  function sourceLabel(result) {
    if (result.mode === 'none') return '当前没有符合条件的主题说明'
    const row = index.targets.get(result.scope + ':' + result.id)
    const label = result.scope === 'global' ? globalTarget.name
      : scopeNames[result.scope] + ' · ' + (row?.name || '#' + result.id)
    return (result.mode === 'hide' ? '当前隐藏 · ' : '生效来源 · ') + label
  }

  const previewControls = current.scope !== 'product' && <div className="cart-desc-preview-picker">
    <span>预览商品</span>
    <TargetPicker {...picker} title="选择预览商品" description={'按商品所属分组预览「' + location + '」的说明。'}
      current={previewTarget.scope === 'product' ? previewTarget : { ...current, path: '按当前对象预览' }}
      productsOnly allowProduct={row => covers(current, row)}
      onChoose={row => onSelect({ ...selectionOf(current), previewProduct: row ? selectionOf(row) : null })} />
  </div>

  return <div className="cart-desc-editor">
    <div className="cart-desc-filter">
      <TargetPicker {...picker} title="选择编辑对象" description="点击名称编辑说明。点击左侧箭头展开下级。"
        current={current} orphans={orphans} onChoose={row => onSelect(selectionOf(row))} />
      <CartDescriptionBulk disabled={!catalog || current.missing || (!isConfigured(binding))}
        current={current} rules={rules} index={index} catalog={catalog} orphans={orphans} linked={linked} showGroup={showGroup} onApply={onChange} />
    </div>
    <div className="cart-desc-mode">
      <span className="cart-desc-note">{location}</span>
      {!current.missing && <div className="flex gap-1" role="group" aria-label="说明显示方式">
        <Button type="button" variant={rule.mode === 'custom' ? 'outline' : 'ghost'} size="sm" aria-pressed={rule.mode === 'custom'} onClick={() => update({ mode: 'custom' })}>自定义</Button>
        <Button type="button" variant={rule.mode === 'hide' ? 'outline' : 'ghost'} size="sm" aria-pressed={rule.mode === 'hide'} onClick={() => update({ mode: 'hide' })}>隐藏</Button>
      </div>}
      {isConfigured(binding) && <Button type="button" variant="ghost" size="sm" onClick={() => replaceCurrent(null)}>
        {ref ? '移除此处的规则' : '清除规则'}
      </Button>}
    </div>
    {!!linked.length && <div className="cart-desc-linked">
      <p>当前说明共用于 {linked.length + 1} 个位置，修改后同步生效。</p>
      {!current.missing && <Button type="button" variant="outline" size="sm" onClick={() => replaceCurrent(rule)}>复制并仅修改此处</Button>}
    </div>}
    {current.hidden && <p className="cart-desc-note">此对象在 V10 中未公开，开放后按规则显示。</p>}
    {current.scope === 'second' && !showGroup && <p className="cart-desc-note">「商品列表页文案」中的「显示分组简介」已关闭。开启后，顾客可在分组内看到这份说明。</p>}
    {current.missing ? <Alert>该对象已不在 V10 商品目录中。此处的规则不再生效。</Alert>
      : <ContentEditor key={activeKey + ':' + rule.mode} label="顶部说明内容" value={rule.html} onChange={html => update({ html })}
        editEnabled={rule.mode !== 'hide'} previewLayout="below" previewControls={previewControls}
        cartPreview={{ scope: current.scope, id: current.id, mode: rule.mode,
          selection: previewSelection, rules: previewRules(rules, current, previewSelection) }} describeSource={sourceLabel} />}
    <p className="cart-desc-note">列表顶部优先显示一级分组说明，留空时显示全局说明。二级说明显示在组内，可与顶部说明同时出现。选配页只显示当前商品的说明。</p>
  </div>
}
