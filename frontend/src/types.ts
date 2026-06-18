export type UserRole = "window_clerk" | "approval_clerk" | "hall_leader";

export type ComplaintStatus =
  | "待确认"
  | "异常"
  | "已复查"
  | "办理中"
  | "已转办"
  | "已回复"
  | "已销项";

export type BusinessLine = "群众投诉" | "科室转办" | "回复销项";

export type ExceptionType = "缺证据" | "逾期" | "退回补正" | "状态冲突";

export interface User {
  id: number;
  username: string;
  real_name: string;
  role: UserRole;
  role_name: string;
  created_at: string;
}

export interface Complaint {
  id: number;
  complaint_no: string;
  title: string;
  content?: string;
  business_line: BusinessLine;
  status: ComplaintStatus;
  complainant_name: string;
  complainant_phone: string;
  complainant_address?: string;
  source: string;
  batch_id?: number;
  batch_no?: string;
  department: string;
  assignee?: string;
  reply_content?: string;
  deadline: string;
  is_overdue: boolean;
  is_duplicate: boolean;
  parent_complaint_no?: string;
  diff_info?: string;
  current_handler?: string;
  remark?: string;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: number;
  complaint_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: string;
  created_at: string;
}

export interface ProcessRecord {
  id: number;
  complaint_id: number;
  business_line: BusinessLine;
  action: string;
  from_status?: ComplaintStatus;
  to_status: ComplaintStatus;
  operator: string;
  operator_role: string;
  remark?: string;
  created_at: string;
}

export interface AuditRemark {
  id: number;
  complaint_id: number;
  audit_status: ComplaintStatus;
  audit_content: string;
  auditor: string;
  auditor_role: string;
  is_key_track: boolean;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  complaint_id: number;
  exception_type: ExceptionType;
  description: string;
  detected_by: string;
  is_resolved: boolean;
  resolution_note?: string;
  resolved_by?: string;
  resolved_at?: string;
  created_at: string;
}

export interface ComplaintDetailResponse {
  complaint: Complaint;
  attachments: Attachment[];
  process_records: ProcessRecord[];
  audit_remarks: AuditRemark[];
  exception_reasons: ExceptionReason[];
}

export interface ComplaintListResponse {
  total: number;
  list: Complaint[];
}

export interface ImportRecord {
  line_no: number;
  complaint_no: string;
  title: string;
  content: string;
  business_line: string;
  complainant_name: string;
  complainant_phone: string;
  complainant_address: string;
  source: string;
  department: string;
  days_limit: number;
}

export interface ImportDetail {
  line_no: number;
  complaint_no: string;
  status: string;
  reason: string;
  is_duplicate: boolean;
  has_diff: boolean;
  diff_description?: string;
}

export interface ImportResult {
  batch_no: string;
  source: string;
  total_count: number;
  success_count: number;
  duplicate_count: number;
  diff_count: number;
  failed_count: number;
  details: ImportDetail[];
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  source: string;
  import_user: string;
  total_count: number;
  success_count: number;
  duplicate_count: number;
  diff_count: number;
  failed_count: number;
  remark?: string;
  created_at: string;
}

export interface Transition {
  from_status: ComplaintStatus;
  to_status: ComplaintStatus;
  action: string;
  description: string;
  is_key_track: boolean;
  needs_exception_type: boolean;
}

export interface TransitionsResponse {
  complaint_id: number;
  complaint_no: string;
  current_status: ComplaintStatus;
  role: UserRole;
  role_name: string;
  user_real_name: string;
  conflict_hint: string;
  transitions: Transition[];
}
