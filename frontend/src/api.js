const API_BASE = '/api'

export const statusMap = {
  draft: { label: '草稿', color: '#9ca3af' },
  pending_receive: { label: '待签收', color: '#3b82f6' },
  exception: { label: '异常回传', color: '#ef4444' },
  received: { label: '签收完成', color: '#10b981' },
  correction: { label: '退回补正', color: '#f59e0b' },
  reviewed: { label: '已复核', color: '#8b5cf6' },
  archived: { label: '已归档', color: '#6b7280' }
}

export const roleMap = {
  registrar: '互借登记员',
  supervisor: '互借审核主管',
  reviewer: '图书馆复核负责人'
}

async function request(path, options = {}) {
  const token = localStorage.getItem('token')
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  })

  if (res.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    window.location.href = '/login'
    return null
  }

  const data = await res.json()
  if (!res.ok) {
    throw new Error(data.error || '请求失败')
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

  listApplications: (params = {}) => {
    const query = new URLSearchParams(params).toString()
    return request(`/applications${query ? '?' + query : ''}`)
  },

  getApplication: (id) => request(`/applications/${id}`),

  createApplication: (data) =>
    request('/applications', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  updateApplication: (id, data) =>
    request(`/applications/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    }),

  submitApplication: (id, remark = '') =>
    request(`/applications/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    }),

  returnForCorrection: (id, reason) =>
    request(`/applications/${id}/return-for-correction`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),

  approveApplication: (id, remark = '') =>
    request(`/applications/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    }),

  receiveApplication: (id, remark = '') =>
    request(`/applications/${id}/receive`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    }),

  markException: (id, reason) =>
    request(`/applications/${id}/mark-exception`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),

  reviewApplication: (id, remark = '') =>
    request(`/applications/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    }),

  archiveApplication: (id, remark = '') =>
    request(`/applications/${id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    }),

  batchProcess: (ids, action, allowOverdue = false) =>
    request('/applications/batch-process', {
      method: 'POST',
      body: JSON.stringify({ ids, action, allow_overdue: allowOverdue })
    }),

  listRecords: (id) => request(`/applications/${id}/records`),
  addRecord: (id, remark) =>
    request(`/applications/${id}/records`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    }),

  listAttachments: (id) => request(`/applications/${id}/attachments`),
  uploadAttachment: (id, file) => {
    const formData = new FormData()
    formData.append('file', file)
    const token = localStorage.getItem('token')
    return fetch(`${API_BASE}/applications/${id}/attachments`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData
    }).then(res => res.json())
  },

  listAuditNotes: (id) => request(`/applications/${id}/audit`),
  addAuditNote: (id, noteType, content) =>
    request(`/applications/${id}/audit`, {
      method: 'POST',
      body: JSON.stringify({ note_type: noteType, content })
    }),

  listUsers: () => request('/users')
}

export function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null')
  } catch {
    return null
  }
}

export function setAuth(token, user) {
  localStorage.setItem('token', token)
  localStorage.setItem('user', JSON.stringify(user))
}

export function clearAuth() {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
}

export function formatDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
