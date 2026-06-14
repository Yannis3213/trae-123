import type { ApiResponse } from './types';

const API_BASE = import.meta.env.VITE_API_BASE || '';

function getAuthHeaders(): Record<string, string> {
  const raw = localStorage.getItem('current_user');
  if (!raw) return {};
  try {
    const u = JSON.parse(raw);
    return {
      'X-User-Id': u.id || '',
      'X-User-Role': u.role || '',
    };
  } catch {
    return {};
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const auth = getAuthHeaders();
  for (const [k, v] of Object.entries(auth)) headers.set(k, v);
  try {
    const res = await fetch(url, { ...options, headers });
    const text = await res.text();
    try {
      return JSON.parse(text) as ApiResponse<T>;
    } catch {
      return { success: false, error: text || `HTTP ${res.status}` };
    }
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export const api = {
  login: (username: string, password: string) =>
    apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getUsers: () => apiFetch('/api/users'),
  getMetaLabels: () => apiFetch('/api/meta/labels'),
  getApplications: (params?: Record<string, string>) => {
    const q = params
      ? '?' + new URLSearchParams(params as any).toString()
      : '';
    return apiFetch('/api/applications' + q);
  },
  getApplication: (id: string) => apiFetch(`/api/applications/${id}`),
  performAction: (id: string, payload: Record<string, unknown>) =>
    apiFetch(`/api/applications/${id}/action`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  batchAction: (payload: Record<string, unknown>) =>
    apiFetch('/api/applications/batch-action', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  uploadAttachment: (id: string, payload: Record<string, unknown>) =>
    apiFetch(`/api/applications/${id}/attachments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  addAuditNote: (id: string, content: string, noteType?: string) =>
    apiFetch(`/api/applications/${id}/audit-notes`, {
      method: 'POST',
      body: JSON.stringify({ content, noteType }),
    }),
  getBatches: () => apiFetch('/api/import/batches'),
  getBatchResults: (batchId: string) =>
    apiFetch(`/api/import/batches/${batchId}/results`),
  createBatch: (payload: Record<string, unknown>) =>
    apiFetch('/api/import/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getBatchOperations: (params?: Record<string, string>) => {
    const q = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return apiFetch('/api/batch-operations' + q);
  },
  getBatchOperation: (id: string) => apiFetch(`/api/batch-operations/${id}`),
  retryBatchOperation: (id: string) =>
    apiFetch(`/api/batch-operations/${id}/retry`, { method: 'POST' }),
  getDashboardSummary: () => apiFetch('/api/dashboard/summary'),
  initDb: () => apiFetch('/api/db/init', { method: 'POST' }),
  health: () => apiFetch('/api/health'),
};
