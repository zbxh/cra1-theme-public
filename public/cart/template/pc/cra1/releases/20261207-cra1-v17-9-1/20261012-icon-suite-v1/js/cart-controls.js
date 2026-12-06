/* Render the same cart heading icon in catalogues and module forms. */
(function (window) {
  'use strict';
  const Vue = window.Vue;
  if (!Vue || window.CRA1CartGlyph) return;
  const paths = {
    image: '<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8M12 17v4m-5-9 3-3-3-3m6 6h4"/>',
    storage: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/>',
    network: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>',
    security: '<path d="m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6z"/><path d="m8 12 3 3 5-6"/>',
    finance: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18M7 15h3M15 15h2"/>',
    options: '<path d="M4 6h4m4 0h8M4 12h10m4 0h2M4 18h2m4 0h10"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    product: '<path d="m12 3 9 5-9 5-9-5zM3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"/>',
    basic: '<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 1v5m6-5v5M9 18v5m6-5v5M1 9h5m-5 6h5M18 9h5m-5 6h5"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>'
  };
  function glyph(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.basic) + '</svg>';
  }
  const headingKinds = {
    category_primary:'product', category_secondary:'product', product_model:'product',
    config_method:'options', billing_cycle:'finance', basic:'basic', package:'product',
    instance:'basic', model:'product', image:'image', storage:'storage', network:'network',
    security:'security', other:'options', option:'options', price:'finance'
  };
  // Vue observes the shared state, including when the snapshot arrives after a
  // server-module template was mounted. Embedded pages get the same snapshot.
  const headingState = Vue.observable({icons:{},styles:{},meta:{}});
  function setHeadingSnapshot(snapshot) {
    const icons=snapshot && snapshot.content && snapshot.content.goodslist && snapshot.content.goodslist.heading_icons;
    headingState.icons=icons && typeof icons === 'object' && !Array.isArray(icons) ? icons : {};
    const goods=snapshot && snapshot.content && snapshot.content.goodslist || {};headingState.styles=goods.heading_icon_styles || {};headingState.meta=goods.heading_icon_meta || {};
  }
  setHeadingSnapshot(window.__CRA1_CART_SNAPSHOT__);
  if (window.__CRA1_CART_SNAPSHOT_PROMISE__) window.__CRA1_CART_SNAPSHOT_PROMISE__.then(setHeadingSnapshot);
  function safeIconUrl(value) {
    if (typeof value !== 'string' || /[\s<>"'\\]/.test(value)) return '';
    return /^(?:https?:\/\/[^/]+\/|\/(?!\/)[^?#]*\.(?:svg|png|jpe?g|webp|gif|ico)(?:[?#]|$))/i.test(value) ? value : '';
  }
  Vue.component('cra1-cart-heading-icon', {
    props: ['label', 'kind', 'iconId'],
    data() { return {failedUrl:''}; },
    computed: {
      name() {
        if (headingKinds[this.iconId]) return headingKinds[this.iconId];
        if (this.kind) return this.kind;
        const text = String(this.label || '');
        if (/镜像|系统|image/i.test(text)) return 'image';
        if (/存储|磁盘|storage/i.test(text)) return 'storage';
        if (/网络|线路|带宽|network/i.test(text)) return 'network';
        if (/安全|密码|登录|security/i.test(text)) return 'security';
        if (/价格|费用|支付|计费|财务|订单|price|bill/i.test(text)) return 'finance';
        if (/选配|其他|自定义|option/i.test(text)) return 'options';
        if (/产品|型号|套餐|product|package/i.test(text)) return 'product';
        return 'basic';
      },
      tone() { return this.name === 'finance' ? 'finance' : this.name === 'security' ? 'security' : 'compute'; },
      customUrl() { return safeIconUrl(headingState.icons[this.iconId]); },
      iconStyle() { return window.CRA1Shared && window.CRA1Shared.IconStyle ? window.CRA1Shared.IconStyle.vars(headingState.styles[this.iconId],true) : {}; }
    },
    render(h) {
      const attrs={'data-cui-icon-tone':this.tone,'data-cart-heading':this.iconId || '', 'aria-hidden':'true'};
      if(headingState.styles[this.iconId])attrs['data-cui-icon-style']='1';
      const style=this.iconStyle;
      if (this.customUrl && this.failedUrl !== this.customUrl) {
        return h('span', {class:'cl-heading-icon cui-business-icon cui-business-icon--tile',attrs,style}, [
          headingState.meta[this.iconId] && headingState.meta[this.iconId].colorable ? h('span',{class:'cui-icon-mask',style:{'--cui-icon-url':'url("'+this.customUrl+'")'}}) : h('img',{attrs:{src:this.customUrl,alt:'',decoding:'async'},on:{error:()=>{this.failedUrl=this.customUrl;}}})
        ]);
      }
      return h('span', {class:'cl-heading-icon cui-business-icon cui-business-icon--tile',attrs,style,domProps:{innerHTML:glyph(this.name)}});
    }
  });
  window.CRA1CartGlyph = glyph;
})(window);

/**
 * CRA1 cart presentation adapter. The server module remains the owner of
 * available configurations, restrictions, quotes and checkout. No plugin file
 * or stored configuration is changed by this adapter.
 */
(function (window) {
  'use strict';
  if (!window.Vue || window.CRA1CartControls) return;
  const Vue = window.Vue;
  const copy = value => JSON.parse(JSON.stringify(value));
  const same = (a, b) => String(a == null ? '' : a) === String(b == null ? '' : b);
  const quoteBatches = new WeakMap();
  const cloudFormSelector = '.main-card.mf-cloud, .m-cloud-m';
  const cloudSetupReads = new WeakMap();

  // Use the same image-family test as mf_cloud's checkout formatter (formatSwitch).
  function windowsImage(imageName) {
    return String(imageName || '').includes('Win');
  }
  Vue.prototype.$coPortCaption = function (caption) {
    const label = String(caption || '');
    const stock = label.match(/^SSH(端口|\s?Port)(?:设置|設定| Settings?)?$/i);
    if (!stock) return label;
    return (windowsImage(this.imageName) ? 'RDP' : 'SSH') + (stock[1] === '端口' ? '端口' : ' Port');
  };
  Vue.prototype.$coDefaultPort = function (label) {
    return label + (/[\u3400-\u9fff]/.test(label) ? '：' : ': ') + (windowsImage(this.imageName) ? 3389 : 22);
  };

  const failedCloudSetup = new WeakSet();

  // The region control in the shell can be used before Vue has mounted.
  // Apply its final choice through the same native package/line/image loader.
  function followInitialRegion(owner, start) {
    const native = owner.handlerFast;
    owner.handlerFast = async function initialRegion(...args) {
      const revision = owner.configRequestId;
      let selected, result;
      do {
        selected = start.region;
        if (selected) {
          const country = owner.dataList.find(row => String(row.id) === selected.countryId);
          const city = country?.city.find(row => row.name === selected.city);
          if (city) {
            owner.country = String(country.id);
            owner.countryName = country.name;
            owner.city = city.name;
            owner.cloudIndex = 0;
          }
        }
        result = await native.apply(owner,args);
      } while (!owner._isDestroyed && revision === owner.configRequestId && owner.activeName === 'fast' && start.region !== selected);
      return result;
    };
    return () => { owner.handlerFast = native; };
  }

  // The native cloud module replaces its form values during the first getConfig.
  // Keep the form laid out but unavailable until all initial reads (including
  // a switch from recommended to custom configuration) have settled.
  Vue.directive('cra1-cloud-setup', {
    bind(element, binding, vnode) {
      const owner = vnode.context;
      const load = owner.getConfig;
      if (typeof load !== 'function') return;
      const pending = new Set();
      const visibility = element.style.visibility;
      cloudSetupReads.set(element, pending);
      const start = window.__CART_EMBED__?.cloudStart;
      const restoreRegion = start && !owner.isUpdate && typeof owner.handlerFast === 'function' && 'configReady' in owner
        ? followInitialRegion(owner,start) : null;
      owner.getConfig = function initialConfig(...args) {
        const request = load.apply(this, args);
        if (!request || typeof request.then !== 'function') {
          if (!pending.size && owner.getConfig === initialConfig) owner.getConfig = load;
          return request;
        }
        pending.add(request);
        element.style.visibility = 'hidden';
        const finish = () => {
          pending.delete(request);
          if (pending.size) return;
          if (restoreRegion) {
            restoreRegion();
            start.regionSettled = true;
            start.finishRegion?.();
            if (!owner.configReady && !owner._isDestroyed && !(owner.baseConfig?.only_sale_recommend_config === 1 &&
                owner.dataList?.length && !owner.recommendList?.length)) failedCloudSetup.add(element);
          }
          element.style.visibility = visibility;
          if (owner.getConfig === initialConfig) owner.getConfig = load;
        };
        request.then(finish, finish);
        return request;
      };
    }
  });

  async function waitForInitialSetup(host) {
    const form = host.querySelector(cloudFormSelector);
    const pending = cloudSetupReads.get(form);
    while (pending && pending.size) await Promise.allSettled(Array.from(pending));
    if (failedCloudSetup.has(form)) throw new Error('商品规格暂时无法读取');
    const presentation = requireInitialFields();
    if (presentation) {
      await presentation;
      await Vue.nextTick();
    }
  }

  function requireInitialFields() {
    const fields = Vue.prototype.$cra1InitialForm;
    if (!fields || fields.visible) return;
    // Let the native price request start while it has the fully initialized
    // model. A slow or missing price must never keep the form off screen.
    return new Promise(resolve => {
      let timer;
      function reveal() {
        clearTimeout(timer);
        window.removeEventListener('cra1:cloud-quote',reveal);
        fields.visible = true;
        resolve();
      }
      if (window.__CART_EMBED__.quoteStarted) return reveal();
      window.addEventListener('cra1:cloud-quote',reveal,{once:true});
      timer = setTimeout(reveal,320);
    });
  }

  function updateDisk(owner,target,value) {
    let batch=quoteBatches.get(owner);
    const schedule=!batch;
    if (!batch) {
      batch={quote:owner.getCycleList,disks:new Map()};
      quoteBatches.set(owner,batch);
      owner.getCycleList=function () {};
    }
    const desired=copy(value);
    batch.disks.set(target,desired);
    Object.keys(desired).forEach(key=>owner.$set(target,key,desired[key]));
    if (schedule) {
      // Register only after Vue has queued its type watcher. Otherwise the
      // restoration could run before the module's capacity reset.
      owner.$nextTick(()=>{
        batch.disks.forEach((desired,disk)=>Object.keys(desired).forEach(key=>owner.$set(disk,key,desired[key])));
        owner.$nextTick(()=>{
          owner.getCycleList=batch.quote;
          quoteBatches.delete(owner);
          if (!owner._isDestroyed) batch.quote.call(owner);
        });
      });
    }
  }
  const glyph = window.CRA1CartGlyph;

  // Evaluate the original restriction calculation against a private parameter
  // copy. This lets a modal change type/capacity without touching the quote VM.
  function shadowOwner(owner, index, value) {
    const shadow = Object.create(owner);
    const params = copy(owner.params);
    if (index === 0) params.system_disk = copy(value);
    else params.data_disk[index - 1] = copy(value);
    Object.defineProperties(shadow, {
      params: {value:params, writable:true},
      systemDiskTip: {value:'', writable:true},
      $nextTick: {value:fn => { if (fn) fn.call(shadow); }}
    });
    return shadow;
  }
  function diskContract(owner, index, value) {
    const gift = index === 1 && Number(owner.baseConfig.free_disk_switch) === 1;
    const source = index === 0 ? owner.systemDiskList : owner.dataDiskList;
    const type = (source[0] || {}).type || 'radio';
    const types = gift
      ? [{value:owner.baseConfig.free_disk_type, label:owner.baseConfig.free_disk_type || '默认类型'}]
      : (index === 0 ? owner.systemType : owner.dataType) || [];
    let allowed = [];
    if (index === 0) {
      const shadow = shadowOwner(owner, index, value);
      const def = owner.$options.computed.calcSystemDiskList;
      allowed = (typeof def === 'function' ? def : def.get).call(shadow) || [];
    } else if (type === 'radio') {
      allowed = gift ? owner.calcDataSelect : (owner.dataNumObj[value.disk_type] || []);
    } else {
      allowed = (owner.dataRangArr[value.disk_type] || []).slice();
      if (gift) {
        const floor = Number(owner.baseConfig.free_disk_size);
        allowed = allowed.filter(n => Number(n) >= floor);
        if (!allowed.some(n => Number(n) === floor)) allowed.unshift(floor);
      }
    }
    // All capacities originate in the module's allowed list. The index slider
    // skips forbidden gaps; step alignment uses exactly the module's diskStep.
    let values = allowed.map(item => Number(typeof item === 'object' ? item.value : item)).filter(Number.isFinite);
    if (type !== 'radio') {
      const step = Number(owner.diskStep);
      const aligned = step > 0 ? values.filter(n => n % step === 0) : values;
      values = aligned.length ? aligned : values.slice(0, 1);
      if (gift && !values.includes(Number(owner.baseConfig.free_disk_size))) values.unshift(Number(owner.baseConfig.free_disk_size));
    }
    values = [...new Set(values)].sort((a,b) => a-b);
    const matched = (source || []).find(item => same(item.other_config.disk_type, value.disk_type) &&
      (item.type === 'radio' ? Number(item.value) === Number(value.size) : Number(value.size) >= Number(item.min_value) && Number(value.size) <= Number(item.max_value)));
    const limits = gift ? [] : ((matched && matched.disk_limit) || []).map(item => ({
      id:item.id,
      label:(owner.lang.disk_limit_read_bytes || '读写速度')+'：'+item.read_bytes+'/'+item.write_bytes+' MB/s · IOPS '+item.read_iops+'/'+item.write_iops
    }));
    return {type, types, values, limits, gift};
  }
  function nearest(values, value) {
    return values.reduce((best,n) => Math.abs(n-value) < Math.abs(best-value) ? n : best, values[0]);
  }
  Vue.component('cra1-cart-disk-fields', {
    props: ['owner', 'index', 'value', 'autoCorrect'],
    data() { return {rawSize:String(this.value.size), slideSize:Number(this.value.size)}; },
    computed: {
      contract() { return diskContract(this.owner, this.index, this.value); },
      sliderIndex() { return Math.max(0,this.contract.values.indexOf(this.slideSize)); },
      minimum() { return this.contract.values[0]; },
      maximum() { return this.contract.values[this.contract.values.length-1]; },
      fixedType() {
        const type = this.contract.types[0];
        return type && type.label && type.label !== this.owner.lang.mf_no ? type.label : this.value.disk_type || '默认类型';
      },
      fill() { return this.contract.values.length > 1 ? this.sliderIndex/(this.contract.values.length-1)*100 : 0; }
    },
    watch: {
      'value.size'(size) { this.rawSize=String(size); this.slideSize=Number(size); },
      contract(contract) {
        // Original computed fields also reconciled capacities after CPU,
        // region or image restrictions changed. Keep that behavior for the
        // live disk, while a modal's private draft never edits the owner.
        if (!this.autoCorrect || this.owner.activeName !== 'custom' || !contract.values.length) return;
        const value=Object.assign({},this.value);
        value.size=nearest(contract.values,Number(value.size));
        const limits=diskContract(this.owner,this.index,value).limits;
        if (value.disk_limit_id && !limits.some(item=>same(item.id,value.disk_limit_id))) value.disk_limit_id='';
        if (Number(value.size)!==Number(this.value.size) || !same(value.disk_limit_id,this.value.disk_limit_id)) this.emit(value);
      }
    },
    methods: {
      emit(value) { this.$emit('change',value); },
      changeType(event) {
        const option=this.contract.types.find(item => same(item.value,event.target.value));
        if (!option) return;
        const value=Object.assign({},this.value,{disk_type:option.value,disk_limit_id:''});
        const contract=diskContract(this.owner,this.index,value);
        value.size=contract.values[0];
        if (value.size === undefined) return;
        this.emit(value);
      },
      capacity(size) {
        const n=Number(size), values=this.contract.values;
        if (!values.length || !Number.isFinite(n)) { this.rawSize=String(this.value.size); return; }
        const value=Object.assign({},this.value,{size:nearest(values,n)});
        const limits=diskContract(this.owner,this.index,value).limits;
        if (!limits.some(item=>same(item.id,value.disk_limit_id))) value.disk_limit_id='';
        this.rawSize=String(value.size); this.slideSize=value.size;
        this.emit(value);
      },
      slide(event) {
        this.slideSize=this.contract.values[Number(event.target.value)];
        this.rawSize=String(this.slideSize);
      },
      bump(direction) {
        const values=this.contract.values;
        const current=Math.max(0,values.indexOf(Number(this.value.size)));
        this.capacity(values[Math.max(0,Math.min(values.length-1,current+direction))]);
      },
      performance(event) {
        const option=this.contract.limits.find(item=>same(item.id,event.target.value));
        this.emit(Object.assign({},this.value,{disk_limit_id:option ? option.id : ''}));
      }
    },
    template: '<div class="cl-cart-disk-fields">'+
      '<div class="cl-cart-field-row"><span>磁盘类型</span><span v-if="contract.gift || contract.types.length < 2" class="cl-cart-type-value">{{fixedType}}</span><span v-else class="cl-cart-select-wrap"><select :value="value.disk_type" @change="changeType" aria-label="磁盘类型"><option v-for="type in contract.types" :key="type.value" :value="type.value">{{type.label && type.label !== owner.lang.mf_no ? type.label : type.value || "默认类型"}}</option></select></span></div>'+
      '<div class="cl-cart-capacity" v-if="contract.values.length">'+
        '<div class="cl-cart-capacity-head"><span>容量</span>'+
          '<div class="cl-cart-number" v-if="contract.type !== \'radio\'"><button type="button" @click="bump(-1)" :disabled="Number(value.size) <= minimum" aria-label="减少容量">−</button><input type="number" inputmode="numeric" :min="minimum" :max="maximum" step="any" v-model="rawSize" @change="capacity(rawSize)" @keydown.enter.prevent="capacity(rawSize)" aria-label="磁盘容量 GB"><span>GB</span><button type="button" @click="bump(1)" :disabled="Number(value.size) >= maximum" aria-label="增加容量">+</button></div>'+
        '</div>'+
        '<div class="cl-cart-fixed-grid" v-if="contract.type === \'radio\'" role="group" aria-label="可选容量"><button type="button" v-for="size in contract.values" :key="size" :aria-pressed="Number(value.size) === size ? \'true\' : \'false\'" @click="capacity(size)"><strong>{{size}}</strong> <small>GB</small></button></div>'+
        '<template v-else><input class="cl-cart-range" type="range" min="0" :max="Math.max(0,contract.values.length-1)" step="1" :value="sliderIndex" @input="slide" @change="capacity(slideSize)" :disabled="contract.values.length < 2" :style="{\'--range-fill\':fill+\'%\'}" aria-label="调整磁盘容量" :aria-valuetext="slideSize+\' GB\'"><div class="cl-cart-range-labels"><span>{{minimum}} GB</span><span>{{maximum}} GB</span></div></template>'+
      '</div><p class="cl-cart-empty" v-else>当前组合暂无可选容量，请调整其他配置。</p>'+
      '<label class="cl-cart-field-row cl-cart-performance" v-if="contract.limits.length"><span>性能</span><span class="cl-cart-select-wrap"><select :value="value.disk_limit_id || \'\'" @change="performance" aria-label="磁盘性能"><option value="">默认性能</option><option v-for="limit in contract.limits" :key="limit.id" :value="limit.id">{{limit.label}}</option></select></span></label>'+
    '</div>'
  });
  Vue.component('cra1-cart-storage', {
    props: ['owner'],
    data() { return {draft:null,editIndex:-1,baseline:null,dialogError:'',mobile:false,returnFocus:null}; },
    computed: {
      rows() { return this.owner.storeList || []; },
      canAdd() { return this.rows.length < Number(this.owner.baseConfig.disk_limit_num)+1 && this.owner.dataDiskList.length > 0; },
      remaining() { return Math.max(0,Number(this.owner.baseConfig.disk_limit_num)+1-this.rows.length); }
    },
    mounted() { this.mobile=this.owner.$el.classList.contains('m-cloud-m'); },
    beforeDestroy() { this.close(); },
    methods: {
      value(index) { return index === 0 ? this.owner.params.system_disk : this.owner.params.data_disk[index-1]; },
      name(index) { return index === 0 ? '系统盘' : this.isGift(index) ? '赠送数据盘' : '数据盘 '+(index-(Number(this.owner.baseConfig.free_disk_switch) === 1 ? 1 : 0)); },
      isGift(index) { return index === 1 && Number(this.owner.baseConfig.free_disk_switch) === 1; },
      typeLabel(index) {
        const value=this.value(index), types=index === 0 ? this.owner.systemType : this.owner.dataType;
        const type=(types || []).find(item=>same(item.value,value.disk_type));
        return (type && type.label && type.label !== this.owner.lang.mf_no ? type.label : value.disk_type) || '默认类型';
      },
      remove(index) { if (index > 0 && !this.isGift(index)) { this.close(); this.owner.delDataDisk(index); } },
      commit(index,value) {
        const target=this.value(index);
        if (!target) return false;
        const contract=diskContract(this.owner,index,value);
        if (!contract.types.some(item=>same(item.value,value.disk_type)) || !contract.values.includes(Number(value.size))) return false;
        if (value.disk_limit_id && !contract.limits.some(item=>same(item.id,value.disk_limit_id))) return false;
        // One synchronous update: no type handler may reset a newly chosen
        // capacity, and the quote receives the complete disk together.
        // The module watches system type and resets its capacity on the next
        // Vue tick. Coalesce that intermediate quote, then restore the user's
        // validated capacity/performance before issuing one complete quote.
        updateDisk(this.owner,target,value);
        const row=this.rows[index];
        if (row) {
          this.owner.$set(row,'disk_type',target.disk_type);
          this.owner.$set(row,'size',target.size);
          this.owner.$set(row,'disk_text',this.typeLabel(index));
          if (contract.values.length) {
            this.owner.$set(row,'min',contract.values[0]);
            this.owner.$set(row,'max',contract.values[contract.values.length-1]);
          }
        }
        return true;
      },
      open(index,event) {
        this.editIndex=index; this.draft=copy(this.value(index)); this.baseline=JSON.stringify(this.value(index)); this.dialogError='';
        this.returnFocus=event.currentTarget;
        this.$nextTick(()=>this.$refs.dialog.showModal());
      },
      close() {
        if (this.$refs.dialog && this.$refs.dialog.open) this.$refs.dialog.close();
        this.draft=null; this.editIndex=-1; this.dialogError='';
        const button=this.returnFocus; this.returnFocus=null;
        if (button && button.isConnected) button.focus({preventScroll:true});
      },
      apply() {
        if (this.editIndex < 0) return;
        if (JSON.stringify(this.value(this.editIndex)) !== this.baseline) {
          this.dialogError='配置已更新，请取消后重新打开。'; return;
        }
        if (!this.commit(this.editIndex,this.draft)) { this.dialogError='此容量或性能当前不可选，请重新选择。'; return; }
        this.close();
      }
    },
    template: '<section class="cl-cart-controls cl-cart-storage" :data-mobile="mobile ? \'true\' : \'false\'">'+
      '<h3 class="cl-config-heading cl-cart-section-heading"><cra1-cart-heading-icon label="存储配置" icon-id="storage"></cra1-cart-heading-icon><span>存储配置</span></h3>'+
      '<div class="cl-cart-disk-grid"><article data-cui-edge="hover" class="cl-cart-disk-card" v-for="(row,index) in rows" :key="index" :data-kind="index === 0 ? \'system\' : \'data\'">'+
        '<div class="cl-cart-disk-heading"><span class="cl-cart-disk-symbol" aria-hidden="true">'+glyph('storage')+'</span><div class="cl-cart-disk-name"><h4><span>{{name(index)}}</span><span class="cl-cart-required" v-if="index === 0">必需</span><span class="cl-cart-required" v-else-if="isGift(index)">赠送</span></h4></div><button v-if="index > 0 && !isGift(index)" type="button" class="cl-cart-disk-remove" @click="remove(index)" :aria-label="\'删除\'+name(index)">'+glyph('trash')+'</button></div>'+
        '<div class="cl-cart-disk-compact"><strong>{{value(index).size}} <small>GB</small></strong><span>{{typeLabel(index)}}</span><button type="button" @click="open(index,$event)">调整</button></div>'+
        '<cra1-cart-disk-fields class="cl-cart-desktop-fields" :owner="owner" :index="index" :value="value(index)" :auto-correct="true" @change="commit(index,$event)"></cra1-cart-disk-fields>'+
      '</article></div>'+
      '<button class="cl-cart-add-disk" type="button" v-if="canAdd" @click="owner.addDataDisk()">'+glyph('plus')+'<span>添加数据盘</span><small>还可添加 {{remaining}} 块</small></button>'+
      '<dialog class="cl-cart-disk-dialog" ref="dialog" @cancel.prevent="close" aria-labelledby="cl-cart-disk-dialog-title">'+
        '<div class="cl-cart-dialog-heading"><h3 id="cl-cart-disk-dialog-title">{{editIndex >= 0 ? \'调整\'+name(editIndex) : \'调整磁盘\'}}</h3><button type="button" @click="close" aria-label="关闭">'+glyph('close')+'</button></div>'+
        '<div class="cl-cart-dialog-body" v-if="draft"><cra1-cart-disk-fields :owner="owner" :index="editIndex" :value="draft" @change="draft=$event"></cra1-cart-disk-fields><p class="cl-cart-error" v-if="dialogError" role="alert">{{dialogError}}</p></div>'+
        '<div class="cl-cart-dialog-actions"><button type="button" class="cui-button cui-button--outline" @click="close">取消</button><button type="button" class="cui-button cui-button--primary" @click="apply">应用</button></div>'+
      '</dialog>'+
    '</section>'
  });
  Vue.component('cra1-cart-images', {
    props: ['owner','scope'],
    mounted() { this.owner.isHide=false; },
    template: '<section class="cl-cart-controls cl-cart-images">'+
      '<h3 class="cl-config-heading cl-cart-section-heading"><cra1-cart-heading-icon label="镜像配置" icon-id="image"></cra1-cart-heading-icon><span>镜像配置</span></h3>'+
      '<div class="cl-cart-image-tabs" v-if="owner.marketImageCount > 0"><button type="button" :aria-pressed="owner.imageType === \'public\' ? \'true\' : \'false\'" @click="owner.imageType=\'public\'">{{owner.lang.public_image || \'公共镜像\'}}</button><button type="button" :aria-pressed="owner.imageType === \'market\' ? \'true\' : \'false\'" @click="owner.imageType=\'market\'">{{owner.lang.image_market || \'镜像市场\'}}</button></div>'+
      '<cra1-phone-images :owner="owner" module="mf_cloud" :scope="scope"></cra1-phone-images>'+
      '<p class="cl-cart-error" v-if="owner.showImage" role="alert">{{owner.lang.mf_tip6}}</p>'+
    '</section>'
  });
  function all(root,selector) {
    let result=[...root.querySelectorAll(selector)];
    root.querySelectorAll('template').forEach(node=>{result=result.concat(all(node.content,selector));});
    return result;
  }
  function profile(module) {
    return window.CRA1CartModules ? window.CRA1CartModules.profile(module) : '';
  }
  function transform(content, module) {
    // Unknown modules own their complete markup and bindings. Shared class
    // names or a borrowed stylesheet do not opt them into a native adapter.
    const kind=profile(module);
    if (typeof content !== 'string' || !kind) return content;
    try {
      const template=document.createElement('template'); template.innerHTML=content;
      const fragment=template.content;
      if (kind === 'cloud') {
        fragment.querySelector(cloudFormSelector)?.setAttribute('v-cra1-cloud-setup', '');
        for (const field of all(fragment, 'el-form-item,cl-picker,clm-input,cur-select')) {
          const caption = field.getAttribute(':label');
          if (caption === 'lang.ssh_port_setting' || caption === '`SSH${lang.common_cloud_label13}`') {
            field.setAttribute(':label', '$coPortCaption(' + caption + ')');
          }
          if (field.getAttribute('v-model') === 'ssh_port_type') {
            field.classList.add('co-port-picker');
            for (const attr of [':columns', ':text']) {
              const expression = field.getAttribute(attr);
              if (expression) field.setAttribute(attr, expression.replace(/\blang\.mf_no\b/g,'$coDefaultPort(lang.mf_no)'));
            }
          }
          if (field.matches('clm-input') && field.getAttribute('v-model.number') === 'params.port') field.classList.add('co-port-input');
        }
        for (const option of all(fragment, '.ssh-port-setting el-radio-button')) {
          if (option.getAttribute(':label') === '0' && option.textContent.trim() === '{{lang.mf_no}}') {
            option.classList.add('co-default-port');
            option.textContent = '{{$coDefaultPort(lang.mf_no)}}';
          }
        }
      }
      const cloud=kind==='cloud' && !!fragment.querySelector('link[href*="/mf_cloud/"]');
      if (cloud) {
        // The CRA1 phone fork names its duration collection cycleList; its
        // template still referenced an absent calcCycleList alias.
        if (fragment.querySelector('.m-cloud-m')) {
          all(fragment,'cl-picker').forEach(node=>{
            if (node.getAttribute(':columns') === 'calcCycleList') node.setAttribute(':columns','cycleList');
          });
          // The new private-draft dialog replaces this editor entirely. Its
          // old slot bindings would otherwise keep evaluating live disk
          // computations even though the old dialog can no longer be opened.
          all(fragment,'el-dialog').forEach(node=>{
            if (node.getAttribute(':visible.sync') === 'showSystemDisk') node.remove();
          });
        }
        all(fragment,'el-form-item.image,cl-picker').forEach(node=>{
          if (node.tagName.toLowerCase() === 'cl-picker' && node.getAttribute(':label') !== 'lang.cloud_menu_5') return;
          const replacement=document.createElement('cra1-cart-images');
          replacement.setAttribute(':owner','$root');
          node.replaceWith(replacement);
        });
        all(fragment,'el-form-item.store-item,.disk-detail').forEach(node=>{
          const target=node.classList.contains('disk-detail') ? node.closest('.clm-slider-field') : node;
          if (!target) return;
          const replacement=document.createElement('cra1-cart-storage');
          replacement.setAttribute(':owner','$root');
          target.replaceWith(replacement);
        });
      }
      if (window.CRA1PhoneOptions) window.CRA1PhoneOptions.adapt(fragment,kind,all);
      all(fragment,'.com-tit,.config-tit,.custom-label').forEach(node=>{
        if (node.querySelector('cra1-cart-heading-icon')) return;
        const text=node.innerHTML;
        const expression=text.match(/\{\{([^}]+)\}\}/);
        const icon=document.createElement('cra1-cart-heading-icon');
        const bindings={tabsTitle:'config_method',mf_bill_way:'billing_cycle',cycle:'billing_cycle',basic_config:'basic',package_config:'package',cloud_config:'instance',model_config:'model',cloud_menu_5:'image',system_config:'image',net_config:'network',security_group:'security',other_config:'other',option_name:'option'};
        const binding=expression && expression[1].match(/(?:lang\.|item\.)([a-z_]+)|\b(tabsTitle)\b/);
        const iconId=node.classList.contains('co-place-title') ? 'basic' : binding && bindings[binding[1] || binding[2]] || 'option';
        if (iconId === 'config_method' && node.nextElementSibling?.classList.contains('type-cards')) {
          node.classList.add('co-method-title');
        }
        icon.setAttribute('icon-id',iconId);
        if (iconId === 'image') node.textContent='镜像配置';
        if (expression) icon.setAttribute(':label',expression[1].trim());
        else icon.setAttribute('label',node.textContent);
        node.classList.add('cl-config-heading');
        node.prepend(icon);
      });
      // The desktop tab header used a CSS-only title. Give it a real, shared
      // icon/title row, while preserving the configurable CSS title.
      all(fragment,'.top-tab').forEach(node=>{
        const title=document.createElement('div');
        title.className='cl-config-heading cl-config-method';
        title.innerHTML='<cra1-cart-heading-icon label="选配方式" icon-id="config_method"></cra1-cart-heading-icon><span class="cl-config-method-label"></span>';
        node.before(title);
        node.classList.add('cl-config-tabs');
      });
      // Some phone templates put their boot scripts inside the Vue root.
      // Keep their execution order, but outside the compiled UI (the direct
      // renderer already extracts them; standalone jQuery pages did not).
      all(fragment,'.m-cloud-m').forEach(node=>{
        const scripts=all(node,'script');
        if (scripts.length) node.after(...scripts);
      });
      if (module === 'mf_cloud' && Vue.prototype.$cra1InitialForm) {
        // The native model initializes and quotes independently of its display
        // fields. Keep the actual form and custom-field loader mounted throughout.
        const form = fragment.querySelector('el-tab-pane[name="fast"] el-form.fast-form[ref="orderForm"]');
        const extra = form?.querySelector(':scope > custom-goods[ref="customGoodRef"]');
        if (extra && extra === form.lastElementChild) {
          const fields = document.createElement('template');
          fields.setAttribute('v-if','$cra1InitialForm.visible');
          while (form.firstChild !== extra) fields.content.appendChild(form.firstChild);
          form.insertBefore(fields,extra);
        }
      }
      return template.innerHTML;
    } catch (error) {
      console.warn('[CRA1CartControls] 保留原商品配置界面',error);
      return content;
    }
  }
  window.CRA1CartControls={transform,profile,waitForInitialSetup,version:'20261012-cart-heading-v1'};
})(window);

/** Responsive presentations of reviewed cart fields. The module owns selections and quotes. */
(function (window) {
  'use strict';
  const Vue = window.Vue;
  if (!Vue || window.CRA1PhoneOptions) return;

  function hostDocument() {
    try {
      const frame = window.frameElement;
      if (frame && frame.matches('iframe[data-cra1-cart-catalog]') && frame.ownerDocument.location.origin === location.origin) {
        return frame.ownerDocument;
      }
    } catch (_) { /* A standalone or isolated preview owns its own dialog. */ }
    return document;
  }

  const viewport = hostDocument().defaultView.matchMedia('(max-width: 767px)');
  const layout = Vue.observable({phone: viewport.matches});
  const resize = event => { layout.phone = event.matches; };
  if (viewport.addEventListener) viewport.addEventListener('change', resize);
  else viewport.addListener(resize);
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    if (viewport.removeEventListener) viewport.removeEventListener('change', resize);
    else viewport.removeListener(resize);
  });
  Object.defineProperty(Vue.prototype, '$cra1PhoneConfig', {get: () => layout.phone});
  const same = (a, b) => a != null && b != null && String(a) === String(b);
  const list = value => Array.isArray(value) ? value : [];
  const imageAvailable = image => image && image.id != null && !image.disabled && image.available !== false;
  const imageVersions = group => group && !group.disabled && group.available !== false ? list(group.image).filter(imageAvailable) : [];

  let observesImages = false;
  function observeImageReads(fragment,kind) {
    const form = fragment.querySelector(kind === 'cloud' ? '.main-card.mf-cloud,.m-cloud-m' : '.main-card.mf-dcim,.m-dcim-m');
    if (!form) return;
    form.setAttribute('data-co-image-source',kind);
    if (observesImages) return;
    observesImages = true;
    // The modules swallow image transport failures. Successful reads publish a new
    // list, including an empty one. Observe that native read before its created hook.
    Vue.mixin({created() {
      const load = this.getIamgeList;
      if (this.$root !== this || typeof load !== 'function' || typeof this.chooseVersion !== 'function' ||
        !document.querySelector('[data-co-image-source]')) return;
      const state = Vue.observable({phase:''});
      Object.defineProperty(this,'$coImageRead',{value:state});
      let sequence = 0;
      this.getIamgeList = function (...args) {
        const turn = ++sequence;
        const prior = this.imageList;
        state.phase = 'loading';
        state.retry = () => this.getIamgeList(...args);
        const request = load.apply(this,args);
        if (request && typeof request.then === 'function') request.then(
          () => { if (sequence === turn) state.phase = this.imageList === prior ? 'error' : ''; },
          () => { if (sequence === turn) state.phase = 'error'; }
        );
        else state.phase = '';
        return request;
      };
    }});
  }

  Vue.component('cra1-phone-logo', {
    props: ['group','module','scope'],
    data() { return {failed: ''}; },
    computed: {
      url() {
        if (!this.group) return '';
        if (this.group.icon_url) return this.group.icon_url;
        const icon = this.group.icon;
        return icon ? '/plugins/' + (this.scope === 'reserver' ? 'reserver' : 'server') + '/' + this.module + '/template/clientarea/pc/default/img/' + this.module + '/' + encodeURIComponent(icon) + '.svg' : '';
      }
    },
    template: '<span class="co-os-logo" aria-hidden="true"><img v-if="url && failed !== url" :src="url" alt="" decoding="async" @error="failed=url"><i v-else class="el-icon-monitor"></i></span>'
  });

  Vue.component('cra1-phone-images', {
    props: ['owner','groups','module','scope','item'],
    data() { return {mode: '', versionGroup: null}; },
    computed: {
      families() {
        if (this.item) return list(this.item.subs).map(sub => ({
          id:sub.os, name:sub.os, icon:String(sub.os).toLowerCase(), icon_url:sub.icon_url, disabled:sub.disabled, available:sub.available,
          image:list(sub.version).map(version => Object.assign({},version,{name:version.option_name}))
        }));
        if (Array.isArray(this.groups)) return this.groups;
        const visible = this.owner.calcImageList;
        return list(this.owner.imageList).length && list(this.owner.filterIamge).length ? this.owner.filterIamge : list(visible);
      },
      imageId() { return this.item ? this.owner.configForm[this.item.id] : this.owner.params.image_id; },
      readPhase() { return this.owner.$coImageRead ? this.owner.$coImageRead.phase : ''; },
      groupLabel() {
        if (this.readPhase === 'loading') return '正在读取镜像…';
        if (this.readPhase === 'error') return '镜像暂时无法读取';
        return this.group ? this.group.name : this.families.length ? '请选择分组' : '暂无可选镜像';
      },
      group() {
        return this.families.find(group => imageVersions(group).some(image => same(image.id,this.imageId)));
      },
      versions() { return imageVersions(this.group); },
      version() { return this.versions.find(image => same(image.id,this.imageId)); },
      versionId: {
        get() { return this.version ? this.version.id : ''; },
        set(id) {
          const version = this.versions.find(image => same(image.id,id));
          if (version) this.choose(version,'version');
        }
      },
      choices() { return this.mode === 'group' ? this.families : this.mode === 'version' ? this.versions : []; },
      heading() { return this.mode === 'group' ? '选择镜像分组' : '选择镜像版本'; }
    },
    watch: {
      '$cra1PhoneConfig'(phone) { if (!phone) this.dismiss(false); },
      'owner.activeName'() { this.dismiss(false); },
      'owner.imageType'() { this.dismiss(false); },
      readPhase(value) { if (value) this.dismiss(true); },
      group(value) {
        if (this.mode === 'version' && !same(value && value.id,this.versionGroup)) this.dismiss(true);
      }
    },
    mounted() { window.addEventListener('pagehide', this.leaving); },
    beforeDestroy() {
      window.removeEventListener('pagehide', this.leaving);
      this.dismiss(false);
    },
    methods: {
      same,
      hasVersions(group) { return imageVersions(group).length > 0; },
      fee(version) {
        if (!version || !Number(version.charge) || !(Number(version.price) > 0)) return '';
        return (this.owner.commonData?.currency_prefix || '') + version.price;
      },
      selected(item) { return this.mode === 'group' ? same(item.id,this.group && this.group.id) : same(item.id,this.imageId); },
      open(mode, event) {
        if (this.mode || (mode === 'version' && !this.group)) return;
        this.trigger = event.currentTarget;
        this.versionGroup = this.group && this.group.id;
        this.mode = mode;
        this.$nextTick(() => {
          if (!this.mode || this._isDestroyed) return;
          const panel = this.$refs.panel;
          hostDocument().body.appendChild(panel);
          panel.showModal();
          const initial = panel.querySelector('[aria-pressed="true"]:enabled') || panel.querySelector('.co-sheet-option:enabled') || this.$refs.close;
          initial.focus({preventScroll:true});
          if (initial.classList.contains('co-sheet-option')) initial.scrollIntoView({block:'nearest'});
        });
      },
      choose(item,kind = this.mode) {
        if (this.readPhase) return;
        const group = kind === 'group' ? this.families.find(group => same(group.id,item.id)) : this.group;
        const versions = imageVersions(group);
        const version = kind === 'group'
          ? versions.find(image => same(image.id,this.imageId)) || versions[0]
          : versions.find(image => same(image.id,item.id));
        if (!version) return;
        this.dismiss(true);
        if (same(version.id,this.imageId)) return;
        if (this.item) {
          if (this.owner.osGroupId !== group.id) {
            this.owner.osGroupId = group.id;
            this.owner.osSelectGroupChange(group.id,this.item);
          }
          if (!same(version.id,this.imageId)) {
            this.owner.$set(this.owner.configForm,this.item.id,version.id);
            this.owner.osSelectChange();
          }
          return;
        }
        this.owner.changeImage(group, this.families.indexOf(group));
        this.owner.chooseVersion(version, group);
      },
      dismiss(restore) {
        const panel = this.$refs.panel;
        if (!this.mode || !panel) return;
        this.mode = '';
        if (panel.open) panel.close();
        if (this.$el && panel.parentNode !== this.$el) this.$el.appendChild(panel);
        const button = this.trigger;
        this.trigger = null;
        if (restore && button && button.isConnected) button.focus({preventScroll:true});
      },
      leaving() { this.dismiss(false); },
      backdrop(event) {
        if (event.target !== this.$refs.panel) return;
        const rect = event.target.getBoundingClientRect();
        if (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right) this.dismiss(true);
      },
      navigate(event) {
        if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
        const options = Array.from(this.$refs.panel.querySelectorAll('.co-sheet-option:enabled'));
        if (!options.length) return;
        event.preventDefault();
        const idx = options.indexOf(event.target);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 :
          (idx + (event.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length;
        options[next].focus();
      }
    },
    template: '<div class="co-images"><template v-if="$cra1PhoneConfig">'+
      '<button type="button" class="co-image-row" aria-haspopup="dialog" :aria-expanded="String(mode === \'group\')" :disabled="!!readPhase || !families.length" @click="open(\'group\',$event)"><span>镜像分组</span><strong><cra1-phone-logo v-if="group && !readPhase" :group="group" :module="module" :scope="scope"></cra1-phone-logo>{{groupLabel}}</strong><i class="co-chevron" aria-hidden="true"></i></button>'+
      '<button type="button" class="co-image-row" aria-haspopup="dialog" :aria-expanded="String(mode === \'version\')" :disabled="!!readPhase || !group" @click="open(\'version\',$event)"><span>镜像版本</span><strong>{{version ? version.name : \'请先选择分组\'}}<small v-if="fee(version)">{{fee(version)}}</small></strong><i class="co-chevron" aria-hidden="true"></i></button>'+
      '</template><template v-else>'+
        '<fieldset class="co-families" v-if="families.length && !readPhase" aria-label="镜像分组">'+
          '<label v-for="family in families" :key="family.id" class="co-family co-option" :class="{\'is-selected\':group && same(family.id,group.id),\'is-disabled\':!hasVersions(family)}">'+
            '<input type="radio" :name="\'co-family-\'+_uid" :value="family.id" :checked="!!group && same(family.id,group.id)" :disabled="!hasVersions(family)" @change="choose(family,\'group\')">'+
            '<cra1-phone-logo :group="family" :module="module" :scope="scope"></cra1-phone-logo><span class="co-family-name">{{family.name}}</span><i v-if="!hasVersions(family)" class="co-spec-mark" aria-hidden="true"></i>'+
          '</label></fieldset>'+
        '<p v-else-if="readPhase !== \'error\'" class="co-note" role="status">{{groupLabel}}</p>'+
        '<label v-if="families.length && !readPhase" class="co-version"><span>镜像版本</span><span class="cl-cart-select-wrap co-select"><select v-model="versionId" :disabled="!versions.length" aria-label="镜像版本">'+
          '<option v-if="!version" value="" disabled>请先选择分组</option><option v-for="v in versions" :key="v.id" :value="v.id">{{v.name}}{{fee(v) ? \' · \'+fee(v) : \'\'}}</option>'+
        '</select></span></label>'+
      '</template><div class="co-image-error" v-if="readPhase === \'error\'" role="alert"><span>未能加载镜像，请重试。</span><button type="button" @click="owner.$coImageRead.retry()">重新加载</button></div>'+
      '<dialog ref="panel" class="co-image-sheet" :aria-label="heading" @cancel.prevent="dismiss(true)" @close="!$refs.panel.open && dismiss(true)" @click="backdrop" @keydown="navigate">'+
        '<header><div><h2>{{heading}}</h2><p v-if="mode === \'version\' && group"><cra1-phone-logo :group="group" :module="module" :scope="scope"></cra1-phone-logo>{{group.name}}</p></div><button ref="close" class="co-sheet-close" type="button" aria-label="关闭选择框" @click="dismiss(true)">×</button></header>'+
        '<div class="co-sheet-options"><button v-for="item in choices" :key="mode + item.id" class="co-sheet-option" type="button" :disabled="mode === \'group\' && !hasVersions(item)" :aria-pressed="String(selected(item))" @click="choose(item)"><cra1-phone-logo v-if="mode === \'group\'" :group="item" :module="module" :scope="scope"></cra1-phone-logo><span>{{item.name}}</span><small v-if="mode === \'version\' && fee(item)">{{fee(item)}}</small><i class="co-tick" aria-hidden="true"></i></button><p v-if="mode && !choices.length" class="co-note">当前配置下没有可选镜像。</p></div>'+
      '</dialog></div>'
  });

  Vue.prototype.$coLocationHeading = function (lang, paired) {
    const region = (lang.common_cloud_label1 || '地域').replace(/^(区域|區域)$/, '地域');
    const zone = lang.usable_area || '可用区';
    const separator = /[\u3400-\u9fff]/.test(zone) ? (zone.includes('區') ? '與' : '与') : ' & ';
    return paired ? region + separator + zone : region;
  };

  // Element owns filtering and keyboard navigation. Its Vue 2 select doesn't
  // transfer ARIA attributes to the editable input or the popup list.
  function labelLocation(el, binding, vnode) {
    const input = el.querySelector('input');
    if (!input) return;
    const {id, caption, open} = binding.value;
    input.setAttribute('role','combobox');
    input.setAttribute('aria-expanded',String(open));
    input.setAttribute('aria-autocomplete',vnode.componentInstance.filterable ? 'list' : 'none');
    const menu = vnode.componentInstance.$refs.popper?.$el.querySelector('.el-select-dropdown__list');
    if (menu) {
      menu.id = id;
      menu.setAttribute('role','listbox');
      menu.setAttribute('aria-label',caption);
      input.setAttribute('aria-controls',id);
    }
  }
  Vue.directive('co-location',{inserted:labelLocation,componentUpdated:labelLocation});

  Vue.component('cra1-phone-choices', {
    props: ['owner','field','caption','item','options'],
    data() { return {locationOpen:false, failedFlag:''}; },
    computed: {
      geography() { return this.field === 'region' || this.field === 'zone'; },
      activeLocation() { return this.rows.find(row => row.selected); },
      flagUrl() {
        const iso = this.activeLocation?.country?.iso;
        return typeof iso === 'string' && /^[a-z]{2}$/i.test(iso) ? '/upload/common/country/' + iso.toUpperCase() + '.png' : '';
      },
      locationKey: {
        get() { return this.activeLocation?.key ?? ''; },
        set(key) {
          const row = this.rows.find(option => option.key === key);
          if (row) this.pick(row);
        }
      },
      countries() {
        if (this.item) return list(this.owner.filterCountry[this.item.id]).flatMap((cities,index) => list(cities).length ? [{
          id:index, iso:cities[0].country, name:this.owner.calcCountry(cities[0].country) || cities[0].country,
          city:cities.map(raw => ({id:raw.id,name:raw.option_name,raw}))
        }] : []);
        return list(this.owner.dataList).filter(country => list(country.city).length > 0);
      },
      rows() {
        const owner = this.owner;
        if (this.field === 'region') return this.countries.flatMap(country => country.city.map(city => ({
          key:JSON.stringify([country.id,city.id ?? city.name]), country, city, name:city.name || country.name,
          detail:city.name === country.name ? '' : country.name,
          selected:this.item ? same(city.id,owner.configForm[this.item.id]) : same(country.id,owner.country) && city.name === owner.city
        })));
        if (this.field === 'zone') return list(this.options).map(zone => ({
          key:zone.id, name:zone.name, selected:owner.params.data_center_id != null ? same(zone.id,owner.params.data_center_id) : zone.name === owner.area_name
        }));
        const cpu = this.field === 'cpu';
        const available = new Map(list(this.options).map(item => [String(item.value),item]));
        const configured = new Map(list(cpu ? owner.cpuList : owner.memoryList).map(item => [String(item.value),item]));
        const unit = cpu ? owner.lang.mf_cores : owner.baseConfig.memory_unit;
        return Array.from(configured, ([key,item]) => {
          const option = available.get(key);
          return {key,name:item.value,unit, value:option && option.value, disabled:!option || !!option.disabled, selected:same(item.value,owner.params[this.field])};
        });
      }
    },
    methods: {
      pick(row) {
        if (row.disabled || row.selected) return;
        const owner = this.owner;
        if (this.field === 'region') {
          if (this.item) {
            owner.$set(owner.curCountry,this.item.id,row.country.id);
            owner.changeCity(row.city.raw,this.item.id);
            return;
          }
          owner.country = String(row.country.id);
          owner.countryName = row.country.name;
          owner.city = row.city.name;
          owner.changeCity(row.city.name, row.country.city);
        } else if (this.field === 'zone') {
          owner.area_name = row.name;
          owner.changeArea(row.name);
        } else {
          owner.params[this.field] = row.value;
          if (this.field === 'cpu') owner.changeCpu(row.value);
          else owner.changeMemory(row.value);
        }
      }
    },
    template: '<fieldset class="co-choice-field" :data-field="field" :aria-label="caption">'+
      '<div v-if="geography" class="co-place">'+
        '<label class="co-place-label" :for="\'co-place-\'+_uid">{{caption}}</label>'+
        '<span class="co-place-icon" aria-hidden="true"><img v-if="flagUrl && failedFlag !== flagUrl" :key="flagUrl" :src="flagUrl" alt="" @error="failedFlag=flagUrl"><i v-else-if="field === \'region\'" class="el-icon-location-outline"></i><i v-else class="co-zone-mark"></i></span>'+
        '<el-select :id="\'co-place-\'+_uid" v-model="locationKey" :filterable="rows.length > 1" default-first-option :disabled="!rows.length" :placeholder="rows.length ? caption : \'暂无可选项\'" no-match-text="没有匹配的选项" popper-class="co-place-menu" @visible-change="locationOpen=$event" v-co-location="{id:\'co-list-\'+_uid,caption:caption,open:locationOpen}">'+
          '<el-option v-for="row in rows" :key="row.key" :value="row.key" :label="row.detail ? row.detail + \' · \' + row.name : row.name" role="option" :aria-selected="String(!!row.selected)"></el-option>'+
        '</el-select></div>'+
      '<template v-else><div class="co-field-head"><span>{{caption}}</span></div>'+
      '<div class="co-grid co-specs" :data-layout="$cra1PhoneConfig ? \'phone\' : \'desktop\'"><label class="co-option" v-for="row in rows" :key="row.key" :class="{\'is-selected\': row.selected && !row.disabled, \'is-disabled\': row.disabled}"><input type="radio" :name="\'co-option-\' + _uid" :checked="row.selected && !row.disabled" :disabled="!!row.disabled" @change="pick(row)"><span class="co-choice-value">{{row.name}}<small v-if="row.unit">{{row.unit}}</small></span><i v-if="row.disabled" class="co-spec-mark" aria-hidden="true"></i></label></div>'+
      '<p class="co-note" v-if="!rows.length" role="status">当前配置下没有可选项。</p></template></fieldset>'
  });

  // Discontinuous capacities use the module's already-filtered values. Sliding previews
  // locally and committing invokes the native change handler once, including keyboard edits.
  Vue.component('cra1-phone-range', {
    props: ['value','min','max','step','values','unit','caption'],
    data() { return {draft:null, notice:''}; },
    computed: {
      allowed() {
        if (!Array.isArray(this.values)) return null;
        return [...new Set(this.values.map(Number).filter(n => Number.isFinite(n) && n >= Number(this.min) && n <= Number(this.max)))].sort((a,b) => a-b);
      },
      floor() { return this.allowed && this.allowed.length ? this.allowed[0] : Number(this.min); },
      ceiling() { return this.allowed && this.allowed.length ? this.allowed[this.allowed.length-1] : Number(this.max); },
      increment() { return Number(this.step) > 0 ? Number(this.step) : 1; },
      display() { return this.draft === null ? this.value : this.draft; },
      position() {
        const actual = this.nearest(Number(this.display));
        return this.allowed ? Math.max(0,this.allowed.indexOf(actual)) : actual;
      },
      usable() { return Number.isFinite(this.floor) && Number.isFinite(this.ceiling) && this.ceiling >= this.floor && (!this.allowed || this.allowed.length > 0); }
    },
    watch: {
      value() { this.draft = null; },
      min() { this.draft = null; this.notice = ''; },
      max() { this.draft = null; this.notice = ''; }
    },
    methods: {
      nearest(n) {
        if (!Number.isFinite(n)) n = Number(this.value);
        if (!Number.isFinite(n)) n = this.floor;
        if (!this.allowed) {
          const ticks = Math.max(0,Math.floor((this.ceiling-this.floor)/this.increment + 1e-9));
          return Number((this.floor + Math.max(0,Math.min(ticks,Math.round((n-this.floor)/this.increment))) * this.increment).toFixed(10));
        }
        let left = 0, right = this.allowed.length - 1;
        while (left < right) { const mid = (left + right) >> 1; if (this.allowed[mid] < n) left = mid+1; else right = mid; }
        const high = this.allowed[left], low = left ? this.allowed[left-1] : high;
        return n-low <= high-n ? low : high;
      },
      slide(event) {
        const n = Number(event.target.value);
        this.draft = this.allowed ? this.allowed[n] : n;
        this.notice = '';
      },
      commit() {
        if (this.draft === null || !this.usable) return;
        const typed = this.draft === '' ? NaN : Number(this.draft);
        const n = this.nearest(typed);
        this.draft = null;
        this.notice = typed === n ? '' : (Number.isFinite(typed) ? '已调整为可选值 ' : '已保留 ') + n + (this.unit || '') + '。';
        if (Number(this.value) !== n) { this.$emit('input',n); this.$emit('change',n); }
        if (this.$refs.number) this.$refs.number.value = String(n);
      }
    },
    template:'<div class="co-range"><div class="co-range-head"><label :for="\'co-number-\' + _uid">{{caption}}</label><span><input ref="number" :id="\'co-number-\' + _uid" type="number" inputmode="decimal" :min="floor" :max="ceiling" :step="increment" :value="display" :disabled="!usable" @input="draft=$event.target.value; notice=\'\'" @change="commit" @blur="commit" @keydown.enter.prevent="commit"><small v-if="unit">{{unit}}</small></span></div>'+
      '<input class="co-track" type="range" :aria-label="\'拖动调整\' + caption" :aria-valuetext="String(display) + (unit || \'\')" :min="allowed ? 0 : floor" :max="allowed ? Math.max(0,allowed.length-1) : ceiling" :step="allowed ? 1 : increment" :value="position" :disabled="!usable || floor === ceiling" @input="slide" @change="commit">'+
      '<div class="co-ends" v-if="usable"><span>{{floor}}{{unit}}</span><span>{{ceiling}}{{unit}}</span></div><p class="co-note" v-if="notice || !usable" role="status">{{usable ? notice : \'当前配置下没有可选值。\'}}</p></div>'
  });

  // An outer template keeps the module's original v-if / v-else chain intact.
  function phoneAlternative(original,tag,attrs,allViewports = false) {
    const outer = document.createElement('template');
    for (const attribute of ['v-if','v-else-if','v-else','v-for',':key']) {
      if (!original.hasAttribute(attribute)) continue;
      outer.setAttribute(attribute,original.getAttribute(attribute));
      original.removeAttribute(attribute);
    }
    const field = document.createElement(tag);
    for (const [key,value] of Object.entries(attrs)) if (value != null) field.setAttribute(key,value);
    if (allViewports && !outer.hasAttributes()) {
      original.replaceWith(field);
      return field;
    }
    original.replaceWith(outer);
    outer.content.append(field);
    if (!allViewports) {
      field.setAttribute('v-if','$cra1PhoneConfig');
      original.setAttribute('v-else','');
      outer.content.append(original);
    }
    return field;
  }

  const cloudRanges = {
    'params.memory': ['calaMemoryList','lang.cloud_memery','baseConfig.memory_unit'],
    'params.bw': ['calcBwList','lang.mf_bw',"'Mbps'"],
    'params.ip_num': ['calcIpv4List', "lang.mf_append + 'IPv4'"],
    'params.ipv6_num': ['ipv6Arr', "lang.mf_append + 'IPv6'"]
  };
  const dcimRanges = {
    'params.bw': ['calcBwRange','lang.mf_bw',"'Mbps'"],
    'params.ip_num': ['calcIpv4Range','lang.common_cloud_title3']
  };
  function rangeAttributes(original,caption,unit,values) {
    return {'v-model':original.getAttribute('v-model'), ':min':original.getAttribute(':min'), ':max':original.getAttribute(':max'),
      ':step':original.getAttribute(':step'), '@change':original.getAttribute('@change'), ':caption':caption, ':unit':unit, ':values':values};
  }

  // Element's number component keeps its input inside a child component. Set
  // the keyboard hint on that input without replacing its parsing or blur rule.
  function portKeyboard(el, binding) {
    const input = el.querySelector('input');
    if (!input) return;
    if (binding.value) input.setAttribute('inputmode','numeric');
    else input.removeAttribute('inputmode');
  }
  Vue.directive('co-port-keyboard',{inserted:portKeyboard,update:portKeyboard});

  // The mobile module registers its own picker locally. Inherit its option
  // mapping, comparisons and input/change events when presenting short lists.
  const inlinePickers = new WeakMap();
  Object.defineProperty(Vue.prototype,'$coInlinePicker',{get() {
    const native = this.$options.components.clPicker;
    const options = native && (native.options || native);
    if (!options?.computed?.norm || !options.methods?.pick || !options.methods?.isActive) return 'cl-picker';
    if (!inlinePickers.has(native)) inlinePickers.set(native,Vue.extend({
      extends:native,
      template:'<fieldset class="co-choice-field co-inline-picker"><legend class="co-field-head">{{label}}</legend>' +
        '<div class="co-grid"><label v-for="option in norm" :key="option._value" class="co-option" :class="{\'is-selected\':isActive(option),\'is-disabled\':disabled || locked}">' +
        '<input type="radio" :name="\'co-picker-\'+_uid" :checked="isActive(option)" :disabled="disabled || locked" @change="pick(option)">' +
        '<span><slot name="option" :option="option._raw">{{option._text}}</slot></span></label></div>' +
        '<p v-if="!norm.length" class="co-note">{{text || placeholder || \'暂无可选项\'}}</p></fieldset>'
    }));
    return inlinePickers.get(native);
  }});

  function styleNativeForm(fragment,kind,all) {
    const rootSelector = kind === 'common' ? '.common-config .l-config'
      : '.main-card.mf-cloud,.main-card.mf-dcim,.m-cloud-m > .buy-box';
    const form = fragment.querySelector(rootSelector);
    if (!form) return;
    form.setAttribute('data-co-config-form',kind);
    form.setAttribute(':data-co-phone-form',"$cra1PhoneConfig ? '" + kind + "' : null");
    if (form.classList.contains('buy-box')) {
      const inlineModels = new Set(['lineName','login_way','ssh_port_type','netName','groupName','params.billing_cycle','ressourceName']);
      for (const picker of all(form,'cl-picker')) {
        if (picker.hasAttribute(':columns') && !picker.hasAttribute('@open') && inlineModels.has(picker.getAttribute('v-model'))) {
          picker.setAttribute(':is',"$cra1PhoneConfig ? $coInlinePicker : 'cl-picker'");
        }
      }
      for (const quantity of all(form,'clm-field > el-input-number')) {
        if (quantity.getAttribute('v-model') === 'qty') quantity.parentElement.classList.add('co-native-order-qty');
      }
    }
    // The compact switch serves as the phone field title. Use the translated
    // title from the same native form item and keep the desktop checkbox copy.
    for (const toggle of all(form,'el-form-item.renew > el-checkbox')) {
      if (toggle.getAttribute('v-model') === 'params.auto_renew' && toggle.textContent.trim() === '{{lang.open_auto_renew}}') {
        toggle.textContent = '{{ $cra1PhoneConfig && lang.auto_renew ? lang.auto_renew : lang.open_auto_renew }}';
      }
    }

    // Element mounts select menus on the document body. Mark only the menus
    // owned by this form and retain any popper class supplied by the module.
    for (const select of all(form,'el-select,el-cascader')) {
      const existing = select.getAttribute(':popper-class') || JSON.stringify(select.getAttribute('popper-class') || '');
      select.removeAttribute('popper-class');
      select.setAttribute(':popper-class',"(" + existing + " || '') + ($cra1PhoneConfig ? ' co-field-menu' : '')");
    }
    for (const field of all(form,'el-input,el-input-number,clm-input')) {
      if ((field.getAttribute('v-model') || field.getAttribute('v-model.number')) !== 'params.port') continue;
      field.setAttribute('v-co-port-keyboard','$cra1PhoneConfig');
      if (field.tagName === 'EL-INPUT-NUMBER' && !field.hasAttribute(':label')) field.setAttribute(':label','lang.specify_port');
    }
    const actions = {
      getVpcList:'刷新私有网络列表',getGroup:'刷新安全组列表',getSsh:'刷新 SSH 密钥列表',
      createPassword:'生成随机密码',refreshPort:'生成随机端口'
    };
    for (const action of all(form,'i.el-icon-refresh,i.del,.tip-box .add,.click-select .item,.level-options > [v-for]')) {
      const click = action.getAttribute('@click');
      if (!click) continue;
      const tag = action.tagName.toLowerCase();
      action.setAttribute(':is',"$cra1PhoneConfig ? 'button' : '" + tag + "'");
      action.setAttribute(':type',"$cra1PhoneConfig ? 'button' : null");
      const caption = actions[click] || (action.classList.contains('del') ? '移除此项配置' : '');
      if (caption) action.setAttribute(':aria-label',"$cra1PhoneConfig ? '" + caption + "' : null");
      // For native common radio and cascade options the selection expression
      // already lives in the module's class binding.
      const classes = action.getAttribute(':class');
      if (classes && action.closest('.click-select')) {
        action.setAttribute(':aria-pressed',"$cra1PhoneConfig ? [].concat(" + classes + ").some(c => c && c['com-active']) : null");
      }
    }
    // Reuse the module's translated rules and reactive checks. A right-hand
    // popover has no room beside a phone password input.
    for (const popover of all(form,'el-popover')) {
      const reference = popover.querySelector('[slot="reference"]');
      const rules = popover.querySelector('.test-password');
      if (!rules || !reference || !reference.querySelector('el-input[type="password"]')) continue;
      const editor = phoneAlternative(popover,'div',{class:'co-password-editor'});
      const row = reference.cloneNode(true);
      row.removeAttribute('slot');
      row.classList.add('co-password-row');
      const hints = rules.cloneNode(true);
      // The native login handler clears the password before the next input
      // event updates the strength flags. An empty field has no passed checks.
      for (const mark of hints.querySelectorAll('.dot[v-show],.el-icon-check[v-show]')) {
        const predicate = mark.classList.contains('dot') ? '!params.password || ' : 'params.password && ';
        mark.setAttribute('v-show',predicate + '(' + mark.getAttribute('v-show') + ')');
      }
      editor.append(row,hints);
    }
  }

  function arrangeLocations(fragment,all) {
    for (const region of all(fragment,'.co-region-item')) {
      if (!region.parentElement || region.hasAttribute('v-if') || region.hasAttribute('v-for')) continue;
      const nativeHeading = '.com-tit,.custom-label';
      const standalone = region.tagName === 'CRA1-PHONE-CHOICES';
      const hintAfter = field => standalone && field.nextElementSibling?.matches('p.s-tip') ? field.nextElementSibling : null;
      const regionHint = hintAfter(region);
      const adjacent = (regionHint || region).nextElementSibling;
      const zone = adjacent?.classList.contains('co-zone-item') && !adjacent.hasAttribute('v-if') && !adjacent.hasAttribute('v-for') ? adjacent : null;

      let basic = region.previousElementSibling;
      const resource = basic?.getAttribute(':label') === 'lang.resource_package' ? basic : null;
      if (resource) basic = resource.previousElementSibling;
      if (!basic && region.parentElement.tagName === 'EL-FORM') basic = region.parentElement.previousElementSibling;
      const title = document.createElement(standalone ? 'div' : 'p');
      title.className = (standalone ? 'custom-label' : 'com-tit') + ' co-place-title';
      title.setAttribute('role','heading');
      title.setAttribute('aria-level','2');
      title.textContent = '{{ $coLocationHeading(lang,' + !!zone + ') }}';
      // A resource package can precede the location fields. Its original
      // conditions and render order must still apply when a merchant enables it.
      if (basic?.matches(nativeHeading) && basic.textContent.trim() === '{{lang.basic_config}}') {
        if (!resource) basic.remove();
        else if (!basic.hasAttribute('v-if') && resource.hasAttribute('v-if')) basic.setAttribute('v-if',resource.getAttribute('v-if'));
      }
      const pair = document.createElement('div');
      pair.className = 'co-place-pair';
      const hints = standalone
        ? [regionHint, zone && hintAfter(zone)].filter(Boolean)
        : [region,zone].filter(Boolean).flatMap(item => [...item.querySelectorAll(':scope > p.s-tip')]);
      region.before(title,pair);
      pair.append(region);
      if (zone) pair.append(zone);
      if (hints.length) {
        const details = document.createElement('details');
        details.className = 'co-place-help';
        const summary = document.createElement('summary');
        summary.textContent = "{{ (lang.usable_area || '可用区').includes('区') ? '选择说明' : (lang.usable_area || '').includes('區') ? '選擇說明' : 'Location details' }}";
        details.append(summary,...hints);
        pair.append(details);
      }
    }
  }

  // Keep Element's table, its scoped slots and the module's original radio handler.
  // Narrow layouts repeat each native column heading next to its value.
  function adaptModelTable(table, all) {
    const pick = all(table,'el-radio').find(radio => radio.getAttribute('v-model') === 'params.model_config_id' &&
      radio.getAttribute('@input') === 'changeModelId' && radio.getAttribute(':label') === 'row.id');
    if (!pick || table.getAttribute(':data') !== 'calcModel') return;
    table.removeAttribute('max-height');
    const columns = [...table.children];
    const dataColumns = columns.filter(col => col.getAttribute('prop'));
    if (dataColumns.length + 1 !== columns.length || !dataColumns.some(col => col.getAttribute('prop') === 'name') ||
      !dataColumns.every(col => col.tagName === 'EL-TABLE-COLUMN' && /^[a-zA-Z_]\w*$/.test(col.getAttribute('prop')) &&
        col.hasAttribute(':label') && !col.hasAttribute(':formatter') &&
        (!col.children.length || col.children.length === 1 && col.firstElementChild.getAttribute('slot-scope') === '{row}'))) return;
    table.classList.add('co-model-table');
    table.closest('el-form-item')?.classList.add('co-model-field');
    pick.setAttribute(':aria-label','row.name || String(row.id)');
    for (const col of dataColumns) {
      const prop = col.getAttribute('prop');
      col.removeAttribute('show-overflow-tooltip');
      let slot = col.firstElementChild;
      if (!slot) {
        slot = document.createElement('template');
        slot.setAttribute('slot-scope','{row}');
        slot.content.append(document.createTextNode('{{ row.' + prop + ' }}'));
        col.append(slot);
      }
      if (prop === 'name') continue;
      const caption = document.createElement('span');
      caption.className = 'co-model-caption';
      caption.setAttribute('v-text',col.getAttribute(':label'));
      slot.content.prepend(caption);
    }
  }

  function adapt(fragment,kind,all) {
    styleNativeForm(fragment,kind,all);
    const scope = fragment.querySelector('link[href^="/plugins/reserver/"]') ? 'reserver' : 'server';
    if (kind === 'common') {
      for (const block of all(fragment,'template')) {
        if (!/item\.option_type\s*===\s*'os'/.test(block.getAttribute('v-if') || '') ||
          !block.content.querySelector('.os-group-select')) continue;
        const family = block.content.querySelector('.os-group-select');
        const version = block.content.querySelector('el-select:not(.os-group-select)');
        const reviewed = family.getAttribute('v-model') === 'osGroupId' &&
          family.getAttribute('@change')?.replace(/\s/g,'') === '(e)=>osSelectGroupChange(e,item)' &&
          version?.getAttribute('v-model') === 'configForm[item.id]' && version.getAttribute('@change') === 'osSelectChange';
        phoneAlternative(block,'cra1-phone-images',{':owner':'$root',':item':'item',module:'idcsmart_common',scope},reviewed);
      }
      for (const box of all(fragment,'.area-box')) {
        if (!/item\.option_type\s*===\s*'area'/.test(box.getAttribute('v-if') || '')) continue;
        const reviewed = box.querySelector('.country > .item')?.getAttribute('@click') === 'changeCountry(item.id,index)' &&
          box.querySelector('.city > .item')?.getAttribute('@click')?.replace(/\s/g,'') === 'changeCity(el,item.id)';
        phoneAlternative(box,'cra1-phone-choices',{':owner':'$root',':item':'item',field:'region',':caption':"item.option_name || '地域'"},reviewed);
      }
      for (const field of all(fragment,'el-input-number')) {
        if (field.getAttribute('v-model') !== 'configForm[item.id]' || !/option_type\s*===\s*'quantity'/.test(field.getAttribute('v-if') || '') || !field.hasAttribute(':max')) continue;
        const attrs = rangeAttributes(field,'item.option_name');
        attrs[':step'] = field.getAttribute(':step') || 'item.qty_change || 1';
        phoneAlternative(field,'cra1-phone-range',attrs);
      }
      for (const field of all(fragment,'.slider')) {
        const slider = field.querySelector('el-slider');
        if (!slider || !field.querySelector('el-input-number')) continue;
        if (slider.getAttribute('v-model') === 'configForm[item.id][0]' && slider.getAttribute('@change')?.includes('changeRange')) {
          phoneAlternative(field,'cra1-phone-range',rangeAttributes(slider,'item.option_name',null,'item.rangeOption'));
          continue;
        }
        // Cascading items have separately defined number and slider steps.
        if (!field.hasAttribute(':class')) field.setAttribute(':class',"{'co-native-range': $cra1PhoneConfig}");
      }
      return;
    }
    if (kind !== 'cloud' && kind !== 'dcim') return;
    observeImageReads(fragment,kind);
    for (const field of all(fragment,'cra1-cart-images')) field.setAttribute('scope',scope);
    for (const original of all(fragment,'el-tabs,el-radio-group,cl-picker')) {
      const model = original.getAttribute('v-model');
      const columns = original.getAttribute(':columns');
      const region = (model === 'country' && original.getAttribute('@tab-click') === 'changeCountry') || original.getAttribute('@open') === 'openRegion';
      const zone = (model === 'area_name' && original.getAttribute('@input') === 'changeArea') || columns === 'calcAreaList';
      const field = region ? 'region' : zone ? 'zone' : kind === 'cloud' && model === 'params.cpu' ? 'cpu' : kind === 'cloud' && model === 'params.memory' ? 'memory' : '';
      if (!field) continue;
      const captions = {region:'$coLocationHeading(lang,false)',zone:"lang.usable_area || '可用区'",cpu:"'CPU'",memory:'lang.cloud_memery'};
      const attrs = {':owner':'$root',field,':caption':captions[field]};
      // V10 sets the initial zone and dependent defaults while evaluating these lists.
      // Read them in the native form's render order, before later fields read the line.
      const options = {zone:'calcAreaList',cpu:'calcCpuList',memory:'calaMemoryList'};
      if (options[field]) attrs[':options'] = options[field];
      // Upgrade only the known desktop contract. A module fork can supply
      // additional events, validation or different option slots.
      const button = original.querySelector('el-radio-button');
      const nativeList = (button?.getAttribute('v-for') || '').split(/\s+in\s+/).pop();
      const reviewedRegion = region && original.tagName === 'EL-TABS' && nativeList === 'item.city' &&
        original.querySelector('el-radio-group')?.getAttribute('@input') === 'changeCity($event,item.city)';
      const handler = {zone:'changeArea',cpu:'changeCpu',memory:'changeMemory'}[field];
      const reviewedGroup = original.tagName === 'EL-RADIO-GROUP' && original.getAttribute('@input') === handler && nativeList === options[field];
      if (original.tagName !== 'CL-PICKER' && !(reviewedRegion || reviewedGroup)) continue;
      const mobileLocation = original.tagName === 'CL-PICKER' && (region || (zone &&
        original.getAttribute('@change')?.replace(/\s/g,'') === '(v)=>changeArea(v)'));
      const item = original.parentElement;
      const choice = phoneAlternative(original,'cra1-phone-choices',attrs,reviewedRegion || reviewedGroup || mobileLocation);
      if (region || zone) {
        const container = mobileLocation ? choice : item?.tagName === 'EL-FORM-ITEM' ? item : null;
        container?.classList.add(region ? 'co-region-item' : 'co-zone-item');
      }
    }
    arrangeLocations(fragment,all);
    if (kind === 'dcim') {
      for (const table of all(fragment,'el-table')) adaptModelTable(table,all);
      for (const brief of all(fragment,'.clm-model-item .clm-model-info > .spec')) {
        const option = brief.closest('.clm-model-item');
        if (option.getAttribute('v-for') !== 'm in calcModel' || option.getAttribute('@click') !== 'pickModel(m)' ||
          brief.firstChild?.textContent.trim() !== '{{m.cpu}}核 {{m.memory}}G' || brief.innerHTML.includes('m.gpu')) continue;
        brief.classList.add('co-model-brief');
        brief.firstChild.textContent = "{{ m.cpu }}{{ Number(m.cpu) > 0 ? (lang.mf_cores || '核') : '' }} · {{ m.memory }}{{ Number(m.memory) > 0 ? ' GB' : '' }}";
        const gpu = document.createElement('template');
        gpu.setAttribute('v-if','m.gpu');
        gpu.content.append(document.createTextNode(' · {{ lang.mf_gpu }} {{ m.gpu }}'));
        brief.append(gpu);
      }
      for (const box of all(fragment,'el-form-item.image > .image-box,cl-picker')) {
        if (box.tagName === 'CL-PICKER' && box.getAttribute(':label') !== 'lang.common_cloud_text5') continue;
        const reviewed = box.querySelector('.image-item')?.getAttribute('@click') === 'changeImage(item,index)' &&
          box.querySelector('.v-item')?.getAttribute('@click') === 'chooseVersion(ver,item)';
        phoneAlternative(box,'cra1-phone-images',{':owner':'$root',module:'mf_dcim',scope},reviewed);
      }
    }
    const ranges = kind === 'cloud' ? cloudRanges : dcimRanges;
    for (const slider of all(fragment,'el-slider')) {
      const binding = ranges[slider.getAttribute('v-model')];
      if (!binding || !slider.getAttribute('@change')) continue;
      const container = slider.closest('.clm-slider-field') || slider.closest('.slider-box') || slider.closest('el-tooltip') || slider;
      const [values,caption,unit] = binding;
      phoneAlternative(container,'cra1-phone-range',rangeAttributes(slider,caption,unit,values));
    }
    for (const marks of all(fragment,'el-form-item > .marks')) {
      const form = marks.parentElement;
      if (!/calaMemoryList|calcBwList|calcBwRange|bwMarks/.test(marks.textContent)) continue;
      const condition = form.getAttribute('v-if');
      if (condition) form.setAttribute('v-if','!$cra1PhoneConfig && (' + condition + ')');
    }
  }
  window.CRA1PhoneOptions = {adapt};
})(window);
