export type UserRole = 'window_clerk' | 'approval_officer' | 'hall_manager';

export type AppointmentStatus = 'pending_sign' | 'signed' | 'confirmed' | 'exception_return';

export type Priority = 'high' | 'medium' | 'low';

export type ExpiryStatus = 'normal' | 'approaching' | 'overdue';

export interface User {
  id: string;
  username: string;
  role: UserRole;
  display_name: string;
  password?: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface AppointmentForm {
  id: string;
  ticket_number: string;
  status: AppointmentStatus;
  priority: Priority;
  responsible_person: string;
  current_handler: string;
  current_handler_role: UserRole;
  window_number: string;
  deadline: string;
  exception_tags: string;
  attachments: string;
  processing_result: string;
  return_reason: string;
  audit_remarks: string;
  missing_evidence_reason: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  expiry_status?: ExpiryStatus;
}

export interface AuditTrail {
  id: string;
  form_id: string;
  action: string;
  from_status: string;
  to_status: string;
  operator: string;
  operator_role: string;
  remarks: string;
  created_at: string;
}

export interface FormDetailResponse {
  form: AppointmentForm;
  audit_trails: AuditTrail[];
}

export interface ListResponse {
  data: AppointmentForm[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface BatchResultItem {
  id: string;
  success: boolean;
  error?: string;
}

export interface BatchResponse {
  results: BatchResultItem[];
}

export interface ExpiryWarning {
  id: string;
  ticket_number: string;
  status: AppointmentStatus;
  priority: Priority;
  responsible_person: string;
  current_handler: string;
  current_handler_role: UserRole;
  window_number: string;
  deadline: string;
  exception_tags: string;
  attachments: string;
  processing_result: string;
  return_reason: string;
  audit_remarks: string;
  missing_evidence_reason: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  expiry_status: ExpiryStatus;
  responsible_person_info: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  window_clerk: '窗口受理员',
  approval_officer: '审批科员',
  hall_manager: '大厅负责人',
};

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending_sign: '待签收',
  signed: '签收完成',
  confirmed: '已确认',
  exception_return: '异常回传',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

export const EXPIRY_STATUS_LABELS: Record<ExpiryStatus, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};

export function computeExpiryStatus(deadline: string): ExpiryStatus {
  const now = new Date();
  const dl = new Date(deadline);
  const diff = dl.getTime() - now.getTime();
  if (diff < 0) return 'overdue';
  if (diff <= 24 * 60 * 60 * 1000) return 'approaching';
  return 'normal';
}

export function parseJSONField<T>(field: string, fallback: T): T {
  try {
    return JSON.parse(field);
  } catch {
    return fallback;
  }
}
