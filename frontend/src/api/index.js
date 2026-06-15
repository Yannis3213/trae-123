import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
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
  login: (username, password) =>
    api.post('/auth/login', { username, password }).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
}

export const ticketApi = {
  list: (params) => api.get('/tickets', { params }).then((r) => r.data),
  get: (id) => api.get(`/tickets/${id}`).then((r) => r.data),
  create: (data) => api.post('/tickets', data).then((r) => r.data),
  update: (id, data) => api.put(`/tickets/${id}`, data).then((r) => r.data),
  assign: (id, data) => api.post(`/tickets/${id}/assign`, data).then((r) => r.data),
  process: (id, data) => api.post(`/tickets/${id}/process`, data).then((r) => r.data),
  close: (id, data) => api.post(`/tickets/${id}/close`, data).then((r) => r.data),
  return: (id, data) => api.post(`/tickets/${id}/return`, data).then((r) => r.data),
  reopen: (id, data) => api.post(`/tickets/${id}/reopen`, data).then((r) => r.data),
  stats: () => api.get('/tickets/stats').then((r) => r.data),
  auditLog: (id) => api.get(`/tickets/${id}/audit-log`).then((r) => r.data),
  getNotes: (id) => api.get(`/tickets/${id}/notes`).then((r) => r.data),
  addNote: (id, content) => api.post(`/tickets/${id}/notes`, { content }).then((r) => r.data),
}

export const attachmentApi = {
  list: (ticketId) => api.get(`/tickets/${ticketId}/attachments`).then((r) => r.data),
  upload: (ticketId, formData) =>
    api.post(`/tickets/${ticketId}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data),
  download: (id) => `/api/attachments/${id}`,
}

export const batchApi = {
  import: (formData) =>
    api.post('/batch/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data),
  process: (data) => api.post('/batch/process', data).then((r) => r.data),
  listBatches: () => api.get('/batches').then((r) => r.data),
  getBatch: (id) => api.get(`/batches/${id}`).then((r) => r.data),
}

export const userApi = {
  list: (role) => api.get('/users', { params: { role } }).then((r) => r.data),
}

export default api
