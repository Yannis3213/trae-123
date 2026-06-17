import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '@/router'

const service = axios.create({
  baseURL: 'http://localhost:8009',
  timeout: 15000
})

service.interceptors.request.use(config => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`
  }
  return config
})

service.interceptors.response.use(
  response => response.data,
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      router.push('/login')
      ElMessage.error('登录已过期，请重新登录')
    } else {
      const raw = error.response?.data?.detail
      let msg
      if (typeof raw === 'object' && raw !== null) {
        msg = raw.summary || raw.message || JSON.stringify(raw)
      } else {
        msg = raw
      }
      ElMessage.error(msg || error.message || '请求失败')
    }
    return Promise.reject(error)
  }
)

export const api = {
  login: (data) => service.post('/api/auth/login', data),
  getUsers: () => service.get('/api/users'),

  listAcceptances: (params) => service.get('/api/acceptances', { params }),
  listAcceptancesGrouped: () => service.get('/api/acceptances/grouped'),
  getAcceptance: (id) => service.get(`/api/acceptances/${id}`),
  createAcceptance: (data) => service.post('/api/acceptances', data),
  updateAcceptance: (id, data) => service.put(`/api/acceptances/${id}`, data),
  updateStatus: (id, data) => service.post(`/api/acceptances/${id}/status`, data),
  batchUpdateStatus: (data) => service.post('/api/acceptances/batch-status', data),

  createCorrection: (id, data) => service.post(`/api/acceptances/${id}/corrections`, data),
  resolveCorrection: (acceptanceId, correctionId, data) =>
    service.put(`/api/acceptances/${acceptanceId}/corrections/${correctionId}`, data),

  getOperations: (id) => service.get(`/api/acceptances/${id}/operations`),

  addEvidence: (id, data) => service.post(`/api/acceptances/${id}/evidence`, data),
  deleteEvidence: (acceptanceId, evidenceId) =>
    service.delete(`/api/acceptances/${acceptanceId}/evidence/${evidenceId}`),

  getStatistics: () => service.get('/api/statistics'),
  exportCsv: () => window.open('http://localhost:8009/api/export/csv'),
  getNotifications: () => service.get('/api/notifications')
}
