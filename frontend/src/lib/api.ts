const API_BASE = import.meta.env.PUBLIC_API_URL || 'http://localhost:8009';
import type {
  OfficialDocument,
  DocDetailResponse,
  DocListResponse,
  ActionResponse,
  DocStats,
  User,
} from './types';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

export function setToken(token: string) {
  localStorage.setItem('token', token);
}

export function clearToken() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

export function setUser(user: User) {
  localStorage.setItem('user', JSON.stringify(user));
}

export function getUser(): User | null {
  if (typeof window === 'undefined') return null;
  const userStr = localStorage.getItem('user');
  if (!userStr) return null;
  try {
    return JSON.parse(userStr) as User;
  } catch {
    return null;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `HTTP ${response.status}`);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request<User>('/api/auth/me'),

  getDocStats: () => request<DocStats>('/api/docs/stats'),

  getDocs: (params: { status?: string; keyword?: string; page?: number; page_size?: number } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.status) searchParams.set('status', params.status);
    if (params.keyword) searchParams.set('keyword', params.keyword);
    if (params.page) searchParams.set('page', String(params.page));
    if (params.page_size) searchParams.set('page_size', String(params.page_size));
    return request<DocListResponse>(`/api/docs?${searchParams.toString()}`);
  },

  getDoc: (id: number) => request<DocDetailResponse>(`/api/docs/${id}`),

  acceptDoc: (id: number) =>
    request<ActionResponse>(`/api/docs/${id}/accept`, { method: 'POST' }),

  verifyDoc: (id: number) =>
    request<ActionResponse>(`/api/docs/${id}/verify`, { method: 'POST' }),

  requestCorrection: (id: number, reason: string) =>
    request<ActionResponse>(`/api/docs/${id}/correction-request`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  submitCorrection: (id: number) =>
    request<ActionResponse>(`/api/docs/${id}/correction-submit`, { method: 'POST' }),

  returnCorrection: (id: number, reason: string) =>
    request<ActionResponse>(`/api/docs/${id}/return-correction`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getImportBatches: (params: { page?: number; page_size?: number } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set('page', String(params.page));
    if (params.page_size) searchParams.set('page_size', String(params.page_size));
    return request<any>(`/api/import/batches?${searchParams.toString()}`);
  },

  getImportBatch: (id: number) => request<any>(`/api/import/batches/${id}`),

  getAuditLogs: (params: { doc_id?: number; page?: number; page_size?: number } = {}) => {
    const searchParams = new URLSearchParams();
    if (params.doc_id) searchParams.set('doc_id', String(params.doc_id));
    if (params.page) searchParams.set('page', String(params.page));
    if (params.page_size) searchParams.set('page_size', String(params.page_size));
    return request<any>(`/api/audit-logs?${searchParams.toString()}`);
  },
};
