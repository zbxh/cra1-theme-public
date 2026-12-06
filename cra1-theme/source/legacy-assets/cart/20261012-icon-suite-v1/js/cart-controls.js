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
