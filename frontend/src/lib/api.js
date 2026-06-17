import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 15000
});

api.interceptors.request.use(config => {
  const token = localStorage.getItem('tc_token');
  if (token) {
    config.headers['X-Token'] = token;
  }
  return config;
});

api.interceptors.response.use(
  res => {
    const data = res.data;
    if (data && data.code === 0) {
      return data.data;
    }
    return Promise.reject(new Error(data?.message || '请求失败'));
  },
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('tc_token');
      localStorage.removeItem('tc_user');
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }
    const msg = err.response?.data?.message || err.message || '请求失败';
    return Promise.reject(new Error(msg));
  }
);

export default api;
