const API_BASE = '/api'

export const statusMap = {
  pending_import: '待导入',
  pending_verify: '待核验',
  pending_audit: '待审计',
  pending_process: '待处理',
  processing: '处理中',
  pending_followup: '待回访',
  completed: '已完成',
  rejected: '已驳回',
  conflict: '状态冲突',
}

async function request(url, options = {}) {
  const token = localStorage.getItem('token')
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  try {
    const res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers,
    })

    let data = {}
    try {
      data = await res.json()
    } catch (e) {
      // 空响应
    }

    if (res.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      if (window.location.hash !== '#/login') {
        window.location.hash = '#/login'
      }
      throw new Error(data.error || '未登录或登录已过期')
    }

    if (!res.ok) {
      throw new ApiError(res.status, data)
    }

    return data
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new Error(e.message || '网络错误')
  }
}

class ApiError extends Error {
  constructor(status, data) {
    super(data?.error || `请求失败 (${status})`)
    this.status = status
    this.data = data || {}
    this.code = data?.code
  }
}

export const api = {
  // 认证
  login: (data) => request('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
  getRoles: () => request('/auth/roles'),
  getUsers: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/auth/users${q ? '?' + q : ''}`)
  },

  // 会员服务单
  listOrders: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/service-orders${q ? '?' + q : ''}`)
  },
  getOrder: (id) => request(`/service-orders/${id}`),
  createOrder: (data) => request('/service-orders', { method: 'POST', body: JSON.stringify(data) }),
  updateOrder: (id, data) => request(`/service-orders/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  updateOrderStatus: (id, data) => request(`/service-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  batchUpdateStatus: (data) => request('/service-orders/batch-status', { method: 'PATCH', body: JSON.stringify(data) }),
  deleteOrder: (id) => request(`/service-orders/${id}`, { method: 'DELETE' }),
  checkConflict: (id) => request(`/service-orders/${id}/check-conflict`),
  getStatusOptions: (currentStatus) => {
    const q = currentStatus ? `?currentStatus=${encodeURIComponent(currentStatus)}` : ''
    return request(`/service-orders/status-options${q}`)
  },
  getServiceTypes: () => request('/service-orders/service-types'),
  listBatchAdvanceFailures: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/service-orders/batch-advance-failures${q ? '?' + q : ''}`)
  },

  // 会员
  listMembers: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/members${q ? '?' + q : ''}`)
  },
  getMember: (id) => request(`/members/${id}`),
  createMember: (data) => request('/members', { method: 'POST', body: JSON.stringify(data) }),

  // 导入
  previewImport: (formData) => {
    const token = localStorage.getItem('token')
    return fetch(`${API_BASE}/import/preview`, {
      method: 'POST',
      headers: token ? { 'Authorization': `Bearer ${token}` } : {},
      body: formData,
    }).then(async (res) => {
      const data = await res.json()
      if (!res.ok) throw new ApiError(res.status, data)
      return data
    })
  },
  confirmImport: (data) => request('/import/upload', { method: 'POST', body: JSON.stringify(data) }),
  listBatches: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/import/batches${q ? '?' + q : ''}`)
  },
  getBatch: (batchNo) => request(`/import/batches/${batchNo}`),
  getBatchFailures: (batchNo, params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/import/batches/${batchNo}/failures${q ? '?' + q : ''}`)
  },
  listAllFailures: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/import/failures${q ? '?' + q : ''}`)
  },
  downloadTemplate: () => {
    const token = localStorage.getItem('token')
    return fetch(`${API_BASE}/import/template`, {
      headers: token ? { 'Authorization': `Bearer ${token}` } : {},
    })
  },

  // 轨迹
  listTracks: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/tracks${q ? '?' + q : ''}`)
  },
  addTrack: (data) => request('/tracks', { method: 'POST', body: JSON.stringify(data) }),

  // 附件
  listAttachments: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/attachments${q ? '?' + q : ''}`)
  },
  createAttachment: (data) => request('/attachments', { method: 'POST', body: JSON.stringify(data) }),

  // 证据
  listEvidences: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/evidences${q ? '?' + q : ''}`)
  },

  // 统计
  dashboardStats: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/statistics/dashboard${q ? '?' + q : ''}`)
  },
  clinicStats: () => request('/statistics/clinic'),
  serviceTypeStats: () => request('/statistics/service-type'),
  roleWorkload: () => request('/statistics/role-workload'),
}

export default api
