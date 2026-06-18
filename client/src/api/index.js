import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
})

export const fetchOrders = (params) => api.get('/orders', { params })
export const fetchOrder = (id) => api.get(`/orders/${id}`)
export const createOrder = (data) => api.post('/orders', data)
export const updateOrder = (id, data) => api.put(`/orders/${id}`, data)
export const confirmWork = (id, data) => api.post(`/orders/${id}/confirm-work`, data)
export const verifyOrder = (id, data) => api.post(`/orders/${id}/verify`, data)
export const settleFee = (id, data) => api.post(`/orders/${id}/settle-fee`, data)
export const transitionStatus = (data) => api.post('/orders/transition', data)
export const batchImport = (data) => api.post('/orders/batch-import', data)
export const retryImport = (batchNo) => api.post(`/orders/batch-import/${batchNo}/retry`)
export const fetchImportRecords = (params) => api.get('/import-records', { params })
export const fetchStats = () => api.get('/stats')
export const fetchOperationLogs = (params) => api.get('/operation-logs', { params })

export default api
