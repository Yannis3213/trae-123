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

export const ROLE_SHORT: Record<string, string> = {
  registrar: '客服管家',
  auditor: '维修主管',
  reviewer: '项目经理',
};

export const DEMO_ACCOUNTS: { username: string; password: string; realName: string; role: string; badge: string; color: string }[] = [
  { username: 'kefu', password: '123456', realName: '张管家', role: 'registrar', badge: '客服', color: '#0ea5e9' },
  { username: 'weixiu', password: '123456', realName: '李主管', role: 'auditor', badge: '维修', color: '#3b82f6' },
  { username: 'xiangmu', password: '123456', realName: '王经理', role: 'reviewer', badge: '项目', color: '#8b5cf6' },
];

export interface User {
  id: number;
  username: string;
  realName: string;
  role: string;
  roleName: string;
}

export interface Attachment {
  id: number;
  approval_id: number;
  file_name: string;
  file_type: string;
  category?: string;
  is_evidence?: number;
  uploaded_by: string;
  uploader_name?: string;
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
  from_version?: number | null;
  to_version?: number | null;
  remark: string;
  evidence_required: number;
  evidence_provided: number;
  exception_resolved?: number;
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
  responsible_role?: string | null;
  responsible_name?: string | null;
  resolved: number;
  resolved_by?: string | null;
  resolver_name?: string | null;
  failure_tip?: string | null;
  result?: string | null;
  version?: number | null;
  from_version?: number | null;
  to_version?: number | null;
  from_status?: string | null;
  to_status?: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface CorrectionRecord {
  id: number;
  approval_id: number;
  exception_id?: number | null;
  correction_type: string;
  correction_content: string;
  attachments_json?: string | null;
  operator: string;
  operator_role: string;
  operator_name?: string;
  before_status?: string | null;
  after_status?: string | null;
  version?: number | null;
  from_version?: number | null;
  to_version?: number | null;
  created_at: string;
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
  handlerName?: string;
  creatorName?: string;
  version: number;
  materials_checked: number;
  inspection_confirmed: number;
  materialCount?: number;
  evidenceCount?: number;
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
  corrections?: CorrectionRecord[];
}

const TOKEN_KEY = 'decoration_token';
const USER_KEY = 'decoration_user';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getUser(): User | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function setUser(user: User) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<{ code: number; message: string; data: T; conflict?: boolean; tip?: string; originalStatus?: string; originalVersion?: number }> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  try {
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await res.json();
    if (data && (data.code === 401 || res.status === 401)) {
      clearToken();
      if (typeof window !== 'undefined' && !location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
    }
    return data;
  } catch (e: any) {
    return {
      code: 500,
      message: `网络错误：${e?.message || '无法连接后端服务（端口 8109）'}`,
      data: null as any,
    };
  }
}

export async function login(username: string, password: string): Promise<{ ok: boolean; message: string; user?: User; token?: string }> {
  const res = await apiFetch<{ user: User; token: string }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  if (res.code === 0 && res.data?.user && res.data?.token) {
    setToken(res.data.token);
    setUser(res.data.user);
    return { ok: true, message: res.message, user: res.data.user, token: res.data.token };
  }
  return { ok: false, message: res.message || '登录失败' };
}

export async function switchRole(toAccount: typeof DEMO_ACCOUNTS[number]): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  clearToken();
  const r = await login(toAccount.username, toAccount.password);
  if (r.ok && r.user) {
    return true;
  }
  return false;
}

export function formatDate(d: string | null | undefined): string {
  if (!d) return '-';
  return d.replace('T', ' ').substring(0, 16);
}

export function exceptionTypeLabel(t: string): string {
  const map: Record<string, string> = {
    material_missing: '材料缺失',
    timeout: '节点超时',
    timeout_warning: '超时预警',
    returned_correction: '退回补正',
    inspection_failed: '巡检不通过',
    status_conflict: '状态/版本冲突',
    unauthorized: '越权操作',
    duplicate: '重复提交',
  };
  return map[t] || t;
}

export function correctionTypeLabel(t: string): string {
  const map: Record<string, string> = {
    material_correction: '材料补正',
    inspection_correction: '现场整改',
    timeout_correction: '超时补救',
    general_correction: '通用补正',
  };
  return map[t] || t;
}
