import axios from 'axios'
import { message } from 'antd'
import { getToken, removeToken } from '../utils/auth.js'

const request = axios.create({
  baseURL: '/api',
  timeout: 30000,
})

request.interceptors.request.use(
  (config) => {
    const token = getToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error)
)

request.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response) {
      const { status } = error.response
      if (status === 401) {
        removeToken()
        message.error('登录已过期，请重新登录')
        window.location.href = '/login'
      } else if (status === 403) {
        message.error('没有权限执行该操作')
      } else if (status === 500) {
        message.error('服务器内部错误')
      } else {
        message.error(error.response.data?.message || error.response.data?.detail || '请求失败')
      }
    } else {
      message.error('网络连接失败')
    }
    return Promise.reject(error)
  }
)

export const login = (data) => request.post('/auth/login', data)
export const getMe = () => request.get('/auth/me')

export const getTasks = (params) => request.get('/tasks', { params })
export const getTaskDetail = (id) => request.get(`/tasks/${id}`)
export const createTask = (data) => request.post('/tasks', data)
export const updateTask = (id, data) => request.put(`/tasks/${id}`, data)
export const verifyTasks = (data) => request.post('/tasks/actions/verify', data)
export const returnTask = (data) => request.post('/tasks/actions/return', data)
export const correctTask = (data) => request.post('/tasks/actions/correct', data)
export const resubmitTask = (data) => request.post('/tasks/actions/resubmit', data)
export const confirmTask = (data) => request.post('/tasks/actions/confirm', data)
export const advanceStage = (data) => request.post('/tasks/actions/stage', data)
export const batchImportTasks = (formData, config) => request.post('/tasks/actions/batch-import', formData, config)
export const exportTasks = () => '/api/tasks/actions/export/download'

export const getStatistics = () => request.get('/statistics')

export const getNotifications = (params) => request.get('/notifications', { params })
export const markNotificationRead = (id) => request.post(`/notifications/${id}/read`)

export default request
