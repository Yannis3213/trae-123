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

  listOrders: (params: { status?: string; station?: string; keyword?: string; onlyMine?: boolean; has_exception?: boolean } = {}) => {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') q.append(k, String(v));
    });
    return request<{ list: InspectionOrder[]; total: number }>(`/api/orders?${q.toString()}`);
  },

  createOrder: (data: {
    order_no: string;
    equipment_name: string;
    equipment_model?: string;
    inspection_date?: string;
    inspector?: string;
    due_date?: string;
    source?: string;
  }) =>
    request<{ order_id: string; order_no: string; status: string; version: number }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getOrder: (id: string) => request<OrderDetail>(`/api/orders/${id}`),

  processOrder: (data: ProcessRequest) =>
    request<ProcessResult>('/api/orders/process', { method: 'POST', body: JSON.stringify(data) }),

  batchProcess: (data: { order_ids: string[]; action: string; opinion: string; evidence: string }) =>
    request<BatchProcessResponse>(
      '/api/orders/batch-process',
      { method: 'POST', body: JSON.stringify(data) }
    ),

  importOrders: (data: { source: string; data: any[]; overwrite?: boolean }) =>
    request<{
      batch_no: string;
      total: number;
      success_count: number;
      fail_count: number;
      duplicate_count: number;
      conflict_count: number;
      results: any[];
    }>('/api/orders/import', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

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
  current_handler_name: string;
  current_handler_role: string;
  last_handler: string;
  last_handler_name: string;
  last_opinion: string;
  version: number;
  created_at: string;
  updated_at: string;
  due_date: string;
  is_overdue: boolean;
  import_batch_no: string;
  import_source: string;
  source: string;
  has_exception: boolean;
  exception_count: number;
  exception_reasons: ExceptionReason[];
}

export interface Statistics {
  total: number;
  pending: number;
  accepted: number;
  passed: number;
  has_exception: number;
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
  status: OrderStatus;
  version?: number;
  is_duplicate?: boolean;
  has_conflict?: boolean;
}

export interface ProcessResult {
  order_id: string;
  order_no: string;
  action: string;
  action_key: string;
  action_label: string;
  status: OrderStatus;
  from_status: OrderStatus;
  to_status: OrderStatus;
  version: number;
  current_handler: string;
  opinion: string;
  evidence: string;
  audit_note: string;
  processing_id: string;
}

export interface BatchProcessResponse {
  total: number;
  success_count: number;
  fail_count: number;
  action: string;
  action_key: string;
  action_label: string;
  opinion: string;
  evidence: string;
  audit_id: string;
  audit_note: string;
  results: BatchResult[];
}

export interface InspectionRecord {
  id: string;
  order_id: string;
  inspection_date: string;
  inspector: string;
  result: string;
  issues: string;
  evidence: string;
  completed: boolean;
  created_at: string;
}

export interface LossRecord {
  id: string;
  order_id: string;
  loss_type: string;
  loss_reason: string;
  loss_date: string;
  quantity: number;
  evidence: string;
  completed: boolean;
  created_at: string;
}

export interface SupplementConfirm {
  id: string;
  order_id: string;
  confirm_date: string;
  confirmer: string;
  supplement_quantity: number;
  remark: string;
  evidence: string;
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
  handler_name: string;
  handler_role: string;
  action: string;
  action_key: string;
  action_label: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  opinion: string;
  evidence: string;
  batch_id: string;
  is_batch: boolean;
  created_at: string;
}

export interface AuditNote {
  id: string;
  order_id: string;
  content: string;
  created_by: string;
  author_name: string;
  created_at: string;
}

export interface ExceptionReason {
  id: string;
  order_id: string;
  reason: string;
  category: string;
  related_module: string;
  module: string;
  created_by: string;
  created_at: string;
}

export type OrderDetail = {
  id: string;
  order_no: string;
  station: string;
  equipment_name: string;
  equipment_model: string;
  inspection_date: string;
  inspector: string;
  status: OrderStatus;
  current_handler: string;
  current_handler_name: string;
  current_handler_role: string;
  last_handler: string;
  last_handler_name: string;
  last_opinion: string;
  version: number;
  created_at: string;
  updated_at: string;
  due_date: string;
  is_overdue: boolean;
  import_batch_no: string;
  import_source: string;
  source: string;
  inspection_record: InspectionRecord | null;
  loss_record: LossRecord | null;
  supplement_confirm: SupplementConfirm | null;
  inspection_records: InspectionRecord[];
  loss_records: LossRecord[];
  supplement_confirms: SupplementConfirm[];
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
  exception_reasons: ExceptionReason[];
  completeness: { inspection: boolean; loss: boolean; supplement: boolean };
};

export interface ImportBatch {
  batch_no: string;
  source: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  created_by: string;
  created_at: string;
}

export const roleLabelMap: Record<Role, string> = {
  clerk: '消防文员',
  supervisor: '防火监督员',
  station_chief: '站点负责人',
};

export const roleLabel = roleLabelMap;

export const statusLabelMap: Record<OrderStatus, string> = {
  pending: '待接单',
  accepted: '已接单',
  passed: '验收通过',
};

export const statusLabel = statusLabelMap;

export { useAuthStore } from '../stores/auth';
