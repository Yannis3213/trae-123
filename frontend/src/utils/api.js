const API_BASE = '/api'

async function request(path, options = {}) {
  const token = localStorage.getItem('token')
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    const message = data.message || data.error || `请求失败 (${res.status})`
    throw new Error(message)
  }

  if (data.code !== 0 && data.code !== undefined) {
    const message = data.message || `操作失败 (${data.code})`
    throw new Error(message)
  }

  return data.data !== undefined ? data.data : data
}

export const api = {
  login: (username, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request('/auth/me'),

  getUsers: () => request('/users'),

  getTasks: (params = {}) => {
    const search = new URLSearchParams(params).toString()
    return request(`/tasks${search ? `?${search}` : ''}`)
  },

  getTask: (id) => request(`/tasks/${id}`),

  createTask: (data) =>
    request('/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  addEvidence: (data) =>
    request('/tasks/evidence', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  auditTask: (data) =>
    request('/tasks/audit', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  reviewTask: (data) =>
    request('/tasks/review', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  resubmitTask: (id, version) =>
    request(`/tasks/${id}/resubmit`, {
      method: 'POST',
      body: JSON.stringify({ version }),
    }),

  batchAudit: (data) =>
    request('/tasks/batch-audit', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  addAuditNote: (data) =>
    request('/tasks/audit-notes', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getStats: () => request('/stats'),
}
