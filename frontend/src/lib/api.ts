export const API_BASE = '';

export interface User {
  id: number;
  username: string;
  real_name: string;
  role: Role;
  store?: Store | null;
}

export interface Store {
  id: number;
  name: string;
  region: string;
}

export type Role =
  | 'prescription_registrar'
  | 'prescription_auditor'
  | 'chain_reviewer'
  | 'regional_manager'
  | 'store_clerk'
  | 'licensed_pharmacist';

export const ROLE_LABELS: Record<Role, string> = {
  prescription_registrar: '处方登记员',
  prescription_auditor: '处方审核主管',
  chain_reviewer: '连锁药房复核负责人',
  regional_manager: '区域经理',
  store_clerk: '门店店员',
  licensed_pharmacist: '执业药师',
};

export type OrderStatus =
  | 'pending_assign'
  | 'transferred'
  | 'correction_requested'
  | 'pending_review'
  | 'followed_up'
  | 'archived';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending_assign: '待分派',
  transferred: '已转办',
  correction_requested: '退回补正',
  pending_review: '待复核',
  followed_up: '已回访',
  archived: '已归档',
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  pending_assign: '#f59e0b',
  transferred: '#3b82f6',
  correction_requested: '#ef4444',
  pending_review: '#8b5cf6',
  followed_up: '#10b981',
  archived: '#6b7280',
};

export interface PrescriptionOrder {
  id: number;
  order_no: string;
  patient_name: string;
  patient_id_card: string;
  patient_phone: string;
  store_id: number;
  store_name?: string;
  status: OrderStatus;
  status_label: string;
  diagnosis: string;
  prescribing_doctor: string;
  prescribing_hospital: string;
  prescribing_date: string;
  total_amount: number;
  is_overdue: number;
  is_missing_evidence: number;
  has_status_conflict: number;
  allowed_actions: string[];
  created_at: string;
  updated_at: string;
  items?: PrescriptionItem[];
  original_records?: PrescriptionRecord[];
  supplementary_records?: PrescriptionRecord[];
  corrections?: CorrectionRequest[];
  follow_ups?: FollowUpRecord[];
  pickup?: CustomerPickup | null;
  clerk_audit_trails?: AuditTrail[];
  pharmacist_audit_trails?: AuditTrail[];
}

export interface PrescriptionItem {
  id: number;
  order_id: number;
  drug_name: string;
  specification: string;
  dosage: string;
  frequency: string;
  quantity: number;
  unit_price: number;
  is_picked: number;
  picked_at?: string | null;
  picked_by?: number | null;
  picked_by_name?: string | null;
}

export interface PrescriptionRecord {
  id: number;
  order_id: number;
  record_type: string;
  source: string;
  content: string;
  submitted_by: number;
  submitter_name: string;
  submitted_at: string;
  is_supplementary: number;
  evidence_url?: string | null;
}

export interface AuditTrail {
  id: number;
  order_id: number;
  action: string;
  action_label?: string;
  from_status?: OrderStatus | null;
  from_status_label?: string | null;
  to_status?: OrderStatus | null;
  to_status_label?: string | null;
  operator_id: number;
  operator_name: string;
  remark?: string | null;
  created_at: string;
}

export interface CorrectionRequest {
  id: number;
  order_id: number;
  requested_by: number;
  requester_name: string;
  request_type: string;
  description: string;
  is_resolved: number;
  resolved_at?: string | null;
  resolved_by?: number | null;
  resolver_name?: string | null;
  resolution?: string | null;
  created_at: string;
}

export interface FollowUpRecord {
  id: number;
  order_id: number;
  contacted_by: number;
  contactor_name: string;
  contact_method: string;
  contact_result: string;
  remark?: string | null;
  created_at: string;
}

export interface CustomerPickup {
  id: number;
  order_id: number;
  customer_name: string;
  id_card?: string | null;
  phone?: string | null;
  picked_at?: string | null;
  picked_by: number;
  handler_name?: string;
  signature_url?: string | null;
  is_returned: number;
  return_reason?: string | null;
  returned_at?: string | null;
}

export interface ListResponse<T> {
  list: T[];
  total: number;
  page: number;
  page_size: number;
  stats?: Record<string, number>;
}

export interface ApiResp<T> {
  data?: T;
  error?: string;
  ok?: boolean;
  message?: string;
}

function getToken(): string | null {
  return localStorage.getItem('auth_token');
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem('auth_token', token);
  else localStorage.removeItem('auth_token');
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem('auth_user');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setStoredUser(u: User | null) {
  if (u) localStorage.setItem('auth_user', JSON.stringify(u));
  else localStorage.removeItem('auth_user');
}

export function clearAuth() {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('auth_user');
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, { ...options, headers });
  const text = await res.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    throw new Error(data.error || data.message || `请求失败 (${res.status})`);
  }
  return data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<User>('/api/auth/me'),

  listOrders: (params: {
    status?: string;
    keyword?: string;
    page?: number;
    page_size?: number;
  } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.keyword) qs.set('keyword', params.keyword);
    if (params.page) qs.set('page', String(params.page));
    if (params.page_size) qs.set('page_size', String(params.page_size));
    const q = qs.toString();
    return request<ListResponse<PrescriptionOrder>>(`/api/orders${q ? '?' + q : ''}`);
  },
  orderDetail: (id: number) =>
    request<PrescriptionOrder>(`/api/orders/${id}`),
  addRecord: (id: number, payload: any) =>
    request<{ ok: boolean; message: string }>(`/api/orders/${id}/record`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateStatus: (id: number, payload: any) =>
    request<{ ok: boolean; message: string }>(`/api/orders/${id}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  batchOperation: (payload: { order_ids: number[]; operation: string; remark?: string }) =>
    request<{ results: Array<{ id: number; order_no?: string; success: boolean; message: string }> }>(
      '/api/orders/batch',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  auditTrails: (orderId?: number, page = 1, page_size = 50) => {
    const qs = new URLSearchParams({ page: String(page), page_size: String(page_size) });
    return request<ListResponse<AuditTrail>>(
      orderId ? `/api/audit/${orderId}?${qs}` : `/api/audit?${qs}`
    );
  },

  reviewList: () =>
    request<{ list: any[] }>('/api/business/prescription-review'),
  reviewSubmit: (id: number, passed: boolean, remark = '') =>
    request<{ ok: boolean; message: string }>(`/api/business/prescription-review/${id}`, {
      method: 'POST',
      body: JSON.stringify({ passed, remark }),
    }),

  pickingList: () =>
    request<{ list: any[] }>('/api/business/drug-picking'),
  pickingDetail: (id: number) =>
    request<{ order: any; items: any[] }>(`/api/business/drug-picking/${id}`),
  pickingMark: (itemId: number, picked: boolean) =>
    request<{ ok: boolean }>(`/api/business/drug-picking/item/${itemId}`, {
      method: 'POST',
      body: JSON.stringify({ picked }),
    }),

  pickupList: () =>
    request<{ list: any[] }>('/api/business/customer-pickup'),
  pickupConfirm: (id: number, payload: any) =>
    request<{ ok: boolean; message: string }>(`/api/business/customer-pickup/${id}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  pickupReturn: (id: number, reason: string) =>
    request<{ ok: boolean; message: string }>(`/api/business/customer-pickup/${id}/return`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
};
