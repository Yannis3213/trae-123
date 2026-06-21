const API_BASE = '/api'

const getToken = () => localStorage.getItem('token')

const request = async (url, options = {}) => {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }
  const token = getToken()
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  })

  if (res.status === 401) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    window.dispatchEvent(new CustomEvent('auth:logout'))
    throw new Error('未授权')
  }

  if (!res.ok) {
    let msg = '请求失败'
    try {
      const data = await res.text()
      msg = data || msg
    } catch (e) {}
    throw new Error(msg)
  }

  const text = await res.text()
  try {
    return text ? JSON.parse(text) : null
  } catch (e) {
    return text
  }
}

export const api = {
  login: (username, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request('/auth/me'),
  getUsers: () => request('/users'),
  getStats: () => request('/stats'),
  getPlanSummaries: () => request('/plan-summaries'),

  listPlans: (status) =>
    request(status ? `/media-plans?status=${encodeURIComponent(status)}` : '/media-plans'),

  getPlan: (id) => request(`/media-plans/${id}`),

  createPlan: (data) =>
    request('/media-plans', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  dispatchPlan: (id) =>
    request(`/media-plans/${id}/dispatch`, { method: 'POST' }),

  processPlan: (id, data) =>
    request(`/media-plans/${id}/process`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  submitCorrection: (id, data) =>
    request(`/media-plans/${id}/correction`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  reprocessPlan: (id, remark) =>
    request(`/media-plans/${id}/reprocess`, {
      method: 'POST',
      body: JSON.stringify({ remark: remark || '' }),
    }),

  reviewPlan: (id, action, remark) =>
    request(`/media-plans/${id}/review/${action}`, {
      method: 'POST',
      body: JSON.stringify({ remark: remark || '' }),
    }),

  batchDispatch: (ids, remark) =>
    request('/media-plans/batch-dispatch', {
      method: 'POST',
      body: JSON.stringify({ ids, remark, action: 'dispatch' }),
    }),

  getSchedule: (planId) => request(`/schedules/${planId}`),
  getBudget: (planId) => request(`/budgets/${planId}`),
  getEffect: (planId) => request(`/effects/${planId}`),
}

export const ROLES = {
  CLIENT_EXEC: 'client_exec',
  CREATIVE_DIR: 'creative_director',
  ACCOUNT_DIR: 'account_director',
}

export const ROLE_LABELS = {
  client_exec: '客户执行',
  creative_director: '创意主管',
  account_director: '客户总监',
}

export const STATUSES = ['待派发', '处理中', '已关闭']

export const OUTCOMES = ['顺利', '缺证据', '逾期', '退回补正', '状态冲突']

export const REJECT_SOURCE = {
  NONE: '',
  CREATIVE_RETURN: 'creative_return',
  DIRECTOR_REJECT: 'director_reject',
}

export const REJECT_SOURCE_LABELS = {
  creative_return: '创意主管退回补正',
  director_reject: '客户总监复核驳回',
}
