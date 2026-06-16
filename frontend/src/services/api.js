const BASE_URL = '/api'

function getToken() {
  return localStorage.getItem('token') || ''
}

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  const token = getToken()
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(url, {
    ...options,
    headers,
  })

  if (res.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    if (typeof window !== 'undefined' && !path.includes('/auth/login')) {
      alert('登录已过期，请重新登录')
      window.location.href = '/login'
    }
    return { code: -1, message: '登录已过期', data: null }
  }

  if (res.status === 403) {
    const data = await res.json().catch(() => ({ message: '无权限操作' }))
    alert(`⚠️ 权限不足：${data.message || '您无权限执行此操作'}`)
    return { code: -1, message: data.message || '无权限操作', data: null, http_status: 403 }
  }

  if (res.status === 409) {
    const data = await res.json().catch(() => ({ message: '数据已被修改' }))
    alert(`🔄 并发冲突：${data.message || '数据已被他人修改，请刷新后重试'}`)
    return { code: -1, message: data.message || '并发冲突', data: null, http_status: 409 }
  }

  const data = await res.json()
  return data
}

export const api = {
  login: (username, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request('/auth/me'),

  getDashboardStats: () => request('/dashboard/stats'),

  listInquiryOrders: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/inquiry-orders?${query}`)
  },

  getInquiryOrder: (id) => request(`/inquiry-orders/${id}`),

  createInquiryOrder: (data) =>
    request('/inquiry-orders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  correctInquiryOrder: (id, data) =>
    request(`/inquiry-orders/${id}/correction`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  handleInquiryOrder: (id, data) =>
    request(`/inquiry-orders/${id}/handle`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  reviewInquiryOrder: (id, data) =>
    request(`/inquiry-orders/${id}/review`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  returnInquiryOrder: (id, data) =>
    request(`/inquiry-orders/${id}/return`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  batchHandle: (data) =>
    request('/inquiry-orders/batch-handle', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getOrderHistory: (id) => request(`/inquiry-orders/${id}/history`),

  getOrderExceptions: (id) => request(`/inquiry-orders/${id}/exceptions`),

  listAuditTrails: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/audit-trails?${query}`)
  },
}
