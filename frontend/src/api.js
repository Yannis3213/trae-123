const API_BASE = '/api'

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  })
  const data = await res.json()
  if (!res.ok) {
    throw { status: res.status, ...data }
  }
  return data
}

export async function login(username, password) {
  return apiFetch('/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export async function getMe(userId) {
  return apiFetch(`/me?user_id=${userId}`)
}

export async function listOrders(params = {}) {
  const qs = new URLSearchParams(params).toString()
  return apiFetch(`/orders?${qs}`)
}

export async function getOrder(id) {
  return apiFetch(`/orders/${id}`)
}

export async function createOrder(data) {
  return apiFetch('/orders', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function dispatchOrder(id, data) {
  return apiFetch(`/orders/${id}/dispatch`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export async function reviewOrder(id, data) {
  return apiFetch(`/orders/${id}/review`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export async function returnOrder(id, data) {
  return apiFetch(`/orders/${id}/return`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export async function batchImport(formData) {
  const res = await fetch(`${API_BASE}/import`, {
    method: 'POST',
    body: formData,
  })
  const data = await res.json()
  if (!res.ok) {
    throw { status: res.status, ...data }
  }
  return data
}

export async function listImportBatches() {
  return apiFetch('/import/batches')
}

export async function getImportResult(batchId) {
  return apiFetch(`/import/${batchId}`)
}

export async function listAudit(params = {}) {
  const qs = new URLSearchParams(params).toString()
  return apiFetch(`/audit?${qs}`)
}

export async function getAuditStats() {
  return apiFetch('/audit/stats')
}

export async function exportAudit() {
  window.open(`${API_BASE}/audit/export`, '_blank')
}

export async function uploadAttachment(orderId, formData) {
  const res = await fetch(`${API_BASE}/orders/${orderId}/attachments`, {
    method: 'POST',
    body: formData,
  })
  const data = await res.json()
  if (!res.ok) {
    throw { status: res.status, ...data }
  }
  return data
}
