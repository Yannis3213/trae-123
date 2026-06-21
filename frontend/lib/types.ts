export type RoleEnum = 'budget_adjuster' | 'dept_confirmer' | 'registrar' | 'admin';

export type StatusEnum =
  | 'draft'
  | 'submitted_pending_adjust'
  | 'adjusted_pending_dept'
  | 'dept_confirmed_pending_register'
  | 'registered'
  | 'approved'
  | 'rejected'
  | 'overdue';

export type WarningStatus = 'normal' | 'expiring_soon' | 'overdue';

export interface User {
  id: string;
  username: string;
  name: string;
  role: RoleEnum;
  department: string;
}

export interface Attachment {
  id: string;
  doc_id: string;
  filename: string;
  file_url: string;
  file_type: string;
  uploaded_by: string;
  created_at: string;
}

export interface AuditTrail {
  id: number;
  doc_id: string;
  action: string;
  operator_id: string;
  operator_name: string;
  role: string;
  from_status?: StatusEnum;
  to_status?: StatusEnum;
  remark?: string;
  evidence_url?: string;
  created_at: string;
}

export interface BudgetAdjustment {
  id: string;
  doc_no: string;
  title: string;
  department: string;
  original_budget: number;
  adjusted_amount: number;
  reason: string;
  status: StatusEnum;
  adjuster_id?: string;
  adjuster_name?: string;
  confirmer_id?: string;
  confirmer_name?: string;
  registrar_id?: string;
  registrar_name?: string;
  adjust_opinion?: string;
  adjust_evidence?: string;
  adjust_exception?: string;
  dept_opinion?: string;
  dept_evidence?: string;
  dept_exception?: string;
  register_opinion?: string;
  register_evidence?: string;
  register_exception?: string;
  warning_status?: WarningStatus;
  due_date?: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetailDTO extends BudgetAdjustment {
  attachments: Attachment[];
  audit_trails: AuditTrail[];
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface AdjustRequest {
  opinion: string;
  evidence?: string;
  approve: boolean;
  exception?: string;
}

export interface DeptConfirmRequest {
  opinion: string;
  evidence?: string;
  approve: boolean;
  exception?: string;
}

export interface RegisterRequest {
  opinion: string;
  evidence?: string;
  approve: boolean;
  exception?: string;
}

export interface CorrectRequest {
  action: string;
}

export interface BatchProcessRequest {
  action: string;
  ids: string[];
  opinion?: string;
  evidence?: string;
  approve?: boolean;
}

export interface BatchFailedItem {
  id: string;
  doc_no: string;
  reason: string;
}

export interface BatchProcessResponse {
  success_count: number;
  failed: BatchFailedItem[];
}

export interface StatsResponse {
  by_status: Record<string, number>;
  by_warning: Record<string, number>;
  by_department: Record<string, number>;
  monthly_processed: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface FetchDocsParams {
  statuses?: string;
  department?: string;
  keyword?: string;
  page?: number;
  page_size?: number;
  warning?: WarningStatus;
}

export interface AddAttachmentRequest {
  filename: string;
  file_url: string;
  file_type: string;
}
