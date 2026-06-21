import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
});

api.interceptors.response.use(
  (response) => {
    if (response.data && response.data.success) {
      return response.data;
    }
    return Promise.reject(new Error(response.data?.message || '请求失败'));
  },
  (error) => {
    const message = error.response?.data?.message || error.message || '网络错误';
    return Promise.reject(new Error(message));
  }
);

export const orderApi = {
  getList: (params) => api.get('/orders', { params }),
  getDetail: (id) => api.get(`/orders/${id}`),
  create: (data) => api.post('/orders', data),
  updateStatus: (id, data) => api.put(`/orders/${id}/status`, data),
  update: (id, data) => api.put(`/orders/${id}`, data),
  batchUpdateStatus: (data) => api.post('/orders/batch-status', data),
};

export const appealApi = {
  getList: (params) => api.get('/appeals', { params }),
  getDetail: (id) => api.get(`/appeals/${id}`),
  create: (data) => api.post('/appeals', data),
  accept: (id, data) => api.put(`/appeals/${id}/accept`, data),
  reject: (id, data) => api.put(`/appeals/${id}/reject`, data),
  resubmit: (id, data) => api.put(`/appeals/${id}/resubmit`, data),
  complete: (id, data) => api.put(`/appeals/${id}/complete`, data),
};

export const userApi = {
  login: (data) => api.post('/users/login', data),
  getList: () => api.get('/users'),
};

export const logApi = {
  getOperationLogs: (params) => api.get('/logs/operation', { params }),
  getAuditLogs: (params) => api.get('/logs/audit', { params }),
  getStats: () => api.get('/logs/stats'),
};

export default api;
