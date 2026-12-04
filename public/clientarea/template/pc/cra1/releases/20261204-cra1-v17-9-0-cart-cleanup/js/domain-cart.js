/* Domain cart operations shared by the catalogue and the native registration form. */
(function (root) {
  'use strict';
  const shared = root.CRA1Shared;
  const amount = shared.Checkout.quoteAmount;
  const revisionPattern = /^[a-f0-9]{64}$/;
  const changed = () => Object.assign(new Error('购物车已更新，请重新核对所选域名。'), {status:409});
  function domainName(value) {
    const name=String(value || '').trim().replace(/\.$/, '').toLowerCase();
    try { return new URL('http://'+name).hostname; } catch (_) { return name; }
  }
  function key(row) {
    const mark = {...row.customfield, is_domain:1};
    return shared.CheckoutHash(JSON.stringify([Number(row.product_id), Number(row.qty), row.config_options, mark, row.self_defined_field || {}],
      (_, v) => v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v));
  }
  function snapshot(data, list) {
    if (!Array.isArray(list) || !revisionPattern.test(data?.cra1_revision || '')) throw changed();
    const rows = [], names = new Map();
    list.forEach((row, positions) => {
      if (Number(row.customfield?.is_domain) !== 1) return;
      const name = domainName(row.config_options?.domain);
      names.set(name, (names.get(name) || 0) + 1);
      rows.push({...row, positions, key:key(row), domainName:name, selectYear:row.config_options?.year,
        priceArr:[], priceLoading:false, priceState:'idle'});
    });
    for (const row of rows) {
      row.repeatedName = names.get(row.domainName) > 1;
      row.domainIssue = row.repeatedName ? '同一域名有多条记录，请移除不需要的注册年限。'
        : Number(row.qty) !== 1 ? '该域名在购物车中有多份，只能注册一份。' : '';
    }
    return {rows, revision:data.cra1_revision};
  }
  async function read() {
    const res = await shared.Request.request('/cart', {headers:{'X-CRA1-Cart':'read','Cache-Control':'no-cache'}});
    return snapshot(res.data,res.data?.list);
  }
  async function write(revision, method, path, data) {
    if (!revisionPattern.test(revision || '')) throw changed();
    const res = await root.Axios.request({method, url:path, data, headers:{'X-CRA1-Cart':revision,'X-CRA1-Cart-List':'1'}});
    if (Number(res.data?.status) !== 200) throw res;
    return snapshot(res.data.data, res.data.data?.cra1_list);
  }
  function yearChange(row, year) {
    return {position:row.positions, product_id:row.product_id, qty:1,
      config_options:{...row.config_options, year}, customfield:row.customfield, self_defined_field:row.self_defined_field};
  }
  function selectedKeys(rows, positions) {
    const byPosition = new Map(rows.map(r => [r.positions,r.key]));
    return positions.map(p => byPosition.get(p));
  }
  function match(rows, keys) {
    const byKey = new Map();
    for (const row of rows) byKey.set(row.key, byKey.has(row.key) ? null : row);
    return [...new Set(keys)].map(k => byKey.get(k)).filter(Boolean);
  }
  function price(row) {
    const p = row.priceArr.find(p => String(p.buyyear) === String(row.selectYear));
    return amount(p?.buyprice);
  }
  function summary(rows, positions) {
    const byPosition = new Map(rows.map(r => [r.positions,r]));
    let total = 0, discount = 0;
    for (const position of positions) {
      const row = byPosition.get(position);
      if (!row || row.domainIssue || row.priceState !== 'ready' || price(row) === null) return null;
      total += Math.round(price(row)*1000);
      if (position === positions[0]) {
        const value = row.priceArr[0]?.discount;
        discount = value == null || value === '' ? 0 : amount(value);
        if (discount === null) return null;
      }
    }
    return {original:total/1000, discount, payable:Math.max(0,(total-Math.round(discount*1000))/1000)};
  }
  // Each view has a short-lived price cache and at most four requests in flight.
  function quotes(hostId) {
    const cache = new Map(), pending = new Map(), queue = [];
    let active = 0;

    async function load(job) {
      try {
        const res = await shared.Request.request('/idcsmart_domain/get_price', {params:{name:job.name, host_id:hostId}});
        if (Number(res.status) !== 200 || !Array.isArray(res.data)) throw new Error();
        const prices = res.data.filter(p => Number.isInteger(Number(p?.buyyear)) && Number(p.buyyear) > 0 && amount(p.buyprice) !== null);
        if (!prices.length) throw new Error();
        cache.set(job.name, {prices, until:Date.now()+60000});
        job.resolve(prices);
      } catch (_) {
        job.reject(new Error('域名价格暂时无法读取，请重试。'));
      } finally {
        pending.delete(job.name);
        active--;
        pump();
      }
    }
    function pump() {
      while (active < 4 && queue.length) {
        const job = queue.shift();
        const needed = Array.from(job.views).some(current => current());
        job.views = null;
        if (!needed) {
          pending.delete(job.name);
          job.resolve([]);
          continue;
        }
        active++;
        load(job);
      }
    }
    return function (name, current, retry = false) {
      const existing = pending.get(name);
      if (existing) {
        // A later search or the basket can still need a queued request.
        existing.views?.add(current);
        return existing.promise;
      }
      const saved = cache.get(name);
      if (!retry && saved && saved.until > Date.now()) return Promise.resolve(saved.prices);
      cache.delete(name);
      const job = {name, views:new Set([current])};
      job.promise = new Promise((resolve, reject) => { job.resolve=resolve; job.reject=reject; });
      pending.set(name, job);
      queue.push(job);
      pump();
      return job.promise;
    };
  }
  async function quoteRow(row, fetchPrices, current) {
    if (row.priceState === 'loading' || row.priceState === 'ready') return;
    const retry = row.priceState === 'error';
    row.priceState='loading'; row.priceLoading=true;
    try {
      const prices = await fetchPrices(row.config_options.domain,current,retry);
      if (!current()) return;
      row.priceArr=prices;
      const term = prices.find(p => String(p.buyyear) === String(row.config_options.year));
      const discount=prices[0]?.discount;
      if (!term || (discount != null && discount !== '' && amount(discount) === null)) throw new Error();
      row.selectYear=term.buyyear;
      row.priceState='ready';
    } catch (_) { if (current()) row.priceState='error'; }
    finally { if (current()) row.priceLoading=false; }
  }
  const prefix = 'cra1:domain-selection:';
  function save(id, revision, rows) {
    if (!rows.length || !revisionPattern.test(revision) || !id) throw changed();
    root.sessionStorage.setItem(prefix+id, JSON.stringify({scope:revision.slice(0,24),keys:rows.map(r=>r.key)}));
    root.sessionStorage.setItem('buyDomainPosition',JSON.stringify(rows.map(r=>r.positions)));
  }
  function restore(id, snapshot) {
    const record = JSON.parse(root.sessionStorage.getItem(prefix+id) || 'null');
    if (!record || record.scope !== snapshot.revision.slice(0,24) || !Array.isArray(record.keys) || !record.keys.length) throw changed();
    const rows = match(snapshot.rows,record.keys);
    if (rows.length !== record.keys.length) throw changed();
    return rows;
  }
  function registration(vm) {
    const api = shared.DomainCart;
    const current = () => !vm._isDestroyed && !vm._isBeingDestroyed;
    let selection = new URLSearchParams(root.location.search).get('selection') || root.history.state?.cra1DomainSelection;
    let templateRequest=0, initialChoice=true;
    async function templates() {
      const request=++templateRequest, revision=vm.cra1DomainRevision;
      const active=()=>current() && request===templateRequest && revision===vm.cra1DomainRevision;
      if (!revision || !vm.carList.length) return;
      vm.temLoding=true; vm.cra1TemplateState='loading';
      try {
        const res=await root.templateSupport({...vm.templateParams,domain:vm.carList.map(row=>row.config_options.domain)});
        if (!active()) return;
        const list=res.data?.data?.list;
        if (Number(res.data?.status)!==200 || !Array.isArray(list)) throw Error();
        vm.templateArr=list;
        const valid=list.filter(item=>Number(item.status)===1);
        const previous=vm.templateId;
        const selected=valid.find(item=>String(item.id)===String(previous));
        vm.templateId=selected?.id ?? (initialChoice && !previous ? valid[0]?.id : '') ?? '';
        initialChoice=false;
        if (previous && !selected) vm.isAgree=false;
        vm.cra1TemplateState=list.length ? 'ready' : 'empty';
      } catch (_) {
        if (active()) {vm.templateArr=[]; vm.cra1TemplateState='error';}
      } finally { if (active()) vm.temLoding=false; }
    }
    function useSnapshot(snapshot, rows) {
      vm.cra1DomainRevision=snapshot.revision;
      vm.carList=rows;
      vm.checkList=rows.map(r=>r.positions);
      vm.cra1DomainNote = rows.length ? '' : '当前没有待登记的域名，请返回购物车选择。';
      if (!rows.length) {
        ++templateRequest; vm.cra1TemplateState='idle'; vm.temLoding=false; vm.templateArr=[]; vm.templateId=''; vm.isAgree=false;
        return;
      }
      api.save(selection,snapshot.revision,rows);
      const revision = snapshot.revision;
      const fetchPrices = api.quotes(vm.getQuery('host_id') || '');
      for (const row of rows) api.quoteRow(row,fetchPrices,() => current() && vm.cra1DomainRevision === revision && vm.carList.includes(row));
      templates();
    }
    async function refresh() {
      if (vm._domainRefreshing) return vm._domainRefreshing;
      vm.isCarLoading=true; vm.cra1DomainNote=''; vm.cra1DomainRevision='';
      const pending = (async () => {
        try {
          const snapshot = await api.read();
          if (!current()) return;
          let rows;
          if (selection) rows=api.restore(selection,snapshot);
          else {
            // An existing native entry supplies positions. Bind the displayed rows
            // once, before the visitor confirms the registration information.
            const positions=vm.checkList.slice();
            rows=api.match(snapshot.rows,api.selectedKeys(snapshot.rows,positions));
            if (!rows.length || rows.length !== positions.length) throw api.changed();
            selection = Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
            const url=new URL(root.location.href);
            url.searchParams.set('selection',selection);
            root.history.replaceState({...root.history.state,cra1DomainSelection:selection},'',url);
          }
          const draftKey=prefix+selection+':profile';
          const draft=JSON.parse(root.sessionStorage.getItem(draftKey) || 'null');
          if (draft && draft.scope===snapshot.revision.slice(0,24)) {
            vm.templateId=draft.templateId; vm.autoRenew=draft.autoRenew; vm.autoUpload=draft.autoUpload; vm.isAgree=false;
            initialChoice=false;
          }
          root.sessionStorage.removeItem(draftKey);
          useSnapshot(snapshot,rows);
        } catch (err) {
          if (!current()) return;
          vm.carList=[]; vm.templateArr=[]; vm.cra1TemplateState='idle'; vm.temLoding=false;
          vm.cra1DomainNote = Number(err?.status)===409 ? '所选域名已变动，请返回购物车重新选择。' : '暂时无法读取所选域名，请重试。';
        } finally { if (current()) vm.isCarLoading=false; }
      })();
      vm._domainRefreshing=pending;
      try { await pending; } finally { vm._domainRefreshing=null; }
    }
    async function change(row, year, single=false) {
      if (vm.isCarLoading || vm.subLoading || !vm.cra1DomainRevision || !vm.carList.includes(row)) return;
      row.selectYear=row.config_options.year;
      const editing=year!=null;
      if (editing && !row.priceArr.some(p=>String(p.buyyear)===String(year))) return;
      const body=single ? {qty:1} : editing ? api.yearChange(row,year) : undefined;
      const keys=vm.carList.flatMap(r=>r!==row ? [r.key] : single ? [api.key({...r,qty:1})] : editing ? [api.key(body)] : []);
      vm.isCarLoading=true;
      try {
        const snapshot=await api.write(vm.cra1DomainRevision,editing||single?'put':'delete','/cart/'+row.positions+(single?'/qty':''),body);
        const rows=api.match(snapshot.rows,keys);
        if (rows.length!==keys.length) throw api.changed();
        if (current()) {
          if (!rows.length) {root.sessionStorage.removeItem(prefix+selection);root.sessionStorage.removeItem('buyDomainPosition');}
          useSnapshot(snapshot,rows);
        }
      } catch (err) {
        if (!current()) return;
        vm.$message.error(shared.Errors.message(err,{fallback:'保存失败，请核对最新的域名和年限。'}));
        await refresh();
      } finally { if (current()) vm.isCarLoading=false; }
    }
    async function checkout(params) {
      try {
        const revision=vm.cra1DomainRevision, request=templateRequest;
        const confirmed=()=>current() && vm.cra1DomainReady && vm.isAgree && !!selection &&
          vm.cra1DomainRevision===revision && request===templateRequest && vm.templateId===params.customfield.c_sysid;
        if (!confirmed()) throw api.changed();
        const access = (await shared.Request.request('/theme/access')).data;
        if (!access || !shared.Access.can(access,'Cart::settle') || !shared.Access.can(access,'Pay::pay') || !shared.Access.can(access,'Order::index')) {
          throw Object.assign(new Error('请联系主账号确认订购、支付和订单记录权限。'),{status:403});
        }
        if (!confirmed()) throw api.changed();
        if (access.required_profile) {
          if (!shared.Access.can(access,'Account::update')) {
            throw Object.assign(new Error('下单前需要补全账号资料，请联系主账号填写后再试。'),{status:403});
          }
          if (root.document.querySelector('script[data-cra1-domain-registration]')) {
            // The official profile editor stays on its own page after saving.
            vm.cra1ProfileLink=true; vm.subLoading=false;
            return {data:{status:202}};
          }
          const target=new URL(root.location.href);
          target.searchParams.set('selection',selection);
          root.sessionStorage.setItem(prefix+selection+':profile',JSON.stringify({scope:revision.slice(0,24),
            templateId:vm.templateId,autoRenew:vm.autoRenew,autoUpload:vm.autoUpload}));
          root.sessionStorage.setItem('cra1:checkout-return',target.pathname+target.search+target.hash);
          root.location.assign('/account.htm?complete_checkout=1');
          return {data:{status:202}};
        }
        vm.cra1ProfileLink=false;
        return await shared.Checkout.submit('domain',params,
          () => { if (!confirmed()) throw api.changed(); vm._domainOrderSent=true; return root.Axios.post('/cart/settle',params,{headers:{'X-CRA1-Cart':revision}}); }, {
            intent:selection,identity:{domains:vm.carList.map(r=>r.key),customfield:params.customfield},
          });
      } catch (err) {
        const code=Number(err.response?.data?.status || err.data?.status || err.response?.status || err.status);
        if (code === 409) await refresh();
        const uncertain=!!err.uncertain || (vm._domainOrderSent && !shared.Checkout.definite(err) && err.code!=='CHECKOUT_LOOKUP_FAILED');
        vm.cra1DomainUncertain=uncertain;
        const msg=uncertain ? '暂时无法确认是否已生成订单，请到财务中心查看后再操作。'
          : shared.Errors.message(err,{fallback:'暂时无法提交域名订单，请核对资料后重试。'});
        throw {data:{msg,status:code || 503}};
      } finally { vm._domainOrderSent=false; }
    }
    return {refresh,change,checkout,templates};
  }
  shared.DomainCart={registration,read,write,price,summary,quotes,quoteRow,key,selectedKeys,match,save,restore,yearChange,changed,domainName};
})(window);
