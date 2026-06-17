import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '@/router'

const STORAGE_PREFIX = 'fsc_payment_verify_'

export const getStorageItem = (key) => localStorage.getItem(STORAGE_PREFIX + key)
export const setStorageItem = (key, value) => localStorage.setItem(STORAGE_PREFIX + key, value)
export const removeStorageItem = (key) => localStorage.removeItem(STORAGE_PREFIX + key)

const request = axios.create({
  baseURL: '/api',
  timeout: 30000
})

request.interceptors.request.use(
  (config) => {
    const token = getStorageItem('token')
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
    if (error.response?.status === 401) {
      removeStorageItem('token')
      removeStorageItem('user')
      router.push('/login')
      ElMessage.error('登录已过期，请重新登录')
    } else {
      ElMessage.error(error.response?.data?.error || '请求失败')
    }
    return Promise.reject(error)
  }
)

export const login = (data) => request.post('/login', data)
export const getSystemInfo = () => request.get('/system/info')
export const getDashboardStats = () => request.get('/dashboard/stats')

export const getPayments = (params) => request.get('/payments', { params })
export const getPaymentDetail = (id) => request.get(`/payments/${id}`)
export const assignPayment = (id, data) => request.post(`/payments/${id}/assign`, data)
export const transferPayment = (id, data) => request.post(`/payments/${id}/transfer`, data)
export const returnForRectify = (id, data) => request.post(`/payments/${id}/rectify/return`, data)
export const submitRectify = (id, data) => request.post(`/payments/${id}/rectify/submit`, data)
export const reviewPayment = (id, data) => request.post(`/payments/${id}/review`, data)
export const resolveVersionConflict = (id, data) => request.post(`/payments/${id}/resolve-conflict`, data)

export const getUsers = (params) => request.get('/users', { params })

export const getImportBatches = (params) => request.get('/imports/batches', { params })
export const getImportBatchDetail = (id) => request.get(`/imports/batches/${id}`)
export const mockBatchImport = () => request.post('/imports/mock')

export default request
