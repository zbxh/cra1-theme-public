/* Generated from public/cra1-shared/src. Edit the source and rebuild. */
/* Measure the rendered price panel. Detail rows stay mounted during a requote. */
(function (Vue) {
  'use strict';
  if (!Vue || !Vue.directive) return;
  const panels = new WeakMap();

  function mount(panel) {
    if (panel.tagName === 'DIALOG') return;
    const owned = panel.matches('aside.cq-summary');
    const desktop = window.matchMedia(owned ? '(min-width:1025px)' : '(min-width:768px)');
    const toolbar = panel.closest('main')?.querySelector(':scope > .cq-page-toolbar, :scope > .cgs-heading');
    let frame = 0, list = null, button = null, expanded = false, active = false;
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const size = window.ResizeObserver && new ResizeObserver(schedule);
    const changes = new MutationObserver(schedule);

    function clearList() {
      if (!list) return;
      list.removeAttribute('data-cra1-fee-view');
      list.style.removeProperty('--cra1-fee-height');
      list.removeAttribute('tabindex');
      for (const row of list.querySelectorAll('[data-cra1-fee-hidden]')) row.removeAttribute('data-cra1-fee-hidden');
    }
    function measure() {
      frame = 0;
      if (!active || !panel.isConnected || !panel.getClientRects().length) return;
      const inset = toolbar && getComputedStyle(toolbar).position === 'sticky'
        ? Math.ceil((parseFloat(getComputedStyle(toolbar).top) || 0) + toolbar.getBoundingClientRect().height + 12) : null;
      if (inset !== null) panel.style.setProperty('--cra1-quote-top', inset + 'px');
      else panel.style.removeProperty('--cra1-quote-top');
      const stickyTop = parseFloat(getComputedStyle(panel).top) || 0;
      const bounds = panel.getBoundingClientRect();
      const viewport = document.documentElement.clientHeight;
      const stickyRoom = Math.max(1, viewport - stickyTop);
      const room = Math.max(0, viewport - Math.max(stickyTop, bounds.top));
      panel.style.setProperty('--cra1-quote-room', stickyRoom + 'px');

      const next = panel.querySelector('[data-cra1-fee-list]');
      if (next !== list) {
        changes.disconnect();
        clearList();
        list = next;
        expanded = false;
        if (list) changes.observe(list, {childList:true, characterData:true, subtree:true});
      }
      button = panel.querySelector('[data-cra1-fee-toggle]');
      // scrollHeight also measures a panel whose fixed controls alone exceed the viewport.
      const panelHeight = Math.max(bounds.height, panel.scrollHeight + bounds.height - panel.clientHeight);
      const listHeight = list ? list.getBoundingClientRect().height : 0;
      const toggleHeight = button && !button.hidden ? button.offsetHeight : 0;
      const fixed = panelHeight - listHeight - toggleHeight;
      const rows = list ? Array.from(list.children) : [];
      const full = list ? Math.max(listHeight, list.scrollHeight + list.offsetHeight - list.clientHeight) : 0;
      const overflow = !!button && rows.length > 0 && fixed + full > room + 1;
      if (button) button.hidden = !overflow;
      if (!overflow) {
        expanded = false;
        clearList();
        panel.toggleAttribute('data-cra1-short-rail', fixed + full > stickyRoom + 1);
        return;
      }

      const remaining = Math.max(0, room - fixed - button.offsetHeight);
      // On very short screens the controls may themselves need scrolling. Use
      // one scroll area there, so keyboard users can reach both fees and checkout.
      const style = getComputedStyle(list);
      const minimum = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + list.offsetHeight - list.clientHeight;
      const shortRail = fixed + button.offsetHeight + Math.max(minimum, expanded ? Math.min(full, 84) : 0) > stickyRoom;
      panel.toggleAttribute('data-cra1-short-rail', shortRail);
      const top = list.getBoundingClientRect().top - list.scrollTop;
      const ends = rows.map(row => row.getBoundingClientRect().bottom - top);
      const visible = expanded ? rows.length : ends.filter(end => end <= remaining + 0.5).length;
      const height = expanded ? (shortRail ? full : Math.max(Math.min(full, 84), remaining)) : (visible ? ends[visible-1] : 0);
      list.style.setProperty('--cra1-fee-height', (expanded ? Math.floor(height) : Math.ceil(height)) + 'px');
      list.dataset.cra1FeeView = expanded ? 'open' : 'preview';
      if (expanded && height < full) list.tabIndex = 0;
      else list.removeAttribute('tabindex');
      rows.forEach((row, index) => row.toggleAttribute('data-cra1-fee-hidden', index >= visible));
      const label = expanded ? '收起明细' : '查看全部 ' + rows.length + ' 项';
      if (button.textContent !== label) button.textContent = label;
      button.setAttribute('aria-expanded', String(expanded));
    }
    function toggle(event) {
      if (button && event.target.closest('[data-cra1-fee-toggle]') === button) {
        expanded = !expanded;
        if (list) list.scrollTop = 0;
        schedule();
      }
    }
    function stop() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(frame);
      frame = 0;
      size?.disconnect();
      changes.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      panel.removeEventListener('click', toggle);
      clearList();
      if (button) button.hidden = true;
      list = button = null;
      expanded = false;
      panel.removeAttribute('data-cra1-fit-quote');
      panel.removeAttribute('data-cra1-short-rail');
      panel.style.removeProperty('--cra1-quote-top');
      panel.style.removeProperty('--cra1-quote-room');
    }
    function resizeMode() {
      if (!desktop.matches) { stop(); return; }
      active = true;
      panel.setAttribute('data-cra1-fit-quote', '');
      size?.observe(panel);
      if (toolbar) size?.observe(toolbar);
      window.addEventListener('scroll', schedule, {passive:true});
      window.addEventListener('resize', schedule);
      panel.addEventListener('click', toggle);
      schedule();
    }
    desktop.addListener(resizeMode);
    resizeMode();
    panels.set(panel, {
      update() { if (active) schedule(); },
      dispose() { desktop.removeListener(resizeMode); stop(); }
    });
  }

  Vue.directive('cra1-quote-fit', {
    inserted: mount,
    componentUpdated(panel) { panels.get(panel)?.update(); },
    unbind(panel) { panels.get(panel)?.dispose(); panels.delete(panel); }
  });
})(window.Vue);

/* Compatibility for the installed Vue 2 module templates. */
(function (root) {
  'use strict';
  if (!root.Vue || root.__cra1ModuleViewInstalled) return;
  root.__cra1ModuleViewInstalled = true;
  const list = /^\/module\/([a-z0-9_]+)\/product_list\.htm$/.exec(root.location.pathname);
  const module = list && list[1];
  const phoneTool = /^\/module\/chinac_cloud_phone\/chinac_phone_(app|live)\.htm$/.exec(root.location.pathname);
  const loadingNodeLists = ['whmcs_cloud', 'whmcs_dcim', 'idcsmart_common'];
  const authenticatedLists = ['mf_dcim', 'bt_virtual_host', 'mf_cloud_backup', 'mf_cloud_mysql'];

  // Element UI may append a select's original menu to body on first open.
  // Track the component reference, never a nearby portal or the active input.
  if (document.documentElement.matches('[data-cra1-native-cart][data-cra1-native-styled]')) {
    const controls = new Set(['ElSelect', 'ElCascader', 'ElDropdown', 'ElPopover', 'ElDatePicker', 'ElTimePicker']);
    const element = ref => ref && (ref.$el || ref);
    const ownConfig = node => Boolean(node && node.closest && node.closest('.config-box > .content, [data-cra1-config-dialog]'));
    const markMenu = function () {
      if (this.$options.name === 'ElDialog') {
        // An append-to-body dialog keeps its Vue parent in the original module.
        this.$el.toggleAttribute('data-cra1-config-dialog',
          ownConfig(this.$el.parentElement) || ownConfig(element(this.$parent)));
        return;
      }
      if (!controls.has(this.$options.name)) return;
      const trigger = element(this.referenceElm || this.$refs.reference || this.$el);
      const menu = element(this.popperElm || this.$refs.popper || this.$refs.picker || this.$refs.dropdown || this.popper);
      if (!menu || !menu.matches || !menu.matches('.el-select-dropdown, .el-cascader__dropdown, .el-dropdown-menu, .el-picker-panel, .el-time-panel, .el-popover')) return;
      menu.toggleAttribute('data-cra1-config-popup', ownConfig(trigger));
    };
    const desktop = root.matchMedia('(min-width:768px)');
    const compactFields = root.matchMedia('(max-width:767px), (max-width:1024px) and (pointer:coarse)');
    // Element renders the header and body as separate tables. Use its actual
    // leaf-column IDs so a reordered or conditional column keeps its own label.
    function phoneFields(table) {
      if (table.matches('.el-table--group, .el-table--fluid-height') ||
          table.querySelector(':scope > .el-table__fixed, :scope > .el-table__fixed-right, :scope > .el-table__footer-wrapper, .el-table__expand-icon, .el-table, canvas, iframe')) return null;
      const header = table.querySelector(':scope > .el-table__header-wrapper > table');
      const body = table.querySelector(':scope > .el-table__body-wrapper > table > tbody');
      if (header?.tHead?.rows.length !== 1 || !body?.rows.length ||
          !body.querySelector('.el-select, .el-input, .el-input-number, select, textarea, input:not([type]), input[type="number"], input[type="text"]')) return null;
      const columns = Array.from(header.querySelectorAll(':scope > colgroup > col[name]:not([name="gutter"])'), col => col.getAttribute('name'));
      const headings = Array.from(header.tHead.rows[0].cells).filter(th => !th.classList.contains('gutter'));
      if (!columns.length || columns.length !== headings.length) return null;
      const labels = [];
      for (const [index, th] of headings.entries()) {
        const cell = th.querySelector(':scope > .cell');
        if (!cell || cell.children.length || !th.classList.contains(columns[index]) ||
            th.colSpan !== 1 || th.rowSpan !== 1 || th.matches('.is-hidden, .is-sortable, .is-filterable')) return null;
        labels.push(cell.textContent.trim());
      }
      if (!labels.some(Boolean)) return null;
      const fields = [];
      for (const row of body.rows) {
        if (!row.matches('.el-table__row') || row.cells.length !== columns.length) return null;
        for (const [index, td] of Array.from(row.cells).entries()) {
          if (!td.classList.contains(columns[index]) || td.colSpan !== 1 || td.rowSpan !== 1 ||
              td.matches('.is-hidden') || !td.querySelector(':scope > .cell')) return null;
          fields.push([td, labels[index]]);
        }
      }
      return fields;
    }

    function watchPhoneTable(vm) {
      const table = vm.$el;
      if (vm._isDestroyed || !ownConfig(table) || table.closest('.order-right, .f-order')) return;
      let frame = 0;
      function clear() {
        if (!table.hasAttribute('data-cra1-field-table')) return;
        table.removeAttribute('data-cra1-field-table');
        table.querySelectorAll(':scope > .el-table__body-wrapper > table > tbody > tr > [data-cra1-field-label]')
          .forEach(cell => cell.removeAttribute('data-cra1-field-label'));
      }
      function refresh() {
        frame = 0;
        const fields = phoneFields(table);
        if (!fields) { clear(); return; }
        for (const [cell, label] of fields) cell.setAttribute('data-cra1-field-label', label);
        table.setAttribute('data-cra1-field-table', '');
      }
      // Module slots can change rows, columns, language or control types
      // without remounting ElTable. Never move or duplicate its controls.
      const observer = new MutationObserver(() => {
        if (!frame) frame = root.requestAnimationFrame(refresh);
      });
      function stop() {
        observer.disconnect();
        root.cancelAnimationFrame(frame);
        frame = 0;
        clear();
      }
      const flexible = () => vm.showHeader && !vm.showSummary && !vm.height && !vm.maxHeight;
      function resize() {
        if (!compactFields.matches || !flexible()) { stop(); return; }
        observer.observe(table, { childList: true, subtree: true, characterData: true,
          attributes: true, attributeFilter: ['colspan', 'rowspan', 'name'] });
        refresh();
      }
      resize();
      compactFields.addListener(resize);
      vm.$watch(flexible, resize);
      vm.$once('hook:beforeDestroy', () => { compactFields.removeListener(resize); stop(); });
    }
    const screen = root.Vue.observable({ desktop: desktop.matches });
    desktop.addListener(event => { screen.desktop = event.matches; });
    root.Vue.mixin({
      computed: { cra1DesktopQuote() { return screen.desktop; } },
      mounted() {
        markMenu.call(this);
        if (this.$options.name === 'ElTable') this.$nextTick(() => watchPhoneTable(this));
      },
      updated: markMenu
    });
  }

  // Older templates concatenate an absent icon into a URL. Preserve the
  // original binding for every populated value, including later updates.
  function prepareImages(container) {
    if (!container) return;
    for (const image of container.querySelectorAll('img')) {
      const source = image.getAttribute(':src');
      if (!source) continue;
      let field;
      if (/^\x60\/plugins\/server\/(?:bt_virtual_host|direct_admin)\/template\/clientarea\/[^\x60]+\/\$\{os\}\.svg\x60$/.test(source)) field = 'os';
      else if (/^\x60\/plugins\/server\/mf_cloud_mysql\/template\/clientarea\/[^\x60]+\/\$\{item\.icon\}\.svg\x60$/.test(source)) field = 'item.icon';
      else if (/^'\/plugins\/server\/whmcs_(?:cloud|dcim)\/template\/clientarea\/[^']+\/cloudDetail\/'\s*\+\s*status\s*\+\s*'\.png'$/.test(source)) field = 'status';
      if (field) image.setAttribute(':src', '(' + field + ') ? (' + source + ') : null');
    }
  }

  function addFeesToggle(fees) {
    fees.setAttribute('data-cra1-fee-list', '');
    fees.id = fees.id || 'cra1-module-fees';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.hidden = true;
    toggle.setAttribute('data-cra1-fee-toggle', '');
    toggle.setAttribute('aria-controls', fees.id);
    toggle.setAttribute('aria-expanded', 'false');
    fees.after(toggle);
  }

  // Adapt the known V10 period template before Vue compiles it. The right
  // selector calls the installed module's exact change handler with its own
  // option; its price, quantity limits and order payload remain module-owned.
  function prepareCartQuote(content) {
    if (!content || !document.documentElement.matches('[data-cra1-native-cart][data-cra1-native-styled]')) return;
    // Only the module's actual purchase action opts in. Element buttons often
    // live inside a Vue conditional template, outside the host's query tree.
    for (const actions of content.querySelectorAll('.f-btn, .f-order .right')) {
      const roots = [actions];
      for (const root of roots) {
        for (const branch of root.querySelectorAll('template')) roots.push(branch.content);
        for (const buy of root.querySelectorAll('el-button.buy-btn[type="primary"], .buy')) {
          if (/^(buyNow|submitOrder)(\(\))?$/.test((buy.getAttribute('@click') || '').trim())) {
            buy.setAttribute('data-cra1-module-buy', '');
          }
        }
      }
    }
    for (const rail of content.querySelectorAll('.common-box > .l-config + .order-right, .zhishu-goods > .zg-left + .order-right')) {
      const summary = rail.querySelector(':scope > .right-main');
      const fees = summary?.querySelector(':scope > .info');
      if (!fees || !fees.querySelector('.des, template[v-for]') || fees.hasAttribute('data-cra1-fee-list') ||
          fees.querySelector('a, button, input, select, textarea, [tabindex], el-select, el-button')) continue;
      rail.setAttribute('v-cra1-quote-fit', '');
      addFeesToggle(fees);

      const form = rail.previousElementSibling;
      const item = form.querySelector('.cycle > .item[v-for], .zg-cycles > .zg-cycle[v-for]');
      if (!item) continue;
      const cycles = item.parentElement;
      const field = cycles.closest('el-form-item, .config-item, .zg-cycles');
      if (!field || field.hasAttribute('v-show') || rail.querySelector('.duration-select')) continue;
      const loop = item.getAttribute('v-for').replace(/\s+/g,'');
      const handler = (item.getAttribute('@click') || '').replace(/\s+/g,'');
      const plans = loop === 'yincycles' && handler === 'chooseCycle(y.units)';
      const group = loop === '(item,index)incycleList' ? 'cycleList' : loop === '(item,index)incustom_cycles' ? 'custom_cycles' : '';
      if (!plans && (!group || handler !== 'changeCycle(item,index)' ||
          !/^\{'com-active':index===curCycle\}$/.test((item.getAttribute(':class') || '').replace(/\s+/g,'')) ||
          !item.querySelector('.name') || item.hasAttribute('v-if') || item.hasAttribute(':disabled'))) continue;

      const fieldId = 'cra1-module-period';
      const row = document.createElement('div');
      row.className = 'cra1-module-period';
      const label = document.createElement('label');
      label.htmlFor = fieldId;
      label.textContent = '购买周期';
      const select = document.createElement('el-select');
      select.id = fieldId;
      select.className = 'duration-select';
      select.setAttribute('size','small');
      select.setAttribute('popper-class','cra1-module-period-menu');
      select.setAttribute('placeholder','选择周期');
      const locks = [];
      for (let node = field; node && node !== rail.parentElement; node = node.parentElement) {
        for (const attribute of ['v-loading', ':disabled']) {
          const expression = node.getAttribute(attribute);
          if (expression) locks.push('(' + expression + ')');
        }
        if (node.hasAttribute('disabled')) locks.push('true');
      }
      if (locks.length) select.setAttribute(':disabled', locks.join(' || '));
      select.setAttribute(':value', plans ? 'units' : 'curCycle');
      select.setAttribute('@change', plans ? 'chooseCycle' : 'index => changeCycle(' + group + '[index], index)');
      const option = document.createElement('el-option');
      option.setAttribute('v-for', item.getAttribute('v-for'));
      option.setAttribute(':key', plans ? 'y.units' : 'item.id');
      option.setAttribute(':value', plans ? 'y.units' : 'index');
      option.setAttribute(':label', plans ? 'y.label' : 'item.name');
      if (plans) option.innerHTML = item.innerHTML;
      else for (const text of item.querySelectorAll(':scope > .name, :scope > .price, :scope > .discount')) option.append(text.cloneNode(true));
      select.append(option);
      row.append(label, select);
      const condition = cycles.getAttribute('v-if') || 'true';
      const available = '(' + condition + ') && ' + (plans ? 'cycles' : group) + '.length';
      row.setAttribute('v-if', 'cra1DesktopQuote && (' + available + ')');
      summary.append(row);
      const represented = [available];
      // Free and one-off native products have a fixed label and no selectable term.
      for (const single of field.querySelectorAll(':scope > .onetime.cycle[v-if]')) {
        const name = single.querySelector('.item > .name');
        const price = single.querySelector('.item > .price');
        if (!name || !price) continue;
        const fixed = document.createElement('div');
        fixed.className = 'cra1-module-period';
        fixed.setAttribute('v-if', 'cra1DesktopQuote && (' + single.getAttribute('v-if') + ')');
        const caption = document.createElement('span');
        caption.textContent = '计费方式';
        const value = document.createElement('strong');
        value.append(...name.cloneNode(true).childNodes, ' ', ...price.cloneNode(true).childNodes);
        fixed.append(caption,value);
        summary.append(fixed);
        represented.push(single.getAttribute('v-if'));
      }
      field.setAttribute('v-show', '!(cra1DesktopQuote && (' + represented.join(' || ') + '))');
    }
    for (const pane of content.querySelectorAll('.template > .main-card + .f-order, .common-config > .main-card > .common-box + .f-order')) {
      const card = pane.querySelector(':scope > :is(.el-main, el-main) > .main-card');
      if (!card?.querySelector(':scope > .left .duration-select')) continue;
      pane.setAttribute('v-cra1-quote-fit','');
      const popover = card.querySelector(':scope > .mid > el-popover[popper-class="free-content"]');
      const details = popover?.querySelector(':scope > .content > .con');
      if (!details || !details.querySelector('.c-item') || details.querySelector('a, button, input, select, textarea, [ref]') ||
          card.querySelector('.cra1-module-fees')) continue;
      // Render the module's own read-only fee template inline on desktop. It
      // retains its native filters, conditional fees and per-unit prices.
      const section = document.createElement('section');
      section.className = 'cra1-module-fees';
      const condition = popover.getAttribute('v-if') || 'true';
      section.setAttribute('v-if','cra1DesktopQuote && (' + condition + ')');
      popover.setAttribute('v-if','!cra1DesktopQuote && (' + condition + ')');
      const heading = document.createElement('h3');
      heading.textContent = popover.querySelector('.content > .tit')?.textContent.trim() || '费用明细';
      const list = document.createElement('div');
      list.append(...details.cloneNode(true).childNodes);
      const totals = popover.querySelector('.content > .bot');
      if (totals) list.append(...totals.cloneNode(true).childNodes);
      section.append(heading, list);
      addFeesToggle(list);
      card.prepend(section);
    }
  }

  function prepareFieldKeys(container) {
    if (!container || !container.querySelector('link[href^="/plugins/server/whmcs_cloud/"], link[href^="/plugins/server/whmcs_dcim/"]')) return;
    // Both loops render into the same box. A field ID can equal the index
    // of an adjacent configuration row even when every field ID is unique.
    for (const node of container.querySelectorAll('.common_product_detail .box > .item[v-for]')) {
      if (/\bin self_defined_field$/.test(node.getAttribute('v-for')) && node.getAttribute(':key') === 'item.id') {
        node.setAttribute(':key', "'field-' + item.id");
      }
    }
  }

  function requireCenter(vm, methods) {
    const phone = module === 'chinac_cloud_phone';
    const method = phone ? 'getPhoneList' : 'getList';
    if (typeof methods[method] !== 'function' || typeof methods.getCloudList !== 'function') return;
    vm.$options.methods = Object.assign({}, methods, {
      [method]: function () {
        const id = phone ? this.curDataId : this.params.id;
        if (/^[1-9]\d*$/.test(String(id))) return methods[method].apply(this, arguments);
        if (phone) {
          this.phoneList = [];
          this.showList = [];
          this.calcCurCloud = [];
        } else {
          this.networkList = [];
          this.calcNetwork = [];
          this.params.total = 0;
        }
        this.multipleSelection = [];
        this.loading = false;
        return Promise.resolve();
      }
    });
  }

  root.Vue.mixin({
    beforeCreate: function () {
      if (this.$parent) return;
      const methods = this.$options.methods || {};
      if (phoneTool && typeof methods.getBaseConfig === 'function') {
        // Older module scripts handle API errors, but their own error handler
        // throws when a successful reply contains no base configuration.
        const quota = phoneTool[1] === 'live' ? 'liveNum' : 'appNum';
        this.$options.methods = Object.assign({}, methods, {
          getBaseConfig: async function () {
            this[quota] = 0;
            try { return await methods.getBaseConfig.apply(this, arguments); }
            catch (error) { this.$message.error('当前机房的配置暂时无法读取，请刷新或重新选择机房。'); }
          }
        });
        return;
      }
      const content = document.querySelector('.config-box .content');
      prepareCartQuote(content);
      prepareImages(content);
      prepareFieldKeys(content);
      if (!module) return;
      if (loadingNodeLists.includes(module) && !document.getElementById('mainLoading') && document.body) {
        const loading = document.createElement('div');
        loading.id = 'mainLoading';
        loading.hidden = true;
        document.body.appendChild(loading);
      }
      if (module === 'chinac_network' || module === 'chinac_cloud_phone') requireCenter(this, methods);
      if (authenticatedLists.includes(module) && typeof methods.getCloudList === 'function') {
        const request = root.CRA1Shared && root.CRA1Shared.Request;
        if (request && request.requiresLogin() && !request.getToken()) {
          this.$options.methods = Object.assign({}, methods, {getCloudList: function () {
            request.unauthorized({policy: 'redirect', token: ''});
          }});
        }
      }
    }
  });
})(window);
