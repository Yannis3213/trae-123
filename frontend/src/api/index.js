import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8006';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
  withCredentials: true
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
  login: (username, password) => api.post('/api/auth/login', { username, password }),
  logout: () => api.post('/api/auth/logout'),
  getCurrentUser: () => api.get('/api/auth/current'),
  getUsers: () => api.get('/api/auth/users')
};

export const appointmentAPI = {
  getList: (params) => api.get('/api/appointments', { params }),
  getMyQueue: () => api.get('/api/appointments/my-queue'),
  getStatistics: () => api.get('/api/appointments/statistics'),
  getDetail: (id) => api.get(`/api/appointments/${id}`),
  create: (data) => api.post('/api/appointments', data),
  correct: (id, data) => api.put(`/api/appointments/${id}/correct`, data),
  assign: (id, data) => api.put(`/api/appointments/${id}/assign`, data),
  advanceStage: (id, data) => api.put(`/api/appointments/${id}/advance-stage`, data),
  confirmCustomer: (id, data) => api.put(`/api/appointments/${id}/confirm-customer`, data),
  confirmDeal: (id, data) => api.put(`/api/appointments/${id}/confirm-deal`, data),
  archive: (id, data) => api.put(`/api/appointments/${id}/archive`, data),
  reject: (id, data) => api.put(`/api/appointments/${id}/reject`, data),
  batchAdvance: (data) => api.post('/api/appointments/batch-advance', data),
  updateWarning: (id) => api.put(`/api/appointments/${id}/update-warning`)
};

export const attachmentAPI = {
  getByAppointment: (appointmentId) => api.get(`/api/attachments/appointment/${appointmentId}`),
  upload: (formData) => api.post('/api/attachments/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  delete: (id) => api.delete(`/api/attachments/${id}`)
};

export const recordAPI = {
  getByAppointment: (appointmentId) => api.get(`/api/records/appointment/${appointmentId}`),
  create: (data) => api.post('/api/records', data)
};

export const auditAPI = {
  getByAppointment: (appointmentId) => api.get(`/api/audit/appointment/${appointmentId}`),
  create: (data) => api.post('/api/audit', data),
  delete: (id) => api.delete(`/api/audit/${id}`)
};

export const exceptionAPI = {
  getList: (params) => api.get('/api/exceptions', { params }),
  getByAppointment: (appointmentId) => api.get(`/api/exceptions/appointment/${appointmentId}`),
  create: (data) => api.post('/api/exceptions', data),
  update: (id, data) => api.put(`/api/exceptions/${id}`, data)
};

export default api;
