import axios from 'axios'
import { getToken, logout } from '../utils/auth'
import { message } from 'antd'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
})

api.interceptors.request.use(
  (config) => {
    const token = getToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

api.interceptors.response.use(
  (response) => {
    const res = response.data
    if (res && res.success === false) {
      if (res.error_code === 'PERMISSION_DENIED') {
        message.error(res.message || '权限不足')
      } else if (res.error_code === 'INVALID_STATUS_TRANSITION') {
        message.error(res.message || '状态流转错误')
      } else if (res.error_code === 'DUPLICATE_SUBMIT') {
        message.warning(res.message || '重复提交')
      } else if (res.error_code === 'ROLE_CONFLICT') {
        message.error(res.message || '角色冲突')
      } else if (res.error_code === 'INCOMPLETE_DATA') {
        message.warning(res.message || '数据不完整')
      } else if (res.error_code === 'NOT_FOUND') {
        message.error(res.message || '资源不存在')
      } else {
        message.error(res.message || '操作失败')
      }
      return Promise.reject(res)
    }
    return res
  },
  (error) => {
    if (error.response) {
      if (error.response.status === 401) {
        message.error('登录已过期，请重新登录')
        logout()
        window.location.href = '/login'
      } else if (error.response.status === 403) {
        message.error('权限不足，无法执行此操作')
      } else if (error.response.status === 404) {
        message.error('请求的资源不存在')
      } else if (error.response.status >= 500) {
        message.error('服务器错误，请稍后重试')
      } else {
        message.error(error.response.data?.message || error.message || '请求失败')
      }
    } else if (error.request) {
      message.error('网络错误，请检查网络连接')
    } else {
      message.error(error.message || '请求失败')
    }
    return Promise.reject(error)
  }
)

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  getCurrentUser: () => api.get('/auth/me')
}

export const reportApi = {
  getList: (params) => api.get('/reports', { params }),
  getDetail: (id) => api.get(`/reports/${id}`),
  create: (data) => api.post('/reports', data),
  update: (id, data) => api.put(`/reports/${id}`, data),
  transition: (id, data) => api.post(`/reports/${id}/transition`, data),
  batchOperation: (data) => api.post('/reports/batch-operation', data),
  getTraces: (id) => api.get(`/reports/${id}/traces`),
  getAttachments: (id) => api.get(`/reports/${id}/attachments`),
  addAttachment: (id, data) => api.post(`/reports/${id}/attachments`, data),
  deleteAttachment: (reportId, attachmentId) => api.delete(`/reports/${reportId}/attachments/${attachmentId}`)
}

export const systemApi = {
  getPermissionExplanation: () => api.get('/permission-explanation'),
  getUsers: (params) => api.get('/users', { params }),
  getStatistics: () => api.get('/statistics/dashboard'),
  healthCheck: () => api.get('/health')
}

export default api
