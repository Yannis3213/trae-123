const API_BASE = '/api'

function getAuthHeader() {
  const token = localStorage.getItem('token')
  return token ? { 'Authorization': `Bearer ${token}` } : {}
}

async function request(url, options = {}) {
  const isFormData = options.body instanceof FormData
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...getAuthHeader(),
    ...(options.headers || {})
  }

  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers
  })

  if (response.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    window.dispatchEvent(new CustomEvent('auth-changed', { detail: { authenticated: false } }))
    throw new Error('登录已过期，请重新登录')
  }

  const data = await response.json().catch(() => ({}))
  
  if (!response.ok) {
    let detail = data.detail || data.message || `请求失败: ${response.status}`
    let msg = detail
    let detailObj = null
    
    if (typeof detail === 'object' && detail !== null) {
      detailObj = detail
      msg = detail.message || detail.detail || `请求失败: ${response.status}`
    } else {
      try {
        const parsed = JSON.parse(detail)
        if (parsed && typeof parsed === 'object') {
          detailObj = parsed
          msg = parsed.message || parsed.detail || detail
        }
      } catch {}
    }
    
    const error = new Error(msg)
    if (detailObj) {
      error.detail = detailObj
    }
    error.status = response.status
    throw error
  }

  return data
}

export const api = {
  login: (username, password) => 
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    }),

  getMe: () => request('/auth/me'),

  getApplications: (params = {}) => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') {
        query.append(k, v)
      }
    })
    return request(`/applications?${query.toString()}`)
  },

  getApplication: (id) => request(`/applications/${id}`),

  createApplication: (data) => 
    request('/applications', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  assignApplication: (id, data) =>
    request(`/applications/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  submitTransferDocs: (data) =>
    request('/modules/transfer-documents', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  submitCorrection: (data) =>
    request('/modules/material-correction', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  submitCompletion: (data) =>
    request('/modules/completion-writeback', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  returnApplication: (id, data) =>
    request(`/applications/${id}/return`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getProcessingRecords: (id) => request(`/applications/${id}/records`),

  getAuditNotes: (id) => request(`/applications/${id}/audit-notes`),

  createAuditNote: (data) =>
    request('/audit-notes', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getExceptions: (id) => request(`/applications/${id}/exceptions`),

  getStatistics: () => request('/statistics'),

  batchImport: (file) => {
    const formData = new FormData()
    formData.append('file', file)
    return request('/batch/import', {
      method: 'POST',
      body: formData,
      headers: {}
    })
  },

  batchTransferDocs: (items) =>
    request('/batch/transfer-documents', {
      method: 'POST',
      body: JSON.stringify(items)
    }),

  batchCompletion: (items) =>
    request('/batch/completion-writeback', {
      method: 'POST',
      body: JSON.stringify(items)
    }),

  refreshQueue: () => request('/queue/refresh')
}
