import { routeFor } from './navigation'
import widgets from '../../../../backend/Storage/home-widgets.json'

export const businessBlocks = {
  'member:home': [['banner','活动推荐'],['todo','待办事项'],['quick','常用功能'],['news','公告时间轴'],['security','账户安全概览'],['layout','首页布局与可选模块']],
  'cart:goodslist': [['copy','标题与说明'],['grid','商品卡片排列'],['card_sections','卡片显示内容'],['default_selection','默认商品'],['top_descriptions','商品顶部说明'],['menu_labels','菜单标签'],['config_panel','选配区域'],['heading_icons','标题图标']],
  'cart:shoppingcar': [['empty','购物车为空时'],['recommendations','推荐商品']],
  'cart:settlement': [['copy','结算文案']], 'cart:orderresult': [['copy','订单结果文案']]
}
const auth=['表单标题','表单说明','显示左侧介绍','显示支持链接','页脚文字']
const controls = {
  'member:home': {banner:['启用推荐位'],todo:['启用待办事项'],quick:['启用首页快捷入口'],news:['启用文章时间轴','文章时间轴前台标题','文章时间轴补充说明','文章时间轴内容来源','显示的分类'],security:['启用账户安全概览'],layout:[
    '允许会员自定义首页',
    ...widgets.flatMap(({label,styles})=>[
      [label+'可用',label+'可用','可选模块'],
      [label+'默认显示',label+'默认显示','站点默认布局'],
      [label+'宽度',label+'宽度','半宽 整行'],
      ...(Object.keys(styles).length>1?[[label+'样式',label+'样式',Object.values(styles).join(' ')]]:[])
    ])
  ]},
  'member:products': {'':[['显示购买按钮','显示购买按钮'],['购买按钮文本','#product-purchase-text','购买文字 文案'],['购买按钮链接','#product-purchase-url','购买地址 购物车跳转'],['购买按钮打开方式','#product-purchase-target','新标签页 当前页'],['产品列表页面标题','#product-heading-title'],['产品列表页面说明','#product-heading-description'],['查看购买按钮生效来源','选择要核对的产品入口','实际链接 继承 分类菜单']]},
  'member:server': {'':['启用订单记录标签页']}, 'member:ticket': {'':['启用工单提交助手']},
  'member:login': {'':auth}, 'member:regist': {'':auth},
  'cart:goodslist': {menu_labels:[['标签文字','#cart-menu-label-text','商品 一级分组 二级分组 侧边栏'],['标签外观','#cart-menu-label-preset','鎏金黑 炫雅紫'],['标签扫光','标签扫光']],copy:['页面标题','副标题','卡片列表标题','选配方式标题','显示分组简介'],grid:['商品加载方式','PC 端每页商品数','手机端每页商品数','PC 端每行卡片数','平板端每行卡片数','手机端每行卡片数'],card_sections:['显示库存状态'],default_selection:['默认商品'],config_panel:['默认展开配置区']},
  'cart:shoppingcar': {empty:['空态标题','空态描述','按钮文案'],recommendations:['启用推荐位','推荐位标题']},
  'cart:settlement': {copy:['页面标题','协议勾选文案']}, 'cart:orderresult': {copy:['支付成功标题','未完成支付标题','待处理标题']}
}
export function businessCommands(editor) {
  const {domain,id}=editor, key=domain+':'+id
  const group=(domain==='cart'?'购物车':'会员中心')+' / '+editor.label
  const blocks=businessBlocks[key] || [['','']]
  return blocks.flatMap(([block,title])=>{
    const params=block?{module:block}:{}
    const items=title?[{label:title,group,id:routeFor(domain,id,params),terms:''}]:[]
    for(const item of controls[key]?.[block] || []){
      const [label,target,terms]=Array.isArray(item)?item:[item,item,'']
      items.push({label,group:title?group+' / '+title:group,id:routeFor(domain,id,{...params,focus:target}),terms:terms||''})
    }
    return items
  })
}
