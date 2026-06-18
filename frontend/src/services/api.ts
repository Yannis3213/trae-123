import type {
  User,
  EnterpriseServiceOrder,
  OrderAuditTrail,
  BatchImportRecord,
  BatchImportDetail,
  OfflineLedger,
  PaginatedResponse,
  StatsResponse,
} from '../types';

const API_BASE = '/api';

function getAuthHeaders(): Record<string, string> {
  const userStr = localStorage.getItem('park_user');
  if (!userStr) return {};
  const user: User = JSON.parse(userStr);
  return {
    'X-User-ID': String(user.id),
    'X-User-Role': user.role,
    'X-User-Name': encodeURIComponent(user.name),
  };
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = {
    'Content-Type': 'application/json',
    ...getAuthHeaders(),
    ...(options.headers || {}),
  };
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ error: '请求失败' }));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const authApi = {
  login: (username: string, password: string) =>
    request<User>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<User>('/auth/me'),
};

export const orderApi = {
  list: (params: { status?: string; keyword?: string; page?: number; page_size?: number }) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.keyword) qs.set('keyword', params.keyword);
    if (params.page) qs.set('page', String(params.page));
    if (params.page_size) qs.set('page_size', String(params.page_size));
    return request<PaginatedResponse<EnterpriseServiceOrder>>(`/orders?${qs.toString()}`);
  },
  get: (id: number) => request<EnterpriseServiceOrder>(`/orders/${id}`),
  create: (data: Partial<EnterpriseServiceOrder>) =>
    request<{ id: number; order_no: string; status: string }>('/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  transitionStatus: (
    id: number,
    targetStatus: string,
    reason: string,
    version: number,
    evidenceFiles?: string
  ) => {
    const body: Record<string, any> = {
      target_status: targetStatus,
      reason,
      version,
    };
    if (evidenceFiles !== undefined) {
      body.evidence_files = evidenceFiles;
    }
    return request<{ id: string; from_status: string; to_status: string; action: string }>(
      `/orders/${id}/status`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );
  },
  correct: (
    id: number,
    data: {
      enterprise_name?: string;
      service_type?: string;
      description?: string;
      priority?: string;
      evidence_files?: string;
      reason: string;
    }
  ) =>
    request<{ message: string }>(`/orders/${id}/correct`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  getAuditTrail: (id: number) => request<OrderAuditTrail[]>(`/orders/${id}/audit-trail`),
  getLedger: (id: number) => request<OfflineLedger[]>(`/orders/${id}/ledger`),
  getStats: () => request<StatsResponse>('/orders/stats'),
};

export const batchApi = {
  list: () => request<BatchImportRecord[]>('/batches'),
  get: (id: number) =>
    request<{ batch: BatchImportRecord; details: BatchImportDetail[] }>(`/batches/${id}`),
  import: (data: {
    source: string;
    records: { enterprise_name: string; service_type: string; description: string; priority: string }[];
  }) =>
    request<{
      batch_id: number;
      batch_no: string;
      total_count: number;
      success_count: number;
      fail_count: number;
      status: string;
      details: BatchImportDetail[];
    }>('/batches', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};
