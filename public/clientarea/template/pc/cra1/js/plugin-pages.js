/* Theme adapters for native plugin consumers. No plugin source or API is replaced. */
(function (root) {
  'use strict';
  if (!root.Vue || !root.CRA1Shared || root.CRA1Shared.PluginPages) return;
  var shared = root.CRA1Shared;
  function plugins() {
    try { var list = JSON.parse(root.document.documentElement.getAttribute('addons_js') || '[]'); return Array.isArray(list) ? list.filter(function (item) { return item && typeof item === 'object'; }) : []; }
    catch (error) { return []; }
  }
  var route = /^\/plugin\/([1-9]\d*)\/([^/]+)\.htm$/.exec(root.location.pathname);
  var plugin = route && plugins().find(function (item) { return String(item.id) === route[1]; });
  var name = plugin && plugin.name, view = route && route[2];
  function available(item) {
    // V10's rendered addons_js is already filtered to active plugins and only
    // exposes id/name. Also respect explicit status in preview/legacy payloads.
    return !!item && (!Object.prototype.hasOwnProperty.call(item, 'status') || Number(item.status) === 1);
  }
  // Scope native typography to the actual registered plugin, independently of
  // its installation ID. This is presentation context, never authorization.
  if (available(plugin) && typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(name)) {
    root.document.documentElement.setAttribute('data-cra1-plugin', name);
  }
  function read(path, params) { return root.Axios.get(path, {params: params}).then(function (r) { return r.data.data; }); }
  function error(vm, failure) {
    if (vm._isDestroyed || vm._isBeingDestroyed) return;
    var text = shared.Errors.message(failure);
    vm.$message.error(text);
  }
  function submissionError(vm, failure, nextStep) {
    if (vm._isDestroyed || vm._isBeingDestroyed) return;
    var reply = failure && (failure.response && failure.response.data || failure.data || failure);
    var status = Number(reply && reply.status);
    vm.$message.error(status >= 400 && status < 500 && status !== 408
      ? shared.Errors.message(reply, {fallback: nextStep}) : nextStep);
  }
  function enabled(pluginName) {
    return plugins().some(function (item) { return item.name === pluginName && available(item); });
  }
  function validForm(vm, ref) {
    return new Promise(function (resolve, reject) {
      try { vm.$refs[ref].validate(function (valid) { resolve(!!valid); }); }
      catch (failure) { reject(failure); }
    });
  }
  function submissionButton(handler) {
    var host = root.document.getElementsByClassName && root.document.getElementsByClassName('template')[0];
    if (!host) return;
    Array.from(host.querySelectorAll('el-button')).forEach(function (button) {
      if (button.getAttribute('@click') === handler) {
        button.setAttribute(':loading', 'cra1InvoiceSubmitting');
        button.setAttribute(':disabled', 'cra1InvoiceSubmitting');
      }
    });
  }
  function url(value) {
    try {
      var target = new URL(String(value || ''), root.location.origin);
      return /^https?:$/.test(target.protocol) ? target.href : '';
    } catch (e) { return ''; }
  }
  function articleHtml(value) {
    var template = root.document.createElement('template');
    template.innerHTML = String(value || '');
    var tags = /^(P|BR|DIV|SPAN|H[1-6]|STRONG|B|EM|I|U|S|UL|OL|LI|BLOCKQUOTE|PRE|CODE|HR|TABLE|THEAD|TBODY|TFOOT|TR|TH|TD|A|IMG|FIGURE|FIGCAPTION)$/;
    Array.from(template.content.querySelectorAll('*')).reverse().forEach(function (node) {
      if (!tags.test(node.tagName)) { node.remove(); return; }
      Array.from(node.attributes).forEach(function (attribute) {
        var key = attribute.name, value = attribute.value;
        if (key === 'href' && node.tagName === 'A' && url(value)) node.setAttribute('href', url(value));
        else if (key === 'src' && node.tagName === 'IMG' && url(value)) node.setAttribute('src', url(value));
        else if (!/^(alt|title|colspan|rowspan)$/.test(key)) node.removeAttribute(key);
      });
      if (node.tagName === 'A') node.setAttribute('rel', 'noopener noreferrer');
      if (node.tagName === 'IMG') node.setAttribute('loading', 'lazy');
    });
    return template.innerHTML;
  }
  shared.PluginPages = {articleHtml: articleHtml, handlesTicketRead: name === 'IdcsmartTicket' && view === 'ticketDetails' && available(plugin)};

  function readStatus(status, text, action, retry) {
    status.hidden = !text;
    if (status.dataset.message === text && status.dataset.action === action) return;
    status.dataset.message = text; status.dataset.action = action;
    status.textContent = text;
    if (action) {
      var button = root.document.createElement('button');
      button.type = 'button'; button.className = 'cui-button cui-button--outline';
      button.textContent = action; button.onclick = retry; status.appendChild(button);
    }
  }
  function certificationStatus(vm) {
    if (!vm.$el || !vm.$el.querySelector) return;
    var host = vm.$el.querySelector('.check-mode');
    if (!host) return;
    var status = host.querySelector('.cra1-plugin-read-status');
    if (!status) {
      status = root.document.createElement('p'); status.className = 'cra1-plugin-read-status';
      status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite'); host.appendChild(status);
    }
    var state = vm.cra1CertificationState, configFailed = vm.cra1CertificationConfig === 'error';
    var text = state === 'loading' ? '正在加载认证方式…' : state === 'empty' ? '暂无可用认证方式。如需认证，请联系客服。'
      : state === 'error' ? '暂时无法读取认证方式。' : configFailed ? '暂时无法读取所选认证方式的要求。' : '';
    readStatus(status, text, state === 'error' ? '重新加载认证方式' : configFailed ? '重新加载认证要求' : '',
      function () { if (vm.cra1CertificationState === 'error') vm.getCertificationInfo(); else vm.getConfig(); });

    var blocked = state !== 'ready' || vm.cra1CertificationConfig !== 'ready' || !vm.checkedVlue || vm.configLoading;
    Array.from(vm.$el.querySelectorAll('.next-box button')).forEach(function (button) { button.disabled = blocked; button.setAttribute('aria-disabled', String(blocked)); });
    Array.from(host.querySelectorAll('.el-select input')).forEach(function (input) { input.disabled = state !== 'ready' || vm.configLoading; });
  }
  function ticketStatus(vm) {
    if (!vm.$el || !vm.$el.querySelector) return;
    var host = vm.$el.querySelector('.main-card');
    if (!host) return;
    var status = host.querySelector('.cra1-plugin-read-status');
    if (!status) { status = root.document.createElement('p'); status.className = 'cra1-plugin-read-status'; status.setAttribute('role', 'status'); host.appendChild(status); }
    var failed = vm.cra1TicketState === 'error';
    readStatus(status, failed ? '暂时无法读取这张工单。' : '', failed ? '重新加载工单' : '', function () { vm.getDetails(); });
  }

  // Patch only the identified native root instances, before Vue initializes
  // methods/data. Child components and other themes retain their own lifecycle.
  root.Vue.mixin({beforeCreate: function () {
    var methods = this.$options.methods || {};
    // Native auto-renew opens before its host read finishes. Keep confirmation
    // unavailable until that read identifies the host; also serialize clicks.
    if (methods.autoRenewChange && methods.handleAutoRenew && String(this.$options.template || '').includes('com-auto-renew')) {
      this.$options.template = this.$options.template.replace('@click="handleAutoRenew"', ':disabled="loading || submitLoading || !host.id" @click="handleAutoRenew"');
      this.$options.methods = Object.assign({}, methods, {
        autoRenewChange: function () {
          var vm=this;vm.host={};
          return Promise.resolve(methods.autoRenewChange.apply(vm,arguments)).then(function(){
            if(Number(vm.host.id)!==Number(vm.id))vm.showRenewDialog=false;
          });
        },
        handleAutoRenew: function () {
          if(this.loading || this.submitLoading || !this.showRenewDialog || Number(this.host.id)!==Number(this.id))return;
          return methods.handleAutoRenew.apply(this,arguments);
        },
      });
      return;
    }
    if (!plugin || this.$options.parent) return;
    if (name === 'IdcsmartDomain' && view === 'buyDomain' && available(plugin) &&
        methods.getCarList && methods.submitOrder && methods.getTemplateList && typeof root.cartCheckout === 'function') {
      const vm=this, initial=this.$options.data;
      this.$options.data=function () {
        return Object.assign(initial.call(this), {cra1DomainRevision:'',cra1DomainNote:'',cra1DomainUncertain:false,cra1TemplateState:'idle',cra1ProfileLink:false});
      };
      this.$options.computed = {...this.$options.computed,
        cra1DomainTotals() {
          const rows=this.carList, selected=this.checkList;
          return shared.DomainCart?.summary(rows,selected);
        },
        totalMoneyCalc() {return this.cra1DomainTotals?.payable.toFixed(2) ?? '价格待确认';},
        showOriginal() {return !!this.cra1DomainTotals?.discount;},
        cra1DomainReady() {return !!this.cra1DomainRevision && !!this.carList.length && !this.isCarLoading && !!this.cra1DomainTotals && !this.cra1DomainUncertain &&
          this.cra1TemplateState==='ready' && this.templateArr.some(item=>item.id===this.templateId && Number(item.status)===1);},
      };
      const controls=root.document.querySelector('.template');
      const submit=controls?.querySelector('.sub-button');
      if (submit) submit.setAttribute(':disabled','!cra1DomainReady || subLoading');
      if (submit) {
        const profile=root.document.createElement('p');
        profile.setAttribute('v-if','cra1ProfileLink');profile.setAttribute('role','status');
        profile.innerHTML='<a href="/account.htm?complete_checkout=1" target="_blank" rel="noopener">前往补全账号资料</a>，保存后返回这里确认订单。';
        submit.before(profile);
      }
      const info=controls?.querySelector('.info-list');
      if (info) {
        const empty=info.querySelector('el-empty');
        if (empty) empty.setAttribute('v-if',"cra1TemplateState === 'empty'");
        const hint=root.document.createElement('p');
        hint.setAttribute('role','status');
        hint.setAttribute('v-if',"cra1TemplateState === 'error' || (cra1TemplateState === 'ready' && !templateId)");
        hint.innerHTML='<template v-if="cra1TemplateState === \'error\'">暂时无法读取注册人资料。 <el-button type="text" @click="getTemplateList">重新读取资料</el-button></template><template v-else>请选择一份可用的注册人资料后再提交。</template>';
        info.prepend(hint);
        info.querySelector('el-radio')?.setAttribute(':disabled',"Number(item.status) !== 1 || cra1TemplateState !== 'ready' || subLoading");
        controls.querySelectorAll('.info-search el-select,.info-search el-input').forEach(el=>el.setAttribute(':disabled','subLoading'));
      }
      const list=controls?.querySelector('.car-list');
      if (list) {
        const status=root.document.createElement('p');
        status.setAttribute('v-if','cra1DomainNote || carList.some(r => r.priceState === "error") || cra1DomainUncertain');
        status.setAttribute('role','status');
        status.innerHTML='<span>{{cra1DomainUncertain ? "请到财务中心核对是否已下单。" : cra1DomainNote || "部分域名价格暂时无法读取。"}}</span> <el-button v-if="!cra1DomainUncertain" type="text" @click="getCarList">重新读取</el-button> <a v-if="cra1DomainUncertain" href="/finance.htm">查看订单</a> <el-button type="text" @click="goBack">返回分组</el-button>';
        list.before(status);
        const linePrice=list.querySelector('.domain-price');
        if (linePrice) linePrice.textContent="{{item.priceState === 'ready' ? priceCalc(item) + (commonData.currency_suffix || '') : '价格待确认'}}";
        const issue=root.document.createElement('div');
        issue.setAttribute('v-if','item.domainIssue');
        issue.innerHTML='{{item.domainIssue}} <el-button v-if="Number(item.qty) !== 1" type="text" :disabled="isCarLoading || subLoading" @click="keepOneDomain(item)">保留 1 份</el-button>';
        list.querySelector('.car-item')?.append(issue);
        const total=controls.querySelector('.total-box .money-text > p:first-child');
        if (total) total.textContent="{{cra1DomainTotals ? (commonData.currency_prefix || '') + ' ' + totalMoneyCalc : '价格待确认'}}";
        const original=controls.querySelector('.original-price');
        if (original) original.textContent='{{commonData.currency_prefix}} {{cra1DomainTotals.original.toFixed(2)}}';
      }
      const service = async () => {const api=await shared.Checkout.domainCart();return vm._domainForm || (vm._domainForm=api.registration(vm));};
      this.$options.methods={...methods,
        async getCarList() {
          try {await (await service()).refresh();}
          catch (_) {this.isCarLoading=false;this.cra1DomainNote='域名购物车暂时无法打开，请重试。';}
        },
        changeCart(year,row) {return service().then(s=>s.change(row,year));},
        keepOneDomain(row) {return service().then(s=>s.change(row,null,true));},
        getTemplateList() {return service().then(s=>s.templates());},
        deleteCart(row) {return service().then(s=>s.change(row));},
        priceCalc(row) {return shared.DomainCart?.price(row) ?? '价格待确认';},
        submitOrder() {if (this.cra1DomainReady && !this.subLoading) return methods.submitOrder.apply(this,arguments);},
      };
      // Native code retains form validation, plugin-provided fields and payment callbacks.
      root.cartCheckout=params=>service().then(s=>s.checkout(params));
      return;
    }
    if (name === 'EContract' && view === 'signContract' && methods.saveImage) {
      this.$options.methods = Object.assign({}, methods, {saveImage: async function () {
        var vm = this;
        if (vm.loading) return;
        if (!vm.isSign) return vm.$message.warning(vm.lang.contract_text31);
        vm.loading = true;
        var nextStep = '暂时无法保存签名图片，请重新确认签名。';
        try {
          var canvas = await root.html2canvas(root.document.querySelector('#signature-canvas'));
          var file = vm.dataURLtoFile(canvas.toDataURL('image/png'), 'sign.png', 'image/png');
          var body = new root.FormData(); body.append('file', file);
          var uploaded = await root.uploadSign(body), saved = uploaded.data?.data?.save_name;
          if (!saved || Number(uploaded.data?.status) !== 200) throw uploaded;
          nextStep = '暂时无法确认合同是否已签署，请先到合同列表查看签署状态。';
          var signed = await root.signContract({id: vm.id, sign_name: saved});
          if (Number(signed.data?.status) !== 200) throw signed;
          if (vm._isDestroyed) return;
          vm.$message.success(vm.lang.contract_text32); vm.signClose();
          try { root.sessionStorage.financeActiveIndex = '5'; } catch (_) { /* The finance page remains available. */ }
          root.location.href = '/finance.htm?isActive=true';
        } catch (failure) { submissionError(vm, failure, nextStep); }
        finally { vm.loading = false; }
      }});
    }
    if (name === 'IdcsmartInvoice' && ((view === 'issuedInvoice' && methods.handlePay) || (view === 'invoice' && methods.handleSaveAddress))) {
      submissionButton(view === 'issuedInvoice' ? 'handlePay' : 'handleSaveAddress');
      var invoiceData = this.$options.data;
      this.$options.data = function () { return Object.assign({}, typeof invoiceData === 'function' ? invoiceData.call(this) : invoiceData, {cra1InvoiceSubmitting: false}); };
      if (view === 'issuedInvoice') this.$options.methods = Object.assign({}, methods, {handlePay: async function () {
        var vm = this;
        if (vm.cra1InvoiceSubmitting) return;
        vm.cra1InvoiceSubmitting = true;
        var nextStep = '暂时无法核对开票资料，请检查所填内容。';
        try {
          if (!await validForm(vm, 'openInvoiceFormRef') || !vm.isOk) return;
          nextStep = '暂时无法确认开票申请是否提交，请先查看申请记录。';
          var response = await root.addInvoicelAPI(Object.assign({}, vm.openInvoiceForm, {order_id: vm.orderIDList.slice()}));
          var data = response.data?.data;
          if (!data || Number(response.data?.status) !== 200) throw response;
          vm.$message.success(vm.lang.invoice_text138); vm.openInvoiceVisible = false;
          try { await vm.getTableData(); } catch (_) { if (!vm._isDestroyed) vm.$message.error('申请已提交，开票记录暂时无法刷新。'); }
          nextStep = '开票申请已提交，请到订单列表查看付款状态。';
          if (!vm._isDestroyed && data.id) vm.$refs.payDialog.showPayDialog(data.id);
        } catch (failure) { submissionError(vm, failure, nextStep); }
        finally { vm.cra1InvoiceSubmitting = false; }
      }});
      else this.$options.methods = Object.assign({}, methods, {handleSaveAddress: async function () {
        var vm = this;
        if (vm.cra1InvoiceSubmitting) return;
        vm.cra1InvoiceSubmitting = true;
        var nextStep = '暂时无法核对收件信息，请检查所填内容。';
        try {
          if (!await validForm(vm, 'addInvoiceAddressFormRef')) return;
          var parts = vm.addInvoiceAddressForm.cityArr || [];
          var body = Object.assign({}, vm.addInvoiceAddressForm, {province: parts[0] || '', city: parts[1] || '', region: parts[2] || ''});
          delete body.cityArr;
          nextStep = '暂时无法确认收件地址是否保存，请先查看地址列表。';
          var response = await (vm.isEditInvoiceAddress ? root.editInvoicelAddressAPI : root.addInvoicelAddressAPI)(body);
          if (Number(response.data?.status) !== 200) throw response;
          if (vm._isDestroyed) return;
          vm.$message.success(vm.isEditInvoiceAddress ? vm.lang.invoice_text150 : vm.lang.invoice_text133);
          vm.invoiceAddressVisible = false;
          nextStep = '收件地址已保存，地址列表暂时无法刷新。';
          try { await vm.getInvoicelAddress(); } catch (_) { if (!vm._isDestroyed) vm.$message.error(nextStep); }
        } catch (failure) { submissionError(vm, failure, nextStep); }
        finally { vm.cra1InvoiceSubmitting = false; }
      }});
    }
    if (name === 'IdcsmartTicket' && view === 'ticketDetails' && methods.getDetails) {
      var ticketData = this.$options.data;
      this.$options.data = function () { return Object.assign({}, typeof ticketData === 'function' ? ticketData.call(this) : ticketData, {cra1TicketState: 'loading'}); };
      this.$options.methods = Object.assign({}, methods, {
        getDetails: function (automatic) {
          var vm = this, id = new URLSearchParams(root.location.search).get('id');
          if (!/^[1-9]\d*$/.test(id || '') || vm._isDestroyed || vm._isBeingDestroyed) return Promise.resolve();
          if (vm._cra1TicketPending) return vm._cra1TicketPending;
          var ticket = {}; vm._cra1TicketRead = ticket; vm.id = id;
          return (vm._cra1TicketPending = read('/ticket/' + id).then(function (data) {
            if (vm._isDestroyed || vm._cra1TicketRead !== ticket) return;
            if (!data || !data.ticket || !data.ticket.id) throw new Error('unavailable');
            var value = Object.assign({}, data.ticket);
            value.host_ids = Array.isArray(value.host_ids) ? value.host_ids : [];
            value.replies = (Array.isArray(value.replies) ? value.replies : []).slice().reverse().map(function (reply) { return Object.assign({}, reply, {content: vm.filterContent(String(reply.content || ''))}); });
            vm.ticketData = value; vm.cra1TicketState = 'ready';
            vm.baseMsg.status = value.status; vm.baseMsg.title = '#' + value.ticket_num + '-' + value.title; vm.baseMsg.create_time = value.create_time;
            vm.getTicketType(); vm.getHostList();
            if (!automatic) vm.$nextTick(function () { if (!vm._isDestroyed) vm.toBottom(); });
          }).catch(function () { if (!vm._isDestroyed && vm._cra1TicketRead === ticket) vm.cra1TicketState = 'error'; })
            .finally(function () { if (vm._cra1TicketRead === ticket) vm._cra1TicketPending = null; }));
        },
        getTicketType: function () {
          var vm = this;
          return read('/ticket/type').then(function (data) {
            if (vm._isDestroyed) return;
            vm.ticketTypeList = Array.isArray(data.list) ? data.list : [];
            var type = vm.ticketTypeList.find(function (item) { return String(item.id) === String(vm.ticketData.ticket_type_id); });
            vm.baseMsg.type = type ? type.name : '';
          }).catch(function (failure) { error(vm, failure); });
        },
        getHostList: function () {
          var vm = this;
          return read('/host', {page: 1, limit: 1000, orderby: 'id', sort: 'desc', keywords: '', status: ''}).then(function (data) {
            if (vm._isDestroyed) return;
            vm.hostList = Array.isArray(data.list) ? data.list : [];
            vm.baseMsg.hosts = vm.hostList.filter(function (item) { return vm.ticketData.host_ids.some(function (id) { return String(id) === String(item.id); }); })
              .map(function (item) { return {id: item.id, label: item.product_name + ' (' + item.name + ')'}; });
          }).catch(function (failure) { error(vm, failure); });
        },
        autoRefresh: function () {
          var vm = this;
          if (vm._cra1TicketTimer) root.clearInterval(vm._cra1TicketTimer);
          if (!/^[1-9]\d*$/.test(new URLSearchParams(root.location.search).get('id') || '')) return;
          vm._cra1TicketTimer = root.setInterval(function () { if (!root.document.hidden && vm.cra1TicketState === 'ready') vm.getDetails(true); }, 60000);
        },
        doReplyTicket: function () { if (this.cra1TicketState !== 'ready') return; return methods.doReplyTicket.apply(this, arguments); },
        showClose: function () { if (this.cra1TicketState !== 'ready') return; return methods.showClose.apply(this, arguments); },
      });
    }
    if (name === 'IdcsmartCertification' && view === 'authentication_select' && methods.getCertificationInfo) {
      var originalData = this.$options.data;
      this.$options.data = function () { return Object.assign({}, typeof originalData === 'function' ? originalData.call(this) : originalData, {cra1CertificationState: 'loading', cra1CertificationConfig: 'idle'}); };
      this.$options.methods = Object.assign({}, methods, {
        getCertificationInfo: function () {
          var vm = this, ticket = {}; vm._cra1CertificationRead = ticket;
          vm.cra1CertificationState = 'loading'; vm.checkedVlue = ''; vm.configInfo = {}; vm.cra1CertificationConfig = 'idle';
          vm.personPluginList = []; vm.companyPluginList = []; vm.custom_fieldsList = [];
          return read('/certification/info').then(function (info) {
            if (!info || !info.person || !info.company) throw new Error('unavailable');
            if (vm._cra1CertificationRead !== ticket || vm._isDestroyed) return null;
            vm.certificationInfoObj = info;
            return read('/certification/plugin');
          }).then(function (data) {
            if (vm._cra1CertificationRead !== ticket || vm._isDestroyed) return;
            if (!data || !Array.isArray(data.list)) throw new Error('unavailable');
            vm.certificationPluginList = data.list;
            data.list.forEach(function (item) {
              if (!item || typeof item.name !== 'string' || !item.name) return;
              var types = Array.isArray(item.certification_type) ? item.certification_type : String(item.certification_type || '').split(',');
              var option = {value: item.name, label: item.title || item.name};
              if (types.includes('person')) vm.personPluginList.push(option);
              if (types.includes('company')) vm.companyPluginList.push(option);
            });
            if (Number(vm.certificationInfoObj.company.status) === 1) { root.location.href = 'authentication_status.htm?type=2'; return; }
            vm.authenticationType = Number(vm.certificationInfoObj.person.status) === 1 ? '2' : '1';
            vm.custom_fieldsList = vm.authenticationType === '1' ? vm.personPluginList.slice() : vm.companyPluginList.slice();
            vm.checkedVlue = vm.custom_fieldsList.length ? vm.custom_fieldsList[0].value : '';
            vm.cra1CertificationState = vm.checkedVlue ? 'ready' : 'empty';
          }).catch(function () { if (vm._cra1CertificationRead === ticket && !vm._isDestroyed) vm.cra1CertificationState = 'error'; });
        },
        clickType: function (type) {
          if (vmBusy(this) || !['1', '2'].includes(type)) return;
          var info = this.certificationInfoObj;
          if (type === '1' && Number(info.person.status) === 1) return;
          if (type === '2' && !Number(info.certification_company_open)) return;
          if (type === '2' && Number(info.certification_company_need_person) === 1 && Number(info.person.status) !== 1) return this.$message.warning(this.lang.realname_text88);
          this.authenticationType = type; this.configInfo = {}; this.cra1CertificationConfig = 'idle'; this._cra1CertificationConfigRead = null;
          this.custom_fieldsList = (type === '1' ? this.personPluginList : this.companyPluginList).slice();
          var next = this.custom_fieldsList.length ? this.custom_fieldsList[0].value : '';
          var same = next && next === this.checkedVlue; this.checkedVlue = next;
          this.cra1CertificationState = next ? 'ready' : 'empty';
          if (same) this.getConfig();
        },
        getConfig: function () {
          var vm = this, ticket = {}, selected = vm.checkedVlue, type = vm.authenticationType;
          vm._cra1CertificationConfigRead = ticket; vm.configInfo = {};
          if (!selected || !vm.custom_fieldsList.some(function (item) { return item.value === selected; })) { vm.cra1CertificationConfig = 'idle'; return Promise.resolve(null); }
          vm.cra1CertificationConfig = 'loading';
          return read('/certification/plugin/config', {name: selected, type: type === '1' ? 'person' : 'company'}).then(function (data) {
            if (vm._isDestroyed || vm._cra1CertificationConfigRead !== ticket || vm.checkedVlue !== selected || vm.authenticationType !== type) return null;
            if (!data || !data.order || typeof data.order !== 'object') throw new Error('unavailable');
            vm.configInfo = data; vm.cra1CertificationConfig = 'ready'; return data;
          }).catch(function () { if (!vm._isDestroyed && vm._cra1CertificationConfigRead === ticket) vm.cra1CertificationConfig = 'error'; return null; });
        },
        goUploadPage: function () {
          var vm = this;
          if (vmBusy(vm) || vm.cra1CertificationState !== 'ready' || !vm.checkedVlue) return Promise.resolve();
          vm._cra1CertificationSubmit = true; vm.configLoading = true;
          return vm.getConfig().then(function (data) {
            if (!data || vm._isDestroyed) return;
            var order = data.order;
            if (vm.statusArr.includes(order.status)) return;
            if (order.status === 'Unpaid') { vm.$refs.payDialog.showPayDialog(order.id); return; }
            if (!order.id && Number(data.pay) === 1) return root.apiCertificationOrder({name: vm.checkedVlue, type: vm.authenticationType === '1' ? 'person' : 'company'}).then(function (response) {
              var id = response && response.data && response.data.data && response.data.data.order_id;
              if (!id) throw new Error('unavailable');
              if (!vm._isDestroyed) vm.$refs.payDialog.showPayDialog(id);
            });
            root.location.href = (vm.authenticationType === '1' ? 'authentication_person.htm' : 'authentication_company.htm') + '?name=' + encodeURIComponent(vm.checkedVlue);
          }).catch(function (failure) { error(vm, failure); }).finally(function () { vm._cra1CertificationSubmit = false; vm.configLoading = false; });
        },
      });
    }
    if (name === 'IdcsmartSubAccount' && view === 'addChildAccount' && methods.getProjectList) {
      this.$options.methods = Object.assign({}, methods, {getProjectList: function () {
        // This optional plugin is absent on many V10 installations. A leftover
        // /project call otherwise returns HTML and rejects the entire form read.
        if (!enabled('IdcsmartProject')) { this.projectList = []; return Promise.resolve(); }
        var vm = this;
        return read('/project').then(function (data) { vm.projectList = data.list || []; })
          .catch(function (failure) { vm.projectList = []; error(vm, failure); });
      }});
    }
    if (name === 'IdcsmartRecommend' && view === 'recommend' && methods.getPromoterInfo) {
      this.$options.methods = Object.assign({}, methods, {
        getPromoterInfo: function () {
          var vm = this, generation = (vm._cra1PromoterGeneration || 0) + 1;
          vm._cra1PromoterGeneration = generation; vm.recProLoading = true;
          vm._cra1PromoterRead = read('/recommend/promoter').then(function (data) {
            if (vm._isDestroyed || vm._cra1PromoterGeneration !== generation) return false;
            vm.promoterData = data.promoter || {};
            vm.ruler.withdrawable_amount = vm.promoterData.withdrawable_amount;
            vm.isOpen = !!vm.promoterData.url;
            if (!vm.isOpen) { vm.recommendProducts = []; vm.systemUrlData = []; vm.customerUrlData = []; }
            return vm.isOpen;
          }).catch(function (failure) { vm.isOpen = false; error(vm, failure); return false; });
          return vm._cra1PromoterRead.then(function (open) {
            if (!open) return;
            return read('/recommend/products').then(function (data) {
              if (vm._cra1PromoterGeneration === generation) vm.recommendProducts = data.products || [];
            }).catch(function (failure) { error(vm, failure); });
          }).finally(function () { if (vm._cra1PromoterGeneration === generation) vm.recProLoading = false; });
        },
        getSystemUrl: function () {
          var vm = this, pending = vm._cra1PromoterRead;
          if (!pending) { vm.getPromoterInfo(); pending = vm._cra1PromoterRead; }
          return pending.then(function (open) {
            if (!open) return;
            return read('/recommend/promoter/system_url').then(function (data) {
              vm.systemUrlData = data.system_url || []; vm.urlData.system_url = vm.systemUrlData[0] || '';
            });
          }).catch(function (failure) { error(vm, failure); });
        },
        getCustomerUrl: function () {
          var vm = this, pending = vm._cra1PromoterRead;
          if (!pending) { vm.getPromoterInfo(); pending = vm._cra1PromoterRead; }
          return pending.then(function (open) {
            if (!open) return;
            return read('/recommend/promoter/url').then(function (data) { vm.customerUrlData = data.list || []; });
          }).catch(function (failure) { error(vm, failure); });
        },
        getDescription: function () {
          var vm = this;
          return read('/recommend/description').then(function (data) { vm.descriptionData = data; })
            .catch(function (failure) { error(vm, failure); });
        },
      });
    }
    if (name === 'ClientCare' && view === 'msgDetail' && methods.getMsgDetail) {
      this.$options.methods = Object.assign({}, methods, {getMsgDetail: function () {
        var vm = this;
        return read('/client_care/mail/' + encodeURIComponent(vm.id)).then(function (data) { vm.msgDetail = data.mail || {}; })
          .catch(function (failure) { error(vm, failure); });
      }});
    }
  }, mounted: function () {
    var vm = this;
    if (!vm.$options.parent && name === 'IdcsmartCertification' && view === 'authentication_select') {
      // Native templates do not render these additional state fields. Watch
      // them explicitly so a rejected read also updates the accessible status.
      vm.$watch(function () { return [vm.cra1CertificationState, vm.cra1CertificationConfig, vm.checkedVlue, vm.configLoading].join(':'); }, function () {
        vm.$nextTick(function () { if (!vm._isDestroyed) certificationStatus(vm); });
      }, {immediate: true});
    }
    if (!vm.$options.parent && name === 'IdcsmartTicket' && view === 'ticketDetails') {
      vm.$watch('cra1TicketState', function () {
        vm.$nextTick(function () { if (!vm._isDestroyed) ticketStatus(vm); });
      }, {immediate: true});
    }
  }, updated: function () {
    if (!this.$options.parent && name === 'IdcsmartCertification' && view === 'authentication_select') certificationStatus(this);
    if (!this.$options.parent && name === 'IdcsmartTicket' && view === 'ticketDetails') ticketStatus(this);
  }, beforeDestroy: function () {
    if (!this.$options.parent && name === 'IdcsmartCertification' && view === 'authentication_select') { this._cra1CertificationRead = null; this._cra1CertificationConfigRead = null; }
    if (!this.$options.parent && name === 'IdcsmartTicket' && view === 'ticketDetails') { this._cra1TicketRead = null; if (this._cra1TicketTimer) root.clearInterval(this._cra1TicketTimer); }
  }});
  function vmBusy(vm) { return vm._cra1CertificationSubmit || vm.configLoading || vm.cra1CertificationState === 'loading' || vm.cra1CertificationState === 'error'; }

  if (name !== 'IdcsmartAnnouncement' || !['source', 'news_detail'].includes(view)) return;
  root.Vue.component('cra1-announcement-page', {
    props: {pluginId: {type: Number, required: true}},
    data: function () { return {detail: view === 'news_detail', categories: [], categoriesLoading: false, categoriesFailure: '', category: '', keywords: '', items: [], total: 0, page: 1, limit: 10, loading: true, failure: '', article: null}; },
    computed: {
      base: function () { return '/plugin/' + this.pluginId + '/'; },
      pages: function () { return Math.max(1, Math.ceil(this.total / this.limit)); },
      content: function () { return articleHtml(this.article && this.article.content); },
      attachments: function () { return ((this.article && this.article.attachment) || []).map(url).filter(Boolean); },
    },
    created: function () {
      if (this.detail) this.load();
      else {
        this.category = new URLSearchParams(root.location.search).get('category') || '';
        this.load();
        this.loadCategories();
      }
    },
    beforeDestroy: function () { this._cra1Read = null; this._cra1CategoryRead = null; },
    methods: {
      date: function (time) { var d = new Date(Number(time) * 1000); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('zh-CN') : ''; },
      href: function (id) { return this.base + 'news_detail.htm?id=' + encodeURIComponent(id); },
      select: function (id) { this.category = String(id); this.page = 1; this.load(); },
      search: function () { this.page = 1; this.load(); },
      paginate: function (offset) { this.page = Math.max(1, Math.min(this.pages, this.page + offset)); this.load(); },
      loadCategories: function () {
        var vm = this, ticket = {};
        vm._cra1CategoryRead = ticket; vm.categoriesLoading = true; vm.categoriesFailure = '';
        return read('/announcement/type').then(function (data) {
          if (vm._cra1CategoryRead !== ticket) return;
          if (!data || !Array.isArray(data.list)) throw new Error('unavailable');
          vm.categories = data.list;
        }).catch(function () {
          if (vm._cra1CategoryRead === ticket) vm.categoriesFailure = '分类暂时无法加载，可先查看全部公告。';
        }).finally(function () { if (vm._cra1CategoryRead === ticket) vm.categoriesLoading = false; });
      },
      load: function () {
        var vm = this, ticket = {};
        vm._cra1Read = ticket; vm.loading = true; vm.failure = '';
        var id = new URLSearchParams(root.location.search).get('id');
        if (vm.detail && !/^[1-9]\d*$/.test(id || '')) { vm.article = null; vm.loading = false; return Promise.resolve(); }
        var endpoint = vm.detail ? '/announcement/' + id : '/announcement';
        return read(endpoint, vm.detail ? {} : {page: vm.page, limit: vm.limit, orderby: 'id', sort: 'desc', keywords: vm.keywords, addon_idcsmart_announcement_type_id: vm.category})
          .then(function (data) {
            if (vm._cra1Read !== ticket) return;
            if (vm.detail) {
              vm.article = data.announcement && data.announcement.id ? data.announcement : null;
              if (vm.article) root.document.title = vm.article.title + ' - ' + (shared.Runtime.common().website_name || '公告中心');
            } else {
              if (!Array.isArray(data.list)) throw new Error('unavailable');
              vm.items = data.list; vm.total = Number(data.count) || 0;
            }
          }).catch(function (failure) { if (vm._cra1Read === ticket) vm.failure = vm.detail ? '暂时无法读取这篇公告。' : '暂时无法读取公告列表。'; })
          .finally(function () { if (vm._cra1Read === ticket) vm.loading = false; });
      },
    },
    template: `<section class="cra1-articles" aria-label="公告中心" :aria-busy="String(loading)">
      <header class="cra1-articles__heading"><div><h1>{{detail ? '公告详情' : '公告中心'}}</h1><p v-if="!detail">了解最新动态与服务公告</p></div><a v-if="detail" :href="base+'source.htm'" class="cui-button cui-button--outline">返回公告列表</a></header>
      <template v-if="!detail"><form class="cra1-articles__search" @submit.prevent="search"><input class="cui-input" v-model="keywords" type="search" maxlength="100" placeholder="搜索公告" aria-label="搜索公告"><button class="cui-button cui-button--primary" type="submit">搜索</button></form>
        <nav class="cra1-articles__categories" aria-label="公告分类" :aria-busy="String(categoriesLoading)"><button type="button" :aria-current="category===''?'true':null" @click="select('')">全部公告</button><button type="button" v-for="item in categories" :key="item.id" :aria-current="category===String(item.id)?'true':null" @click="select(item.id)">{{item.name}}</button><span v-if="categoriesFailure" class="cra1-articles__category-status" role="status">{{categoriesFailure}} <button type="button" @click="loadCategories">重试分类</button></span></nav>
      </template>
      <div v-if="failure" class="cra1-articles__empty" role="alert"><p>{{failure}}</p><button type="button" class="cui-button cui-button--outline" @click="load">重新加载公告</button></div>
      <p v-else-if="loading" class="cra1-articles__empty" role="status">正在加载公告…</p>
      <template v-else-if="detail"><article v-if="article" class="cui-card cra1-articles__detail"><h2>{{article.title}}</h2><div class="cra1-articles__meta"><span>{{article.type}}</span><time>{{date(article.create_time)}}</time></div><div class="cra1-articles__body" v-html="content"></div><div v-if="attachments.length" class="cra1-articles__attachments"><h3>附件</h3><a v-for="(file,index) in attachments" :key="file" :href="file" target="_blank" rel="noopener noreferrer">下载附件 {{index+1}}</a></div><nav class="cra1-articles__adjacent" aria-label="相邻公告"><a v-if="article.prev && article.prev.id" :href="href(article.prev.id)">上一篇：{{article.prev.title}}</a><a v-if="article.next && article.next.id" :href="href(article.next.id)">下一篇：{{article.next.title}}</a></nav></article><p v-else class="cra1-articles__empty">该公告不存在或已下架。</p></template>
      <template v-else><ul v-if="items.length" class="cra1-articles__list cui-card"><li v-for="item in items" :key="item.id"><a :href="href(item.id)"><span>{{item.title}}</span><time>{{date(item.create_time)}}</time><span aria-hidden="true">→</span></a></li></ul><p v-else class="cra1-articles__empty">暂无符合条件的公告。</p><nav v-if="total>limit" class="cra1-articles__pagination" aria-label="公告分页"><button type="button" class="cui-button cui-button--outline" :disabled="page<=1" @click="paginate(-1)">上一页</button><span aria-live="polite">{{page}} / {{pages}}</span><button type="button" class="cui-button cui-button--outline" :disabled="page>=pages" @click="paginate(1)">下一页</button></nav></template>
    </section>`,
  });
})(window);
