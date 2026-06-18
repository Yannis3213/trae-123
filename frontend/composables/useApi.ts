import type { FetchOptions } from 'ofetch';
import { ElMessage } from 'element-plus';

interface RequestOptions extends FetchOptions {
  showError?: boolean;
  ignoreAuth?: boolean;
}

export const useApi = () => {
  const config = useRuntimeConfig();
  const token = useCookie('token');

  const request = async <T = any>(url: string, options: RequestOptions = {}): Promise<T> => {
    const { showError = true, ignoreAuth = false, ...fetchOptions } = options;

    const headers: Record<string, string> = {
      ...(fetchOptions.headers as Record<string, string> || {}),
    };
    if (!ignoreAuth && token.value) {
      headers['Authorization'] = `Bearer ${token.value}`;
    }

    try {
      const fullUrl = url.startsWith('http') ? url : `${config.public.apiBase}${url}`;
      const data = await $fetch<any>(fullUrl, {
        ...fetchOptions,
        headers,
        credentials: 'include',
        onResponseError({ response }) {
          if (response.status === 401) {
            token.value = null;
            if (process.client) {
              ElMessage.error('登录已过期，请重新登录');
              navigateTo('/login');
            }
          }
        },
      });

      if (data && typeof data === 'object' && 'message' in data && !('data' in data) && !Array.isArray(data)) {
        return data as T;
      }

      return (data?.data ?? data) as T;
    } catch (err: any) {
      const message = err?.data?.message || err?.message || '请求失败';
      if (showError && process.client) {
        ElMessage.error(message);
      }
      throw err;
    }
  };

  return {
    get: <T = any>(url: string, params?: Record<string, any>, options?: RequestOptions) => {
      const query = params
        ? '?' + Object.entries(params)
            .filter(([, v]) => v !== undefined && v !== null && v !== '')
            .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
            .join('&')
        : '';
      return request<T>(`${url}${query}`, { ...options, method: 'GET' });
    },
    post: <T = any>(url: string, body?: any, options?: RequestOptions) =>
      request<T>(url, { ...options, method: 'POST', body }),
    put: <T = any>(url: string, body?: any, options?: RequestOptions) =>
      request<T>(url, { ...options, method: 'PUT', body }),
    del: <T = any>(url: string, options?: RequestOptions) =>
      request<T>(url, { ...options, method: 'DELETE' }),
    upload: <T = any>(url: string, formData: FormData, options?: RequestOptions) =>
      request<T>(url, {
        ...options,
        method: 'POST',
        body: formData,
      }),
  };
};
