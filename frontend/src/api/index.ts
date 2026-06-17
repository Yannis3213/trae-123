import type {
  User,
  VisaApplication,
  VisaListResponse,
  ProcessLog,
  Evidence,
  ImportBatch,
  ImportFailureRecord,
  ApiResponse,
  VisaStats,
  ImportVisaItem,
} from '../types';

const BASE_URL = '/api';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  const userStr = localStorage.getItem('currentUser');
  if (userStr) {
    const user = JSON.parse(userStr);
    (headers as Record<string, string>)['X-User-Id'] = user.id;
    (headers as Record<string, string>)['X-User-Role'] = user.role;
    (headers as Record<string, string>)['X-User-Name'] = user.name;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data: ApiResponse<T> = await res.json();

  if (data.code !== 0 || !res.ok) {
    throw new Error(data.message || '请求失败');
  }

  return data.data as T;
}

export const authApi = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getCurrentUser: () =>
    request<User>('/current-user'),
};

export const visaApi = {
  getStats: () =>
    request<VisaStats>('/visa/stats'),

  list: (params: {
    status?: string;
    stage?: string;
    project_name?: string;
    visa_type?: string;
    keyword?: string;
    page?: number;
    page_size?: number;
  } = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') {
        query.append(k, String(v));
      }
    });
    return request<VisaListResponse>(`/visas?${query.toString()}`);
  },

  get: (id: string) =>
    request<VisaApplication>(`/visas/${id}`),

  create: (data: {
    visa_no: string;
    project_name: string;
    visa_type: string;
    description?: string;
    amount?: number;
  }) =>
    request<VisaApplication>('/visas', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id: string, data: Partial<VisaApplication>) =>
    request<VisaApplication>(`/visas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  pushToSite: (id: string) =>
    request<VisaApplication>(`/visas/${id}/push-site`, {
      method: 'POST',
    }),

  siteVerify: (id: string, result: string, remark?: string) =>
    request<VisaApplication>(`/visas/${id}/site-verify`, {
      method: 'POST',
      body: JSON.stringify({ result, remark }),
    }),

  costReview: (id: string, result: string, remark?: string) =>
    request<VisaApplication>(`/visas/${id}/cost-review`, {
      method: 'POST',
      body: JSON.stringify({ result, remark }),
    }),

  batchSiteVerify: (visaIds: string[], result: string, remark?: string) =>
    request<{ total: number; success_count: number; fail_count: number }>('/visas/batch/site-verify', {
      method: 'POST',
      body: JSON.stringify({ visa_ids: visaIds, result, remark }),
    }),

  getLogs: (id: string) =>
    request<ProcessLog[]>(`/visas/${id}/logs`),

  getEvidences: (id: string) =>
    request<Evidence[]>(`/visas/${id}/evidences`),
};

export const importApi = {
  batchImport: (items: ImportVisaItem[]) =>
    request<{
      batch_id: string;
      batch_no: string;
      total_count: number;
      success_count: number;
      fail_count: number;
      failed_items: { row_index: number; visa_no: string; fail_reason: string }[];
    }>('/import/batch', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  listBatches: () =>
    request<ImportBatch[]>('/import/batches'),

  getFailures: (batchId: string) =>
    request<ImportFailureRecord[]>(`/import/batches/${batchId}/failures`),
};
