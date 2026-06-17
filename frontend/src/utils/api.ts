import type { ApiResponse } from '@/types';

const BASE_URL = '/api';

function getToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('token');
  }
  return null;
}

interface RequestOptions extends RequestInit {
  params?: Record<string, any>;
}

export async function request<T>(
  url: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const { params, ...rest } = options;
  
  let fullUrl = BASE_URL + url;
  
  if (params) {
    const searchParams = new URLSearchParams();
    Object.keys(params).forEach(key => {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        searchParams.append(key, params[key]);
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      fullUrl += '?' + queryString;
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (rest.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  try {
    const response = await fetch(fullUrl, {
      ...rest,
      headers: {
        ...headers,
        ...rest.headers,
      },
    });

    const data = await response.json() as ApiResponse<T>;
    
    if (data.code === 40100 && typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }

    return data;
  } catch (error) {
    console.error('API request failed:', error);
    return {
      code: 50000,
      message: '网络请求失败，请检查后端服务是否启动',
    };
  }
}

export const api = {
  login: (data: { username: string; password: string }) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  
  getReviews: (params: any) =>
    request('/reviews', { method: 'GET', params }),
  
  getReviewDetail: (id: number) =>
    request(`/reviews/${id}`, { method: 'GET' }),
  
  createReview: (data: any) =>
    request('/reviews', { method: 'POST', body: JSON.stringify(data) }),
  
  updateStatus: (id: number, data: any) =>
    request(`/reviews/${id}/status`, { method: 'PUT', body: JSON.stringify(data) }),
  
  saveMaterials: (id: number, data: any) =>
    request(`/reviews/${id}/materials`, { method: 'POST', body: JSON.stringify(data) }),
  
  saveImages: (id: number, data: any) =>
    request(`/reviews/${id}/images`, { method: 'POST', body: JSON.stringify(data) }),
  
  saveArchive: (id: number, data: any) =>
    request(`/reviews/${id}/archive`, { method: 'POST', body: JSON.stringify(data) }),
  
  getReviewAuditLogs: (id: number) =>
    request(`/reviews/${id}/audit`, { method: 'GET' }),
  
  batchImport: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request('/batch/import', { method: 'POST', body: formData });
  },
  
  getBatchResult: (id: number) =>
    request(`/batch/${id}/result`, { method: 'GET' }),
  
  getAuditStats: () =>
    request('/audit/stats', { method: 'GET' }),
  
  getAuditLogs: (params: any) =>
    request('/audit/logs', { method: 'GET', params }),
};
