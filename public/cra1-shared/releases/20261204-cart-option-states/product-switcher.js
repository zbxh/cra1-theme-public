/* Generated from public/cra1-shared/src. Edit the source and rebuild. */
/* Browsing the public catalogue leaves the owning page's selections intact. */
(function (root) {
  'use strict';
  const doc = root.document;
  const shared = root.CRA1Shared;
  if (!shared?.Request || typeof root.HTMLDialogElement?.prototype.showModal !== 'function' || root.__THEME_PREVIEW__) return;
  const limit = 20;
  const validId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;
  const focus = element => element?.focus({preventScroll: true});
  const element = (tag, className, label) => {
    const node = doc.createElement(tag);
    node.className = className;
    if (label !== undefined) node.textContent = label;
    if (tag === 'button') node.type = 'button';
    return node;
  };

  function notice(container, message, retry) {
    const status = element('p', 'cgs-status', message);
    status.setAttribute('role', 'status');
    if (retry) {
      const button = element('button', 'cgs-retry', '重试');
      button.addEventListener('click', retry);
      status.append(button);
    }
    container.replaceChildren(status);
  }

  function newProductUrl(id) {
    const url = new URL(location.href);
    url.pathname = '/cart/goods.htm';
    for (const key of ['product_id','fpg_id','spg_id','view_html','embed','view_embed','embed_nonce','standalone',
      'iframe_token','admin_order_mobile','config','change','name','cra1_verify_module','cra1_verify_device']) url.searchParams.delete(key);
    url.searchParams.set('id', id);
    return url;
  }

  function editingCart(id) {
    if (!['1','true'].includes(new URLSearchParams(location.search).get('change'))) return false;
    try {
      const info = JSON.parse(sessionStorage.getItem('product_information'));
      return !!info?.config_options && (info.product_id == null || Number(info.product_id) === id);
    } catch (_) { return false; }
  }

  function categoryUrl(parent, child) {
    return '/cart/goodsList.htm?' + new URLSearchParams({fpg_id:parent, spg_id:child});
  }

  function plainClick(event) {
    return event.button === 0 && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
  }

  // Use the common settings already owned by the current V10 cart page.
  function navigationNames(vm) {
    const common = vm.commonData || {};
    const runtime = shared.Runtime?.common() || root.__CRA1_RUNTIME__?.common || {};
    const setting = (key, fallback) => String((Object.prototype.hasOwnProperty.call(common, key) ? common[key] : runtime[key]) ?? '').trim() || fallback;
    return [setting('first_navigation', root.lang?.first_level || '一级分类'),
      setting('second_navigation', root.lang?.second_level || '二级分类')];
  }

  // The V10 group endpoints return complete, ordered arrays. Page only their
  // presentation so deep links can open on the selected row without a full DOM.
  function groupPages(list, buildRow) {
    const size = 60;
    const bar = element('div', 'cgs-page');
    const prev = element('button', '', '‹'), next = element('button', '', '›'), select = element('select', '');
    bar.append(prev, select, next); bar.hidden = true;
    list.after(bar);
    let rows = [], at = 0;
    function show(page, selected) {
      at = page;
      const fragment = doc.createDocumentFragment();
      const start = at * size;
      rows.slice(start, start + size).forEach((row, i) => fragment.append(buildRow(row, i ? rows[start + i - 1] : null)));
      list.replaceChildren(fragment);
      list.scrollTop = 0;
      select.value = String(page);
      prev.disabled = !at;
      next.disabled = (at + 1) * size >= rows.length;
      if (selected) {
        const active = list.querySelector('[data-first="' + selected + '"],[data-second="' + selected + '"]');
        if (active) list.scrollTop += active.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - active.offsetHeight) / 2;
      }
    }
    prev.addEventListener('click', () => show(at - 1));
    next.addEventListener('click', () => show(at + 1));
    select.addEventListener('change', () => show(Number(select.value)));
    return {
      clear() { rows = []; bar.hidden = true; },
      label(name) {
        prev.setAttribute('aria-label', name + '上一页');
        next.setAttribute('aria-label', name + '下一页');
        select.setAttribute('aria-label', name + '页码');
      },
      set(newRows, selected) {
        rows = newRows;
        const pages = Math.ceil(rows.length / size);
        bar.hidden = pages <= 1;
        if (pages > 1) {
          if (select.options.length !== pages) {
            const options = doc.createDocumentFragment();
            for (let i = 0; i < pages; i++) {
              const opt = element('option', '', (i + 1) + ' / ' + pages);
              opt.value = String(i); options.append(opt);
            }
            select.replaceChildren(options);
          }
        }
        const index = selected ? rows.findIndex(row => row.id === selected) : 0;
        show(Math.floor(Math.max(0, index) / size), selected);
      },
      move(key, focused) {
        const direction = ['ArrowUp','End'].includes(key) ? -1 : 1;
        let index = key === 'Home' ? 0 : key === 'End' ? rows.length - 1 : rows.findIndex(row => row.id === focused) + direction;
        for (let i = 0; i < rows.length; i++, index += direction) {
          index = (index + rows.length) % rows.length;
          if (rows[index].disabled) continue;
          const page = Math.floor(index / size);
          if (page !== at) show(page);
          list.querySelector('[data-first="' + rows[index].id + '"]')?.focus();
          return;
        }
      }
    };
  }

  function nativeAdapter(vm) {
    let dirty = false;
    const content = vm.$el.querySelector('.config-box > .content');
    function observe(event) {
      const target = event.target;
      if (dirty || !event.isTrusted || !target.closest || target.closest(':disabled,[aria-disabled="true"],.is-disabled')) return;
      if (!content?.contains(target)) {
        // ElementUI puts an open select's options in the document body.
        if (event.type === 'click' && target.closest('.el-select-dropdown__item')
            && content?.querySelector('.el-select .is-focus, .el-select [aria-expanded="true"]')) dirty = true;
        return;
      }
      if (event.type === 'input' || event.type === 'change') {
        if (!target.closest('.el-select input[type="text"]')) dirty = true;
      } else if (target.closest('[role="radio"]:not([aria-checked="true"]),[role="checkbox"],[role="switch"],[role="option"],[aria-pressed],.el-input-number__increase,.el-input-number__decrease,.el-select .el-input__clear,.el-slider__runway,.cloud-box > .cloud-item,.config-way .click-select > .item,.config-way .level-options > .item,.area-box .item,.image-ul > .image-item')) {
        dirty = true;
      }
    }
    for (const type of ['input','change','click']) doc.addEventListener(type, observe, true);
    return {
      navigate(href, id) {
        if (!dirty && !editingCart(id)) return location.assign(href);
        const message = '切换后，当前商品还没提交的选配内容会丢失。要继续吗？';
        if (typeof vm.$confirm !== 'function') {
          if (root.confirm(message)) location.assign(href);
          return;
        }
        vm.$confirm(message, '确认切换', {confirmButtonText:'继续切换', cancelButtonText:'取消', type:'warning'})
          .then(() => location.assign(href), () => {});
      },
      vm, url: newProductUrl,
    };
  }

  function mount(host, adapter) {
    if (!host || host.dataset.navigationReady) return;
    host.dataset.navigationReady = '1';
    host.addEventListener('click', event => {
      const link = event.target.closest('.cgs-crumb[href],.cgs-list');
      if (!link || !plainClick(event)) return;
      event.preventDefault();
      adapter.navigate(link.getAttribute('href'), Number(new URLSearchParams(location.search).get('id')) || Number(host.dataset.cra1ProductSwitch));
    });
    const trigger = host.querySelector('.cgs-trigger');
    if (!trigger) return;
    host.dataset.switchReady = '1';
    trigger.hidden = false;
    let picker;
    trigger.addEventListener('click', () => {
      picker ??= createPicker(host, trigger, adapter);
      if (picker.opened()) picker.close();
      else picker.open();
    });
    if (adapter.catalogue) adapter.catalogue.catalogSwitcherReady = true;
  }

  function createPicker(host, trigger, adapter) {
    const panel = element('dialog', 'cgs-panel');
    panel.id = 'cra1-product-switcher';
    panel.setAttribute('aria-labelledby', 'cgs-title');
    panel.innerHTML = '<header class="cgs-head"><button type="button" class="cgs-back" hidden><i class="el-icon-arrow-left" aria-hidden="true"></i>返回分组</button>'
      + '<h2 id="cgs-title">切换商品</h2><div class="cgs-search cgs-catalog-search" hidden><i class="el-icon-search" aria-hidden="true"></i>'
      + '<input type="search" maxlength="100" autocomplete="off" aria-label="搜索分组或商品" placeholder="搜索分组或商品">'
      + '<button type="button" class="cgs-clear" aria-label="清空搜索" hidden><i class="el-icon-close" aria-hidden="true"></i></button></div>'
      + '<button type="button" class="cgs-close" aria-label="关闭商品选择"><i class="el-icon-close" aria-hidden="true"></i></button></header>'
      + '<div class="cgs-columns"><nav class="cgs-first-pane"><h3></h3><div class="cgs-first-list"></div></nav>'
      + '<nav class="cgs-groups" tabindex="-1"><div class="cgs-group-head"><h3 class="cgs-second-title"></h3>'
      + '<a class="cgs-browse" hidden>浏览该分类</a></div>'
      + '<div class="cgs-group-list" role="group"></div></nav>'
      + '<section class="cgs-models" aria-label="商品型号"><div class="cgs-model-actions"></div>'
      + '<div class="cgs-result-head"><a class="cgs-result-link"><h3>商品型号</h3><span class="cgs-count"></span></a></div>'
      + '<div class="cgs-items"></div><button type="button" class="cgs-more" hidden>加载更多型号</button></section></div>';
    doc.body.append(panel);
    const find = selector => panel.querySelector(selector);
    const tree = find('.cgs-groups'), items = find('.cgs-items'), more = find('.cgs-more');
    const searchField = find('.cgs-catalog-search'), search = searchField.querySelector('input'), clear = find('.cgs-clear');
    const back = find('.cgs-back'), firstList = find('.cgs-first-list');
    const groupList = find('.cgs-group-list'), browse = find('.cgs-browse');
    const modelLink = find('.cgs-result-link');
    const count = find('.cgs-count'), modelTitle = find('.cgs-result-head h3'), modelPane = find('.cgs-models');
    const main = host.closest('main,.el-main');
    const requests = new Map(), cache = new Map();
    let currentProduct, firstId, secondId, parentId, group, query, timer, composing = false;
    let families, searchGroups;
    let page = 0, productIds = new Set(), seenPages = new Set(), phone, geometryFrame = 0;
    let configFrame, frameDocument;

    let unwatch, firstName, secondName;
    const firstPages = groupPages(firstList, firstButton);
    const secondPages = groupPages(groupList, (item, previous) => {
      const button = childButton(item, item.parent || parentId);
      if (!query || previous?.parent === item.parent) return button;
      const heading = element('p', 'cgs-family');
      heading.append(entryTitle(item.family));
      const fragment = doc.createDocumentFragment();
      fragment.append(heading, button);
      return fragment;
    });
    function updateNames() {
      [firstName, secondName] = navigationNames(adapter.vm);
      find('.cgs-first-pane h3').textContent = firstName;
      find('.cgs-first-pane').setAttribute('aria-label', firstName);
      find('.cgs-second-title').textContent = secondName;
      tree.setAttribute('aria-label', secondName);
      groupList.setAttribute('aria-label', secondName);
      firstPages.label(firstName); secondPages.label(secondName);
    }

    function cancel(channel) {
      requests.get(channel)?.controller.abort();
      requests.delete(channel);
    }

    async function read(channel, path, params, apply, failed) {
      const key = path + '?' + new URLSearchParams(params);
      const pending = requests.get(channel);
      if (pending?.key === key) {
        pending.apply = apply; pending.failed = failed;
        return;
      }
      cancel(channel);
      if (cache.has(key)) { apply(cache.get(key)); return; }
      const controller = new AbortController();
      const slot = {key, controller, apply, failed};
      requests.set(channel, slot);
      try {
        const withLabels = channel !== 'context' && trigger.hasAttribute('data-menu-labels');
        const known = !withLabels && adapter.knownGroups?.(path, params);
        const result = known || await shared.Request.request(path, {
          params: withLabels ? {...params, cra1_menu_labels:1} : params, signal:controller.signal, unauthorized:'ignore'
        });
        if (requests.get(channel) !== slot || !panel.open) return;
        const data = result.data;
        let projected;
        if (channel === 'context') {
          if (!data?.product) throw new Error();
          projected = {first:Number(data.product.product_group_id_first), second:Number(data.product.product_group_id || data.product.product_group_id_second)};
        } else {
          if (!Array.isArray(data?.list)) throw new Error();
          const rows = data.list.filter(row => row && validId(row.id) && row.name && Number(row.hidden) !== 1)
            .map(row => ({id:Number(row.id), name:String(row.name), type:row.type, parent:Number(row.parent_id), disabled:row.disabled === true || Number(row.disabled) === 1,
              second:Number(row.product_group_id_second || row.product_group_id),
              label:data.cra1_menu_labels?.[row.id], sold:Number(row.stock_control) === 1 && Number(row.qty) <= 0}));
          projected = {rows, signature:channel === 'products' && data.list.length === limit ? data.list.map(item => item?.id).join(',') : null, count:data.count == null ? NaN : Number(data.count), rawLength:data.list.length};
        }
        if (cache.size >= 48) cache.delete(cache.keys().next().value);
        cache.set(key, projected);
        slot.apply(projected);
      } catch (_) {
        if (requests.get(channel) === slot && panel.open) slot.failed();
      } finally {
        if (requests.get(channel) === slot) requests.delete(channel);
      }
    }

    function view(step) {
      panel.dataset.step = step;
      back.hidden = !phone || step !== 'models';
      if (phone && step !== 'models') browse.hidden = true;
      place();
    }

    function href(id, category) {
      const url = new URL(adapter.url(id), location.origin);
      if (['domain','ssl'].includes(category.type)) {
        url.pathname = '/cart/goodsList.htm';
        url.searchParams.delete('id');
        url.searchParams.set('fpg_id', category.parent);
        url.searchParams.set('spg_id', category.id);
      }
      return url.pathname + url.search.replace(/\+/g, '%20') + url.hash;
    }

    function productRow(product, category) {
      const current = product.id === currentProduct;
      const unavailable = product.sold || product.disabled;
      const row = element(current || unavailable ? 'span' : 'a', 'cgs-product');
      if (query) {
        const title = element('span', 'cgs-product-title');
        title.append(entryTitle(product), element('small', 'cgs-product-path', category.family.name + ' › ' + category.name));
        row.append(title);
      } else row.append(entryTitle(product));
      row.dataset.product = product.id;
      if (current || unavailable) {
        row.setAttribute(current ? 'aria-current' : 'aria-disabled', 'true');
        row.append(element('small', 'cgs-state', current ? '当前商品' : product.sold ? '已售罄' : '暂不可选'));
      } else {
        row.href = href(product.id, category);
        const arrow = element('i','el-icon-arrow-right');
        arrow.setAttribute('aria-hidden','true');
        row.append(arrow);
        row.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          const destination = row.getAttribute('href');
          close();
          adapter.navigate(destination, currentProduct);
        });
      }
      return row;
    }

    function entryTitle(item) {
      const title = element('span', 'cgs-entry-title');
      title.append(element('span', 'cgs-name', item.name));
      if (item.label?.text) {
        const badge = element('span', 'cgs-menu-label', item.label.text);
        badge.dataset.preset = item.label.preset;
        if (item.label.shine === true) badge.dataset.shine = 'true';
        badge.title = item.label.text;
        title.append(badge);
      }
      return title;
    }

    function loadProducts(next = 1) {
      if (query ? !searchGroups : !group) return;
      more.disabled = true;
      if (next === 1) {
        page = 0; productIds = new Set(); seenPages = new Set();
        count.textContent = ''; more.hidden = true;
        notice(items, query ? '正在搜索商品…' : '正在读取型号…');
      } else {
        more.textContent = '正在读取…';
      }
      const params = query ? {keywords:query, page:next, limit} : {id:group.id, page:next, limit};
      read('products', '/product', params, data => {
        if (data.signature && seenPages.has(data.signature)) {
          cache.delete('/product?' + new URLSearchParams(params));
          more.disabled = false;
          more.textContent = '这一页数据重复，点击重新读取';
          return;
        }
        if (data.signature) seenPages.add(data.signature);
        page = next;
        const total = data.count;
        const fragment = doc.createDocumentFragment();
        for (const item of data.rows) {
          const category = query ? searchGroups.get(item.second) : group;
          if (!category || (!query && item.second && item.second !== category.id) || productIds.has(item.id)) continue;
          productIds.add(item.id);
          fragment.append(productRow(item, category));
        }
        items.querySelector('.cgs-status')?.remove();
        if (next === 1) items.replaceChildren();
        items.append(fragment);
        // Some native lists report the first batch size as their total.
        more.hidden = data.rawLength < limit;
        more.disabled = false; more.textContent = '加载更多型号';
        count.textContent = query ? (productIds.size ? productIds.size + ' 个匹配' : '') : (more.hidden ? productIds.size : total > next * limit ? total : productIds.size + '+') + ' 个型号';
        if (!productIds.size) notice(items, query ? (more.hidden ? '没有找到匹配的商品。' : '本页没有匹配的商品，可继续加载。') : '这个分组暂无可选商品。');
      }, () => {
        if (next === 1) notice(items, '商品暂时没加载出来。', () => loadProducts());
        else { more.disabled = false; more.textContent = '加载失败，点击重试'; }
      });
    }

    function markParent(id) {
      parentId = id;
      firstList.querySelectorAll('[data-first]').forEach(button => {
        button.setAttribute('aria-pressed', String(Number(button.dataset.first) === id));
      });
    }

    function selectGroup(item, parent) {
      if (query) { chooseParent(parent, item.id); return; }
      if (parent !== parentId) markParent(parent);
      group = {...item, parent};
      modelTitle.replaceChildren(entryTitle(item));
      browse.href = categoryUrl(parent, item.id);
      browse.hidden = false;
      if (phone) modelLink.href = browse.getAttribute('href');
      modelPane.scrollTop = 0;
      tree.querySelectorAll('[data-second]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.second) === item.id)));
      view('models');
      if (phone) focus(back);
      loadProducts();
    }

    function childButton(item, parent) {
      const child = element('button', 'cgs-second');
      child.append(entryTitle(item));
      child.dataset.second = item.id;
      child.disabled = item.disabled;
      child.setAttribute('aria-pressed', String(item.id === (group?.id ?? (phone ? secondId : null))));
      child.addEventListener('click', () => {
        if (!phone && !query && group?.id === item.id && group.parent === parent) visitGroup();
        else selectGroup(item, parent);
      });
      return child;
    }

    function productStatus(message, title = '商品型号') {
      more.hidden = browse.hidden = true;
      browse.removeAttribute('href'); modelLink.removeAttribute('href');
      modelTitle.textContent = title; count.textContent = '';
      modelPane.scrollTop = 0;
      notice(items, message);
    }

    function loadChildren(preferred = group?.id ?? secondId) {
      const parent = parentId;
      if (requests.get('products')?.key !== '/product?' + new URLSearchParams({id:preferred, page:1, limit})) cancel('products');
      group = null;
      productStatus('正在读取分组…');
      secondPages.clear();
      notice(groupList, '正在读取分组…');
      read('children', '/product/group/second', {id:parent}, data => {
        const rows = data.rows.filter(item => !item.parent || item.parent === parent);
        secondPages.set(rows, preferred);
        if (!rows.length) notice(groupList, '暂无可选子分组。');
        if (phone) return;
        const selected = rows.find(item => item.id === preferred && !item.disabled) || rows.find(item => !item.disabled);
        if (selected) selectGroup(selected, parent);
        else productStatus('当前分类下暂无可选商品。');
      }, () => {
        notice(groupList, '子分组暂时没加载出来。', () => loadChildren(preferred));
        productStatus('子分组暂时没加载出来。');
      });
    }

    function firstButton(item) {
      const button = element('button', 'cgs-first');
      button.dataset.first = item.id;
      button.disabled = item.disabled;
      button.setAttribute('aria-pressed', String(item.id === parentId));
      button.append(entryTitle(item));
      button.addEventListener('click', () => chooseParent(item.id));
      return button;
    }

    function chooseParent(id, preferred = group?.parent === id ? group.id : secondId) {
      if (query) {
        clearTimeout(timer); cancel('index');
        search.value = query = ''; clear.hidden = true;
        firstPages.set(families, id);
        focus(firstList.querySelector('[data-first="' + id + '"]'));
      }
      markParent(id); view('groups');
      loadChildren(preferred);
    }

    function matches(name) {
      return shared.SearchMatch ? shared.SearchMatch.score(name, query) > 0 : name.toLocaleLowerCase().includes(query.toLocaleLowerCase());
    }

    function showSearchResults() {
      productStatus('正在搜索商品…', '商品搜索结果');
      const matchingFamilies = families.filter(item => matches(item.name));
      firstPages.set(matchingFamilies);
      if (!matchingFamilies.length) notice(firstList, '没有匹配的' + firstName + '。');
      // Without id V10 returns all visible second-level groups. Their type also
      // determines the destination of a cross-group product search result.
      read('index', '/product/group/second', {}, data => {
        renderSearchGroups(data.rows);
        loadProducts();
      }, () => {
        notice(groupList, '商品分组暂时没加载出来。', showSearchResults);
        notice(items, '商品搜索暂时不可用。', showSearchResults);
      });
    }

    function renderSearchGroups(rows) {
      const parents = new Map(families.filter(item => !item.disabled).map(item => [item.id, item]));
      const byParent = new Map();
      searchGroups = new Map();
      for (const child of rows) {
        const family = parents.get(child.parent);
        if (!family) continue;
        const item = {...child, family};
        if (!child.disabled) searchGroups.set(child.id, item);
        if (!matches(child.name)) continue;
        if (!byParent.has(child.parent)) byParent.set(child.parent, []);
        byParent.get(child.parent).push(item);
      }
      const matchesInOrder = [];
      for (const parent of parents.values()) {
        for (const child of byParent.get(parent.id) || []) matchesInOrder.push(child);
      }
      secondPages.set(matchesInOrder);
      if (!matchesInOrder.length) notice(groupList, '没有匹配的' + secondName + '。');
    }

    function loadGroups() {
      notice(groupList, '正在读取商品分组…');
      // The toolbar's IDs came from the public product. Start the independent reads
      // together, then display the payload only after both visible parents match.
      if (!phone && !query && validId(firstId) && validId(secondId)) {
        const warm = () => {};
        read('children', '/product/group/second', {id:firstId}, warm, warm);
        read('products', '/product', {id:secondId, page:1, limit}, warm, warm);
      }
      read('first', '/product/group/first', {}, data => {
        families = phone ? data.rows.filter(row => !row.disabled) : data.rows;
        const selected = families.find(row => row.id === firstId && !row.disabled) || families.find(row => !row.disabled);
        parentId = selected?.id;
        firstPages.set(families, parentId);
        if (!selected) {
          notice(groupList, '目前没有可选商品分组。');
          productStatus('目前没有可选商品。');
          return;
        }
        if (query) showSearchResults();
        else loadChildren();
      }, () => {
        notice(groupList, '商品分组暂时没加载出来。', loadGroups);
        productStatus('商品分组暂时没加载出来。');
      });
    }

    function place() {
      if (!panel.open || phone) return;
      const bounds = trigger.getBoundingClientRect();
      const area = main?.getBoundingClientRect();
      const start = area && area.width >= 480 ? Math.max(8, area.left) : 8;
      const right = area && area.width >= 480 ? Math.min(root.innerWidth - 8, area.right) : root.innerWidth - 8;
      const width = Math.min(816, right - start);
      const aligned = bounds.left + width <= right ? bounds.left : bounds.right - width;
      const left = Math.max(start, Math.min(aligned, right - width));
      panel.style.left = left + 'px';
      panel.style.width = width + 'px';
      const above = bounds.top - 10, below = root.innerHeight - bounds.bottom - 12;
      const openAbove = below < 210 && above > below;
      panel.style.maxHeight = Math.max(80, openAbove ? above : below) + 'px';
      panel.style.top = openAbove ? 'auto' : Math.max(8, bounds.bottom + 5) + 'px';
      panel.style.bottom = openAbove ? Math.max(8, root.innerHeight - bounds.top + 5) + 'px' : 'auto';
    }

    function isPhone() { return root.matchMedia('(max-width:767px)').matches; }
    function reposition() {
      if (geometryFrame) return;
      geometryFrame = root.requestAnimationFrame(() => {
        geometryFrame = 0;
        if (!panel.open) return;
        if (isPhone() !== phone) close();
        else place();
      });
    }
    function outside(event) {
      if (!panel.contains(event.target) && !trigger.contains(event.target)) close(false);
    }
    function changedWindowFocus() {
      // Clicks in a module iframe belong to that document. Once focus settles,
      // dismiss the desktop chooser without moving focus out of the module.
      root.setTimeout(() => {
        if (panel.open && !phone && doc.activeElement?.tagName === 'IFRAME') close(false);
      }, 0);
    }
    function frameInteraction() {
      root.setTimeout(() => { if (panel.open && !phone) close(false); }, 0);
    }
    function bindFrameDocument() {
      frameDocument?.removeEventListener('click', frameInteraction, true);
      frameDocument?.removeEventListener('focusin', frameInteraction, true);
      // contentDocument is null for a cross-origin frame. The window focus
      // listener still handles browsers that report the frame as the active element.
      frameDocument = configFrame?.contentDocument;
      frameDocument?.addEventListener('click', frameInteraction, true);
      frameDocument?.addEventListener('focusin', frameInteraction, true);
    }
    function escape(event) {
      if (event.key !== 'Escape' || !panel.open || event.isComposing || composing) return;
      event.preventDefault();
      if (query) clearSearch(); else close();
    }
    function queueSearch() {
      if (composing) return;
      const text = search.value.trim();
      if (query === text) return;
      query = text; clear.hidden = !text;
      clearTimeout(timer); cancel('index'); cancel('children'); cancel('products');
      searchGroups = null;
      if (!families) return; // Initial group read will use the latest text.
      if (!text) {
        firstPages.set(families, parentId);
        if (parentId) loadChildren();
        else {
          notice(groupList, '目前没有可选商品分组。');
          productStatus('目前没有可选商品。');
        }
        return;
      }
      firstPages.clear(); secondPages.clear();
      notice(firstList, '正在搜索分组…');
      notice(groupList, '正在搜索分组…');
      productStatus('正在搜索商品…', '商品搜索结果');
      timer = root.setTimeout(showSearchResults, 180);
    }
    function clearSearch() {
      search.value = ''; composing = false;
      queueSearch(); focus(search);
    }
    function open() {
      const params = new URLSearchParams(location.search);
      currentProduct = adapter.catalogue ? 0 : Number(params.get('id')) || Number(host.dataset.cra1ProductSwitch);
      firstId = Number(adapter.catalogue?.select_first_obj?.id || host.dataset.first || params.get('fpg_id'));
      secondId = Number(adapter.catalogue?.select_second_obj?.id || host.dataset.second || params.get('spg_id'));
      families = searchGroups = group = null; query = search.value = ''; composing = false;
      phone = isPhone();
      panel.dataset.compact = String(phone);
      panel.dataset.phone = String(phone);
      searchField.hidden = phone; clear.hidden = true;
      firstPages.clear(); secondPages.clear();
      updateNames();
      unwatch = adapter.vm.$watch?.(() => [adapter.vm.commonData?.first_navigation, adapter.vm.commonData?.second_navigation], updateNames);
      firstList.replaceChildren();
      (phone ? find('.cgs-model-actions') : find('.cgs-head')).prepend(back);
      (phone ? find('.cgs-model-actions') : find('.cgs-group-head')).append(browse);
      panel.removeAttribute('style'); view('groups');
      productStatus('正在读取商品分组…');
      if (phone) panel.showModal(); else panel.open = true;
      trigger.setAttribute('aria-expanded','true'); place(); focus(phone ? tree : search);
      root.addEventListener('resize', reposition);
      if (!phone) {
        configFrame = main?.querySelector('.cq-configuration iframe');
        configFrame?.addEventListener('load', bindFrameDocument);
        bindFrameDocument();
        root.addEventListener('scroll', reposition, true);
        root.addEventListener('blur', changedWindowFocus);
        doc.addEventListener('pointerdown', outside, true);
        doc.addEventListener('click', outside, true);
        doc.addEventListener('focusin', outside, true);
      }
      doc.addEventListener('keydown', escape);
      if (adapter.catalogue || currentProduct === Number(host.dataset.cra1ProductSwitch)) { loadGroups(); return; }
      // Some native modules change the product in place. Resolve its new group only when asked.
      notice(groupList, '正在读取商品分组…');
      read('context', '/product/' + currentProduct, {}, data => {
        firstId = data.first; secondId = data.second; loadGroups();
      }, loadGroups);
    }
    function close(restoreFocus = true) {
      if (!panel.open) return;
      unwatch?.(); unwatch = null;
      clearTimeout(timer);
      for (const channel of requests.keys()) cancel(channel);
      configFrame?.removeEventListener('load', bindFrameDocument);
      configFrame = null;
      bindFrameDocument();
      root.removeEventListener('resize', reposition);
      root.removeEventListener('scroll', reposition, true);
      root.removeEventListener('blur', changedWindowFocus);
      doc.removeEventListener('pointerdown', outside, true);
      doc.removeEventListener('click', outside, true);
      doc.removeEventListener('focusin', outside, true);
      doc.removeEventListener('keydown', escape);
      // A nonmodal desktop panel manages its own focus. Native dialog.close()
      // can otherwise steal focus from the control the visitor just clicked.
      if (phone) panel.close(); else panel.open = false;
      trigger.setAttribute('aria-expanded','false');
      if (restoreFocus) focus(trigger);
    }

    find('.cgs-close').addEventListener('click', () => close());
    firstList.addEventListener('keydown', event => {
      if (phone || !['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
      event.preventDefault();
      firstPages.move(event.key, Number(doc.activeElement?.dataset.first) || parentId);
    });
    clear.addEventListener('click', clearSearch);
    function visitGroup() {
      if (!group || query) return;
      const {parent, id} = group;
      close();
      if (adapter.browseGroup) adapter.browseGroup(parent, id);
      else adapter.navigate(categoryUrl(parent, id), currentProduct);
    }
    for (const link of [browse, modelLink]) link.addEventListener('click', event => {
      if (!link.hasAttribute('href') || !plainClick(event)) return;
      event.preventDefault();
      visitGroup();
    });
    back.addEventListener('click', () => {
      view('groups');
      focus(tree.querySelector('[data-second][aria-pressed="true"]') || tree);
    });
    more.addEventListener('click', () => loadProducts(page + 1));
    search.addEventListener('compositionstart', () => { composing = true; });
    search.addEventListener('compositionend', () => { composing = false; queueSearch(); });
    search.addEventListener('input', event => { if (!event.isComposing) queueSearch(); });
    panel.addEventListener('cancel', event => { event.preventDefault(); close(); });
    panel.addEventListener('click', event => {
      if (!phone || event.target !== panel) return;
      const rect = panel.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
    });
    root.addEventListener('pagehide', () => close(false));
    return {open, close, opened:() => panel.open};
  }

  function integrated() {
    const container = doc.querySelector('[data-cra1-config-product], .cart-page--flat');
    const vm = container?.__vue__;
    if (typeof vm?.catalogProductHref !== 'function') return;
    const catalogue = container.querySelector('[data-cra1-catalog-switch]');
    mount(catalogue || container.querySelector('[data-cra1-product-switch]'), {
      vm, url:id => vm.catalogProductHref(id),
      navigate:href => vm.confirmSelectionChange(() => location.assign(href)),
      catalogue:catalogue ? vm : null,
      browseGroup:catalogue ? (parent, id) => vm.showCatalogGroup(parent, id) : null,
      knownGroups(path, params) {
        if (!catalogue) return;
        if (path.endsWith('/group/first') && vm.first_group_list?.length) return {data:{list:vm.first_group_list}};
        if (path.endsWith('/group/second') && Number(params.id) === Number(vm.select_first_obj.id) && vm.second_group_list?.length && !vm.secondLoading) {
          return {data:{list:vm.second_group_list}};
        }
      },
    });
  }

  // Scope the replacement to the installed V10 cart root's known group chooser.
  // Unrecognized loaders and plugin child components keep their own methods.
  const nativeRoot = doc.querySelector('.goods');
  const original = nativeRoot?.querySelector('.config-box > el-popover[popper-class="goods-change-box"]');
  const gate = original?.getAttribute('v-if');
  if (root.Vue && nativeRoot?.querySelector('[data-cra1-product-switch]')) {
    const hasPicker = !!(gate && nativeRoot.querySelector('[data-cra1-product-switch] .cgs-trigger'));
    if (hasPicker) original.setAttribute('v-if', '(' + gate + ') && !$options.cra1ProductSwitcher');
    root.Vue.mixin({
      beforeMount() {
        if (this.$el !== nativeRoot || this.$parent) return;
        this.$options.cra1ProductNavigation = true;
        if (typeof this.getGoodDetail !== 'function'
            || typeof this.getProductGroup_second !== 'function' || typeof this.getProductGoodList !== 'function'
            || typeof this.handleCommand !== 'function' || !this.$options.computed?.calcProductGroup) return;
        if (hasPicker) {
          this.$options.cra1ProductSwitcher = true;
          this.getGoodDetail = () => {};
        }
      },
      mounted() {
        if (this.$options.cra1ProductNavigation) mount(this.$el.querySelector('[data-cra1-product-switch]'), nativeAdapter(this));
      },
    });
  }
  integrated();
  doc.addEventListener('DOMContentLoaded', integrated, {once:true});
})(window);
