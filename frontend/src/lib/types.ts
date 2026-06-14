export interface UserInfo {
  id: string;
  username: string;
  real_name: string;
  role: string;
  branch: string | null;
}

export interface LoginResponse {
  token: string;
  user_id: string;
  username: string;
  real_name: string;
  role: string;
}

export interface AttachmentInfo {
  id: string;
  doc_id: string;
  file_name: string;
  file_type: string | null;
  evidence_type: string | null;
  uploader_id: string;
  uploader_name: string | null;
  uploaded_at: string;
}

export interface AuditLogInfo {
  id: string;
  doc_id: string | null;
  operator_id: string;
  operator_name: string | null;
  action: string;
  from_status: string | null;
  to_status: string | null;
  remark: string | null;
  exception_reason: string | null;
  created_at: string;
}

export interface DocDetail {
  id: string;
  doc_no: string;
  customer_name: string;
  customer_no: string;
  doc_type: string;
  doc_year: number;
  status: string;
  current_handler: string | null;
  current_handler_name: string | null;
  created_by: string;
  creator_name: string;
  handler_role: string;
  exception_reason: string | null;
  next_action: string | null;
  overdue_flag: number;
  missing_docs: string | null;
  evidence_ids: string | null;
  remark: string | null;
  version: number;
  deadline: string | null;
  created_at: string;
  updated_at: string;
  attachments: AttachmentInfo[];
  audit_logs: AuditLogInfo[];
}

export interface DocListResponse {
  total: number;
  list: DocDetail[];
}

export interface DashboardSummary {
  pending_confirm: number;
  exception: number;
  reviewed: number;
  overdue: number;
  missing_docs: number;
}

export interface EvidenceDocRef {
  doc_id: string;
  doc_no: string;
  customer_name: string;
  status: string;
}

export interface EvidenceSummary {
  corporate_docs: number;
  corporate_doc_list: EvidenceDocRef[];
  annual_reminders: number;
  annual_reminder_list: EvidenceDocRef[];
  correction_archives: number;
  correction_archive_list: EvidenceDocRef[];
}

export interface ProcessDocRequest {
  doc_id: string;
  action: string;
  target_status?: string | null;
  exception_reason?: string | null;
  next_action?: string | null;
  missing_docs?: string | null;
  remark?: string | null;
  evidence_ids?: string[] | null;
  version: number;
}

export interface BatchProcessRequest {
  items: ProcessDocRequest[];
}

export interface BatchProcessResultItem {
  doc_id: string;
  doc_no: string;
  success: boolean;
  reason: string | null;
}

export interface BatchProcessResponse {
  total: number;
  success_count: number;
  fail_count: number;
  items: BatchProcessResultItem[];
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T | null;
}
