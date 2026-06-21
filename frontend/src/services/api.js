import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:8004/api',
  timeout: 10000,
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
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (username, password) =>
    api.post('/login', { username, password }),
  logout: () => api.post('/logout'),
  getCurrentUser: () => api.get('/me'),
  getUsers: () => api.get('/users'),
};

export const studentAPI = {
  getStudents: (params) => api.get('/students', { params }),
  getStudent: (id) => api.get(`/students/${id}`),
  getCourseSchedules: (params) => api.get('/course-schedules', { params }),
  getFeedbacks: (params) => api.get('/after-class-feedbacks', { params }),
};

export const serviceOrderAPI = {
  getOrders: (params) => api.get('/service-orders', { params }),
  getOrder: (id) => api.get(`/service-orders/${id}`),
  createOrder: (data) => api.post('/service-orders', data),
  getHistories: (id) => api.get(`/service-orders/${id}/histories`),
  checkDuplicate: (params) => api.get('/service-orders/check/duplicate', { params }),
  submitVerification: (id, version) => api.post(`/service-orders/${id}/submit-verification`, { version }),
  verifyOrder: (id, data) => api.post(`/service-orders/${id}/verify`, data),
  returnOrder: (id, data) => api.post(`/service-orders/${id}/return`, data),
  correctOrder: (id, data) => api.post(`/service-orders/${id}/correct`, data),
  principalReview: (id, data) => api.post(`/service-orders/${id}/principal-review`, data),
  batchOperation: (data) => api.post('/service-orders/batch', data),
};

export default api;
