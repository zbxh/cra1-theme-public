// A browser receipt prevents accidental resubmission; it never grants API access.
// Do not expire uncertain attempts: a slow server may have created the order.
const PREFIX = 'cra1:disk-order:v1:'
const validId = value => /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value))
const tabOrders = new Map()
const sendingOrders = new Set()

// Only the receipt is stored. The selected image and any credentials stay in the form.
// Restricted browsers can still use the open page if session storage is unavailable.
export function imageOrderGuard(token, module, hostId, imageId, local) {
  if (!validId(imageId)) return null
  const scope = orderScope('cra1:image-order:v1:', token, module, hostId)
  const key = scope ? scope + ':' + imageId : 'image:' + imageId
  return tabOrderGuard(scope, key, local, 'cra1:image-order-updated')
}

export function appPresetOrderGuard(token, hostId, imageId, presetId, local) {
  if (!validId(imageId) || !validId(presetId)) return null
  const scope = orderScope('cra1:app-preset-order:v1:', token, 'mf_cloud', hostId)
  const key = [scope || 'preset:' + hostId, imageId, presetId].join(':')
  return tabOrderGuard(scope, key, local, 'cra1:app-preset-order-updated')
}

function tabOrderGuard(scope, key, local, eventName) {
  const cache = scope ? tabOrders : local
  const storage = {
    getItem(name) {
      if (cache.has(name)) return cache.get(name)
      try { return scope ? window.sessionStorage.getItem(name) : null } catch { return null }
    },
    setItem(name, value) {
      cache.set(name, value)
      try { if (scope) window.sessionStorage.setItem(name, value) } catch { /* Page receipt is still available. */ }
    },
    removeItem(name) {
      cache.set(name, null)
      try { if (scope) window.sessionStorage.removeItem(name) } catch { /* Keep the page receipt clear. */ }
    },
  }
  const guard = createOrderGuard(storage, key)
  return {
    ...guard,
    sending: () => sendingOrders.has(key),
    clearAfterConfirmation() { if (!sendingOrders.has(key)) storage.removeItem(key) },
    async submit(send) {
      const previous = guard.read()
      if (previous) return previous
      const receipt = guard.claim(String(Date.now()) + '-' + Math.random())
      if (!receipt) return guard.read()
      sendingOrders.add(key)
      try {
        const response = await send()
        if (!validId(response.data?.id)) return guard.update(receipt, 'unknown')
        return guard.update(receipt, 'created', response.data.id)
      } catch (error) {
        if (!definiteOrderRejection(error)) return guard.update(receipt, 'unknown')
        guard.clear(receipt)
        throw error
      } finally {
        sendingOrders.delete(key)
        window.dispatchEvent(new CustomEvent(eventName, {detail:key}))
      }
    },
  }
}

function orderScope(prefix, token, module, hostId, decode = value => atob(value)) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const info = JSON.parse(decode(payload)).info
    const child = Number(info.sub_account_id || info.sub_id || 0)
    if (!validId(info.id) || !Number.isSafeInteger(child) || child < 0 || !validId(hostId) || !/^mf_(cloud|dcim)$/.test(module)) return ''
    return prefix + [info.id, child, module, hostId].join(':')
  } catch { return '' }
}

export function diskOrderScope(token, module, hostId, decode) {
  return orderScope(PREFIX, token, module, hostId, decode)
}

export function definiteOrderRejection(error) {
  // Only a native, explicit validation/authentication refusal is safe to retry.
  // HTTP failures, invalid bodies, timeouts and unknown exceptions are uncertain.
  if (error?.uncertain) return false
  if (error?.code === 'SECURITY_CANCELLED') return true // challenge cancelled before submission
  if (error?.code === 'UNAUTHORIZED' && Number(error.status) === 401) return true
  const status = Number(error?.data?.status)
  return error?.code === 'API_ERROR' && [400, 401, 403, 404, 409, 422, 429].includes(status)
    && Number(error.status) === status
}

function createOrderGuard(storage, key) {
  if (!key) throw Error('登录状态无法确认，请刷新页面后重试')
  function read() {
    const raw = storage.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw)
    if (!value || !['pending', 'unknown', 'created'].includes(value.state) || typeof value.attempt !== 'string'
      || !Number.isFinite(value.startedAt) || (value.state === 'created' && !validId(value.orderId))) {
      throw Error('订单记录暂时无法读取，请先到财务中心核对订单')
    }
    return value
  }
  function write(value) {
    storage.setItem(key, JSON.stringify(value))
    if (storage.getItem(key) !== JSON.stringify(value)) throw Error('无法保存本次订单记录，请检查浏览器存储设置后重试')
    return value
  }
  return {
    key, read,
    claim(attempt, startedAt = Date.now()) {
      if (read()) return null
      return write({ state: 'pending', attempt, startedAt })
    },
    update(receipt, state, orderId) {
      const current = read()
      if (current?.attempt !== receipt.attempt) throw Error('订单状态已变化，请重新打开查看')
      return write({ ...current, state, ...(validId(orderId) ? { orderId: Number(orderId) } : {}) })
    },
    clear(receipt) {
      if (read()?.attempt === receipt.attempt) storage.removeItem(key)
    },
  }
}

export function validQuoteAmount(value) {
  return (typeof value === 'number' || typeof value === 'string') && String(value).trim() !== ''
    && Number.isFinite(Number(value)) && Number(value) >= 0
}
export {createOrderGuard as createDiskOrderGuard}
