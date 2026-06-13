import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import type { ApiResponse } from '../types';

const api: AxiosInstance = axios.create({
  baseURL: 'http://localhost:8108',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    try {
      const raw = localStorage.getItem('kindergarten_current_user');
      if (raw) {
        const user = JSON.parse(raw);
        if (user) {
          config.headers.set('X-User-Id', user.id);
          config.headers.set('X-User-Role', user.role);
          config.headers.set('X-Username', user.username || '');
          config.headers.set('X-Real-Name', encodeURIComponent(user.realName || user.name || ''));
          if (user.kindergartenId) {
            config.headers.set('X-Kindergarten-Id', user.kindergartenId);
          }
        }
      }
    } catch {}
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  (error: AxiosError) => {
    if (error.response) {
      const data = error.response.data as ApiResponse<unknown> | undefined;
      if (data && typeof data.code !== 'undefined') {
        return Promise.reject({
          code: data.code,
          message: data.message || error.message,
          data: data.data,
          details: (data as any).details,
        });
      }
    }
    return Promise.reject({
      code: 'NETWORK_ERROR',
      message: error.message || '网络请求失败',
      data: null,
    });
  }
);

export interface RequestOptions {
  showError?: boolean;
}

export async function request<T>(
  method: 'get' | 'post' | 'put' | 'delete' | 'patch',
  url: string,
  data?: unknown,
  params?: Record<string, unknown>,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  try {
    const response = await api.request<ApiResponse<T>>({
      method,
      url,
      data,
      params,
    });
    const body = response.data;
    if (body && typeof body.success !== 'undefined') {
      if (!body.success) {
        if (options.showError !== false) {
          console.error(`[API Error] ${url}: code=${body.code}, message=${body.message}`);
        }
        return Promise.reject({
          code: body.code,
          message: body.message,
          data: body.data,
        });
      }
      return body;
    }
    return {
      success: true,
      code: 'SUCCESS',
      message: 'ok',
      data: body as unknown as T,
    };
  } catch (err: unknown) {
    const e = err as { code?: string | number; message?: string; data?: unknown };
    if (options.showError !== false) {
      console.error(`[API Exception] ${url}:`, e);
    }
    return Promise.reject({
      code: e.code ?? 'UNKNOWN_ERROR',
      message: e.message ?? '请求失败',
      data: e.data ?? null,
    });
  }
}

export async function get<T>(url: string, params?: Record<string, unknown>, options?: RequestOptions) {
  return request<T>('get', url, undefined, params, options);
}

export async function post<T>(url: string, data?: unknown, options?: RequestOptions) {
  return request<T>('post', url, data, undefined, options);
}

export default api;
