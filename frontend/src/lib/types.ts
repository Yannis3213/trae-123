export type UserRole = 'hr_specialist' | 'salary_supervisor' | 'hrbp_manager';

export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  department: string;
}

export type ChangeRequestStatus =
  | 'draft'
  | 'pending_transfer_salary_review'
  | 'pending_budget_verify'
  | 'pending_effective_confirm'
  | 'pending_correction'
  | 'rejected'
  | 'archived';

export type ChangeType = 'transfer' | 'salary_adjust' | 'transfer_and_salary';

export interface ChangeRequest {
  id: number;
  request_no: string;
  employee_id: string;
  employee_name: string;
  employee_department: string;
  current_position: string;
  current_salary: number;
  change_type: ChangeType;
  target_department?: string | null;
  target_position?: string | null;
  target_salary?: number | null;
  effective_date: string;
  budget_impact: number;
  status: ChangeRequestStatus;
  assignee_role?: UserRole | null;
  urgency: 'low' | 'normal' | 'high';
  due_date?: string | null;
  is_overdue: number;
  is_near_due: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  version: number;
  last_locked_by?: string | null;
  last_locked_at?: string | null;
}

export interface Attachment {
  id: number;
  request_id: number;
  file_name: string;
  file_type?: string | null;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
}

export type ProcessAction =
  | 'create'
  | 'submit'
  | 'transfer_salary_review_pass'
  | 'transfer_salary_review_reject'
  | 'budget_verify_pass'
  | 'budget_verify_reject'
  | 'effective_confirm_pass'
  | 'effective_confirm_reject'
  | 'correction_submit'
  | 'return'
  | 'archive';

export interface ProcessRecord {
  id: number;
  request_id: number;
  action: ProcessAction;
  from_status?: ChangeRequestStatus | null;
  to_status: ChangeRequestStatus;
  operator_role: UserRole;
  operator: string;
  evidence?: string | null;
  comment?: string | null;
  created_at: string;
}

export type AuditNoteType = 'comment' | 'warning' | 'flag' | 'exception';

export interface AuditNote {
  id: number;
  request_id: number;
  note_type: AuditNoteType;
  content: string;
  operator: string;
  operator_role: UserRole;
  created_at: string;
}

export type ExceptionType = 'missing_materials' | 'overdue' | 'returned' | 'concurrent_conflict';

export interface ExceptionRecord {
  id: number;
  request_id: number;
  exception_type: ExceptionType;
  exception_reason: string;
  resolution?: string | null;
  status: 'open' | 'resolved';
  operator?: string | null;
  created_at: string;
  resolved_at?: string | null;
}

export interface MetaInfo {
  statuses: Record<string, { label: string; role: UserRole | null }>;
  exceptionTypes: Record<ExceptionType, string>;
  changeTypes: Record<ChangeType, string>;
  roles: Record<UserRole, string>;
  urgencies: Record<string, string>;
}

export interface CurrentUser {
  username: string;
  role: UserRole;
  name: string;
}

export interface ListResponse {
  list: ChangeRequest[];
  groups: {
    overdue: ChangeRequest[];
    near_due: ChangeRequest[];
    normal: ChangeRequest[];
  };
  total: number;
}

export interface DetailResponse {
  request: ChangeRequest;
  attachments: Attachment[];
  processRecords: ProcessRecord[];
  auditNotes: AuditNote[];
  exceptions: ExceptionRecord[];
}
