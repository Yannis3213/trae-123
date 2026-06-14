export type UserRole = 'manager' | 'underwriter' | 'auditor';
export type TaskStatus = 'draft' | 'pending_verify' | 'verifying' | 'to_correct' | 'pending_archive' | 'archived' | 'rejected';
export type TaskPriority = 'high' | 'medium' | 'low';

export const ROLE_LABELS: Record<UserRole, string> = {
  manager: '客户经理',
  underwriter: '核保专员',
  auditor: '业务负责人',
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  draft: '待提交',
  pending_verify: '待核验',
  verifying: '核验中',
  to_correct: '待补正',
  pending_archive: '待复核归档',
  archived: '已办结',
  rejected: '已驳回',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: '高',
  medium: '中',
  low: '低',
};

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface User {
  id: number;
  username: string;
  fullname: string;
  role: UserRole;
  created_at?: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface Attachment {
  id: number;
  task_id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  evidence_category: string;
  uploaded_by: number;
  uploaded_at: string;
  uploader?: User;
}

export interface ProcessingRecord {
  id: number;
  task_id: string;
  user_id: number;
  action: string;
  previous_status: string;
  new_status: string;
  remark: string;
  version_check: number;
  ip_address: string;
  user_agent: string;
  created_at: string;
  user?: User;
}

export interface AuditNote {
  id: number;
  task_id: string;
  user_id: number;
  note: string;
  status_snapshot: string;
  created_at: string;
  user?: User;
}

export interface ExceptionLog {
  id: number;
  task_id: string;
  user_id: number;
  exception_type: string;
  exception_reason: string;
  evidence: string;
  handled: boolean;
  created_at: string;
  user?: User;
}

export interface BatchImport {
  id: number;
  batch_no: string;
  file_name: string;
  source: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  difference_detail: string;
  imported_by: number;
  imported_at: string;
  importer?: User;
}

export interface RenewalTask {
  id: string;
  task_no: string;
  customer_name: string;
  id_card: string;
  phone: string;
  insurance_company: string;
  policy_no: string;
  product_name: string;
  original_expire_date: string | null;
  renewal_deadline: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  assigned_to: number | null;
  current_handler: number | null;
  registration_reminder: string;
  quote_confirm: string;
  policy_writeback: string;
  version: number;
  batch_no: string;
  source: string;
  offline_ledger_no: string;
  created_by: number;
  created_at: string;
  updated_at: string;
  assignee?: User;
  handler?: User;
  creator?: User;
  attachments?: Attachment[];
  processing_records?: ProcessingRecord[];
  audit_notes?: AuditNote[];
  exception_logs?: ExceptionLog[];
}

export interface EvidenceItem {
  file_name: string;
  file_path: string;
  category: string;
  remark?: string;
}

export interface BatchSubmitItem {
  task_id: string;
  action: string;
  data: {
    version?: number;
    assigned_to?: number;
    decision?: string;
    remark?: string;
    audit_note?: string;
    exception_type?: string;
    exception_reason?: string;
    evidences?: EvidenceItem[];
  };
}

export interface BatchResultItem {
  task_id: string;
  task_no: string;
  success: boolean;
  message: string;
  action: string;
}

export interface BatchProcessResult {
  results: BatchResultItem[];
  total_count: number;
  success_count: number;
  fail_count: number;
}

export interface TaskListParams {
  page?: number;
  page_size?: number;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigned_to?: number;
  deadline_before?: string;
  deadline_after?: string;
  keyword?: string;
}

export interface TaskListResponse {
  total: number;
  page: number;
  page_size: number;
  items: RenewalTask[];
}

export interface SubmitTaskPayload {
  version: number;
  assigned_to: number;
  remark?: string;
  evidences?: EvidenceItem[];
  registration_reminder?: string;
  quote_confirm?: string;
  policy_writeback?: string;
}

export interface VerifyTaskPayload {
  version: number;
  decision: 'pass' | 'reject';
  remark?: string;
  exception_type?: string;
  exception_reason?: string;
  evidences?: EvidenceItem[];
  registration_reminder?: string;
  quote_confirm?: string;
  policy_writeback?: string;
}

export interface ArchiveTaskPayload {
  version: number;
  decision: 'approve' | 'reject';
  audit_note: string;
  remark?: string;
  evidences?: EvidenceItem[];
  registration_reminder?: string;
  quote_confirm?: string;
  policy_writeback?: string;
}

export interface ResubmitTaskPayload {
  version: number;
  remark?: string;
  evidences?: EvidenceItem[];
  registration_reminder?: string;
  quote_confirm?: string;
  policy_writeback?: string;
}

export interface TaskStatsRules {
  registration: string;
  verification: string;
  archive: string;
}

export interface TaskStats {
  status_counts: Record<string, number>;
  my_pending: number;
  rules: TaskStatsRules;
}
