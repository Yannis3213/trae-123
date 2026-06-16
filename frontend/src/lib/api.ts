const API_BASE = '/api';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

export function setToken(token: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('token', token);
  }
}

export function clearToken() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('token');
  }
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `请求失败: ${response.status}`);
  }

  return response.json();
}

export const api = {
  login: (username: string, password: string) =>
    request<any>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request<any>('/auth/me'),

  logout: () =>
    request('/auth/logout', {
      method: 'POST',
    }),

  getRequisitions: (params?: { status?: string; group?: string }) => {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.group) query.set('group', params.group);
    const queryStr = query.toString();
    return request<any>(`/requisitions${queryStr ? `?${queryStr}` : ''}`);
  },

  getRequisition: (id: string | number) => request<any>(`/requisitions/${id}`),

  createRequisition: (data: any) =>
    request('/requisitions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateRequisition: (id: string | number, data: any) =>
    request(`/requisitions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  submitRequisition: (id: string | number, remark?: string) =>
    request(`/requisitions/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ remark }),
    }),

  doctorVerify: (id: string | number, pass: boolean, remark?: string, items?: any[]) =>
    request(`/requisitions/${id}/doctor-verify`, {
      method: 'POST',
      body: JSON.stringify({ pass, remark, items }),
    }),

  returnRequisition: (id: string | number, remark?: string) =>
    request(`/requisitions/${id}/return`, {
      method: 'POST',
      body: JSON.stringify({ remark }),
    }),

  supervisorConfirm: (id: string | number, remark?: string) =>
    request(`/requisitions/${id}/supervisor-confirm`, {
      method: 'POST',
      body: JSON.stringify({ remark }),
    }),

  resubmitRequisition: (id: string | number, remark?: string, items?: any[]) =>
    request(`/requisitions/${id}/resubmit`, {
      method: 'POST',
      body: JSON.stringify({ remark, items }),
    }),

  getEvidence: (id: string | number, type: 'requisition' | 'inventory' | 'exception') =>
    request<any>(`/requisitions/${id}/evidence?type=${type}`),

  getInventory: (params?: { keyword?: string; low_stock?: boolean }) => {
    const query = new URLSearchParams();
    if (params?.keyword) query.set('keyword', params.keyword);
    if (params?.low_stock) query.set('low_stock', 'true');
    const queryStr = query.toString();
    return request<any>(`/inventory${queryStr ? `?${queryStr}` : ''}`);
  },
};
