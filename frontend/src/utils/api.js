import axios from 'axios'

const API_BASE = '/api'

const api = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
})

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

export const authApi = {
  login: (username, password) =>
    api.post('/auth/login', { username, password }).then((res) => res.data),
}

export const orderApi = {
  getList: (params) =>
    api.get('/orders', { params }).then((res) => res.data),

  getDetail: (id) =>
    api.get(`/orders/${id}`).then((res) => res.data),

  create: (data) =>
    api.post('/orders', data).then((res) => res.data),

  update: (id, data) =>
    api.put(`/orders/${id}`, data).then((res) => res.data),

  updateOrder: (id, data) =>
    api.put(`/orders/${id}`, data).then((res) => res.data),

  submit: (id, data) =>
    api.post(`/orders/${id}/submit`, data).then((res) => res.data),

  startPurchase: (id, data) =>
    api.post(`/orders/${id}/start-purchase`, data).then((res) => res.data),

  completePurchase: (id, data) =>
    api.post(`/orders/${id}/complete-purchase`, data).then((res) => res.data),

  startReminder: (id, data) =>
    api.post(`/orders/${id}/start-reminder`, data).then((res) => res.data),

  completeReminder: (id, data) =>
    api.post(`/orders/${id}/complete-reminder`, data).then((res) => res.data),

  startFollowup: (id, data) =>
    api.post(`/orders/${id}/start-followup`, data).then((res) => res.data),

  completeFollowup: (id, data) =>
    api.post(`/orders/${id}/complete-followup`, data).then((res) => res.data),

  returnOrder: (id, data) =>
    api.post(`/orders/${id}/return`, data).then((res) => res.data),

  review: (id, data) =>
    api.post(`/orders/${id}/review`, data).then((res) => res.data),

  archive: (id, data) =>
    api.post(`/orders/${id}/archive`, data).then((res) => res.data),

  getAuditRemarks: (id) =>
    api.get(`/orders/${id}/audit-remarks`).then((res) => res.data),

  addRemark: (id, data) =>
    api.post(`/orders/${id}/remarks`, data).then((res) => res.data),

  getProcessingRecords: (id) =>
    api.get(`/orders/${id}/processing-records`).then((res) => res.data),

  getAttachments: (id) =>
    api.get(`/orders/${id}/attachments`).then((res) => res.data),

  getExceptions: (id) =>
    api.get(`/orders/${id}/exceptions`).then((res) => res.data),

  getMyQueue: () =>
    api.get('/orders/my-queue').then((res) => res.data),

  getWarningStats: () =>
    api.get('/orders/warning-stats').then((res) => res.data),

  batchOperation: (data) =>
    api.post('/orders/batch', data).then((res) => res.data),
}

export default api
