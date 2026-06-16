import axios from 'axios'

const request = axios.create({
  baseURL: '/api',
  timeout: 10000,
})

request.interceptors.response.use(
  (response) => response.data,
  (error) => {
    console.error('API Error:', error)
    return Promise.reject(error)
  }
)

export const orderApi = {
  list: (params) => request.get('/orders', { params }),
  detail: (id) => request.get(`/orders/${id}`),
  submitPicking: (id, data) => request.post(`/orders/${id}/picking/submit`, data),
  submitReview: (id, data) => request.post(`/orders/${id}/review/submit`, data),
  submitHandover: (id, data) => request.post(`/orders/${id}/handover/submit`, data),
  returnOrder: (id, data) => request.post(`/orders/${id}/return`, data),
  resubmit: (id, data) => request.post(`/orders/${id}/resubmit`, data),
  batchReturn: (data) => request.post('/orders/batch-return', data),
}

export const userApi = {
  list: () => request.get('/users'),
  get: (username) => request.get(`/users/${username}`),
}

export const statsApi = {
  get: () => request.get('/statistics'),
}

export const logApi = {
  statusLogs: (orderId) => request.get(`/status-log/${orderId}`),
  operationLogs: (orderId) => request.get(`/operation-log/${orderId}`),
}

export default request
