import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixture = process.env.CRA1_PHONE_TEST_SITE || root;
const require = createRequire(import.meta.url);
const playwright = require(process.env.CRA1_PLAYWRIGHT_MODULE || 'playwright');
const engine = process.env.CRA1_CONFIG_TEST_ENGINE || 'chromium';
assert(['chromium','firefox','webkit'].includes(engine));
const read = (base, name) => fs.readFileSync(path.join(base,name),'utf8');
const legacy = 'cra1-theme/source/legacy-assets/cart/';
const js = [
  read(fixture,'public/clientarea/template/pc/default/js/common/vue.js'),
  read(fixture,'public/clientarea/template/pc/default/js/common/element.js'),
  read(root,legacy+'20261012-cart-entry-v1/js/module-policy.js'),
  read(root,legacy+'20261012-icon-suite-v1/js/cart-headings.js'),
  read(root,legacy+'20261012-icon-suite-v1/js/cart-controls.js'),
  read(root,'cra1-theme/source/cart/phone-options.js')
];
const css = read(root,'cra1-theme/source/cart/phone-options.css');
const common = read(fixture,'public/plugins/server/idcsmart_common/template/cart/pc/default/goods.html');
const dcim = read(fixture,'public/plugins/server/mf_dcim/template/cart/pc/default/goods.html');
const cloud = read(fixture,'public/plugins/server/mf_cloud/template/cart/pc/default/goods.html');
const browser = await playwright[engine].launch(engine === 'chromium' ? {args:['--no-sandbox','--disable-dev-shm-usage']} : {});
try {
  const page = await browser.newPage({viewport:{width:390,height:800},reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://fixture.invalid/**', route => route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body><main id="host"></main>'}));
  await page.goto('https://fixture.invalid/');
  for (const content of js) await page.addScriptTag({content});
  await page.addStyleTag({content:read(fixture,'public/clientarea/template/pc/default/theme/default/element-ui.css')});
  await page.addStyleTag({content:read(root,'public/cra1-shared/src/cart-config-choices.css')});
  await page.addStyleTag({content:css});
  await page.addStyleTag({content:read(root,'cra1-theme/source/cart/phone-form.css')});
  await page.addStyleTag({content:read(root,'public/cra1-shared/src/cart-choice-state.css')});
  await page.evaluate(() => {
    window.mountModule = (name,html,data,computed,methods,rootClass='test-owner') => {
      if (window.testOwner) window.testOwner.$destroy();
      const mount = document.querySelector('#host');
      mount.innerHTML = CRA1CartControls.transform('<div class="'+rootClass+'">'+html+'</div>',name);
      window.testOwner = new Vue({el:mount.firstElementChild,data,computed,methods});
    };
    window.nativeFields = text => {
      const templ = document.createElement('template');
      templ.innerHTML = text;
      return (query,filter) => {
        const all = root => [...root.querySelectorAll(query), ...[...root.querySelectorAll('template')].flatMap(t=>all(t.content))];
        const node = all(templ.content).find(filter);
        if (!node) throw Error('未找到原生配置控件 '+query);
        return node.outerHTML;
      };
    };
  });
  await page.evaluate(text => {
    const native = nativeFields(text);
    const cpu = native('el-radio-group', e=>e.getAttribute('v-model')==='params.cpu');
    const memory = native('el-radio-group', e=>e.getAttribute('v-model')==='params.memory');
    const region = native('el-tabs', e=>e.getAttribute('v-model')==='country');
    const zone = native('el-radio-group', e=>e.getAttribute('v-model')==='area_name');
    const bandwidth = native('el-slider', e=>e.getAttribute('v-model')==='params.bw');
    mountModule('mf_cloud','<el-form :model="params"><p class="com-tit">{{lang.basic_config}}</p><el-form-item>'+region+'</el-form-item><el-form-item>'+zone+'</el-form-item>'+cpu+memory+bandwidth+'</el-form>',{
      lang:{cloud_memery:'内存',mf_bw:'带宽',mf_cores:'核'},params:{cpu:2,memory:4,bw:8,data_center_id:10},
      dataList:[{id:1,iso:'CN',name:'中国',city:[{name:'上海'}]},{id:2,iso:'JP',name:'日本',city:[{name:'东京'},{name:'大阪'}]}],
      country:'1',countryName:'中国',city:'上海',area_name:'东一',cpuList:[{value:2},{value:4},{value:8}],
      memoryList:[{value:4},{value:8},{value:16}],baseConfig:{memory_unit:'GB'},memoryType:true,events:[]
    },{
      calcCpuList(){return this.cpuList.filter(c=>c.value!==4);},
      calaMemoryList(){return [{value:4},{value:8,disabled:this.params.cpu===2}];},
      calcAreaList(){return this.country==='1'?[{id:10,name:'东一'},{id:11,name:'东二'}]:[{id:20,name:'一区'},{id:21,name:'二区'}];},
      calcBwList(){return [8,16,64];}
    },{
      changeCity(name){this.events.push(name);this.params.data_center_id=this.calcAreaList[0].id;this.area_name=this.calcAreaList[0].name;},
      changeArea(name){this.events.push(name);this.params.data_center_id=this.calcAreaList.find(item=>item.name===name).id;},
      changeCpu(value){this.events.push(value);},changeMemory(value){this.events.push(value);},changeBwNum(value){this.events.push(value);}
    });
  },cloud);
  const field = name=>page.locator('.co-choice-field[data-field="'+name+'"]');
  const proxyLocations = await page.evaluate(html=>{
    const root=document.createElement('template');
    root.innerHTML=CRA1CartControls.transform(html,'mf_cloud');
    const resource=[...root.content.querySelectorAll('el-form-item')].find(el=>el.getAttribute(':label')==='lang.resource_package');
    return {
      condition:resource.getAttribute('v-if'),
      headingCondition:resource.parentElement.previousElementSibling.getAttribute('v-if'),
      paired:resource.nextElementSibling.classList.contains('co-place-title') && resource.nextElementSibling.nextElementSibling.querySelectorAll('cra1-phone-choices').length===2
    };
  },read(fixture,'public/plugins/reserver/mf_cloud/template/cart/pc/default/goods.html'));
  assert.equal(proxyLocations.condition,'resourceList.length > 1');
  assert.equal(proxyLocations.headingCondition,proxyLocations.condition);
  assert(proxyLocations.paired);
  async function choosePlace(name, label, term) {
    const caption = await field(name).getAttribute('aria-label');
    const box = field(name).getByRole('combobox',{name:caption,exact:true});
    await box.click();
    const menu = page.getByRole('listbox',{name:caption,exact:true});
    if (term) {
      await box.fill(term);
      await page.waitForFunction(({id,term}) => [...document.getElementById(id).querySelectorAll('[role=option]')]
        .filter(el=>el.getClientRects().length).every(el=>el.textContent.includes(term)),{id:await box.getAttribute('aria-controls'),term});
    }
    await menu.getByRole('option',{name:label,exact:true}).click();
  }
  await page.getByRole('heading',{name:'地域与可用区'}).waitFor();
  assert.equal(await page.locator('.co-place-pair .co-place').count(),2);
  const placeBoxes = await page.locator('.co-place').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
  assert.equal(placeBoxes[0].top,placeBoxes[1].top);
  assert(placeBoxes[0].right <= placeBoxes[1].left);
  await choosePlace('region','日本 · 大阪','大阪');
  await choosePlace('zone','二区');
  assert.deepEqual(await page.evaluate(()=>[testOwner.country,testOwner.city,testOwner.params.data_center_id]),['2','大阪',21]);
  const specHeights = () => page.locator('.co-specs .co-option').evaluateAll(els=>[...new Set(els.map(el=>el.offsetHeight))]);
  assert.deepEqual(await specHeights(),[44]);
  assert.equal(await field('cpu').locator('label').count(),3);
  assert.equal(await field('memory').locator('input:disabled').count(),2);
  assert.equal(await field('memory').getByText('不可选',{exact:true}).count(),0);
  assert.equal(await field('memory').locator('.is-disabled').first().evaluate(el=>getComputedStyle(el).borderStyle),'dashed');
  assert(await field('cpu').locator('input:disabled').isDisabled());
  await field('cpu').locator('label.is-disabled').click({force:true});
  assert.equal(await page.evaluate(()=>testOwner.params.cpu),2);
  await field('cpu').locator('label').filter({hasText:'8核'}).click();
  assert.equal(await field('memory').locator('input:disabled').count(),1);
  await field('memory').locator('label').filter({hasText:'8GB'}).click();
  assert.equal(await page.evaluate(()=>testOwner.params.memory),8);
  const range = page.locator('.co-range');
  await range.locator('input[type=range]').focus();await page.keyboard.press('ArrowRight');
  assert.equal(await range.getByRole('spinbutton').inputValue(),'16');
  await range.getByRole('spinbutton').fill('59');await range.getByRole('spinbutton').press('Tab');
  assert.equal(await page.evaluate(()=>testOwner.params.bw),64);
  assert.deepEqual(await range.locator('.co-ends span').allTextContents(),['8Mbps','64Mbps']);
  assert.deepEqual(await page.evaluate(()=>testOwner.events),['大阪','二区',8,8,16,64]);

  await page.setViewportSize({width:1440,height:900});
  await field('cpu').locator('[data-layout="desktop"]').waitFor();
  assert.deepEqual(await specHeights(),[36]);
  assert.equal(await field('cpu').getByRole('radio').count(),3);
  assert.equal(await field('memory').getByRole('radio').count(),3);
  assert.equal(await field('memory').locator('input:disabled').count(),1);
  await field('cpu').locator('input:checked').focus();
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.evaluate(()=>testOwner.params.cpu),2);
  assert.equal(await field('memory').locator('input:disabled').count(),2);
  assert.match(await field('cpu').locator('.is-selected').evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/);
  assert.match(await field('memory').locator('.is-disabled .co-spec-mark').first().evaluate(el=>getComputedStyle(el).maskImage),/svg/);
  await choosePlace('region','中国 · 上海','上海');
  await choosePlace('zone','东二');
  assert.deepEqual(await page.evaluate(()=>[testOwner.city,testOwner.params.data_center_id,testOwner.events.slice(-3)]),['上海',11,[2,'上海','东二']]);
  assert.equal(await field('region').evaluate(el=>el.__vue__.flagUrl),'/upload/common/country/CN.png');
  assert.equal(await field('zone').locator('.co-zone-mark').count(),1);
  await page.evaluate(()=>document.documentElement.style.setProperty('--cui-radius-control','5px'));
  assert.deepEqual(await field('memory').locator('.co-option').evaluateAll(els=>[...new Set(els.map(e=>getComputedStyle(e).borderRadius))]),['5px']);
  const selectedPaint = async element => {
    const style = getComputedStyle(element);
    // Element transitions its border and inset shadow when a checked value changes.
    style.getPropertyValue('border-top-color');
    await Promise.all(element.getAnimations().filter(animation=>'transitionProperty' in animation)
      .map(animation=>animation.finished.catch(()=>{})));
    const edge = element.tagName==='TR' ? getComputedStyle(element,'::after') : style;
    return [style.backgroundImage,edge.borderTop,edge.borderRadius,style.color,edge.boxShadow];
  };
  const cloudSelection = await field('cpu').locator('.is-selected').evaluate(selectedPaint);
  await page.setViewportSize({width:390,height:800});
  await field('region').getByRole('combobox',{name:'地域'}).waitFor();

  const initialLineAreas = await page.evaluate(async text => {
    const zone = nativeFields(text)('el-radio-group', node=>node.getAttribute('v-model')==='area_name');
    const areasRead = [];
    mountModule('mf_dcim', zone+'<span>{{calcLineList}}</span>',
      {zones:[], params:{data_center_id:null}, area_name:'', lang:{}}, {
        calcAreaList() {
          if (this.zones.length) this.params.data_center_id = this.zones[0].id;
          return this.zones;
        },
        calcLineList() {
          if (this.zones.length) areasRead.push(this.params.data_center_id);
          return this.params.data_center_id;
        }
      }, {changeArea() {}});
    testOwner.zones = [{id:7,name:'一区'}];
    await Vue.nextTick();
    return areasRead;
  },dcim);
  assert.ok(initialLineAreas.length && initialLineAreas.every(id=>id===7),
    'the DCIM line field sees the selected area on the first render after options arrive');

  await page.evaluate(text => {
    const native = nativeFields(text);
    const image = native('template', e=>e.getAttribute('v-if')?.includes("'os'"));
    const region = native('.area-box',()=>true);
    const tier = native('.slider', e=>e.getAttribute('v-if')?.includes('quantity_range'));
    const quantity = native('el-input-number',e=>e.getAttribute('v-if')?.includes("'quantity'"));
    mountModule('idcsmart_common','<section v-for="item in items" :key="item.id">'+image+region+tier+quantity+'</section>',{
      configForm:{1:11,2:101,3:[3],4:[2]},osGroupId:'Linux',osSelectData:[],filterCountry:{2:[[{country:'CN',id:101,option_name:'深圳'}],[{country:'JP',id:102,option_name:'东京'}]]},curCountry:{2:0},lang:{},events:[],
      items:[{id:1,option_type:'os',subs:[{os:'Linux',version:[{id:11,option_name:'发行版甲'},{id:12,option_name:'发行版乙'}]},{os:'Other',version:[{id:21,option_name:'另一版本'}]}]},
        {id:2,option_type:'area',option_name:'机房'}, {id:3,option_type:'quantity_range',option_name:'磁盘容量',qty_min:3,qty_max:13,qty_change:2,rangeOption:[3,5,11,13]}, {id:4,option_type:'quantity',option_name:'授权数',qty_min:2,qty_max:8,qty_change:2}]
    },{},{
      calcCountry(code){return {CN:'中国',JP:'日本'}[code];}, changeCity(city,id){this.configForm[id]=city.id;this.events.push('region');},
      osSelectGroupChange(id,item){const group=item.subs.find(g=>g.os===id);this.configForm[item.id]=group.version[0].id;this.events.push('family');},
      osSelectChange(){this.events.push('version');},changeRange(n,item){this.events.push(n);},changeConfig(){this.events.push('quantity');}
    });
  },common);
  const image = page.locator('.co-images');
  await image.locator('.co-image-row').last().click();
  await page.getByRole('button',{name:'发行版乙'}).click();
  await image.locator('.co-image-row').first().click();
  await page.locator('.co-sheet-option[aria-pressed=true]').click();
  assert.equal(await page.evaluate(()=>testOwner.configForm[1]),12);
  await image.locator('.co-image-row').first().click();
  await page.getByRole('button',{name:'Other',exact:true}).click();
  assert.equal(await page.evaluate(()=>testOwner.configForm[1]),21);
  await choosePlace('region','日本 · 东京','东京');
  const tier = page.getByRole('spinbutton',{name:'磁盘容量'}), quantity = page.getByRole('spinbutton',{name:'授权数'});
  await tier.fill('10');await tier.press('Enter');
  await quantity.fill('7');await quantity.press('Enter');
  assert.deepEqual(await page.evaluate(()=>({config:testOwner.configForm,events:testOwner.events})),{
    config:{1:21,2:102,3:[11],4:8},events:['version','family','region',11,'quantity']
  });
  // Resizing with the phone sheet open must keep the module value and release the modal.
  await image.locator('.co-image-row').first().click();
  await page.locator('.co-image-sheet[open]').waitFor();
  await page.setViewportSize({width:1440,height:900});
  const versions = image.getByRole('combobox',{name:'镜像版本'});
  await versions.waitFor();
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await versions.count(),1);
  assert.equal(await versions.inputValue(),'21');
  await image.getByRole('radio',{name:'Linux'}).check();
  assert.deepEqual(await versions.locator('option').allTextContents(),['发行版甲','发行版乙']);
  await versions.selectOption('12');
  await choosePlace('region','中国 · 深圳');
  assert.deepEqual(await page.evaluate(()=>[testOwner.configForm[1],testOwner.configForm[2],testOwner.events.slice(-3)]),[12,101,['family','version','region']]);
  await page.setViewportSize({width:390,height:800});
  await image.locator('.co-image-row').first().waitFor();

  await page.evaluate(text => {
    const box=nativeFields(text)('.image-box',()=>true);
    const groups=[{id:5,name:'BSD',icon:'freebsd',image:[{id:6,name:'第一版'},{id:7,name:'第二版',charge:1,price:'3.50'},{id:8,name:'停售版本',disabled:true}]},
      {id:9,name:'暂无版本',image:[]},{id:10,name:'另一系统',image:[{id:11,name:'稳定版'}]}];
    mountModule('mf_dcim','<el-form :model="params"><el-form-item class="image">'+box+'</el-form-item></el-form>', {
      params:{image_id:6},commonData:{currency_prefix:'¥'}, imageList:groups, filterIamge:groups, curImage:0,
      hover:false, imageName:'BSD',curImageId:5,version:'第一版',isHide:false,lang:{}
    },{calcImageList(){return this.imageList;}},{
      changeImage(){},chooseVersion(v,g){this.params.image_id=v.id;this.version=v.name;this.imageName=g.name;}
    });
  },dcim);
  await image.locator('.co-image-row').last().click();
  assert.match(await page.locator('.co-image-sheet[open]').innerText(),/¥3\.50/);
  await page.getByRole('button',{name:/第二版/}).click();
  assert.equal(await page.evaluate(()=>testOwner.params.image_id),7);
  await page.setViewportSize({width:1440,height:900});
  await versions.waitFor();
  assert.equal(await versions.inputValue(),'7');
  assert.deepEqual(await versions.locator('option').allTextContents(),['第一版','第二版 · ¥3.50']);
  assert(await image.getByRole('radio',{name:'暂无版本'}).isDisabled());
  await image.getByRole('radio',{name:'另一系统'}).check();
  assert.equal(await versions.inputValue(),'11');
  await image.getByRole('radio',{name:'BSD',exact:true}).check();
  assert.equal(await versions.inputValue(),'6');
  await page.evaluate(()=>{testOwner.imageList=[];testOwner.filterIamge=[];});
  await image.getByText('暂无可选镜像').waitFor();
  assert.equal(await versions.count(),0);
  await page.setViewportSize({width:390,height:800});
  await image.locator('.co-image-row').first().waitFor();
  assert(await image.locator('.co-image-row').first().isDisabled());

  // The method header follows Element's available panes, including edit mode.
  // Nested tabs remain navigable and switching methods retains the native handler.
  await page.evaluate(()=>{
    const tabs='<el-tabs class="top-tab" v-model="method" @tab-click="track"><el-tab-pane v-if="fast" :disabled="locked" name="fast" label="快速配置">套餐内容</el-tab-pane>'+
      '<el-tab-pane name="custom" label="自定义配置"><el-tabs v-model="inner"><el-tab-pane name="a" label="线路一">线路内容</el-tab-pane><el-tab-pane name="b" label="线路二"></el-tab-pane></el-tabs></el-tab-pane></el-tabs>';
    mountModule('mf_cloud',tabs,{method:'custom',inner:'a',fast:false,locked:false,clicks:[]},{},{track(tab){this.clicks.push(tab.name);}},'main-card mf-cloud');
  });
  const method=page.locator('.cl-config-tabs > .el-tabs__header'), title=page.locator('.cl-config-method');
  for (const width of [390,1440]) {
    await page.setViewportSize({width,height:800});
    assert(await title.isHidden() && await method.isHidden());
    assert(await page.getByRole('tab',{name:'线路二'}).isVisible());
    assert(await page.getByText('线路内容',{exact:true}).isVisible());
  }
  await page.evaluate(()=>{testOwner.fast=true;});
  await title.waitFor();
  await method.getByRole('tab',{name:'快速配置'}).click();
  assert(await page.getByText('套餐内容',{exact:true}).isVisible());
  await method.getByRole('tab',{name:'自定义配置'}).click();
  assert.deepEqual(await page.evaluate(()=>testOwner.clicks),['fast','custom']);
  await page.evaluate(()=>{testOwner.locked=true;});
  await method.waitFor({state:'hidden'});
  assert(await title.isHidden());
  await page.setViewportSize({width:390,height:800});
  await page.evaluate(html=>{
    const native=nativeFields(html);
    const heading=native('.custom-label',n=>n.textContent.includes('tabsTitle'));
    const cards=native('.type-cards',()=>true);
    mountModule('mf_cloud','<div class="buy-box">'+heading+cards+'<p>购买配置</p></div>',{
      tabsTitle:'选择配置',baseConfig:{only_sale_recommend_config:1},showFast:true,activeName:'fast',lang:{fast_config:'快捷',custom_config:'自定义'}
    },{},{switchType(value){this.activeName=value;}},'m-cloud-m');
  },read(fixture,'public/plugins/server/mf_cloud/template/cart/mobile/cloud/goods.html'));
  assert(await page.getByText('选择配置',{exact:true}).isHidden());
  assert(await page.getByText('购买配置',{exact:true}).isVisible());
  await page.evaluate(()=>{testOwner.baseConfig.only_sale_recommend_config=0;});
  await page.getByText('选择配置',{exact:true}).waitFor();
  await page.getByText('自定义',{exact:true}).click();
  assert.equal(await page.evaluate(()=>testOwner.activeName),'custom');

  // The native controls still own their slots, value types, enabled states
  // and change events. Only verified module form roots receive phone styles.
  await page.evaluate(text => {
    const native = nativeFields(text);
    const select = native('el-select', e=>e.getAttribute(':multiple')?.includes('multi_select'));
    const toggle = native('el-switch', e=>e.getAttribute('v-model')==='configForm[item.id]');
    const radios = native('.click-select', e=>e.getAttribute('v-if')?.includes("'radio'"));
    const cascade = native('.cascade-selector',()=>true);
    mountModule('idcsmart_common','<div class="common-config"><div class="l-config"><div class="config-item" v-for="item in items"><div class="config-way">'+select+toggle+radios+cascade+'</div></div></div></div>',{
      items:[{id:1,option_type:'multi_select',subs:[{id:41,option_name:'线路 A'},{id:42,option_name:'线路 B'}]},
        {id:2,option_type:'yes_no'},{id:3,option_type:'radio',subs:[{id:31,option_name:'标准线路'},{id:32,option_name:'跨区域互联线路，支持长名称换行'}]},
        {id:4,option_type:'cascade',cascade_group:[{group_name:'机房'}]}],
      lang:{please_select:'请选择'},configForm:{1:[],2:4,3:31,4:0},events:[]
    },{},{
      calcSwitch(){return [7,4];},changeConfig(){this.events.push('switch');},changeItem(item){this.events.push(item.id);},
      changeClick(id,child){this.configForm[id]=child.id;this.events.push(id);},
      getCascadeDisplayLevels(){return [[{item_id:91,item_name:'一区'},{item_id:92,item_name:'二区'}]];},
      getCascadeSelectedIds(id){return [this.configForm[id]];},getCascadeLeafNode(){return null;},
      handleCascadeSelect(id,level,child){this.configForm[id]=child.item_id;this.events.push(id);}
    });
  },common);
  const form=page.locator('[data-co-phone-form="common"]');
  await form.locator('.el-select').click();
  const menu=page.locator('.co-field-menu.el-select-dropdown:visible');
  await menu.getByText('线路 A').click();
  await menu.getByText('线路 B').click();
  await form.locator('.el-select input').press('Escape');
  await form.locator('.el-switch').click();
  await form.getByRole('button',{name:/跨区域互联/}).press('Space');
  await form.getByRole('button',{name:'二区'}).press('Enter');
  assert.equal(await form.getByRole('button',{name:'二区'}).getAttribute('aria-pressed'),'true');
  assert.deepEqual(await page.evaluate(()=>[testOwner.configForm,testOwner.events]),[{1:[41,42],2:7,3:32,4:92},[1,1,'switch',3,4]]);

  await page.evaluate(text=>{
    const native=nativeFields(text);
    const sw=native('el-form-item', e=>e.getAttribute(':label')==='lang.optional_memory');
    const memory=native('el-form-item', e=>e.getAttribute(':label')==='lang.add_memory');
    mountModule('mf_dcim','<div class="mf-dcim main-card"><el-form :model="params">'+sw+'<template v-if="memorySwitch">'+memory+'</template></el-form></div>',{
      lang:{optional_memory:'选配内存',add_memory:'增加内存',placeholder_pre2:'选择',cloud_memery:'内存',increase_memory:'增加内存'},
      filterConfig:{optional_memory:[{id:3,value:'32 GB'},{id:4,value:'64 GB'}],max_memory_num:0},
      memorySwitch:false,params:{optional_memory:[{id:3,num:1}]},showAddMemory:true,events:[]
    },{calcMemoryNum(){return this.params.optional_memory.length;},calcMemNum(){return this.params.optional_memory.length;}},{
      changeDiskSwitch(value){this.events.push(value);},calcConfigDisabled(item){return item.id===4;},
      calcMemMax(){return 4;},changeConfig(){this.events.push('quantity');},changeMemory(){this.events.push('memory');},
      delConfig(field,index){this.params[field].splice(index,1);this.events.push(field);},checkOption(){this.events.push('add');}
    });
  },dcim);
  const hw=page.locator('[data-co-phone-form="dcim"]');
  await hw.locator('.el-switch').click();
  await hw.locator('.el-select').click();
  await menu.locator('.el-select-dropdown__item.is-disabled').filter({hasText:'64 GB'}).waitFor();
  await hw.locator('.el-select input').press('Escape');
  await hw.locator('.el-input-number__increase').click();
  assert.equal(await page.evaluate(()=>testOwner.params.optional_memory[0].num),2);
  await hw.getByRole('button',{name:'移除此项配置'}).press('Enter');
  assert.deepEqual(await page.evaluate(()=>testOwner.events),[true,'quantity','optional_memory']);

  // Compare the displayed default with the installed module's order formatter.
  const cloudJs=read(fixture,'public/plugins/server/mf_cloud/template/clientarea/pc/default/js/mf_cloud.js');
  const formatter=cloudJs.match(/^\s*(formatSwitch\(data\) \{[\s\S]*?^\s{4}\}),/m);
  assert(formatter);
  await page.addScriptTag({content:'window.nativePortFormatter=({'+formatter[1]+'}).formatSwitch;'});
  await page.evaluate(html=>{
    const port=nativeFields(html)('el-form-item.ssh-port-setting',()=>true);
    window.lang={auto_create:'自动'};
    mountModule('mf_cloud','<div class="main-card mf-cloud"><el-form :model="params">'+port+'</el-form></div>',{
      lang:{ssh_port_setting:'SSH端口设置',mf_no:'默认',random_port:'随机端口',specify_port:'指定端口'},
      params:{port:4321},ssh_port_type:0,baseConfig:{rand_ssh_port:3},imageName:'AlmaLinux',login_way:'自动',validated:0
    },{},{changeSshPort(){this.validated++;}},'cart-embed');
  },cloud);
  const portField=page.locator('.ssh-port-setting');
  const readPort=()=>page.evaluate(()=>{
    const options=nativePortFormatter.call(testOwner,{config_options:{port:testOwner.params.port}}).config_options;
    return [options.port,options.rand_port];
  });
  for(const width of [320,1440]){
    await page.setViewportSize({width,height:800});
    await page.waitForFunction(phone=>!!document.querySelector('[data-co-phone-form]')===phone,width<768);
    for(const [os,protocol,port] of [['AlmaLinux','SSH',22],['Windows','RDP',3389],['Debian','SSH',22]]){
      await page.evaluate(os=>{testOwner.imageName=os;},os);
      await portField.getByText(protocol+'端口',{exact:true}).waitFor();
      await portField.getByText('默认：'+port,{exact:true}).click();
      assert.deepEqual(await readPort(),[port,0]);
    }
    await portField.getByText('随机端口',{exact:true}).click();assert.deepEqual(await readPort(),[null,1]);
    await portField.getByText('指定端口',{exact:true}).click();
    const input=portField.locator('input.el-input__inner');
    await input.fill('2200');
    await input.press('Shift+Tab');
    await page.waitForFunction(()=>testOwner.params.port===2200 && testOwner.validated>0);
    assert.deepEqual(await readPort(),[2200,0]);
    assert.equal((await input.boundingBox()).height,(await portField.locator('.el-radio-button__inner').first().boundingBox()).height);
    assert(await page.evaluate(()=>testOwner.validated>0));
  }
  await page.setViewportSize({width:390,height:800});

  // Exercise the actual local mobile picker, including numeric zero and the
  // second (raw option) argument supplied by the native change event.
  const fork=read(fixture,'public/plugins/server/mf_cloud/template/clientarea/mobile/cloud/js/mf_cloud.js');
  const definition=fork.match(/const clPicker = (\{[\s\S]+?^\});/m);
  assert(definition,'native mobile picker');
  await page.addScriptTag({content:'window.fixturePicker='+definition[1]});
  await page.evaluate(text=>{
    const native=nativeFields(text);
    const port=native('cl-picker',el=>el.getAttribute('v-model')==='ssh_port_type');
    const line=native('cl-picker',el=>el.getAttribute('v-model')==='lineName');
    testOwner.$destroy();
    const mount=document.querySelector('#host');
    mount.innerHTML=CRA1CartControls.transform('<div class="m-cloud-m"><div class="buy-box">'+port+line+'</div></div>','mf_cloud');
    window.testOwner=new Vue({el:mount.firstElementChild,components:{clPicker:fixturePicker},
      data:{lang:{ssh_port_setting:'SSH端口设置',mf_no:'默认',random_port:'随机',specify_port:'指定',mf_line:'线路'},
        ssh_port_type:0,imageName:'Debian',lineName:'线路 A',calcLineList:[{name:'线路 A'},{name:'线路 B'}],changes:[]},
      methods:{changeLine(value){this.changes.push(value);}}
    });
  },read(fixture,'public/plugins/server/mf_cloud/template/cart/mobile/cloud/goods.html'));
  const inline=page.locator('.co-inline-picker');
  assert.equal(await inline.count(),2);
  for (const [original,title] of [['SSH端口设置','SSH端口'],['SSH端口設定','SSH端口'],['SSH Port Setting','SSH Port'],['自定义连接端口','自定义连接端口']]) {
    await page.evaluate(value=>{testOwner.lang.ssh_port_setting=value;},original);
    await inline.first().getByText(title,{exact:true}).waitFor();
  }
  assert(await inline.getByRole('radio',{name:'默认：22',exact:true}).isChecked());
  await page.evaluate(()=>{testOwner.lang.ssh_port_setting='SSH端口设置';testOwner.imageName='Windows';});
  await inline.first().getByText('RDP端口',{exact:true}).waitFor();
  assert(await inline.getByRole('radio',{name:'默认：3389',exact:true}).isChecked());
  await page.evaluate(()=>{testOwner.imageName='AlmaLinux';});
  await inline.first().getByText('SSH端口',{exact:true}).waitFor();
  await page.evaluate(()=>{testOwner.$children.at(-1).$on('change',(value,item)=>{testOwner.rawLine=item.name;});});
  await inline.getByRole('radio',{name:'指定'}).check();
  await inline.getByRole('radio',{name:'线路 B'}).check();
  assert.deepEqual(await page.evaluate(()=>[testOwner.ssh_port_type,testOwner.lineName,testOwner.rawLine,testOwner.changes]),[2,'线路 B','线路 B',['线路 B']]);
  await page.setViewportSize({width:768,height:800});
  await inline.first().waitFor({state:'detached'});
  assert.equal(await page.locator('.clm-field').count(),2);

  await page.setViewportSize({width:320,height:760});
  await page.addScriptTag({content:read(fixture,'public/clientarea/template/pc/default/components/customGoods/customGoods.js')+
    '\nVue.component("custom-goods",customGoods);'});
  await page.evaluate(text=>{
    document.body.classList.add('cra1-cart-embed');
    window.lang={custom_goods_text1:'请填写此项',custom_goods_text3:'请检查必填项'};
    window.customFieldsProduct=async()=>({data:{data:{data:[
      {id:1,field_type:'dropdown',field_name:'用途',field_option:'开发,验证',is_required:1},
      {id:2,field_type:'tickbox',field_name:'必选项',description:'确认配置',is_required:1},
      {id:3,field_type:'textarea',field_name:'补充说明',is_required:1}
    ]}}});
    const native=nativeFields(text);
    const group=native('el-form-item',e=>e.getAttribute(':label')==='lang.security_group' && e.querySelector('.group-box'));
    const ssh=native('el-form-item',e=>e.getAttribute(':label')==='lang.ssh_key');
    mountModule('mf_cloud','<div class="main-card mf-cloud"><el-form :model="params">'+group+ssh+'</el-form>'+
      '<custom-goods ref="extra" class="custom-config" :id="1" :self_defined_field.sync="extra"></custom-goods></div>',{
      lang:{security_group:'安全组',no_safe_group:'不使用',create_group:'新建',exist_group:'已有',ssh_key:'SSH 密钥',placeholder_pre2:'选择'},
      params:{security_group_id:null,ssh_key_id:null},baseConfig:{},groupName:'不使用',groupLoading:false,sshLoading:false,
      groupSelect:[{name:'允许测试端口',check:false}],groupList:[{id:17,name:'测试安全组'}],sshList:[{id:28,name:'测试密钥'}],extra:{}
    },{},{changeGroup(){},getGroup(){},getSsh(){}});
  },cloud);
  await page.getByText('新建',{exact:true}).click();
  await page.getByText('允许测试端口',{exact:true}).click();
  await page.getByText('已有',{exact:true}).click();
  await page.locator('.group-box .el-select').click();
  await menu.getByText('测试安全组').click();
  await page.locator('.el-form-item').filter({has:page.locator('label.el-form-item__label',{hasText:'SSH 密钥'})}).locator('.el-select').click();
  await menu.getByText('测试密钥').click();
  const extra=page.locator('.custom-goods-box');
  await extra.locator('.el-select').click();
  await page.locator('.el-select-dropdown:visible').getByText('验证',{exact:true}).click();
  assert(await extra.getByRole('checkbox').isDisabled());
  // Keep the focus transition inside the form when validating its last field.
  await extra.locator('textarea').focus();await extra.locator('.el-select input').focus();
  await extra.getByText('请填写此项').waitFor();
  await extra.locator('textarea').fill('手机填写');
  const values=await page.evaluate(()=>{
    testOwner.$refs.extra.getSelfDefinedField();
    return [testOwner.params,testOwner.groupSelect[0].check,testOwner.extra];
  });
  assert.deepEqual(values,[{security_group_id:17,ssh_key_id:28},true,{1:'验证',2:'1',3:'手机填写'}]);
  // The mobile module owns a modal disk draft. Use discontinuous capacities
  // and a fixed gift so the visible range cannot be reconstructed from min/max.
  await page.evaluate(()=>{
    mountModule('mf_cloud','<cra1-cart-storage :owner="$root"></cra1-cart-storage>',{
      activeName:'custom',baseConfig:{free_disk_switch:1,free_disk_type:'gift',free_disk_size:20,disk_limit_num:1},
      storeList:[{},{}],systemType:[{value:'ssd',label:'SSD'},{value:'nvme',label:'NVMe'}],
      systemDiskList:['ssd','nvme'].map(type=>({type:'step',min_value:20,max_value:80,other_config:{disk_type:type},disk_limit:[]})),
      dataType:[{value:'gift',label:'赠送盘'}],dataDiskList:[{type:'step',min_value:20,max_value:40,other_config:{disk_type:'gift'}}],
      dataRangArr:{gift:[10,20,30,40]},diskStep:10,params:{system_disk:{disk_type:'ssd',size:20,disk_limit_id:''},data_disk:[{disk_type:'gift',size:20}]},
      lang:{mf_no:'无'},quotes:[]
    },{calcSystemDiskList(){return this.params.system_disk.disk_type==='nvme'?[20,50,80]:[20,40,80];}},
    {getCycleList(){this.quotes.push({...this.params.system_disk});}},'m-cloud-m');
  });
  const disks=page.locator('.cl-cart-storage'),rows=disks.locator('article'),editor=disks.locator('dialog[open]');
  assert.equal(await disks.getAttribute('data-mobile'),'true');
  assert.equal(await rows.count(),2);
  assert.equal(await disks.getByRole('button',{name:/添加数据盘|删除赠送/}).count(),0);
  await rows.first().getByRole('button',{name:'调整'}).click();
  await editor.getByRole('combobox',{name:'磁盘类型'}).selectOption('nvme');
  await editor.getByRole('spinbutton',{name:'磁盘容量 GB'}).fill('53');
  await editor.getByRole('spinbutton',{name:'磁盘容量 GB'}).press('Enter');
  assert.equal(await editor.getByRole('slider').getAttribute('aria-valuetext'),'50 GB');
  assert.equal(await page.evaluate(()=>testOwner.params.system_disk.size),20);
  await editor.getByRole('button',{name:'取消'}).click();
  assert.equal(await page.evaluate(()=>testOwner.quotes.length),0);
  await rows.first().getByRole('button',{name:'调整'}).click();
  await editor.getByRole('combobox',{name:'磁盘类型'}).selectOption('nvme');
  await editor.getByRole('slider').focus();await page.keyboard.press('ArrowRight');
  await editor.getByRole('button',{name:'应用'}).click();
  assert.deepEqual(await page.evaluate(()=>testOwner.quotes),[{disk_type:'nvme',size:50,disk_limit_id:''}]);
  await rows.nth(1).getByRole('button',{name:'调整'}).click();
  assert.equal(await editor.getByRole('combobox',{name:'磁盘类型'}).count(),0);
  assert.equal(await editor.locator('.cl-cart-type-value').innerText(),'gift');
  assert.equal(await editor.getByRole('spinbutton',{name:'磁盘容量 GB'}).getAttribute('min'),'20');
  await editor.getByRole('button',{name:'取消'}).click();
  // Use the installed table and draw its real optional column, trial badge and native radio.
  const vendorStyle=await page.addStyleTag({content:read(fixture,'public/plugins/server/mf_dcim/template/clientarea/pc/default/css/mf_dcim.css')});
  await page.evaluate(html=>{
    const table=nativeFields(html)('el-table',el=>el.getAttribute(':data')==='calcModel');
    const models=Array.from({length:16},(_,i)=>({id:i+1,name:'高内存型号 '+(i+1),cpu:'8 核',gpu:'GPU 48 GB',
      cpu_param:'多处理器规格与扩展说明'.repeat(7),memory:'128 GB DDR4',disk:'2 × 3.84 TB NVMe',ontrial:1}));
    mountModule('mf_dcim','<div class="config-box"><section class="main-card mf-dcim"><el-form><el-form-item>'+table+'</el-form-item></el-form></section></div>',
      {params:{model_config_id:1},lang:{mf_model:'型号',mf_cpu:'CPU',mf_gpu:'显卡',mf_cpu_param:'处理器参数',
        cloud_memery:'内存',mf_disk:'硬盘',support_trial:'支持试用'},calcModel:models,isShowGpu:true,selected:[]},
      {},{changeModelId(value){this.selected.push(value);}},'cart-page cart-embed');
  },dcim);
  const models=page.locator('.co-model-table');
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    await page.waitForFunction(phone=>Boolean(document.querySelector('.co-model-caption')?.offsetWidth)===phone,width<768);
    const geometry=await models.evaluate(el=>{
      const body=el.querySelector('.el-table__body-wrapper'),rows=[...body.querySelectorAll('tr')];
      const first=rows[0].getBoundingClientRect(),lastCell=rows[0].lastElementChild.getBoundingClientRect();
      return {count:rows.length,root:el.clientHeight,inside:body.clientHeight,height:body.scrollHeight,width:body.clientWidth,wide:body.scrollWidth,
        clipped:lastCell.bottom>first.bottom+1||[...el.querySelectorAll('td .cell,.model-name')].some(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2)};
    });
    assert.equal(geometry.count,16);assert(geometry.root>=geometry.inside);assert(geometry.inside+1>=geometry.height);
    assert(geometry.width+1>=geometry.wide);assert.equal(geometry.clipped,false);
  }
  await models.locator('tbody tr').last().locator('.el-radio').click();
  assert.deepEqual(await page.evaluate(()=>[testOwner.params.model_config_id,...testOwner.selected]),[16,16]);
  assert.deepEqual(await models.locator('tbody tr').last().evaluate(selectedPaint),cloudSelection);
  await page.evaluate(()=>{testOwner.isShowGpu=false;testOwner.calcModel=[];});
  assert.equal(await models.locator('tbody tr').count(),0);
  await vendorStyle.evaluate(el=>el.remove());
  await page.evaluate(html=>{
    const list=nativeFields(html)('.clm-model-list',()=>true);
    mountModule('mf_dcim',list,{calcModel:[{id:1,name:'测试机型',cpu:'4 核',memory:'8 GB DDR4',gpu:'测试显卡',disk:'SSD',cpu_param:'4 核 / 8 线程'}],
      params:{model_config_id:0},lang:{mf_gpu:'显卡',mf_cores:'核'}},{},{pickModel(m){this.params.model_config_id=m.id;}},'m-dcim-m');
  },read(fixture,'public/plugins/server/mf_dcim/template/cart/mobile/cloud/goods.html'));
  assert.match(await page.locator('.co-model-brief').innerText(),/4 核 · 8 GB DDR4 · SSD · 4 核 \/ 8 线程 · 显卡 测试显卡/);
  await page.locator('.clm-model-item').click();assert.equal(await page.evaluate(()=>testOwner.params.model_config_id),1);
  const foreign='<section><el-slider v-model="params.bw"></el-slider><div class="image-box">供应商配置</div></section>';
  assert.equal(await page.evaluate(html=>CRA1CartControls.transform(html,'custom_vendor'),foreign),foreign);
  await page.addStyleTag({content:'.vendor-tabs { overflow:hidden } .vendor-tabs .el-radio-group { margin:-12px 0 0 -12px }'});
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-cra1-native-cart','');
    const html='<section class="config-box"><div class="content"><div class="vendor-tabs"><el-radio-group v-model="plan" @change="changes++"><el-radio-button label="A"></el-radio-button><el-radio-button label="B"></el-radio-button><el-radio-button disabled label="C"></el-radio-button></el-radio-group></div>'+
      '<el-checkbox-group v-model="extras"><el-checkbox-button label="附加流量"></el-checkbox-button></el-checkbox-group>'+
      '<fieldset><label><input type="radio" v-model="network" value="a">线路甲</label><label><input type="radio" v-model="network" value="b">线路乙</label></fieldset>'+
      '<div class="config-item"><div class="click-select"><div class="item" :class="{\'com-active\':plan===\'B\'}">线路<i class="el-icon-check"></i></div></div></div>'+
      '<div class="cloud-box"><div class="cloud-item" :class="{active:plan===\'B\'}"><div class="inner"><div class="top">套餐</div></div><ul><li><i class="el-icon-check"></i>包含备份</li></ul><i class="el-icon-check"></i></div></div>'+
      '<div class="order-right"><label><input type="radio" checked>订单周期</label></div></div></section>';
    mountModule('vendor_module',html,{plan:'A',changes:0,extras:[],network:'a'},{},{});
  });
  const group=page.locator('.el-radio-group');
  const nativeTile=group.locator('.el-radio-button__inner').first();
  const nativeFace=()=>nativeTile.evaluate(el=>getComputedStyle(el).backgroundImage);
  const originalFace=await nativeFace();
  const footer=page.getByText('订单周期',{exact:true});
  const footerFace=await footer.evaluate(el=>getComputedStyle(el).backgroundImage);
  await page.evaluate(()=>document.documentElement.setAttribute('data-cra1-native-styled',''));
  assert.match(await nativeFace(),/linear-gradient/);
  const groupBoxes=await group.locator('.el-radio-button__inner').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
  assert.equal(groupBoxes[0].y,groupBoxes[2].y);
  assert(Math.abs(groupBoxes[0].width-groupBoxes[2].width)<1);
  assert.deepEqual([...new Set(groupBoxes.map(box=>box.height))],[44]);
  await page.waitForFunction(()=>[...document.querySelectorAll('.vendor-tabs .el-radio-button__inner')].every(el=>getComputedStyle(el).borderRadius==='5px'));
  assert(await nativeTile.evaluate(el=>{
    const tile=el.getBoundingClientRect(), clip=el.closest('.vendor-tabs').getBoundingClientRect();
    return tile.top>=clip.top && tile.left>=clip.left && tile.bottom<=clip.bottom;
  }),'The choice border fits inside the vendor tab when the theme supplies spacing');
  assert.equal(await group.locator('.is-disabled .el-radio-button__inner').evaluate(el=>getComputedStyle(el).borderStyle),'dashed');
  await group.getByText('B',{exact:true}).click();
  await page.getByText('附加流量',{exact:true}).click();
  await page.getByRole('radio',{name:'线路乙'}).check();
  assert.deepEqual(await page.evaluate(()=>[testOwner.plan,testOwner.changes,testOwner.extras,testOwner.network]),['B',1,['附加流量'],'b']);
  for (const selector of ['.el-radio-button.is-active .el-radio-button__inner','.el-checkbox-button.is-checked .el-checkbox-button__inner',
    'fieldset label:has(input:checked)','.click-select .com-active','.cloud-box .cloud-item.active']) {
    assert.deepEqual(await page.locator(selector).evaluate(selectedPaint),cloudSelection,selector);
  }
  assert.equal(await page.locator('.cloud-item > .el-icon-check').isVisible(),false);
  assert.notEqual(await page.locator('.cloud-item li .el-icon-check').evaluate(icon=>getComputedStyle(icon).display),'none');
  assert.notDeepEqual(await nativeTile.evaluate(selectedPaint),cloudSelection);
  await page.setViewportSize({width:1440,height:900});
  assert(await nativeTile.evaluate(tile=>tile.offsetWidth>=80));
  await page.setViewportSize({width:320,height:800});
  assert.equal(await footer.evaluate(el=>getComputedStyle(el).backgroundImage),footerFace);
  await group.getByText('A',{exact:true}).click();
  await page.evaluate(()=>document.documentElement.removeAttribute('data-cra1-native-styled'));
  assert.equal(await nativeFace(),originalFace);
  assert.equal(await group.evaluate(el=>getComputedStyle(el).marginLeft),'-12px');
  assert.deepEqual(errors,[]);
  console.log('桌面和手机规格、地域联动、镜像、数量、DCIM 硬件、通用级联及第三方原生选项与事件通过。');
} finally { await browser.close(); }
