import axios from 'axios';

const API_BASE_URL = 'http://localhost:8008/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (username, password) =>
    api.post('/auth/login', { username, password }),
};

export const complaintAPI = {
  getList: (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', filters.status);
    if (filters.search) params.append('search', filters.search);
    if (filters.batchNo) params.append('batchNo', filters.batchNo);
    return api.get(`/complaints?${params.toString()}`);
  },
  getDetail: (id) => api.get(`/complaints/${id}`),
  update: (id, data) => api.put(`/complaints/${id}`, data),
  submit: (id) => api.post(`/complaints/${id}/submit`),
  approve: (id, remark) => api.post(`/complaints/${id}/approve`, { remark }),
  reject: (id, remark) => api.post(`/complaints/${id}/reject`, { remark }),
  archive: (id, remark) => api.post(`/complaints/${id}/archive`, { remark }),
  getAuditLogs: (id) => api.get(`/complaints/${id}/audit-logs`),
  batchImport: (records) => api.post('/complaints/import', { records }),
};

export const ledgerAPI = {
  getList: () => api.get('/ledger'),
};

export default api;
