/* Generated from public/cra1-shared/src. Edit the source and rebuild. */
/* Customer-visible failures only. Keep business validation useful without exposing diagnostics. */
(function (root) {
  'use strict';
  var shared = root.CRA1Shared = root.CRA1Shared || {};
  var fallback = '操作暂时无法完成，请稍后重试或联系客服';
  function context(error, options) {
    options = options || {};
    var config = error && error.config || {};
    var method = String(options.method || error && error.method || config.method || 'GET').toUpperCase();
    var path = String(options.path || options.url || config.url || '').split('?')[0];
    return { method: method, path: path, write: !/^(GET|HEAD|OPTIONS)$/.test(method), orderCreation: options.orderCreation };
  }
  function unavailable(error, options, uncertain) {
    var c = context(error, options), path = c.path;
    if (/\/pay(?:\/|$)|\/gateway(?:\/|$)/.test(path)) return uncertain || /\/status$/.test(path)
      ? '尚未确认付款结果，请先查看订单状态，避免重复付款'
      : '付款信息暂时无法加载，请稍后重试或联系客服';
    if (/\/renew(?:\/|$)|\/renewal(?:\/|$)/.test(path)) return c.write && uncertain
      ? '尚未确认续费是否提交成功，请先到订单列表查看，避免重复提交'
      : '续费信息暂时无法获取，请稍后重试或联系客服';
    if (c.write && (c.orderCreation || /\/(?:product|cart)\/settle(?:\/|$)/.test(path))) return uncertain
      ? '尚未确认订单是否创建成功，请先到订单列表查看，避免重复下单'
      : '订单暂时无法提交，请稍后重试或联系客服';
    if (c.write && uncertain) return '暂未收到操作结果，请先查看当前状态，避免重复提交';
    if (/\/(?:quote|price|calculate)(?:\/|$)|\/(?:configoption|config_option)\/price/.test(path)) return '暂时无法获取价格，请重新报价；确认金额后再提交';
    if (/\/(?:module|configoption|config_option)(?:\/|$)/.test(path)) return '商品配置暂时无法打开，请重新加载；仍无法打开时请联系客服';
    if (/\/ticket(?:\/|$)/.test(path)) return '工单内容暂时无法加载，请刷新重试或联系客服';
    if (options && options.fallback) return options.fallback;
    if (path) return '内容暂时无法加载，请刷新重试或联系客服';
    return '服务暂时不可用，请稍后重试或联系客服';
  }
  function message(error, options) {
    options = options || {};
    var response = error && error.response && error.response.data;
    var data = response || error && error.data;
    var value = typeof error === 'string' ? error : data && (data.msg || data.message) || error && (error.msg || error.message);
    var status = Number(options.status || data && data.status || error && error.status || 0);
    var code = error && error.code, c = context(error, options);
    if (status === 401) return '登录已失效，请重新登录';
    if (status === 429) return '操作过于频繁，请稍后重试';
    if (/\/order\/[1-9]\d*(?:\/|$)/.test(c.path) && (status === 403 || status === 404)) return '订单不存在或你无权查看，请到订单列表确认';
    if (code === 'CANCELLED' || code === 'ERR_CANCELED' || error && error.name === 'AbortError') return '请求已取消';
    if (code === 'TIMEOUT' || code === 'ECONNABORTED' || code === 'ETIMEDOUT') return c.write || /\/pay\/.*\/status$/.test(c.path)
      ? unavailable(error, options, true) : '等待响应超时，请稍后重试';
    if (code === 'NETWORK' || code === 'ERR_NETWORK') return c.write
      ? '网络连接中断，'+unavailable(error, options, true) : '网络连接暂时中断，请检查网络后重试';
    if (status >= 500) return unavailable(error, options, c.write || /\/pay\/.*\/status$/.test(c.path));
    if (typeof value !== 'string') return options.fallback || fallback;
    value = value.trim();
    // Inspect before removing control characters, so split diagnostics cannot become public text.
    if (!value || value.length > 240 || /[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)) return options.fallback || fallback;
    var internal = /魔方云|智简魔方|idcsmart|\b(?:re)?mf_(?:cloud|dcim|finance)\b|SQLSTATE|SQL syntax|PDOException|mysqli|数据库|数据表|\b(?:table|column)\b.{0,80}(?:exist|unknown)|stack\s*trace|traceback|fatal\s*error|parse\s*error|\b(?:TypeError|ReferenceError|SyntaxError|Exception|ThinkPHP|Guzzle|Symfony)\b|cannot (?:read|set) propert|is not (?:defined|a function)|unexpected token|failed to fetch|network\s*error|load failed|request failed with status|timeout of \d|curl(?:\s*error)?|upstream|provider|供应商|上游服务|下游服务|ECONN\w*|ENOTFOUND|EAI_AGAIN|CORS|检查兼容性|主题脚本|模块计价接口|配置接口返回异常/i;
    var privateValue = /(?:^|[\s/])(?:runtime|config|vendor|app|storage|private)\/|[\w/.-]+\.(?:php|sql|sqlite|key|pem|env)(?:\b|$)|https?:\/\/|(?:\b\d{1,3}\.){3}\d{1,3}\b|(?:\/(?:www|root|etc|usr|var|home|srv|opt|tmp|runtime|config|vendor|app|storage|private)\/)|[a-z]:\\|[\w/.-]+\.(?:php|sql|sqlite|key|pem|env|jsx?|tsx?)(?::\d+|\s+on\s+line\b|\b)|(?:authorization|bearer|(?:access[_-]?|refresh[_-]?)?token|cookie|client[_-]?secret|api[_-]?(?:key|secret)|secret[_-]?key|password|密码|令牌|密钥)\s*[:=：]\s*\S+|\beyJ[A-Za-z0-9_-]{12,}|<[^>]+>|[{}]/i;
    if (internal.test(value) || privateValue.test(value) || !/[\u3400-\u9fff]/.test(value)) return options.fallback || fallback;
    if (/支付网关.{0,6}(?:未配置|未启用)|(?:管理员|系统后台|管理后台).{0,12}(?:配置|启用|设置).{0,4}支付网关/.test(value)) return '当前支付方式暂不可用，请稍后再试或联系客服';
    if (/(?:请|需要).{0,5}(?:联系管理员|在系统后台|在主题后台|在管理后台).{0,9}(?:安装|启用|检查).{0,4}(?:插件|模块)/.test(value)) return '这项服务暂时无法使用。如需帮助，请联系客服';
    return value;
  }
  function payload(data, options) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { msg: message(data, options) };
    function clean(value) {
      if (Array.isArray(value)) return value.map(clean);
      if (!value || typeof value !== 'object') return value;
      var output = {};
      Object.keys(value).forEach(function (key) {
        var item = value[key];
        if (key === 'operate_password' && [0,1,'0','1',false,true].indexOf(item) !== -1) output[key] = item;
        else if (/^(?:trace|stack|stack_trace|exception|file|line|sql|debug|error_info|previous|provider_error|error_detail|diagnostics|raw|headers|request|config|authorization|cookie|password|passwd|secret|token|access_token|refresh_token|api_key|api_secret|api_token|secret_key|client_secret|private_key|filepath|server_path|upstream_url|provider_url|operate_password)$/i.test(key)) return;
        else if (item && typeof item === 'object') output[key] = clean(item);
        else if (/^(?:msg|message|error|reason|tip|detail|description)$/i.test(key) && typeof item === 'string') output[key] = message(item);
        else if (typeof item === 'string' && (/(?:^|[\s/])(?:runtime|config|vendor|app|storage|private)\/|[\w/.-]+\.(?:php|sql|sqlite|key|pem|env)(?:\b|$)|https?:\/\/|(?:\b\d{1,3}\.){3}\d{1,3}\b|SQLSTATE|PDOException|stack trace|(?:\/(?:www|root|etc|usr|var|home|srv|opt|tmp|runtime|config|vendor|app|storage|private)\/)|[a-z]:\\|(?:Bearer|password|token|secret)\s*[:=]/i.test(item))) return;
        else output[key] = item;
      });
      return output;
    }
    var result = clean(data);
    result.msg = message(data, options);
    if (Object.prototype.hasOwnProperty.call(result, 'message')) result.message = result.msg;
    return result;
  }
  shared.Errors = { message: message, payload: payload };
})(typeof window !== 'undefined' ? window : globalThis);

/* CRA1 shared request contract. Framework adapters keep their existing return shapes. */
(function (root) {
  'use strict';
  var shared = root.CRA1Shared = root.CRA1Shared || {};
  shared.version = '1.0.0';
  if (shared.Request && shared.Request.requiresLogin) return;
  var BASE = '/console/v1';
  var PUBLIC_PAGES = ['login.htm', 'userStatus.htm', 'goodsList.htm', 'source.htm', 'news_detail.htm', 'helpTotal.htm', 'newsView.htm', 'goods.htm', 'goods_iframe.htm', 'goods_embed.htm', 'index_iframe.htm', 'agreement.htm', 'regist.htm', 'forget.htm', 'oauth.htm', '404.htm'];
  var redirecting = false;

  function requiresLogin() {
    var html = root.document && root.document.documentElement;
    var theme = html && html.getAttribute('data-cra1-theme') || shared.theme;
    if (theme === 'website' || !root.location) return false;
    var path = root.location.pathname;
    if (!/\.htm$/.test(path)) return false;
    var page = path.split('/').pop();
    if (/^\/[^/]+\.htm$/.test(path)) return PUBLIC_PAGES.indexOf(page) === -1;
    if (/^\/cart\/[^/]+\.htm$/.test(path)) return ['goodsList.htm', 'goods.htm', 'goods_iframe.htm', 'goods_embed.htm', 'index_iframe.htm'].indexOf(page) === -1;
    // Public article/help/download views belong only to their actual plugins.
    // A similarly named module or account-plugin page still requires a login.
    var plugin = /^\/plugin\/([1-9]\d*)\/([^/]+)\.htm$/.exec(path);
    if (plugin && html) {
      try {
        var views = { idcsmartnews: ['source', 'news_detail'], idcsmartannouncement: ['source', 'news_detail'], idcsmarthelp: ['source', 'helpTotal'] };
        var plugins = JSON.parse(html.getAttribute('addons_js') || '[]');
        if (plugins.some(function (item) { return String(item.id) === plugin[1] && (views[String(item.name).toLowerCase()] || []).indexOf(plugin[2]) !== -1; })) return false;
      } catch (error) { /* Unrecognized pages remain protected. */ }
    }
    return true;
  }

  function readStorage(key) {
    try { return root.localStorage.getItem(key) || ''; } catch (error) { return ''; }
  }
  function getToken() {
    try {
      if (root.self !== root.top && /\/goods_iframe\.htm$/.test(root.location.pathname)) {
        var token = new URLSearchParams(root.location.search).get('iframe_token');
        if (token) return token;
      }
    } catch (error) { /* A sandboxed frame can still use its local token. */ }
    return readStorage('jwt');
  }
  function headers(options) {
    options = options || {};
    var result = { Accept: 'application/json', language: options.language || readStorage('lang') || 'zh-cn' };
    var token = options.token === undefined ? getToken() : options.token;
    if (token) result.Authorization = 'Bearer ' + token;
    return result;
  }
  function query(params) {
    var parts = [];
    Object.keys(params || {}).forEach(function (key) {
      var value = params[key];
      if (value === undefined || value === null || value === '') return;
      (Array.isArray(value) ? value : [value]).forEach(function (item) {
        if (item === undefined || item === null) return;
        parts.push(encodeURIComponent(key + (Array.isArray(value) && !/\[\]$/.test(key) ? '[]' : '')) + '=' + encodeURIComponent(String(item)));
      });
    });
    return parts.join('&');
  }
  function unauthorized(options) {
    options = options || {};
    if (options.policy === 'ignore') return;
    // Preserve a newer login, but still redirect if a parallel 401 already
    // cleared the expired token before this protected-page request completed.
    var currentToken = getToken();
    if (options.token !== undefined && options.token !== currentToken &&
        (currentToken || options.policy !== 'redirect')) return;
    try { root.localStorage.removeItem('jwt'); } catch (error) { /* Storage may be disabled. */ }
    if (root.document) root.document.dispatchEvent(new CustomEvent('api:unauthorized'));
    if (options.policy !== 'redirect' || !requiresLogin() || redirecting) return;
    redirecting = true;
    try { root.sessionStorage.setItem('redirectUrl', root.location.href); } catch (error) { /* Optional return URL. */ }
    if (typeof root.location.replace === 'function') root.location.replace('/login.htm');
    else root.location.href = '/login.htm';
  }
  function failure(message, code, status, data, options) {
    if(shared.Errors)message=shared.Errors.message({message:message,code:code,status:status}, options);
    var error = new Error(message);
    error.msg = message;
    error.code = code;
    error.status = status || 0;
    if (options && options.method) error.method = options.method;
    if (data !== undefined) error.data = shared.Errors ? shared.Errors.payload(data, Object.assign({},options,{status:status})) : data;
    return error;
  }
  async function request(path, options) {
    options = options || {};
    path = String(path || '/');
    if (/^(?:[a-z]+:)?\/\//i.test(path) || /^[a-z]+:/i.test(path)) throw failure('请求地址无效', 'INVALID_URL');
    var method = String(options.method || 'GET').toUpperCase();
    var errorOptions = { method:method, path:path, orderCreation:options.orderCreation };
    var url = BASE + (path.charAt(0) === '/' ? path : '/' + path);
    // Explicit theme projections only; never accepts an arbitrary external URL.
    if (/^\/theme\/(?:access|host\/[1-9]\d*(?:\/field\/[1-9]\d*|\/app-preset-task\/[1-9]\d*\/log)?)$/.test(path)) url = '/cra1-shared/compat.php?target=' + encodeURIComponent(path.slice(6));
    var qs = query(options.params);
    if (qs) url += (url.indexOf('?') === -1 ? '?' : '&') + qs;
    var token = getToken();
    var requestHeaders = Object.assign(headers({ language: options.language, token: token }), options.headers || {});
    var body = options.body;
    var isForm = typeof root.FormData !== 'undefined' && body instanceof root.FormData;
    if (body !== undefined && method !== 'GET' && method !== 'HEAD' && !isForm) requestHeaders['Content-Type'] = 'application/json';
    var controller = new AbortController();
    var external = options.signal;
    var timedOut = false;
    var onAbort = function () { controller.abort(); };
    if (external) {
      if (external.aborted) controller.abort();
      else external.addEventListener('abort', onAbort, { once: true });
    }
    var timeout = options.timeout === undefined ? ((method === 'GET' || method === 'HEAD') ? 15000 : 30000) : Number(options.timeout);
    var timer = timeout > 0 ? root.setTimeout(function () { timedOut = true; controller.abort(); }, timeout) : null;
    try {
      var response = await root.fetch(url, {
        method: method, headers: requestHeaders, credentials: 'include', signal: controller.signal,
        body: body === undefined || method === 'GET' || method === 'HEAD' ? undefined : (isForm ? body : JSON.stringify(body)),
      });
      // Keep the timeout active while reading the response body.
      var text = await response.text();
      var envelope;
      try { envelope = text ? JSON.parse(text) : {}; }
      catch (error) {
        if (response.status === 401) envelope = {};
        else throw failure('服务响应异常，请稍后重试', 'BAD_RESPONSE', response.status >= 400 ? response.status : 503, undefined, errorOptions);
      }
      if (response.status === 401) envelope = envelope && typeof envelope === 'object' && !Array.isArray(envelope) ? envelope : {};
      if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)
          || (response.ok && envelope.status === undefined)) {
        throw failure('服务响应异常，请稍后重试', 'BAD_RESPONSE', response.status >= 400 ? response.status : 503, undefined, errorOptions);
      }
      var status = envelope && envelope.status !== undefined ? Number(envelope.status) : response.status;
      if (response.status === 401 || status === 401) {
        unauthorized({ policy: options.unauthorized || (requiresLogin() ? 'redirect' : 'notify'), token: token });
        envelope.msg = '登录已失效，请重新登录';
        if (Object.prototype.hasOwnProperty.call(envelope, 'message')) envelope.message = envelope.msg;
        throw failure(envelope && envelope.msg || '登录已失效，请重新登录', 'UNAUTHORIZED', 401, envelope, errorOptions);
      }
      if (!response.ok || (envelope && envelope.status !== undefined && status !== 200)) {
        if (!options.securityHandled && shared.Security && shared.Security.setup(envelope)) {
          if (timer !== null) { root.clearTimeout(timer); timer = null; }
          return await shared.Security.requireSetup(envelope, { signal: external });
        }
        if (!options.securityHandled && shared.Security && shared.Security.challenge(envelope)) {
          if (timer !== null) { root.clearTimeout(timer); timer = null; }
          return await shared.Security.perform(envelope, function (proof) {
            var retried = Object.assign({}, options, { securityHandled: true });
            if (Object.keys(proof).length) retried.body = Object.assign({}, body || {}, proof);
            return request(path, retried);
          }, { signal: external, token: token });
        }
        var errorStatus = response.ok ? status : response.status;
        if (shared.Errors) envelope = shared.Errors.payload(envelope, Object.assign({},errorOptions,{status:errorStatus}));
        throw failure(envelope.msg || '请求失败，请稍后重试', 'API_ERROR', errorStatus, envelope, errorOptions);
      }
      if (shared.Security && envelope.data && envelope.data.verification_expires_at) shared.Security.remember(envelope.data.verification_expires_at);
      return envelope;
    } catch (error) {
      if (timedOut) error = failure('等待响应超时，请稍后重试', 'TIMEOUT', 0, undefined, errorOptions);
      if (external && external.aborted) {
        var cancelled = failure('请求已取消', 'CANCELLED');
        cancelled.name = 'AbortError';
        error = cancelled;
      }
      if (!error || !error.code) error = failure('网络异常，请检查网络连接', 'NETWORK',0,undefined,errorOptions);
      error.method = method;
      if (options.orderCreation && method === 'POST') {
        var rejected = (error.code === 'UNAUTHORIZED' && error.status === 401) || error.code === 'SECURITY_CANCELLED' ||
          (error.code === 'API_ERROR' && [400,401,403,404,409,422,429].indexOf(Number(error.data && error.data.status)) >= 0 && Number(error.status) === Number(error.data.status));
        if (!rejected) error.uncertain = true;
      }
      throw error;
    } finally {
      if (timer !== null) root.clearTimeout(timer);
      if (external) external.removeEventListener('abort', onAbort);
    }
  }
  shared.Request = { request: request, headers: headers, getToken: getToken, query: query, unauthorized: unauthorized, requiresLogin: requiresLogin };
})(typeof window !== 'undefined' ? window : globalThis);

(function (root) {
  'use strict';
  var shared = root.CRA1Shared = root.CRA1Shared || {};
  var context = root.__CRA1_RUNTIME__ || {};
  var publicKeys = ['copyright_info','enterprise_address','enterprise_mailbox','enterprise_name','enterprise_telephone','feedback_type','website_name','website_url','terms_service_url','terms_privacy_url','currency_code','currency_prefix','currency_suffix','system_logo','official_website_logo','clientarea_logo_url','clientarea_logo_url_blank','lang_home','lang_list','lang_home_open','lang_home_follow_browser','theme_header_support','recharge_open','recharge_min','recharge_max','recharge_money_notice_content','recharge_pay_notice_content','cart_instruction','cart_instruction_content','cart_change_product','first_navigation','second_navigation','prohibit_user_information_changes','login_email_password','login_phone_password','login_phone_verify','register_email','register_phone','code_client_email_register','code_client_phone_register','client_strong_password_rule','balance_notice_show','donot_save_client_product_password','captcha_client_verify','captcha_client_update','captcha_client_security_verify','captcha_client_login','captcha_client_register','captcha_client_password_reset','captcha_client_oauth','captcha_client_login_error'];
  function filterCommon(value) {
    var clean = {};
    publicKeys.forEach(function (key) { if (Object.prototype.hasOwnProperty.call(value || {}, key)) clean[key] = value[key]; });
    if (Number(clean.recharge_open)!==1) ['recharge_min','recharge_max','recharge_money_notice_content','recharge_pay_notice_content'].forEach(function (key) { delete clean[key]; });
    if (Number(clean.cart_instruction)!==1) delete clean.cart_instruction_content;
    return clean;
  }
  shared.Navigation = {
    productListHref: function (value, id) {
      var raw = String(value || '');
      if (!id || !/^\/?productList\.htm(?:[?#]|$)/.test(raw)) return raw;
      var url = new URL(raw, root.location.origin + '/');
      url.searchParams.set('cloud_menu', id);
      return (raw.charAt(0) === '/' ? url.pathname : url.pathname.slice(1)) + url.search + url.hash;
    },
    href: function (item) {
      var raw=String(typeof item==='string'?item:(item && item.url)||'').trim();
      if(!raw)return '';
      var type=item && (item.type||item.source_type);
      if(type!=='embedded' && /^(?:mailto:|tel:|#)/i.test(raw))return raw;
      var u;try{u=new URL(raw,root.location.origin+'/')}catch(e){return ''}
      if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return '';
      if(u.origin===root.location.origin && u.pathname==='/custom_iframe.htm'){
        var tail=raw.split(/[?&]iframe_url=/)[1]||'';
        var target=/^https?:\/\//i.test(tail)?tail:u.searchParams.get('iframe_url');
        if(target)return '/custom_iframe.htm?iframe_url='+encodeURIComponent(target);
      }
      if(type==='embedded' && !(u.origin===root.location.origin && u.pathname==='/custom_iframe.htm'))
        return '/custom_iframe.htm?iframe_url='+encodeURIComponent(u.href);
      return u.origin===root.location.origin?u.pathname+u.search+u.hash:u.href;
    }
  };
  // The Vue shell, React pages and native cart share this public configuration.
  function memberSnapshot(remember) {
    if (root.__CRA1_MEMBER_SNAPSHOT__) return Promise.resolve(root.__CRA1_MEMBER_SNAPSHOT__);
    if (root.__CRA1_MEMBER_SNAPSHOT_PROMISE__) return root.__CRA1_MEMBER_SNAPSHOT_PROMISE__;
    async function read(retry) {
      var controller = new AbortController(), timer = root.setTimeout(function () { controller.abort(); }, 5000);
      try {
        var response = await root.fetch('/cra1-shared/snapshot.php?domain=member', { credentials: 'omit', cache: 'no-store', signal: controller.signal });
        var payload = response.ok ? await response.json() : null;
        if (payload && payload.status === 200 && payload.data) return payload.data;
        var status = Number(payload ? payload.status : response.status);
        if (!(status >= 500 || status === 429)) return null;
      } catch (error) {
        // A disconnected or timed-out read can recover on the next attempt.
      } finally {
        root.clearTimeout(timer);
      }
      return retry ? read(false) : null;
    }
    var pending = read(true).then(function (snapshot) {
      if (snapshot && remember !== false) {
        root.__CRA1_MEMBER_SNAPSHOT__ = snapshot;
        root.dispatchEvent(new CustomEvent('cra1:member-content', { detail: snapshot }));
      }
      return snapshot;
    }).finally(function () {
      if (root.__CRA1_MEMBER_SNAPSHOT_PROMISE__ === pending) delete root.__CRA1_MEMBER_SNAPSHOT_PROMISE__;
    });
    root.__CRA1_MEMBER_SNAPSHOT_PROMISE__ = pending;
    return pending;
  }
  shared.Runtime = {
    memberSnapshot: memberSnapshot,
    context: function () { return root.__CRA1_RUNTIME__ || context; },
    common: function () { return filterCommon(this.context().common || {}); },
    money: function (value, digits) {
      if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return '—';
      var currency = this.common();
      var precision = Number.isInteger(digits) ? Math.max(0, Math.min(4, digits)) : 2;
      return String(currency.currency_prefix ?? '¥') + Number(value).toFixed(precision) + String(currency.currency_suffix ?? '');
    },
    filterCommon: filterCommon,
    link: function (name) { return (this.context().links || {})[name] || ''; },
    error: function (error, options) { return shared.Errors.message(error, options); }
  };
  // Native module pages own /common and its cache, including third-party fields.
  // Navigation can use the theme projection without changing that contract.
  var element = root.document.documentElement;
  if (!element.hasAttribute('data-cra1-native-cart') && !element.hasAttribute('data-cra1-native-panel') &&
      !root.document.currentScript?.hasAttribute('data-cra1-domain-registration')) {
  try {
    var old = JSON.parse(root.localStorage.getItem('common_set_before') || '{}');
    root.localStorage.setItem('common_set_before', JSON.stringify(context.common ? filterCommon(context.common) : filterCommon(old)));
  } catch (error) { /* Storage is optional. */ }
  var originalSet;
  // Native Vue components still write this cache; enforce the same field contract.
  if (root.Storage && !root.Storage.prototype.__cra1Filtered) {
    originalSet = root.Storage.prototype.setItem;
    root.Storage.prototype.setItem = function (key, value) {
      if (key === 'common_set_before') { try { value = JSON.stringify(filterCommon(JSON.parse(value))); } catch (error) { value = '{}'; } }
      return originalSet.call(this, key, value);
    };
    root.Storage.prototype.__cra1Filtered = true;
  }
  }
  if (context.features) {
    root.__CRA1_FEAT__ = Object.assign({ready: !context.error}, context.features);
    root.__cra1FeatureFlags = function () { return Promise.resolve(root.__CRA1_FEAT__); };
  }
})(window);
(function(root){
 var shared=root.CRA1Shared, pending=null, access=null, savedToken='', generation=0;
 function can(data,rule){
  if(!data)return false;if(data.all===true)return true;
  if(rule.indexOf('action:')===0)return data.actions?.[rule.slice(7)]===true;
  var name=rule.replace(/\\+/g,'\\');if(name.indexOf('\\')<0)name='app\\home\\controller\\'+name.replace('::','Controller::');
  var normalize=function(v){return String(v).replace(/\\+/g,'\\')};
  return !(data.known||[]).some(function(v){return normalize(v)===name}) || (data.rules||[]).some(function(v){return normalize(v)===name});
 }
 function forUrl(url){
  var u;try{u=new URL(url,root.location.origin)}catch(e){return false}
  if(u.origin!==root.location.origin)return true;
  if(!access)return false;
  if(u.pathname==='/custom_iframe.htm'){
    var embedded=u.searchParams.get('iframe_url'),target;
    try{target=new URL(embedded,root.location.origin)}catch(e){return false}
    if(!embedded||target.pathname==='/custom_iframe.htm'||!['http:','https:'].includes(target.protocol)||!forUrl(target.href))return false;
  }
  // Apply the native page registry first, preferring a more specific query route.
  // Additional parameters (record IDs, pagination) do not bypass a page grant.
  var matches=(access.pages||[]).filter(function(page){
    var target;try{target=new URL(page.url,root.location.origin)}catch(e){return false}
    if(target.origin!==u.origin||target.pathname!==u.pathname)return false;
    return Array.from(target.searchParams).every(function(pair){return u.searchParams.getAll(pair[0]).includes(pair[1])});
  });
  if(access.all!==true && matches.length){
    var specificity=Math.max.apply(null,matches.map(function(p){return Array.from(new URL(p.url,root.location.origin).searchParams).length}));
    if(!matches.some(function(p){return Array.from(new URL(p.url,root.location.origin).searchParams).length===specificity&&p.allowed===true}))return false;
  }
  var file=u.pathname.split('/').pop(),tab=u.searchParams.get('tab'),rule='';
  if(file==='account.htm'&&!tab)return ['Account::update','Account::updatePassword','Account::creditList'].some(function(r){return can(access,r)});
  if(file==='account.htm')rule=({profile:'Account::update',security:'Account::updatePassword',credit:'Account::creditList'})[tab]||'';
  if(file==='finance.htm')rule=({orders:'Order::list',credit:'Account::creditList',transactions:'Transaction::list'})[tab||'orders']||'';
  if(file==='security_ssh.htm'){if(!shared.Runtime.context().features?.ssh)return false;}
  if(file==='security_group.htm'||file==='group_rules.htm'){if(!shared.Runtime.context().features?.security_group)return false;}
  if(file==='security.htm'||/^security_/.test(file))rule=({api:'Api::list',log:'Log::list'})[tab||'']||'';
  if(file==='recharge.htm'){if(shared.Runtime.context().features?.recharge_open!==1)return false;rule='Pay::recharge';}
  if(file==='withdrawal.htm'&&shared.Runtime.context().features?.withdraw_open!==1)return false;
  if(file==='orderDetail.htm')rule='Order::index';
  if(file==='cashier.htm')return can(access,'Order::index')&&can(access,'Pay::pay');
  if(file==='cart.htm'||u.pathname.indexOf('/cart/')===0)rule='Cart::index';
  if(file==='addTicket.htm')rule='addon\\idcsmart_ticket\\controller\\clientarea\\TicketController::create';
  if(file==='ticket.htm'||file==='ticketDetails.htm')rule='addon\\idcsmart_ticket\\controller\\clientarea\\TicketController::ticketList';
  if(file==='security.htm'&&tab==='ssh'&&!shared.Runtime.context().features?.ssh)return false;
  if(file==='security.htm'&&tab==='group'&&!shared.Runtime.context().features?.security_group)return false;
  return !rule||can(access,rule);
 }
 function invalidate(){generation++;access=null;pending=null;delete root.__CRA1_ACCESS__}
 shared.Access={can:can,canUrl:forUrl,invalidate:invalidate,read:function(){
  var token=shared.Request.getToken();if(savedToken!==token){savedToken=token;invalidate()}
  // Guests have no account permissions to load. Do not turn a public page into
  // a failed authenticated probe, or invent an authorized guest permission set.
  if(!token)return Promise.reject(new Error('当前未登录'));
  if(access)return Promise.resolve(access);
  // The website may probe a saved login while remaining publicly accessible.
  // Member pages require a login; public cart/auth pages are exempted by Request.
  if(!pending){var ticket=generation;pending=shared.Request.request('/theme/access',{unauthorized:shared.theme==='website'?'notify':'redirect'}).then(function(r){if(savedToken!==token||ticket!==generation)throw new Error('账户状态已改变，请重新加载');access=r.data;root.__CRA1_ACCESS__=access;return access}).catch(function(e){if(ticket===generation)pending=null;throw e});}
  return pending;
 }};
 root.document.addEventListener('api:unauthorized',function(){invalidate();savedToken=''});
})(window);

(()=>{var V=Object.create;var I=Object.defineProperty;var $=Object.getOwnPropertyDescriptor;var K=Object.getOwnPropertyNames;var G=Object.getPrototypeOf,N=Object.prototype.hasOwnProperty;var P=(s=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(s,{get:(e,h)=>(typeof require<"u"?require:e)[h]}):s)(function(s){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+s+'" is not supported')});var W=(s,e)=>()=>{try{return e||s((e={exports:{}}).exports,e),e.exports}catch(h){throw e=0,h}};var Q=(s,e,h,c)=>{if(e&&typeof e=="object"||typeof e=="function")for(let w of K(e))!N.call(s,w)&&w!==h&&I(s,w,{get:()=>e[w],enumerable:!(c=$(e,w))||c.enumerable});return s};var X=(s,e,h)=>(h=s!=null?V(G(s)):{},Q(e||!s||!s.__esModule?I(h,"default",{value:s,enumerable:!0}):h,s));var L=W(()=>{});var F=W((z,q)=>{(function(s,e){typeof z=="object"?q.exports=z=e():typeof define=="function"&&define.amd?define([],e):s.CryptoJS=e()})(z,function(){var s=s||(function(e,h){var c;if(typeof window<"u"&&window.crypto&&(c=window.crypto),typeof self<"u"&&self.crypto&&(c=self.crypto),typeof globalThis<"u"&&globalThis.crypto&&(c=globalThis.crypto),!c&&typeof window<"u"&&window.msCrypto&&(c=window.msCrypto),!c&&typeof global<"u"&&global.crypto&&(c=global.crypto),!c&&typeof P=="function")try{c=L()}catch{}var w=function(){if(c){if(typeof c.getRandomValues=="function")try{return c.getRandomValues(new Uint32Array(1))[0]}catch{}if(typeof c.randomBytes=="function")try{return c.randomBytes(4).readInt32LE()}catch{}}throw new Error("Native crypto module could not be used to get secure random number.")},b=Object.create||(function(){function t(){}return function(r){var i;return t.prototype=r,i=new t,t.prototype=null,i}})(),C={},H=C.lib={},S=H.Base=(function(){return{extend:function(t){var r=b(this);return t&&r.mixIn(t),(!r.hasOwnProperty("init")||this.init===r.init)&&(r.init=function(){r.$super.init.apply(this,arguments)}),r.init.prototype=r,r.$super=this,r},create:function(){var t=this.extend();return t.init.apply(t,arguments),t},init:function(){},mixIn:function(t){for(var r in t)t.hasOwnProperty(r)&&(this[r]=t[r]);t.hasOwnProperty("toString")&&(this.toString=t.toString)},clone:function(){return this.init.prototype.extend(this)}}})(),l=H.WordArray=S.extend({init:function(t,r){t=this.words=t||[],r!=h?this.sigBytes=r:this.sigBytes=t.length*4},toString:function(t){return(t||d).stringify(this)},concat:function(t){var r=this.words,i=t.words,o=this.sigBytes,u=t.sigBytes;if(this.clamp(),o%4)for(var a=0;a<u;a++){var _=i[a>>>2]>>>24-a%4*8&255;r[o+a>>>2]|=_<<24-(o+a)%4*8}else for(var p=0;p<u;p+=4)r[o+p>>>2]=i[p>>>2];return this.sigBytes+=u,this},clamp:function(){var t=this.words,r=this.sigBytes;t[r>>>2]&=4294967295<<32-r%4*8,t.length=e.ceil(r/4)},clone:function(){var t=S.clone.call(this);return t.words=this.words.slice(0),t},random:function(t){for(var r=[],i=0;i<t;i+=4)r.push(w());return new l.init(r,t)}}),m=C.enc={},d=m.Hex={stringify:function(t){for(var r=t.words,i=t.sigBytes,o=[],u=0;u<i;u++){var a=r[u>>>2]>>>24-u%4*8&255;o.push((a>>>4).toString(16)),o.push((a&15).toString(16))}return o.join("")},parse:function(t){for(var r=t.length,i=[],o=0;o<r;o+=2)i[o>>>3]|=parseInt(t.substr(o,2),16)<<24-o%8*4;return new l.init(i,r/2)}},v=m.Latin1={stringify:function(t){for(var r=t.words,i=t.sigBytes,o=[],u=0;u<i;u++){var a=r[u>>>2]>>>24-u%4*8&255;o.push(String.fromCharCode(a))}return o.join("")},parse:function(t){for(var r=t.length,i=[],o=0;o<r;o++)i[o>>>2]|=(t.charCodeAt(o)&255)<<24-o%4*8;return new l.init(i,r)}},n=m.Utf8={stringify:function(t){try{return decodeURIComponent(escape(v.stringify(t)))}catch{throw new Error("Malformed UTF-8 data")}},parse:function(t){return v.parse(unescape(encodeURIComponent(t)))}},f=H.BufferedBlockAlgorithm=S.extend({reset:function(){this._data=new l.init,this._nDataBytes=0},_append:function(t){typeof t=="string"&&(t=n.parse(t)),this._data.concat(t),this._nDataBytes+=t.sigBytes},_process:function(t){var r,i=this._data,o=i.words,u=i.sigBytes,a=this.blockSize,_=a*4,p=u/_;t?p=e.ceil(p):p=e.max((p|0)-this._minBufferSize,0);var g=p*a,A=e.min(g*4,u);if(g){for(var x=0;x<g;x+=a)this._doProcessBlock(o,x);r=o.splice(0,g),i.sigBytes-=A}return new l.init(r,A)},clone:function(){var t=S.clone.call(this);return t._data=this._data.clone(),t},_minBufferSize:0}),y=H.Hasher=f.extend({cfg:S.extend(),init:function(t){this.cfg=this.cfg.extend(t),this.reset()},reset:function(){f.reset.call(this),this._doReset()},update:function(t){return this._append(t),this._process(),this},finalize:function(t){t&&this._append(t);var r=this._doFinalize();return r},blockSize:512/32,_createHelper:function(t){return function(r,i){return new t.init(i).finalize(r)}},_createHmacHelper:function(t){return function(r,i){return new B.HMAC.init(t,i).finalize(r)}}}),B=C.algo={};return C})(Math);return s})});var U=W((R,T)=>{(function(s,e){typeof R=="object"?T.exports=R=e(F()):typeof define=="function"&&define.amd?define(["./core"],e):e(s.CryptoJS)})(R,function(s){return(function(e){var h=s,c=h.lib,w=c.WordArray,b=c.Hasher,C=h.algo,H=[],S=[];(function(){function d(y){for(var B=e.sqrt(y),t=2;t<=B;t++)if(!(y%t))return!1;return!0}function v(y){return(y-(y|0))*4294967296|0}for(var n=2,f=0;f<64;)d(n)&&(f<8&&(H[f]=v(e.pow(n,1/2))),S[f]=v(e.pow(n,1/3)),f++),n++})();var l=[],m=C.SHA256=b.extend({_doReset:function(){this._hash=new w.init(H.slice(0))},_doProcessBlock:function(d,v){for(var n=this._hash.words,f=n[0],y=n[1],B=n[2],t=n[3],r=n[4],i=n[5],o=n[6],u=n[7],a=0;a<64;a++){if(a<16)l[a]=d[v+a]|0;else{var _=l[a-15],p=(_<<25|_>>>7)^(_<<14|_>>>18)^_>>>3,g=l[a-2],A=(g<<15|g>>>17)^(g<<13|g>>>19)^g>>>10;l[a]=p+l[a-7]+A+l[a-16]}var x=r&i^~r&o,D=f&y^f&B^y&B,E=(f<<30|f>>>2)^(f<<19|f>>>13)^(f<<10|f>>>22),j=(r<<26|r>>>6)^(r<<21|r>>>11)^(r<<7|r>>>25),k=u+j+x+S[a]+l[a],J=E+D;u=o,o=i,i=r,r=t+k|0,t=B,B=y,y=f,f=k+J|0}n[0]=n[0]+f|0,n[1]=n[1]+y|0,n[2]=n[2]+B|0,n[3]=n[3]+t|0,n[4]=n[4]+r|0,n[5]=n[5]+i|0,n[6]=n[6]+o|0,n[7]=n[7]+u|0},_doFinalize:function(){var d=this._data,v=d.words,n=this._nDataBytes*8,f=d.sigBytes*8;return v[f>>>5]|=128<<24-f%32,v[(f+64>>>9<<4)+14]=e.floor(n/4294967296),v[(f+64>>>9<<4)+15]=n,d.sigBytes=v.length*4,this._process(),this._hash},clone:function(){var d=b.clone.call(this);return d._hash=this._hash.clone(),d}});h.SHA256=b._createHelper(m),h.HmacSHA256=b._createHmacHelper(m)})(Math),s.SHA256})});var O=X(U(),1);window.CRA1Shared.CheckoutHash=s=>(0,O.default)(s).toString();})();

/* Browser receipts prevent resubmitting the same checkout after a lost reply. */
(function (root) {
  'use strict';
  var shared=root.CRA1Shared, prefix='cra1:checkout:v1:';
  function account() {
    try { var info=JSON.parse(root.atob(shared.Request.getToken().split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).info;
      if(!/^[1-9]\d*$/.test(String(info.id)))return '';
      return info.id+':'+(info.sub_account_id||info.sub_id||0);
    }catch(e){return '';}
  }
  function canonical(value) {
    if(Array.isArray(value))return value.map(canonical);
    if(value&&typeof value==='object'){var next=Object.create(null);Object.keys(value).sort().forEach(function(k){next[k]=canonical(value[k]);});return next;}
    return value;
  }
  // V10 sends numeric amounts or decimal strings. A missing amount is never a free quote.
  function quoteAmount(value) {
    if (typeof value === 'string') {
      value = value.trim();
      if (!/^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return null;
    } else if (typeof value !== 'number') {
      return null;
    }
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
  }

  function usageRates(info, common, labels) {
    if (info.host_billing_cycle !== 'on_demand') return [];
    const currency = amount => (common.currency_prefix || '') + amount + (common.currency_suffix || '');
    const rate = (amount, digits, label) => ({
      label,
      display: amount === null ? '价格待确认' : currency(amount.toFixed(digits)),
    });
    const rates = [
      rate(quoteAmount(info.base_price), 2, labels.demand_text1 || '配置费'),
      rate(quoteAmount(info.base_renew_price), 4, '/' + (labels.demand_text2 || '小时')),
    ];
    const flow = quoteAmount(info.base_on_demand_flow_price);
    if (flow !== null && flow > 0) rates.push(rate(flow, 4, '/GB'));
    return rates;
  }

  function isEmptyOrder(response) {
    const order = response?.data?.order;
    return Number(response?.status) === 200 && order !== null && typeof order === 'object' &&
      !Array.isArray(order) && Object.keys(order).length === 0;
  }

  function loadCartQuotes(rows, quoteRow, isCurrent) {
    let nextIndex = 0;
    async function loadNext() {
      while (nextIndex < rows.length && isCurrent()) {
        const row = rows[nextIndex++];
        await quoteRow(row);
      }
    }
    const workers = Math.min(6, rows.length);
    return Promise.all(Array.from({length: workers}, loadNext));
  }

  // Store a digest only. Module options and custom fields can contain private values.
  function cartSelection(rows, positions, intent) {
    const owner = account();
    if (!owner || !intent || !Array.isArray(rows) || !Array.isArray(positions) || !positions.length) return null;
    const selected = [], seen = new Set();
    for (const position of positions) {
      if (!Number.isSafeInteger(position) || position < 0 || seen.has(position)) return null;
      const row = rows[position];
      if (!row || !/^[1-9]\d*$/.test(String(row.product_id)) || !/^[1-9]\d*$/.test(String(row.qty))) return null;
      const id = Number(row.product_id), qty = Number(row.qty);
      if (!Number.isSafeInteger(id) || !Number.isSafeInteger(qty)) return null;
      seen.add(position);
      selected.push([position, id, qty, row.config_options ?? {}, row.customfield ?? {}, row.self_defined_field ?? {}]);
    }
    return shared.CheckoutHash(JSON.stringify(canonical([owner, intent, selected])));
  }
  function uncertain() { var e=new Error('暂时无法确认下单结果，请先到财务中心查看是否已生成订单，避免重复下单。');e.code='CHECKOUT_UNCERTAIN';e.uncertain=true;return e; }
  function read(key) { var raw=root.localStorage.getItem(key);if(!raw)return null;var r=JSON.parse(raw);if(!r||!['pending','unknown','created'].includes(r.state)||!r.attempt)throw uncertain();return r; }
  function write(key,r) { var value=JSON.stringify(r);root.localStorage.setItem(key,value);if(root.localStorage.getItem(key)!==value)throw uncertain();return r; }
  function definite(e) {
    var status=Number(e?.data?.status||e?.response?.data?.status||e?.status);
    return !e?.uncertain&&!['BAD_RESPONSE','NETWORK','TIMEOUT'].includes(e?.code)&&[400,401,403,404,409,422,429].includes(status);
  }
  async function priorOrder(receipt) {
    try {
      if(!/^[1-9]\d*$/.test(String(receipt.orderId)))throw new Error();
      var result=await shared.Request.request('/order/'+receipt.orderId),order=result?.data?.order;
      if(Number(result?.status)!==200||!order||typeof order!=='object'||Array.isArray(order))throw new Error();
      // V10 returns an empty object for orders that are no longer available,
      // including deleted and cancelled orders. A failed read is not that result.
      if(Object.keys(order).length===0)return null;
      if(Number(order.id)!==Number(receipt.orderId))throw new Error();
      return order;
    }catch(cause){
      var error=new Error('暂时无法读取原订单，请稍后重试，或到财务中心查看订单。');
      error.code='CHECKOUT_LOOKUP_FAILED';throw error;
    }
  }
  async function submit(kind,params,send,options) {
    options=options||{};
    var token=shared.Request.getToken(),owner=account();if(!owner)throw new Error('登录状态无法确认，请刷新页面后重试');
    var fingerprint=shared.CheckoutHash(kind+':'+JSON.stringify(canonical(options.identity||params)));
    var key=prefix+owner+':'+fingerprint,lock='cra1-checkout:'+owner+':'+fingerprint;
    var intentKey=options.intent?key+':'+options.intent:key;
    function save(r){write(intentKey,r);return write(key,r);}
    function finish(r){write(intentKey,r);if(read(key)?.attempt===r.attempt)write(key,r);return r;}
    function forget(r,unavailable){
      var keys=[key,intentKey];if(unavailable&&r.intent)keys.push(key+':'+r.intent);
      keys.forEach(function(k){if(read(k)?.attempt===r.attempt)root.localStorage.removeItem(k);});
    }
    async function run() {
      if(token!==shared.Request.getToken())throw uncertain();
      var old=read(intentKey)||read(key);
      while(old){
        if(old.state==='pending'&&Date.now()-Number(old.startedAt)>120000){
          old=Object.assign({},old,{state:'unknown'});
          write(key+':'+old.intent,old);write(key,old);
        }
        if(old.state!=='created'){
          if(old.state==='pending'||!options.intent||old.intent===options.intent)throw uncertain();
          // A fresh selection starts a deliberate checkout. Keep the unresolved
          // receipt under its old intent; refreshing that checkout still stops.
          write(key+':'+old.intent,old);root.localStorage.removeItem(key);old=null;
        }
        if(old){
          var order=await priorOrder(old);
          if(token!==shared.Request.getToken())throw uncertain();
          if(!order||(options.intent&&old.intent!==options.intent&&['Paid','Cancelled','Refunded'].includes(order.status))){
            forget(old,!order);
            // An older per-visit receipt must not erase or hide a newer order.
            old=read(intentKey)||read(key);continue;
          }
          return {data:{status:200,data:{order_id:old.orderId}}};
        }
      }
      var attempt=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
      var receipt=save({state:'pending',attempt:attempt,intent:options.intent||'',startedAt:Date.now()});
      // Web Locks serializes tabs. Storage-only browsers also verify ownership
      // after yielding before any business request leaves the browser.
      if(!root.navigator?.locks){await new Promise(function(r){root.setTimeout(r,60);});if(read(key)?.attempt!==attempt)throw uncertain();}
      if (options.beforeSend) {
        try {
          await options.beforeSend();
          if (token !== shared.Request.getToken() || read(key)?.attempt !== attempt) throw uncertain();
        } catch (error) {
          // The order request has not been sent. A failed cart read can be retried.
          forget(receipt);
          throw error;
        }
      }
      try{
        if(token!==shared.Request.getToken())throw uncertain();
        var response=await send(),body=response?.data,id=body?.data?.order_id;
        if(Number(body?.status)!==200){var rejection=new Error(body?.msg||'订单未提交');rejection.data=body;throw rejection;}
        if(!/^[1-9]\d*$/.test(String(id)))throw uncertain();
        finish(Object.assign({},receipt,{state:'created',orderId:Number(id)}));return response;
      }catch(e){
        if(read(key)?.attempt===attempt){if(definite(e)){root.localStorage.removeItem(key);root.localStorage.removeItem(intentKey);}else save(Object.assign({},receipt,{state:'unknown'}));}
        throw e;
      }
    }
    if(root.navigator?.locks)return root.navigator.locks.request(lock,run);
    return run();
  }
  let domainScript;
  function domainCart() {
    if (shared.DomainCart) return Promise.resolve(shared.DomainCart);
    if (!domainScript) domainScript = new Promise((resolve,reject) => {
      const script = root.document.createElement('script');
      script.src = (root.__CRA1_PAYMENT_BASE__ || '/clientarea/template/pc/cra1').replace(/\/$/, '') + '/js/domain-cart.js';
      const fail = () => { domainScript=null; script.remove(); reject(new Error('域名购物车暂时无法打开，请重试。')); };
      script.onload = () => shared.DomainCart ? resolve(shared.DomainCart) : fail();
      script.onerror = fail;
      root.document.head.appendChild(script);
    });
    return domainScript;
  }
  shared.Checkout={isEmptyOrder:isEmptyOrder,domainCart:domainCart,owner:account,definite:definite,submit:submit,cartSelection:cartSelection,quoteAmount:quoteAmount,usageRates:usageRates,loadCartQuotes:loadCartQuotes};
})(window);
