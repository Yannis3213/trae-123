const API_BASE = '/api'

const _statusBase = {
  pending_receive: { label: '待签收', color: '#3b82f6' },
  exception: { label: '异常回传', color: '#ef4444' },
  received: { label: '签收完成', color: '#10b981' }
}

export function getStatusDisplay(app) {
  if (!app) return { label: '-', color: '#9ca3af', subLabel: '' }
  const base = _statusBase[app.status] || { label: app.status, color: '#9ca3af' }
  let subLabel = ''
  if (app.flow_phase === 'draft') subLabel = '草稿'
  else if (app.flow_phase === 'correction') subLabel = '退回补正'
  else if (app.flow_phase === 'reviewed') subLabel = '已复核'
  else if (app.flow_phase === 'archived' || app.is_archived) subLabel = '已归档'
  return {
    label: base.label,
    color: base.color,
    subLabel,
    fullLabel: subLabel ? `${base.label}·${subLabel}` : base.label
  }
}

export const statusFilterOptions = [
  { value: 'all', label: '全部' },
  { value: 'pending_receive', label: '待签收', color: '#3b82f6' },
  { value: 'exception', label: '异常回传', color: '#ef4444' },
  { value: 'received', label: '签收完成', color: '#10b981' }
]

export const evidenceTypeMap = {
  document: { label: '申请文档', color: '#3b82f6' },
  evidence: { label: '流转证据', color: '#10b981' },
  exception: { label: '异常凭证', color: '#ef4444' },
  archive: { label: '归档材料', color: '#6b7280' }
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

  updateException: (id, exceptionReason) =>
    request(`/applications/${id}/update-exception`, {
      method: 'POST',
      body: JSON.stringify({ exception_reason: exceptionReason })
    }),

  listRecords: (id) => request(`/applications/${id}/records`),
  addRecord: (id, remark) =>
    request(`/applications/${id}/records`, {
      method: 'POST',
      body: JSON.stringify({ remark })
    }),

  listAttachments: (id) => request(`/applications/${id}/attachments`),
  uploadAttachment: (id, file, meta = {}) => {
    const formData = new FormData()
    formData.append('file', file)
    if (meta.evidence_type) formData.append('evidence_type', meta.evidence_type)
    if (meta.description) formData.append('description', meta.description)
    const token = localStorage.getItem('token')
    return fetch(`${API_BASE}/applications/${id}/attachments`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData
    }).then(res => res.json())
  },
  uploadAttachmentJson: (id, meta) =>
    request(`/applications/${id}/attachments`, {
      method: 'POST',
      body: JSON.stringify({
        file_name: meta.file_name,
        file_type: meta.file_type || 'application/octet-stream',
        evidence_type: meta.evidence_type || 'document',
        description: meta.description || ''
      })
    }),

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
