const API_BASE = '/api';

function getToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('gas_token');
  }
  return null;
}

function setToken(token: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('gas_token', token);
  }
}

function setUser(user: any) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('gas_user', JSON.stringify(user));
  }
}

function getUser(): any {
  if (typeof window !== 'undefined') {
    const u = localStorage.getItem('gas_user');
    return u ? JSON.parse(u) : null;
  }
  return null;
}

function clearAuth() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('gas_token');
    localStorage.removeItem('gas_user');
  }
}

async function request(path: string, options: RequestInit = {}): Promise<any> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 401) {
    clearAuth();
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
    throw new Error('Unauthorized');
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || data.detail || data.message || `请求失败: ${res.status}`);
  }
  return res.json();
}

export const api = {
  login: (username: string, password: string) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getApplications: (params?: { status?: string; current_handler_id?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.current_handler_id) qs.set('current_handler_id', params.current_handler_id);
    const query = qs.toString();
    return request(`/applications${query ? '?' + query : ''}`);
  },

  getApplication: (id: string) => request(`/applications/${id}`),

  createApplication: (data: any) =>
    request('/applications', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  processApplication: (
    id: string,
    data: { action: string; result: string; notes: string; version: number }
  ) =>
    request(`/applications/${id}/process`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  returnApplication: (id: string, data: { notes: string; version: number }) =>
    request(`/applications/${id}/return`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  resubmitApplication: (id: string, data: { notes: string; version: number }) =>
    request(`/applications/${id}/resubmit`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getEvidence: (id: string) => request(`/applications/${id}/evidence`),

  addAttachment: (id: string, data: { evidence_type: string; file_name: string; description: string }) =>
    request(`/applications/${id}/attachments`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  addAuditNote: (id: string, content: string) =>
    request(`/applications/${id}/audit-notes`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  getStats: () => request('/stats'),

  batchProcess: (items: any[]) =>
    request('/batch/process', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  getWarnings: () => request('/warnings'),

  getExceptions: () => request('/exceptions'),
};

export { getToken, setToken, setUser, getUser, clearAuth };

export const STATUS_MAP: Record<string, string> = {
  pending_dispatch: '待派发',
  processing: '处理中',
  pending_review: '待审核',
  returned: '已退回',
  overdue: '已逾期',
  closed: '已关闭',
};

export const ROLE_MAP: Record<string, string> = {
  customer_service: '客服人员',
  safety_supervisor: '安全督导',
  operations_manager: '运营经理',
};

export const ROLE_BADGE_CLASS: Record<string, string> = {
  customer_service: 'role-cs',
  safety_supervisor: 'role-sp',
  operations_manager: 'role-om',
};
