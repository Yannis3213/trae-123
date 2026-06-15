const API_BASE = '/api';

export interface RequestOptions extends RequestInit {
  params?: Record<string, any>;
}

function getHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  
  if (typeof window !== 'undefined') {
    const username = localStorage.getItem('username');
    const role = localStorage.getItem('role');
    if (username) headers['x-username'] = username;
    if (role) headers['x-role'] = role;
  }
  
  return headers;
}

function buildUrl(path: string, params?: Record<string, any>): string {
  let url = API_BASE + path;
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) url += '?' + queryString;
  }
  return url;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { params, ...fetchOptions } = options;
  const url = buildUrl(path, params);
  const headers = getHeaders();
  
  const response = await fetch(url, {
    ...fetchOptions,
    headers: {
      ...headers,
      ...(fetchOptions.headers || {})
    }
  });
  
  const data = await response.json();
  
  if (!response.ok) {
    throw new Error(data.error || '请求失败');
  }
  
  return data as T;
}

export const api = {
  get: <T>(path: string, params?: Record<string, any>) => 
    request<T>(path, { method: 'GET', params }),
  
  post: <T>(path: string, body?: any) => 
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
  
  put: <T>(path: string, body?: any) => 
    request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),
  
  delete: <T>(path: string) => 
    request<T>(path, { method: 'DELETE' })
};

export default api;
