import axios from 'axios';
import { message } from 'antd';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    const data = response.data;
    if (data && !data.success) {
      message.error(data.message || '请求失败');
    }
    return data;
  },
  (error) => {
    if (error.response) {
      const status = error.response.status;
      if (status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = '/login';
      } else if (error.response.data && error.response.data.message) {
        message.error(error.response.data.message);
      } else {
        message.error(`请求错误 (${status})`);
      }
    } else if (error.request) {
      message.error('网络错误，请检查连接');
    } else {
      message.error(error.message || '未知错误');
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (username, password) => api.post('/auth/login', { username, password }),
};

export const ordersApi = {
  create: (data) => api.post('/orders', data),
  list: (status, page = 1, pageSize = 50) => api.get('/orders', { params: { status, page, pageSize } }),
  detail: (orderId) => api.get(`/orders/${orderId}`),
  correct: (data) => api.put('/orders/correct', data),
  process: (data) => api.post('/orders/process', data),
  batchProcess: (data) => api.post('/orders/batch-process', data),
  addAuditNote: (orderId, content) => api.post(`/orders/${orderId}/audit-notes`, { content }),
};

export const statisticsApi = {
  get: () => api.get('/statistics'),
};

export const historyApi = {
  trace: (query) => api.post('/history/trace', query),
};

export const exportApi = {
  orders: (status) => api.get('/export', { params: { status }, responseType: 'blob' }),
};

export const notificationApi = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
};

export const attachmentApi = {
  list: (orderId, category) => api.get(`/attachments/${orderId}`, { params: { category } }),
  upload: (data) => api.post('/attachments', data),
  remove: (attId) => api.delete(`/attachments/${attId}`),
};

export default api;
