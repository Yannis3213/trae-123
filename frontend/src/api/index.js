import axios from 'axios'
import { message } from 'antd'
import { getToken, removeToken } from '../utils/auth.js'
import { API_PATHS } from '../utils/constants.js'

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

export const login = (data) => request.post(API_PATHS.login, data)
export const getMe = () => request.get(API_PATHS.me)

export const getTasks = (params) => request.get(API_PATHS.tasks, { params })
export const getTaskDetail = (id) => request.get(API_PATHS.taskDetail(id))
export const createTask = (data) => request.post(API_PATHS.tasks, data)
export const updateTask = (id, data) => request.put(API_PATHS.taskDetail(id), data)
export const verifyTasks = (data) => request.post(API_PATHS.actions.verify, data)
export const returnTask = (data) => request.post(API_PATHS.actions.return, data)
export const correctTask = (data) => request.post(API_PATHS.actions.correct, data)
export const resubmitTask = (data) => request.post(API_PATHS.actions.resubmit, data)
export const confirmTask = (data) => request.post(API_PATHS.actions.confirm, data)
export const advanceStage = (data) => request.post(API_PATHS.actions.stage, data)
export const batchImportTasks = (formData, config) => request.post(API_PATHS.actions.batchImport, formData, config)
export const exportTasks = () => `/api${API_PATHS.actions.exportDownload}`

export const getStatistics = () => request.get(API_PATHS.statistics)

export const getNotifications = (params) => request.get(API_PATHS.notifications, { params })
export const markNotificationRead = (id) => request.post(API_PATHS.notificationRead(id))

export default request
