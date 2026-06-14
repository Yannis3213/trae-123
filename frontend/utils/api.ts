export const API_BASE = 'http://localhost:8109/api';

export const STATUS_MAP: Record<string, string> = {
  pending_accept: '待接单',
  accepted: '已接单',
  material_approved: '资料审核通过',
  inspection_confirmed: '巡检确认',
  reviewing: '复核中',
  passed: '验收通过',
  returned: '退回补正',
};

export const STATUS_COLOR: Record<string, string> = {
  pending_accept: '#f59e0b',
  accepted: '#3b82f6',
  material_approved: '#8b5cf6',
  inspection_confirmed: '#06b6d4',
  reviewing: '#ec4899',
  passed: '#10b981',
  returned: '#ef4444',
};

export const WARNING_MAP: Record<string, string> = {
  normal: '正常',
  warning: '临期',
  overdue: '逾期',
};

export const WARNING_COLOR: Record<string, string> = {
  normal: '#10b981',
  warning: '#f59e0b',
  overdue: '#ef4444',
};

export const ROLE_MAP: Record<string, string> = {
  registrar: '装修审批登记员（客服管家）',
  auditor: '装修审批审核主管（维修主管）',
  reviewer: '物业服务中心复核负责人（项目经理）',
};

export interface User {
  id: number;
  username: string;
  realName: string;
  role: string;
  roleName: string;
}

export interface Approval {
  id: number;
  approval_no: string;
  applicant_name: string;
  room_no: string;
  phone: string;
  decoration_type: string;
  start_date: string;
  end_date: string;
  description: string;
  status: string;
  statusLabel: string;
  current_handler: string | null;
  version: number;
  materials_checked: number;
  inspection_confirmed: number;
  deadline: string;
  warning_level: string;
  warningLabel: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  attachments?: Attachment[];
  records?: ProcessRecord[];
  auditNotes?: AuditNote[];
  exceptions?: ExceptionItem[];
}

export interface Attachment {
  id: number;
  approval_id: number;
  file_name: string;
  file_type: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessRecord {
  id: number;
  approval_id: number;
  action: string;
  operator: string;
  operator_role: string;
  operator_name?: string;
  from_status: string | null;
  to_status: string | null;
  remark: string;
  evidence_required: number;
  evidence_provided: number;
  version: number;
  created_at: string;
}

export interface AuditNote {
  id: number;
  approval_id: number;
  note: string;
  operator: string;
  operator_name?: string;
  created_at: string;
}

export interface ExceptionItem {
  id: number;
  approval_id: number;
  exception_type: string;
  reason: string;
  responsible_person: string | null;
  resolved: number;
  created_at: string;
  resolved_at: string | null;
}

const TOKEN_KEY = 'decoration_token';
const USER_KEY = 'decoration_user';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getUser(): User | null {
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function setUser(user: User) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<{ code: number; message: string; data: T }> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  const data = await res.json();
  return data;
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return '-';
  return d.replace('T', ' ').substring(0, 16);
}
