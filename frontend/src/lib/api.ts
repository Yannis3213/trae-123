const API_URL = import.meta.env.PUBLIC_API_URL || 'http://localhost:8010';

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

function getToken(): string {
  return localStorage.getItem('token') || '';
}

export function setToken(token: string) {
  localStorage.setItem('token', token);
}

export function clearToken() {
  localStorage.removeItem('token');
}

export async function request<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  let data: ApiResponse<T>;
  try {
    data = await response.json();
  } catch {
    data = { code: response.status, message: response.statusText, data: null as any };
  }

  if (!response.ok || data.code !== 0) {
    throw new Error(data.message || `请求失败 (${response.status})`);
  }

  return data;
}

export const api = {
  login: (username: string, password: string) =>
    request('/api/login', { method: 'POST', body: JSON.stringify({ username, password }) }),

  me: () => request<User>('/api/me'),
  users: () => request<User[]>('/api/users'),
  switchRole: (username: string) =>
    request('/api/switch-role', { method: 'POST', body: JSON.stringify({ username }) }),

  statistics: (station?: string) =>
    request<Statistics>(`/api/statistics${station ? `?station=${encodeURIComponent(station)}` : ''}`),

  listOrders: (params: { status?: string; station?: string; keyword?: string; onlyMine?: boolean } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') q.append(k, String(v));
    });
    return request<{ list: InspectionOrder[]; total: number }>(`/api/orders?${q.toString()}`);
  },

  getOrder: (id: string) => request<OrderDetail>(`/api/orders/${id}`),

  processOrder: (data: ProcessRequest) =>
    request('/api/orders/process', { method: 'POST', body: JSON.stringify(data) }),

  batchProcess: (data: { order_ids: string[]; action: string; opinion: string; evidence: string }) =>
    request<{ total: number; success_count: number; fail_count: number; results: BatchResult[] }>(
      '/api/orders/batch-process',
      { method: 'POST', body: JSON.stringify(data) }
    ),

  importOrders: (data: { source: string; data: any[] }) =>
    request<{ batch_no: string; total: number; success_count: number; fail_count: number; results: any[] }>(
      '/api/orders/import',
      { method: 'POST', body: JSON.stringify(data) }
    ),

  correctModule: (orderId: string, module: string, data: any) =>
    request(`/api/orders/${orderId}/correct/${module}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  addAuditNote: (orderId: string, content: string) =>
    request(`/api/orders/${orderId}/audit-note`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  listBatches: () => request<ImportBatch[]>('/api/batches'),
};

export type Role = 'clerk' | 'supervisor' | 'station_chief';
export type OrderStatus = 'pending' | 'accepted' | 'passed';

export interface User {
  id: string;
  username: string;
  name: string;
  role: Role;
  station: string;
}

export interface InspectionOrder {
  id: string;
  order_no: string;
  station: string;
  equipment_name: string;
  equipment_model: string;
  inspection_date: string;
  inspector: string;
  status: OrderStatus;
  current_handler: string;
  last_handler: string;
  last_opinion: string;
  version: number;
  created_at: string;
  updated_at: string;
  due_date: string;
  is_overdue: boolean;
  import_batch_no: string;
  import_source: string;
}

export interface Statistics {
  total: number;
  pending: number;
  accepted: number;
  passed: number;
  overdue: number;
  my_pending: number;
  station: string;
}

export interface ProcessRequest {
  order_id: string;
  version: number;
  opinion: string;
  evidence: string;
  action: string;
}

export interface BatchResult {
  order_id: string;
  order_no: string;
  success: boolean;
  message: string;
}

export interface InspectionRecord {
  id: string;
  order_id: string;
  check_items: string;
  check_result: string;
  evidence: string;
  remark: string;
  completed: boolean;
  created_at: string;
}

export interface LossRecord {
  id: string;
  order_id: string;
  loss_items: string;
  loss_reason: string;
  evidence: string;
  remark: string;
  completed: boolean;
  created_at: string;
}

export interface SupplementConfirm {
  id: string;
  order_id: string;
  confirm_items: string;
  confirm_result: string;
  evidence: string;
  remark: string;
  completed: boolean;
  created_at: string;
}

export interface Attachment {
  id: string;
  order_id: string;
  file_name: string;
  file_type: string;
  file_url: string;
  upload_by: string;
  module: string;
  created_at: string;
}

export interface ProcessingRecord {
  id: string;
  order_id: string;
  handler: string;
  handler_role: Role;
  action: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  opinion: string;
  evidence: string;
  created_at: string;
}

export interface AuditNote {
  id: string;
  order_id: string;
  content: string;
  created_by: string;
  created_at: string;
}

export interface ExceptionReason {
  id: string;
  order_id: string;
  reason: string;
  module: string;
  created_by: string;
  created_at: string;
}

export interface ImportBatch {
  batch_no: string;
  source: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  created_by: string;
  created_at: string;
}

export interface OrderDetail {
  order: InspectionOrder;
  inspection_records: InspectionRecord[];
  loss_records: LossRecord[];
  supplement_confirms: SupplementConfirm[];
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
  exception_reasons: ExceptionReason[];
  completeness: { inspection: boolean; loss: boolean; supplement: boolean };
}

export const roleLabel: Record<Role, string> = {
  clerk: '消防文员',
  supervisor: '防火监督员',
  station_chief: '站点负责人',
};

export const statusLabel: Record<OrderStatus, string> = {
  pending: '待接单',
  accepted: '已接单',
  passed: '验收通过',
};
