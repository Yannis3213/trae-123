const API_BASE = '/api'

async function request(url, options = {}) {
  const token = localStorage.getItem('token')
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  })

  const data = await res.json()

  if (!res.ok) {
    throw new Error(data.error || '请求失败')
  }

  return data
}

export const authApi = {
  login: (username, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request('/auth/me'),
}

export const ticketApi = {
  list: (params = {}) => {
    const searchParams = new URLSearchParams(params)
    return request(`/tickets?${searchParams.toString()}`)
  },
  get: (id) => request(`/tickets/${id}`),
  create: (data) =>
    request('/tickets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  update: (id, data) =>
    request(`/tickets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  supplement: (id, data) =>
    request(`/tickets/${id}/supplement`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  submit: (id) =>
    request(`/tickets/${id}/submit`, { method: 'POST' }),
  return: (id, reason) =>
    request(`/tickets/${id}/return`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  resubmit: (id) =>
    request(`/tickets/${id}/resubmit`, { method: 'POST' }),
  auditPass: (id) =>
    request(`/tickets/${id}/audit-pass`, { method: 'POST' }),
  process: (id, data) =>
    request(`/tickets/${id}/process`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  submitArchive: (id) =>
    request(`/tickets/${id}/submit-archive`, { method: 'POST' }),
  archive: (id, archiveRemark) =>
    request(`/tickets/${id}/archive`, {
      method: 'POST',
      body: JSON.stringify({ archive_remark: archiveRemark }),
    }),
  batchSubmit: (ticketIds) =>
    request('/tickets/batch/submit', {
      method: 'POST',
      body: JSON.stringify({ ticket_ids: ticketIds }),
    }),
  batchReturn: (ticketIds, reason) =>
    request('/tickets/batch/return', {
      method: 'POST',
      body: JSON.stringify({ ticket_ids: ticketIds, reason }),
    }),
  batchDetail: (batchId) =>
    request(`/tickets/batch/detail?batch_id=${batchId}`),
  batchAudit: (batchId) =>
    request(`/tickets/batch/audit?batch_id=${batchId}`),
  audits: (id) => request(`/tickets/${id}/audits`),
  supplementDetails: (id) => request(`/tickets/${id}/supplement-details`),
  ticketWarnings: (id) => request(`/tickets/${id}/warnings`),
  ticketBatches: (id) => request(`/tickets/${id}/batches`),
}

export const statisticsApi = {
  get: () => request('/statistics'),
}
