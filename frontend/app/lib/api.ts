import { API_BASE } from './constants';

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data?: T;
}

export interface UserInfo {
  id: number;
  username: string;
  name: string;
  role: string;
  roleName: string;
  department?: string;
  phone?: string;
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

const getToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
};

export const setAuth = (token: string, user: UserInfo) => {
  localStorage.setItem('auth_token', token);
  localStorage.setItem('auth_user', JSON.stringify(user));
};

export const clearAuth = () => {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('auth_user');
};

export const getStoredUser = (): UserInfo | null => {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('auth_user');
  return raw ? JSON.parse(raw) : null;
};

export const api = {
  async request<T = any>(
    path: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const token = getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({
        code: res.status,
        message: `HTTP ${res.status}: ${res.statusText}`,
      }));
      return data as ApiResponse<T>;
    } catch (e: any) {
      return {
        code: -1,
        message: `网络异常: ${e.message || '请检查后端是否启动'}`,
      };
    }
  },

  get<T = any>(path: string): Promise<ApiResponse<T>> {
    return this.request<T>(path, { method: 'GET' });
  },

  post<T = any>(path: string, body?: any): Promise<ApiResponse<T>> {
    return this.request<T>(path, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  put<T = any>(path: string, body?: any): Promise<ApiResponse<T>> {
    return this.request<T>(path, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  delete<T = any>(path: string): Promise<ApiResponse<T>> {
    return this.request<T>(path, { method: 'DELETE' });
  },

  async login(username: string, password: string) {
    return this.post<LoginResponse>('/auth/login', { username, password });
  },

  async me() {
    return this.get<UserInfo>('/auth/me');
  },

  async logout() {
    return this.post('/auth/logout');
  },
};
