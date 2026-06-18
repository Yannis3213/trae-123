import axios from 'axios'

const request = axios.create({
  baseURL: 'http://localhost:8001/api',
  timeout: 10000
})

request.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = token
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

request.interceptors.response.use(
  (response) => {
    return response.data
  },
  (error) => {
    return Promise.reject(error)
  }
)

const auth = {
  login: (data) => {
    return request.post('/auth/login', data)
  },
  getCurrentUser: () => {
    return request.get('/auth/me')
  },
  logout: () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }
}

const orders = {
  list: (params) => {
    return request.get('/orders', { params })
  },
  get: (id) => {
    return request.get(`/orders/${id}`)
  },
  create: (data) => {
    return request.post('/orders', data)
  },
  update: (id, data) => {
    return request.put(`/orders/${id}`, data)
  },
  delete: (id) => {
    return request.delete(`/orders/${id}`)
  },
  submitCheck: (id, data) => {
    return request.post(`/orders/${id}/submit`, data || {})
  },
  startCheck: (id, data) => {
    return request.post(`/orders/${id}/start-check`, data || {})
  },
  passCheck: (id, data) => {
    return request.post(`/orders/${id}/pass-check`, data || {})
  },
  returnCorrection: (id, data) => {
    return request.post(`/orders/${id}/return`, data)
  },
  markShortage: (id, data) => {
    return request.post(`/orders/${id}/mark-shortage`, data)
  },
  markOverdue: (id, data) => {
    return request.post(`/orders/${id}/mark-overdue`, data)
  },
  submitReview: (id, data) => {
    return request.post(`/orders/${id}/submit-review`, data || {})
  },
  passReview: (id, data) => {
    return request.post(`/orders/${id}/pass-review`, data || {})
  },
  markConflict: (id, data) => {
    return request.post(`/orders/${id}/mark-conflict`, data)
  },
  handleCorrection: (orderId, correctionId, data) => {
    return request.post(`/orders/${orderId}/corrections/${correctionId}/handle`, data)
  },
  resolveException: (id) => {
    return request.post(`/exceptions/${id}/resolve`)
  },
  batchHandle: (data) => {
    return request.post('/orders/batch', data)
  },
  uploadEvidence: (orderId, data) => {
    return request.post(`/orders/${orderId}/evidence`, data)
  },
  getAuditLogs: (orderId) => {
    return request.get(`/orders/${orderId}/audit-logs`)
  }
}

const statistics = {
  get: () => {
    return request.get('/statistics')
  }
}

const auditLogs = {
  list: (params) => {
    return request.get('/audit-logs', { params })
  }
}

export { request, auth, orders, statistics, auditLogs }
export default request
