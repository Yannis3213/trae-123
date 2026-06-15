const BASE = '/api';

function getToken(): string | null {
  return localStorage.getItem('token');
}

function headers(): HeadersInit {
  const h: HeadersInit = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) {
    h['Authorization'] = token;
  }
  return h;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    ...options,
    headers: { ...headers(), ...options?.headers },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || err.error || '请求失败');
  }
  return res.json();
}

export interface User {
  id: number;
  username: string;
  display_name: string;
  role: string;
}

export interface LoginResponse {
  user: User;
  token: string;
}

export interface Declaration {
  id: number;
  serial_no: string;
  title: string;
  type: string;
  status: string;
  overdue_level: string;
  deadline: string;
  creator_id: number;
  creator_name: string;
  assignee_id: number | null;
  assignee_name: string | null;
  version: number;
  required_attachments: string[];
  has_all_attachments: boolean;
  created_at: string;
  updated_at: string;
  attachments?: Attachment[];
  process_records?: ProcessRecord[];
  audit_notes?: AuditNote[];
  exception_reasons?: ExceptionReason[];
}

export interface Attachment {
  id: number;
  declaration_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  category: string;
  created_at: string;
}

export interface ProcessRecord {
  id: number;
  declaration_id: number;
  from_status: string;
  to_status: string;
  operator_id: number;
  operator_name: string;
  action: string;
  remark: string | null;
  created_at: string;
}

export interface AuditNote {
  id: number;
  declaration_id: number;
  author_id: number;
  author_name: string;
  content: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  declaration_id: number;
  reason: string;
  category: string;
  recorded_by: number;
  recorder_name: string;
  recorded_at: string;
}

export interface BatchItem {
  declarationId: number;
  toStatus: string;
  version: number;
  remark?: string;
  reason?: string;
}

export interface BatchResult {
  declarationId: number;
  success: boolean;
  reason?: string;
  data?: Declaration;
}

export interface Stats {
  byStatus: Record<string, number>;
  overdueCount: number;
  byRole: Record<string, number>;
}

export interface AuditData {
  process_records: ProcessRecord[];
  audit_notes: AuditNote[];
  exception_reasons: ExceptionReason[];
}

export const authApi = {
  login: (username: string, password: string) =>
    request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<User>('/auth/me'),
};

export const declarationApi = {
  list: (params?: { status?: string; overdue?: string; keyword?: string; role?: string; scope?: string }) => {
    const sp = new URLSearchParams();
    if (params?.status) sp.set('status', params.status);
    if (params?.overdue) sp.set('overdue', params.overdue);
    if (params?.keyword) sp.set('keyword', params.keyword);
    if (params?.role) sp.set('role', params.role);
    if (params?.scope) sp.set('scope', params.scope);
    const qs = sp.toString();
    return request<Declaration[]>(`/declarations${qs ? `?${qs}` : ''}`);
  },
  detail: (id: number) => request<Declaration>(`/declarations/${id}`),
  create: (data: { serial_no: string; title: string; type: string; deadline: string; required_attachments?: string[] }) =>
    request<Declaration>('/declarations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  changeStatus: (id: number, data: { toStatus: string; version: number; remark?: string; reason?: string }) =>
    request<Declaration>(`/declarations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  batch: (items: BatchItem[]) =>
    request<BatchResult[]>('/declarations/batch', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  batchOverdue: (items: { declarationId: number; version: number; toStatus: string }[]) =>
    request<BatchResult[]>('/declarations/batch-overdue', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
};

export const attachmentApi = {
  create: (data: { declaration_id: number; file_name: string; file_type: string; file_size: number; category: string }) =>
    request<Attachment>('/attachments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  delete: (id: number) =>
    request<{ success: boolean }>(`/attachments/${id}`, { method: 'DELETE' }),
};

export const auditApi = {
  get: (declarationId: number) => request<AuditData>(`/audit/${declarationId}`),
  addNote: (declarationId: string, content: string) =>
    request<AuditNote>(`/audit/${declarationId}/notes`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
};

export const statsApi = {
  get: () => request<Stats>('/stats'),
};
