const API_BASE = '/api';

function getHeaders(authToken?: string): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  return headers;
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit & { authToken?: string } = {}
): Promise<T> {
  const { authToken, ...fetchOptions } = options;
  const res = await fetch(`${API_BASE}${url}`, {
    ...fetchOptions,
    headers: getHeaders(authToken),
  });
  if (!res.ok) {
    let errMsg = `请求失败 (${res.status})`;
    try {
      const err = await res.json();
      if (err?.message) errMsg = err.message;
    } catch {}
    throw new Error(errMsg);
  }
  if (res.status === 204) return null as any;
  return res.json();
}

export const api = {
  login: (username: string, password: string) =>
    apiRequest<{ access_token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getProfile: (token: string) =>
    apiRequest<any>('/auth/profile', { authToken: token }),
  getApplications: (token: string, params?: Record<string, any>) => {
    const qs = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return apiRequest<any[]>(`/applications${qs}`, { authToken: token });
  },
  getApplication: (token: string, id: number) =>
    apiRequest<any>(`/applications/${id}`, { authToken: token }),
  getStats: (token: string) =>
    apiRequest<any>('/applications/stats', { authToken: token }),
  createApplication: (token: string, data: any) =>
    apiRequest<any>('/applications', {
      method: 'POST',
      body: JSON.stringify(data),
      authToken: token,
    }),
  updateApplication: (token: string, id: number, data: any) =>
    apiRequest<any>(`/applications/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
      authToken: token,
    }),
  dispatch: (token: string, id: number, handlerId: number) =>
    apiRequest<any>(`/applications/${id}/dispatch`, {
      method: 'POST',
      body: JSON.stringify({ handlerId }),
      authToken: token,
    }),
  returnForCorrection: (token: string, id: number, reason: string) =>
    apiRequest<any>(`/applications/${id}/return`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
      authToken: token,
    }),
  markOverdue: (token: string, id: number, reason?: string) =>
    apiRequest<any>(`/applications/${id}/overdue`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
      authToken: token,
    }),
  submitCorrection: (token: string, id: number, data: any) =>
    apiRequest<any>(`/applications/${id}/submit-correction`, {
      method: 'POST',
      body: JSON.stringify(data),
      authToken: token,
    }),
  verifyComplete: (token: string, id: number, data: any) =>
    apiRequest<any>(`/applications/${id}/verify-complete`, {
      method: 'POST',
      body: JSON.stringify(data),
      authToken: token,
    }),
  close: (token: string, id: number) =>
    apiRequest<any>(`/applications/${id}/close`, {
      method: 'POST',
      authToken: token,
    }),
  batchClose: (token: string, ids: number[]) =>
    apiRequest<any>('/applications/batch-close', {
      method: 'POST',
      body: JSON.stringify({ ids }),
      authToken: token,
    }),
  getUsers: (token: string, role?: string) => {
    const qs = role ? `?role=${role}` : '';
    return apiRequest<any[]>(`/users${qs}`, { authToken: token });
  },
  getLogs: (token: string, applicationId?: number) => {
    const qs = applicationId ? `?applicationId=${applicationId}` : '';
    return apiRequest<any[]>(`/logs${qs}`, { authToken: token });
  },
  getBatches: (token: string) =>
    apiRequest<any[]>('/batch', { authToken: token }),
  getBatch: (token: string, id: number) =>
    apiRequest<any>(`/batch/${id}`, { authToken: token }),
  getBatchByNo: (token: string, batchNo: string) =>
    apiRequest<any>(`/batch/no/${batchNo}`, { authToken: token }),
  getBatchItems: (token: string, id: number) =>
    apiRequest<any[]>(`/batch/${id}/items`, { authToken: token }),
  getBatchItemsByResult: (token: string, id: number, result: 'success' | 'failed' | 'skipped') =>
    apiRequest<any[]>(`/batch/${id}/items/${result}`, { authToken: token }),
};
