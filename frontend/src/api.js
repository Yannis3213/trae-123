const API_BASE = 'http://localhost:8006/api'

const getHeaders = () => {
  const user = JSON.parse(localStorage.getItem('currentUser') || '{}')
  return {
    'Content-Type': 'application/json',
    'X-Role': user.role || '',
    'X-Username': user.username || ''
  }
}

export const setCurrentUser = (user) => {
  localStorage.setItem('currentUser', JSON.stringify(user))
}

export const getCurrentUser = () => {
  return JSON.parse(localStorage.getItem('currentUser') || 'null')
}

export const listUsers = async () => {
  const res = await fetch(`${API_BASE}/users`)
  return res.json()
}

export const getCurrentUserInfo = async () => {
  const res = await fetch(`${API_BASE}/users/current`, {
    headers: getHeaders()
  })
  if (!res.ok) throw new Error('获取用户信息失败')
  return res.json()
}

export const listOrders = async (params = {}) => {
  const query = new URLSearchParams(params).toString()
  const res = await fetch(`${API_BASE}/orders?${query}`, {
    headers: getHeaders()
  })
  if (!res.ok) throw new Error('获取列表失败')
  return res.json()
}

export const getOrder = async (id) => {
  const res = await fetch(`${API_BASE}/orders/${id}`, {
    headers: getHeaders()
  })
  if (!res.ok) throw new Error('获取详情失败')
  return res.json()
}

export const createOrder = async (data) => {
  const res = await fetch(`${API_BASE}/orders`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail || '创建失败')
  }
  return res.json()
}

export const updateOrderStatus = async (id, data) => {
  const res = await fetch(`${API_BASE}/orders/${id}/status`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail || '操作失败')
  }
  return res.json()
}

export const supplementOrder = async (id, data) => {
  const res = await fetch(`${API_BASE}/orders/${id}/supplement`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail || '补正失败')
  }
  return res.json()
}

export const batchProcess = async (data) => {
  const res = await fetch(`${API_BASE}/batch/process`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail || '批量处理失败')
  }
  return res.json()
}

export const getStatistics = async () => {
  const res = await fetch(`${API_BASE}/statistics`, {
    headers: getHeaders()
  })
  if (!res.ok) throw new Error('获取统计失败')
  return res.json()
}

export const seedData = async () => {
  const res = await fetch(`${API_BASE}/seed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  })
  return res.json()
}

export const createCuttingReceipt = async (orderId, data) => {
  const res = await fetch(`${API_BASE}/orders/${orderId}/cutting-receipt`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail || '补录失败')
  }
  return res.json()
}

export const confirmFollowerCuttingReceipt = async (receiptId, data) => {
  const res = await fetch(`${API_BASE}/cutting-receipts/${receiptId}/follower-confirm`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail || '确认失败')
  }
  return res.json()
}

export const confirmPatternCuttingReceipt = async (receiptId, data) => {
  const res = await fetch(`${API_BASE}/cutting-receipts/${receiptId}/pattern-confirm`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(data)
  })
  if (!res.ok) {
    const err = await res.json()
    throw new Error(err.detail || '确认失败')
  }
  return res.json()
}
