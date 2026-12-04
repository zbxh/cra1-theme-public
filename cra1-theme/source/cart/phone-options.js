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
