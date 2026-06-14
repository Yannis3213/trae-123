export const API_BASE_URL = '/api';

export interface LoginRequest {
  username: string;
  password: string;
}

export interface UserInfo {
  id: string;
  username: string;
  name: string;
  role: 'registrar' | 'auditor' | 'reviewer';
  role_name: string;
  department: string;
}

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

export interface BorrowOrder {
  id: string;
  order_no: string;
  applicant: string;
  department: string;
  instrument_name: string;
  instrument_model: string;
  serial_no: string;
  quantity: number;
  purpose: string;
  borrow_date: string;
  expected_return_date: string;
  actual_return_date: string | null;
  status: string;
  status_name: string;
  display_status: string;
  sub_status: string | null;
  current_handler_role: string | null;
  handler_role_name: string | null;
  current_handler_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  version: number;
  is_overdue: boolean;
  warning_level: 'normal' | 'warning' | 'overdue';
  warning_name: string;
  overdue_reason: string | null;
  overdue_fixed: 0 | 1;
}

export type EvidenceStage = 'borrow' | 'usage' | 'return' | 'overdue';

export const STAGE_VALUES: EvidenceStage[] = ['borrow', 'usage', 'return', 'overdue'];

export interface ProcessingRecord {
  id: string;
  order_id: string;
  from_status: string | null;
  to_status: string;
  action: string;
  action_name: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  actor_role_name: string;
  comment: string | null;
  evidence_stage: EvidenceStage | null;
  exception_reason: string | null;
  created_at: string;
  version_after: number;
  actor_department?: string;
}

export interface Attachment {
  id: string;
  order_id: string;
  stage: EvidenceStage;
  file_name: string;
  file_type: string;
  file_url: string;
  uploaded_by: string;
  uploaded_at: string;
  note: string | null;
}

export interface AuditNote {
  id: string;
  order_id: string;
  note: string;
  tag: string | null;
  exception_reason: string | null;
  created_by: string;
  created_at: string;
  created_name?: string;
  created_role?: string;
}

export interface OverdueStatus {
  has_attachment: boolean;
  has_reminder_note: boolean;
  fixed: boolean;
}

export interface OrderDetail {
  order: BorrowOrder;
  attachments: Attachment[];
  records: ProcessingRecord[];
  notes: AuditNote[];
  creator?: UserInfo;
  can_actions: { action: string; label: string }[];
  view_role: string;
  overdue_status: OverdueStatus;
}

export interface OrderListResponse {
  list: BorrowOrder[];
  stats: any[];
  departments: string[];
  role_stats: {
    total: number;
    overdue: number;
    warning: number;
    normal: number;
    display: { pending: number; failed: number; completed: number };
  };
  current_role: string;
  visible_statuses: string[];
}

export interface BatchResult {
  total: number;
  success: number;
  failed: number;
  action?: string;
  results: Array<{
    id: string;
    order_no?: string;
    success: boolean;
    reason: string;
    error_type?: string | null;
    evidence_stage?: EvidenceStage | null;
    missing_items?: string[] | null;
    overdue_status?: OverdueStatus | null;
    current_status?: string | null;
    current_version?: number | null;
    current_warning?: string | null;
    new_status?: string | null;
    new_version?: number | null;
  }>;
}

const TOKEN_KEY = 'lab_borrow_token';
const USER_KEY = 'lab_borrow_user';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getUser(): UserInfo | null {
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function setUser(u: UserInfo) {
  localStorage.setItem(USER_KEY, JSON.stringify(u));
}

async function request<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  let body: any;
  try {
    body = await res.json();
  } catch {
    body = { code: res.status, message: res.statusText || '请求失败' };
  }

  if (res.status === 401) {
    clearAuth();
    if (!path.includes('/auth/login')) {
      window.location.href = '/';
    }
  }

  if (res.status >= 400 && (body.code === undefined || body.code === 0)) {
    body.code = res.status;
  }

  return body as ApiResponse<T>;
}

export const api = {
  login: (req: LoginRequest) =>
    request<{ token: string; user: UserInfo }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(req),
    }),
  me: () => request<UserInfo>('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),

  getOrders: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<OrderListResponse>(`/orders${qs ? '?' + qs : ''}`);
  },
  getDashboard: () => request<any>('/orders/dashboard'),
  getOrder: (id: string) => request<OrderDetail>(`/orders/${id}`),
  createOrder: (data: any) =>
    request('/orders', { method: 'POST', body: JSON.stringify(data) }),
  orderAction: (id: string, data: any) =>
    request(`/orders/${id}/action`, { method: 'POST', body: JSON.stringify(data) }),
  batchAction: (data: any) =>
    request('/orders/batch-action', { method: 'POST', body: JSON.stringify(data) }),
  uploadAttachment: (id: string, data: any) =>
    request(`/orders/${id}/attachments`, { method: 'POST', body: JSON.stringify(data) }),
  deleteAttachment: (id: string) =>
    request(`/attachments/${id}`, { method: 'DELETE' }),
  addNote: (id: string, note: string, tag?: string, exception_reason?: string) =>
    request(`/orders/${id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ note, tag: tag || null, exception_reason: exception_reason || null }),
    }),
};
