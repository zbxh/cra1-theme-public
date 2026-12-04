import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const {chromium, firefox} = createRequire(new URL('../scripts/package.json', import.meta.url))('playwright');
const source = name => fileURLToPath(new URL('../../public/cra1-shared/src/' + name, import.meta.url));
const html = '<meta charset="utf-8"><main data-cra1-config-product="4"><div class="cgs-heading" data-cra1-product-switch="4" data-first="1" data-second="2">'
  + '<button type="button" class="cgs-trigger" hidden>切换商品</button></div>'
  + '<div class="cq-configuration"><iframe title="商品配置" srcdoc="<input aria-label=&quot;实例名称&quot; value=&quot;原名称&quot;>"></iframe></div></main>';
for (const engine of [chromium, firefox]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({viewport:{width:1100,height:760}});
    await page.route('https://chooser.test/cart/goods.htm*', route => route.fulfill({contentType:'text/html',body:html}));
    await page.goto('https://chooser.test/cart/goods.htm?id=4');
    await page.addStyleTag({path:source('product-switcher.css')});
    await page.addStyleTag({content:'body{margin:30px} .cq-configuration{margin-top:100px;text-align:right} iframe{height:120px;border:0}'});
    await page.evaluate(() => {
      window.calls = [];
      document.querySelector('main').__vue__ = {commonData:{first_navigation:'业务与区域',second_navigation:'服务系列'},catalogProductHref:id=>'/cart/goods.htm?id='+id, confirmSelectionChange:() => { window.navigationPrompts = (window.navigationPrompts || 0) + 1; }};
      window.CRA1Shared = {Request:{request:async (path, {params}) => {
        window.calls.push([path,params]);
        const families = [{id:1,name:'云'},{id:5,name:'通用'},{id:15,name:'域名及证书'},{id:9,name:'待上架'},{id:10,name:'暂不可选',disabled:true},{id:11,name:'隐藏',hidden:1}];
        const children = [{id:7,name:'独立主机',parent_id:1},{id:2,name:'基础',parent_id:1},
          {id:16,name:'停用型号',parent_id:5,disabled:true},{id:6,name:'基础',parent_id:5},
          {id:17,name:'SSL 证书',parent_id:15,type:'ssl'},{id:18,name:'域名注册',parent_id:15,type:'domain'},
          {id:19,name:'隐藏分组',parent_id:11}];
        const stock=[{id:4,name:'云主机',product_group_id_second:2},{id:12,name:'售罄型号',product_group_id_second:2,stock_control:1,qty:0},
          {id:13,name:'停用商品',product_group_id_second:2,disabled:'1'},
          {id:8,name:'通用商品',description:'按需归档',product_group_id:6},{id:20,name:'SSL 证书套餐',product_group_id_second:17},
          {id:21,name:'域名套餐',product_group_id_second:18},{id:22,name:'隐藏套餐',product_group_id_second:19},
          ...Array.from({length:23},(_,i)=>({id:100+i,name:'批量型号 '+i,product_group_id_second:6}))];
        if (path === '/product' && params.id === 7) await new Promise(resolve => { window.finishSlowProduct = resolve; });
        if (params.keywords==='慢商品') await new Promise(resolve => { window.finishSlowSearch=resolve; });
        if (path.endsWith('/second') && !params.id && window.failIndex) { window.failIndex=false; throw Error('temporary'); }
        const list = path.endsWith('/first') ? families
          : path.endsWith('/second') ? children.filter(item=>!params.id || item.parent_id===params.id)
          : stock.filter(item=>params.id ? (item.product_group_id_second||item.product_group_id)===params.id
            : (item.name + ' ' + (item.description || '')).toLowerCase().includes(params.keywords.toLowerCase()));
        const rows=path==='/product'?list.slice((params.page-1)*params.limit,params.page*params.limit):list;
        return {status:200,data:{list:rows,count:list.length}};
      }}};
    });
    await page.addScriptTag({path:source('search-match.js')});
    await page.addScriptTag({path:source('product-switcher.js')});
    assert.equal(await page.evaluate(()=>window.calls.length),0);
    const trigger=page.locator('.cgs-trigger'), panel=page.locator('.cgs-panel');
    assert.equal(await trigger.evaluate(el=>getComputedStyle(el).borderRadius),'4px');
    await trigger.click();
    const first=panel.getByRole('navigation',{name:'业务与区域'}), groups=panel.locator('.cgs-groups'), products=panel.locator('.cgs-models');
    assert.equal(await groups.getAttribute('aria-label'),'服务系列');
    assert.equal(await groups.locator('h3').innerText(),'服务系列');
    const productReads=()=>page.evaluate(()=>window.calls.filter(([path])=>path==='/product').length);
    const cloud=first.getByRole('button',{name:'云',exact:true}), groupOption=first.getByRole('button',{name:'通用'});
    await products.locator('[data-product="4"][aria-current]').waitFor();
    assert.deepEqual(await first.getByRole('button').allTextContents(),['云','通用','域名及证书','待上架','暂不可选']);
    assert.ok(await first.getByRole('button',{name:'暂不可选'}).isDisabled());
    assert.equal(await groups.getByRole('button',{pressed:true}).getAttribute('data-second'),'2');
    assert.ok(await first.isVisible()&&await groups.isVisible()&&await products.isVisible());
    assert.equal(await productReads(),1);
    const browse=panel.getByRole('link',{name:'浏览该分类'});
    assert.equal(await browse.getAttribute('href'),'/cart/goodsList.htm?fpg_id=1&spg_id=2');
    assert.ok(await browse.evaluate(el=>!!el.closest('.cgs-group-head')));
    await groups.locator('[data-second="2"]').click();
    assert.equal(await page.evaluate(()=>navigationPrompts),1);
    await trigger.click();
    await products.locator('[data-product="4"]').waitFor();
    const disabledProduct=products.locator('[data-product="13"][aria-disabled="true"]');
    assert.ok(await disabledProduct.isVisible());
    assert.equal(await disabledProduct.getAttribute('href'),null);
    const initial=await panel.boundingBox();
    const search=panel.getByRole('searchbox',{name:'搜索分组或商品',exact:true});
    assert.equal(await panel.getByRole('searchbox').count(),1);
    assert.equal(await search.getAttribute('placeholder'),'搜索分组或商品');
    assert.ok(await search.evaluate(e=>!!e.closest('.cgs-head')));
    assert.equal(await groupOption.evaluate(el=>getComputedStyle(el).borderRadius),'4px');
    await cloud.focus();
    await page.keyboard.press('End');
    assert.ok(await first.getByRole('button',{name:'待上架'}).evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Enter');
    await groups.getByText('暂无可选子分组。').waitFor();
    await products.getByText('当前分类下暂无可选商品。').waitFor();
    assert.equal(await products.locator('[data-product]').count(),0);
    assert.equal((await panel.boundingBox()).width,initial.width);
    await page.keyboard.press('Home');
    await page.keyboard.press('Enter');
    await products.locator('[data-product="4"][aria-current]').waitFor();
    assert.ok(await products.locator('[data-product="12"][aria-disabled="true"]').isVisible());
    assert.ok(await first.isVisible() && await groups.isVisible());
    assert.equal((await panel.boundingBox()).width,initial.width);
    assert.equal(await productReads(),1);
    await groups.locator('[data-second="7"]').click();
    await page.waitForFunction(()=>!!window.finishSlowProduct);
    await groupOption.click();
    await products.locator('[data-product="8"]').waitFor();
    await page.evaluate(()=>window.finishSlowProduct());
    assert.ok(await products.isVisible());
    assert.equal((await panel.boundingBox()).width,initial.width);
    assert.equal(await groups.getByRole('button',{pressed:true}).getAttribute('data-second'),'6');
    assert.equal(await productReads(),3);
    await page.evaluate(()=>{window.failIndex=true;});
    await search.fill('基础');
    await groups.getByRole('button',{name:'重试'}).click();
    await panel.locator('[data-second="2"]').waitFor();
    assert.deepEqual(await panel.locator('.cgs-family').allTextContents(),['云','通用']);
    await groups.locator('[data-second="2"]').click();
    await products.locator('[data-product="4"]').waitFor();
    assert.equal(await cloud.getAttribute('aria-pressed'),'true');
    assert.equal(await search.inputValue(),'');
    await search.fill('通用');
    await products.locator('[data-product="8"]').waitFor();
    assert.equal(await products.locator('[data-product="8"]').getAttribute('href'),'/cart/goods.htm?id=8');
    assert.equal(await products.locator('.cgs-product-path').innerText(),'通用 › 基础');
    assert.deepEqual(await first.getByRole('button').allTextContents(),['通用']);
    await groupOption.click();
    assert.equal(await search.inputValue(),'');
    assert.equal(await groups.getByRole('button',{pressed:true}).getAttribute('data-second'),'6');
    assert.equal(await groupOption.getAttribute('aria-pressed'),'true');
    await search.fill('按需归档');
    await products.locator('[data-product="8"]').waitFor();
    await search.fill('套餐');
    await products.locator('[data-product="20"]').waitFor();
    assert.equal(await products.locator('[data-product="20"]').getAttribute('href'),'/cart/goodsList.htm?fpg_id=15&spg_id=17');
    assert.equal(await products.locator('[data-product="21"]').getAttribute('href'),'/cart/goodsList.htm?fpg_id=15&spg_id=18');
    assert.equal(await products.locator('[data-product="22"]').count(),0);
    await search.fill('批量型号');
    await products.locator('[data-product="119"]').waitFor();
    await products.getByRole('button',{name:'加载更多型号'}).click();
    await products.locator('[data-product="122"]').waitFor();
    assert.equal(await products.locator('[data-product]').count(),23);
    assert.equal(await products.getByRole('button',{name:'加载更多型号'}).count(),0);
    await search.fill('慢商品');
    await page.waitForFunction(()=>!!window.finishSlowSearch);
    await search.fill('售罄');
    await products.locator('[data-product="12"][aria-disabled="true"]').waitFor();
    await page.evaluate(()=>window.finishSlowSearch());
    assert.ok(await products.locator('[data-product="12"][aria-disabled="true"]').isVisible());
    await search.fill('无此结果');
    await products.getByText('没有找到匹配的商品。').waitFor();
    await panel.getByRole('button',{name:'清空搜索'}).click();
    await products.locator('[data-product="8"]').waitFor();
    assert.equal(await groups.getByRole('button',{pressed:true}).getAttribute('data-second'),'6');
    assert.equal(await page.evaluate(()=>window.calls.filter(([p,q])=>p.endsWith('/second')&&!q.id).length),2);
    const input=page.frameLocator('iframe').getByRole('textbox');
    await input.click();
    await panel.waitFor({state:'hidden',timeout:2500});
    assert.ok(await page.evaluate(()=>document.activeElement===document.querySelector('iframe')));
    await trigger.click();
    await input.focus();
    await panel.waitFor({state:'hidden',timeout:2500});
    assert.ok(await input.evaluate(el=>document.activeElement===el));
    await input.fill('新名称');
    await trigger.click();await page.keyboard.press('Escape');
    assert.equal(await input.inputValue(),'新名称');
    assert.ok(await trigger.evaluate(el=>document.activeElement===el));
    await page.setViewportSize({width:390,height:720});
    await trigger.click();
    assert.equal(await panel.getByRole('searchbox').count(),0);
    assert.equal(await panel.getByRole('combobox').count(),0);
    const selected=first.getByRole('button',{pressed:true});
    assert.equal(await selected.innerText(),'云');
    assert.equal(await first.getByRole('button',{name:'暂不可选'}).count(),0);
    const modelsBefore=await page.evaluate(()=>calls.filter(([p])=>p==='/product').length);
    await first.getByRole('button',{name:'通用'}).click();
    assert.equal(await page.evaluate(()=>calls.filter(([p])=>p==='/product').length),modelsBefore);
    await panel.locator('[data-second="6"]').click();
    await panel.locator('[data-product]').first().waitFor();
    assert.ok(await first.isVisible());
    assert.ok(await browse.evaluate(el=>!!el.closest('.cgs-model-actions')));
    const nameAndCount=panel.getByRole('link',{name:/基础.*24 个型号/});
    assert.equal(await nameAndCount.getAttribute('href'),'/cart/goodsList.htm?fpg_id=5&spg_id=6');
    await nameAndCount.click();
    assert.equal(await page.evaluate(()=>navigationPrompts),2);
    assert.equal(await input.inputValue(),'新名称');
    await trigger.click();
    await first.getByRole('button',{name:'云'}).click();
    await panel.locator('[data-second="2"]').click();
    await panel.getByRole('button',{name:'返回分组'}).click();
    assert.ok(await panel.locator('[data-second="2"]').evaluate(el=>el===document.activeElement));
    await panel.getByRole('button',{name:'关闭商品选择'}).click();
    assert.equal(await input.inputValue(),'新名称');
    assert.ok(await trigger.evaluate(el=>el===document.activeElement));
    console.log(engine.name() + ' passed');
  } finally { await browser.close(); }
}
