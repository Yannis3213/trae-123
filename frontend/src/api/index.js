import axios from 'axios'
import { getToken, clearAuth } from '../utils/auth'
import { message } from 'antd'

const request = axios.create({
  baseURL: 'http://localhost:8005/api',
  timeout: 15000
})

request.interceptors.request.use(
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

request.interceptors.response.use(
  (response) => {
    const data = response.data
    if (data && data.code !== undefined) {
      if (data.code === 200) {
        return data
      } else {
        message.error(data.message || '请求失败')
        return Promise.reject(new Error(data.message || '请求失败'))
      }
    }
    return data
  },
  (error) => {
    if (error.response) {
      if (error.response.status === 401) {
        clearAuth()
        message.error('登录已过期，请重新登录')
        window.location.href = '/login'
      } else if (error.response.status === 403) {
        message.error('无权限执行此操作')
      } else {
        message.error(error.response.data?.message || '请求失败')
      }
    } else {
      message.error('网络连接失败')
    }
    return Promise.reject(error)
  }
)

export const authApi = {
  login: (data) => request.post('/auth/login', data),
  logout: () => request.post('/auth/logout')
}

export const userApi = {
  list: () => request.get('/users')
}

export const ticketApi = {
  list: (params) => request.get('/demand-tickets', { params }),
  statistics: () => request.get('/demand-tickets/statistics'),
  detail: (id) => request.get(`/demand-tickets/${id}`),
  create: (data) => request.post('/demand-tickets', data),
  rectify: (id, data) => request.put(`/demand-tickets/${id}/rectify`, data),
  submitDelivery: (id, data) => request.put(`/demand-tickets/${id}/submit-delivery`, data),
  completeDelivery: (id, data) => request.put(`/demand-tickets/${id}/complete-delivery`, data),
  review: (id, data) => request.put(`/demand-tickets/${id}/review`, data),
  archive: (id, data) => request.put(`/demand-tickets/${id}/archive`, data),
  batch: (data) => request.post('/demand-tickets/batch', data)
}

export const batchApi = {
  result: (batchId) => request.get(`/batch-results/${batchId}`)
}

export default request
