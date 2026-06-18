export interface User {
  id: number;
  username: string;
  full_name: string;
  role: string;
  department: string | null;
  created_at: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ProgressReport {
  id: number;
  report_no: string;
  project_name: string;
  report_period: string;
  construction_unit: string | null;
  supervision_unit: string | null;
  total_progress: string | null;
  quality_status: string | null;
  safety_status: string | null;
  investment_status: string | null;
  content: string | null;
  status: string;
  is_overdue: boolean;
  overdue_reason: string | null;
  anomaly_reason: string | null;
  created_by: number;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewed_by: number | null;
  review_comment: string | null;
  archived_at: string | null;
  archived_by: number | null;
  archive_comment: string | null;
  business_line: string;
}

export interface Attachment {
  id: number;
  report_id: number | null;
  correction_id: number | null;
  file_name: string;
  file_path: string;
  file_type: string | null;
  file_size: number | null;
  uploaded_by: number;
  stage: string | null;
  created_at: string;
}

export interface AuditLog {
  id: number;
  report_id: number;
  user_id: number;
  action: string;
  old_status: string | null;
  new_status: string | null;
  remark: string | null;
  created_at: string;
  user: User;
}

export interface Correction {
  id: number;
  report_id: number;
  correction_no: string;
  reason: string;
  content: string | null;
  anomaly_reason: string | null;
  resolved_content: string | null;
  raised_by: number;
  raised_at: string;
  resolved_by: number | null;
  resolved_at: string | null;
  status: string;
  stage: string;
  attachments: Attachment[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ProgressReportDetail extends ProgressReport {
  attachments: Attachment[];
  audit_logs: AuditLog[];
  corrections: Correction[];
}

export interface StatusUpdateRequest {
  comment?: string;
  anomaly_reason?: string;
  attachment_ids?: number[];
}

export interface CorrectionRequest {
  reason: string;
  content?: string;
  anomaly_reason?: string;
  attachment_ids?: number[];
}
