const BASE_URL = '/api'

function getToken() {
  return localStorage.getItem('token')
}

function headers() {
  const h = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) {
    h['Authorization'] = `Bearer ${token}`
  }
  return h
}

async function request(method, path, body) {
  const opts = { method, headers: headers() }
  if (body !== undefined) {
    opts.body = JSON.stringify(body)
  }
  const res = await fetch(`${BASE_URL}${path}`, opts)
  if (res.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    window.location.href = '/login'
    throw new Error('未授权，请重新登录')
  }
  if (res.headers.get('content-type')?.includes('text/csv')) {
    if (!res.ok) {
      throw new Error('导出失败')
    }
    return res
  }
  const json = await res.json().catch(() => ({ success: false, error: '请求失败' }))
  if (!json.success) {
    throw new Error(json.error || '请求失败')
  }
  return json.data
}

export function login(username, password) {
  return request('POST', '/auth/login', { username, password })
}

export function getMe() {
  return request('GET', '/auth/me')
}

export function listBatchOrders(status) {
  const params = status ? `?status=${status}` : ''
  return request('GET', `/batch-orders${params}`)
}

export function getBatchOrder(id) {
  return request('GET', `/batch-orders/${id}`)
}

export function createBatchOrder(data) {
  return request('POST', '/batch-orders', data)
}

export function updateBatchOrder(id, data) {
  return request('PUT', `/batch-orders/${id}`, data)
}

export function supplementBatchOrder(id, data) {
  return request('POST', `/batch-orders/${id}/supplement`, data)
}

export function submitForReview(id) {
  return request('POST', `/batch-orders/${id}/submit`)
}

export function reviewBatchOrder(id, data) {
  return request('POST', `/batch-orders/${id}/review`, data)
}

export function archiveBatchOrder(id, data) {
  return request('POST', `/batch-orders/${id}/archive`, data)
}

export function correctBatchOrder(id, data) {
  return request('POST', `/batch-orders/${id}/correct`, data)
}

export function batchAction(data) {
  return request('POST', '/batch-orders/batch-action', data)
}

export function listProcessingRecords(orderId) {
  const params = orderId ? `?order_id=${orderId}` : ''
  return request('GET', `/processing-records${params}`)
}

export function createProcessingRecord(data) {
  return request('POST', '/processing-records', data)
}

export function listSampleArchives(orderId) {
  const params = orderId ? `?order_id=${orderId}` : ''
  return request('GET', `/sample-archives${params}`)
}

export function createSampleArchive(data) {
  return request('POST', '/sample-archives', data)
}

export function listAuditTrail(orderId) {
  const params = orderId ? `?order_id=${orderId}` : ''
  return request('GET', `/audit-trail${params}`)
}

export function listNotifications() {
  return request('GET', '/notifications')
}

export function markNotificationRead(id) {
  return request('PUT', `/notifications/${id}/read`)
}

export function getStatsOverview() {
  return request('GET', '/statistics/overview')
}

export function getStatsByStatus() {
  return request('GET', '/statistics/by-status')
}

export function getStatsByMonth() {
  return request('GET', '/statistics/by-month')
}

export async function exportCSV() {
  const res = await request('GET', '/export/csv')
  const blob = await res.blob()
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `batch-orders-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.URL.revokeObjectURL(url)
}
