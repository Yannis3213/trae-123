import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { message } from 'antd';
import { useAuthStore } from '@/store/authStore';
import { ApiResponse, ExceptionType } from '@/types';
import { exceptionTypeTextMap } from '@/utils/format';

const BASE_URL = import.meta.env.VITE_API_BASE || 'http://localhost:8005';

const instance: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  withCredentials: true,
});

instance.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    config.headers['Content-Type'] = 'application/json';
    return config;
  },
  (error) => Promise.reject(error),
);

instance.interceptors.response.use(
  (response: AxiosResponse<ApiResponse<any>>) => {
    const res = response.data;
    if (res && res.code !== undefined && res.code !== 0) {
      let prefix = '';
      if (res.exceptionType) {
        const excText = exceptionTypeTextMap[res.exceptionType as ExceptionType] || res.exceptionType;
        prefix = `[${excText}] `;
      }
      message.error(prefix + (res.message || '请求失败'));
      return Promise.reject(res);
    }
    return res as any;
  },
  (error) => {
    if (error?.response?.status === 401) {
      useAuthStore.getState().clearAuth();
      message.error('登录已过期，请重新登录');
      setTimeout(() => {
        window.location.href = '/login';
      }, 1000);
    } else {
      const data = error?.response?.data;
      let prefix = '';
      if (data?.exceptionType) {
        const excText = exceptionTypeTextMap[data.exceptionType as ExceptionType] || data.exceptionType;
        prefix = `[${excText}] `;
      }
      message.error(prefix + (data?.message || error.message || '网络异常'));
    }
    return Promise.reject(error?.response?.data || error);
  },
);

export const request = {
  get<T = any>(url: string, params?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    return instance.get(url, { params, ...config }) as any;
  },
  post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    return instance.post(url, data, config) as any;
  },
  put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    return instance.put(url, data, config) as any;
  },
  patch<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    return instance.patch(url, data, config) as any;
  },
  delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    return instance.delete(url, config) as any;
  },
};

export default instance;
