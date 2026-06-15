import { browser } from '$app/environment';
import { mockApi } from './mock';
import { snakeToCamel, camelToSnake } from '$lib/utils/caseConvert';

const API_BASE = 'http://localhost:8008';
const USE_MOCK = false;

interface RequestOptions extends RequestInit {
  params?: Record<string, string | undefined>;
}

interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  if (USE_MOCK) {
    return mockApi.handle(endpoint, options);
  }

  const url = new URL(`${API_BASE}${endpoint}`);
  
  if (options.params) {
    const snakeParams = camelToSnake(options.params) as Record<string, string | undefined>;
    Object.entries(snakeParams).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.append(key, value);
      }
    });
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>)
  };

  if (browser) {
    const username = localStorage.getItem('username');
    const role = localStorage.getItem('role');
    if (username) {
      headers['x-username'] = username;
    }
    if (role) {
      headers['x-role'] = role;
    }
  }

  let body = options.body;
  if (body && typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      body = JSON.stringify(camelToSnake(parsed));
    } catch {
      // 不是 JSON，保持原样
    }
  }

  const response = await fetch(url.toString(), {
    ...options,
    headers,
    body
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const result = await response.json() as ApiResponse<T>;
  
  if (result.code !== 0) {
    throw new Error(result.message || '请求失败');
  }

  return snakeToCamel(result.data) as T;
}

export const api = {
  get<T>(endpoint: string, params?: Record<string, string | undefined>): Promise<T> {
    return request<T>(endpoint, { method: 'GET', params });
  },

  post<T>(endpoint: string, data?: unknown): Promise<T> {
    return request<T>(endpoint, {
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined
    });
  },

  put<T>(endpoint: string, data?: unknown): Promise<T> {
    return request<T>(endpoint, {
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined
    });
  },

  delete<T>(endpoint: string): Promise<T> {
    return request<T>(endpoint, { method: 'DELETE' });
  }
};
