import axios from 'axios';
import { API_BASE_URL } from './constants';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (typeof window !== 'undefined' && !window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: (username: string, password: string) =>
    api.post('/auth/login', { username, password }),
  getMe: () => api.get('/auth/me')
};

export const exceptionOrdersApi = {
  list: (params: any) => api.get('/exception-orders', { params }),
  get: (id: number) => api.get(`/exception-orders/${id}`),
  create: (data: any) => api.post('/exception-orders', data),
  action: (id: number, data: any) => api.put(`/exception-orders/${id}/action`, data),
  statistics: () => api.get('/exception-orders/statistics')
};

export const batchApi = {
  process: (data: any) => api.post('/batch/process', data)
};

export const evidenceApi = {
  get: (orderId: number) => api.get(`/evidence/${orderId}`),
  save: (orderId: number, data: any) => api.post(`/evidence/${orderId}`, data)
};

export default api;
