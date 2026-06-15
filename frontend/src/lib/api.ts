const API_BASE_URL = 'http://localhost:8007/api';

export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
}

export interface Invoice {
  id: number;
  invoice_no: string;
  supplier_name: string;
  amount: number;
  invoice_date: string;
  status: string;
  priority: string;
  current_handler: string;
  responsible_person: string;
  due_date: string;
  exception_tags: string[];
  tax_amount: number;
  total_amount: number;
  verification_result: string;
  entry_confirmation: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: number;
  invoice_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessingRecord {
  id: number;
  invoice_id: number;
  action: string;
  operator: string;
  operator_role: string;
  from_status: string;
  to_status: string;
  result: string;
  return_reason: string;
  audit_remark: string;
  version: number;
  created_at: string;
}

export interface AuditRemark {
  id: number;
  invoice_id: number;
  remark: string;
  operator: string;
  operator_role: string;
  created_at: string;
}

export interface ExceptionLog {
  id: number;
  invoice_id: number;
  exception_type: string;
  description: string;
  evidence: string;
  reported_by: string;
  created_at: string;
  resolved: boolean;
  resolved_at: string;
}

export interface BatchResult {
  invoice_id: number;
  invoice_no: string;
  success: boolean;
  message: string;
  new_status?: string;
  new_version?: number;
  new_handler?: string;
  exception_log_id?: number;
  failure_type?: string;
  submitted_version?: number;
  server_version?: number;
}

export interface InvoiceListResponse {
  total: number;
  page: number;
  page_size: number;
  list: Invoice[];
}

function getAuthHeaders(): HeadersInit {
  const userStr = localStorage.getItem('currentUser');
  if (!userStr) return {};
  try {
    const user = JSON.parse(userStr);
    return {
      'X-User-Username': encodeURIComponent(user.username || ''),
      'X-User-Role': user.role || '',
      'X-User-Name': encodeURIComponent(user.name || ''),
      'Content-Type': 'application/json',
    };
  } catch {
    return {};
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = {
    'Content-Type': 'application/json',
    ...getAuthHeaders(),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await response.json();
  if (data.code !== 0) {
    throw new Error(data.message || '请求失败');
  }
  return data.data as T;
}

export async function login(username: string): Promise<{ user: User; token: string }> {
  const response = await fetch(`${API_BASE_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username }),
  });
  const data = await response.json();
  if (data.code !== 0) {
    throw new Error(data.message || '登录失败');
  }
  return data.data;
}

export async function getCurrentUser(): Promise<User> {
  return request<User>('/user/me');
}

export async function getUsers(): Promise<User[]> {
  return request<User[]>('/users');
}

export async function getInvoiceList(params: {
  page?: number;
  page_size?: number;
  status?: string;
  priority?: string;
  keyword?: string;
  current_handler?: string;
  responsible_person?: string;
  due_status?: string;
} = {}): Promise<InvoiceListResponse> {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      searchParams.append(key, String(value));
    }
  });
  return request<InvoiceListResponse>(`/invoices?${searchParams.toString()}`);
}

export async function getInvoiceDetail(id: number): Promise<{
  invoice: Invoice;
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_remarks: AuditRemark[];
  exception_logs: ExceptionLog[];
}> {
  return request(`/invoices/${id}`);
}

export async function reviewInvoice(id: number, data: {
  version: number;
  pass: boolean;
  reason?: string;
  audit_remark?: string;
  result?: string;
}): Promise<{ id: number; status: string; version: number; message: string }> {
  return request(`/invoices/${id}/review`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function archiveInvoice(id: number, data: {
  version: number;
  audit_remark?: string;
}): Promise<{ id: number; status: string; version: number; message: string }> {
  return request(`/invoices/${id}/archive`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function returnInvoice(id: number, data: {
  version: number;
  reason: string;
  audit_remark?: string;
}): Promise<{ id: number; status: string; version: number; message: string }> {
  return request(`/invoices/${id}/return`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function resubmitInvoice(id: number, data: {
  version: number;
  attachments?: string[];
  remark?: string;
}): Promise<{ id: number; status: string; version: number; message: string }> {
  return request(`/invoices/${id}/resubmit`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function batchReview(data: {
  items: { id: number; version: number }[];
  pass: boolean;
  reason?: string;
}): Promise<{
  total: number;
  success: number;
  failed: number;
  results: BatchResult[];
}> {
  return request('/invoices/batch-review', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function supplementMaterials(id: number, data: {
  version: number;
  attachments: string[];
  verification_result?: string;
  entry_confirmation?: string;
  remark?: string;
}): Promise<{ id: number; status: string; version: number; message: string }> {
  return request(`/invoices/${id}/supplement`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function addAuditRemark(id: number, remark: string): Promise<{ message: string }> {
  return request(`/invoices/${id}/audit-remark`, {
    method: 'POST',
    body: JSON.stringify({ remark }),
  });
}

export async function getDueWarning(): Promise<{
  normal: Invoice[];
  approaching: Invoice[];
  overdue: Invoice[];
  stats: { normal: number; approaching: number; overdue: number };
}> {
  return request('/due-warning');
}

export async function getStatistics(): Promise<any> {
  return request('/statistics');
}

export function getStatusDisplayName(status: string): string {
  const statusMap: Record<string, string> = {
    'pending_review': '待审核',
    'review_passed': '审核通过',
    'synced': '已同步',
    'returned': '退回补正',
    'materials_missing': '缺材料',
  };
  return statusMap[status] || status;
}

export function getRoleDisplayName(role: string): string {
  const roleMap: Record<string, string> = {
    'reimbursement_specialist': '报销专员',
    'expense_accountant': '费用会计',
    'finance_manager': '财务经理',
  };
  return roleMap[role] || role;
}

export function getPriorityDisplayName(priority: string): string {
  const priorityMap: Record<string, string> = {
    'high': '高',
    'medium': '中',
    'low': '低',
  };
  return priorityMap[priority] || priority;
}

export function getStatusColor(status: string): string {
  const colorMap: Record<string, string> = {
    'pending_review': '#f59e0b',
    'review_passed': '#3b82f6',
    'synced': '#10b981',
    'returned': '#ef4444',
    'materials_missing': '#f97316',
  };
  return colorMap[status] || '#6b7280';
}

export function getPriorityColor(priority: string): string {
  const colorMap: Record<string, string> = {
    'high': '#ef4444',
    'medium': '#f59e0b',
    'low': '#10b981',
  };
  return colorMap[priority] || '#6b7280';
}

export function isOverdue(dueDate: string): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  return due < today;
}

export function isApproaching(dueDate: string): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  const threeDaysLater = new Date(today);
  threeDaysLater.setDate(threeDaysLater.getDate() + 3);
  return due >= today && due <= threeDaysLater;
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('zh-CN');
}

export function formatDateTime(dateStr: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN');
}
