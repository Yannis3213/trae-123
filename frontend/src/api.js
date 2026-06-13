import axios from 'axios'

const BACKEND_PORT = 8105
const api = axios.create({
  baseURL: `/api`,
  timeout: 10000
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me')
}

export const userApi = {
  list: (role) => api.get('/users', { params: { role } })
}

export const orderApi = {
  list: (params) => api.get('/purchase-orders', { params }),
  get: (id) => api.get(`/purchase-orders/${id}`),
  create: (data) => api.post('/purchase-orders', data),
  update: (id, data) => api.put(`/purchase-orders/${id}`, data),
  action: (id, data) => api.post(`/purchase-orders/${id}/action`, data),
  batchAction: (data) => api.post('/purchase-orders/batch-action', data),
  getAvailableActions: (id) => api.get(`/purchase-orders/${id}/available-actions`),
  uploadAttachment: (id, file, evidenceType) => {
    const formData = new FormData()
    formData.append('file', file)
    if (evidenceType) {
      formData.append('evidence_type', evidenceType)
    }
    return api.post(`/purchase-orders/${id}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  downloadAttachment: (id) => `/api/attachments/${id}/download`,
  addAuditNote: (id, data) => api.post(`/purchase-orders/${id}/audit-notes`, data)
}

export const statsApi = {
  get: () => api.get('/statistics')
}

export const workflowApi = {
  getConfig: () => api.get('/workflow/config')
}

export default api
