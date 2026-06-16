export const API_BASE_URL = 'http://localhost:8009/api';

export interface User {
  id: number;
  username: string;
  real_name: string;
  role: string;
  role_name: string;
  created_at?: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Event {
  id: number;
  title: string;
  description?: string;
  event_date: string;
  location?: string;
  max_participants: number;
  status: string;
  created_at: string;
}

export interface Registration {
  id: number;
  event_id: number;
  reader_name: string;
  reader_card_no: string;
  reader_phone?: string;
  status: string;
  queued_at: string;
  registered_at?: string;
}

export interface ActivityForm {
  id: number;
  form_no: string;
  registration_id?: number;
  event_id?: number;
  reader_name: string;
  reader_card_no: string;
  reader_phone?: string;
  activity_title?: string;
  activity_date?: string;
  form_status: string;
  source: string;
  import_batch_id?: string;
  has_discrepancy: boolean;
  discrepancy_fields?: string;
  deadline?: string;
  created_at: string;
  updated_at: string;
  created_by?: number;
  current_handler?: number;
  version: number;
}

export interface Attachment {
  id: number;
  form_id: number;
  file_name: string;
  file_type?: string;
  file_size?: number;
  evidence_type?: string;
  uploaded_by?: number;
  uploaded_at: string;
}

export interface ProcessingRecord {
  id: number;
  form_id: number;
  action: string;
  from_status?: string;
  to_status?: string;
  operator_id?: number;
  operator_name?: string;
  remark?: string;
  created_at: string;
}

export interface AuditNote {
  id: number;
  form_id: number;
  note_type: string;
  content: string;
  operator_id?: number;
  operator_name?: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  form_id: number;
  reason_type: string;
  description: string;
  detail?: string;
  resolved: boolean;
  resolved_at?: string;
  created_at: string;
}

export interface DiscrepancyDetail {
  field_name: string;
  field_label: string;
  online_value?: string;
  import_value?: string;
  data_source?: string;
}

export interface ExceptionReason {
  id: number;
  form_id: number;
  reason_type: string;
  description: string;
  detail?: string;
  resolved: boolean;
  created_at: string;
}

export interface ProcessingRecord {
  id: number;
  form_id: number;
  action: string;
  operator_id?: number;
  operator_name: string;
  remark?: string;
  from_status?: string;
  to_status?: string;
  created_at: string;
}

export interface AuditNote {
  id: number;
  form_id: number;
  note_type: string;
  content: string;
  operator_id?: number;
  operator_name: string;
  created_at: string;
}

export interface ActivityFormWithDiscrepancies extends ActivityForm {
  discrepancies?: DiscrepancyDetail[];
  exception_reasons?: ExceptionReason[];
  processing_records?: ProcessingRecord[];
  audit_notes?: AuditNote[];
  source?: string;
  deadline?: string;
}

export interface FormDetail extends ActivityForm {
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
  exception_reasons: ExceptionReason[];
  discrepancies: DiscrepancyDetail[];
  registration_info?: Registration;
  event_info?: Event;
}

export interface BatchFailureItem {
  row_index: number;
  error_type: string;
  error_message: string;
  row_data?: Record<string, any>;
}

export interface BatchImportResponse {
  batch_id: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  successes: ActivityForm[];
  failures: BatchFailureItem[];
}

export interface ImportBatch {
  id: number;
  batch_id: string;
  file_name?: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  status: string;
  imported_by?: number;
  imported_by_name?: string;
  created_at: string;
}

export const STATUS_LABELS: Record<string, string> = {
  draft: '草稿',
  pending_review: '待审核',
  reviewing: '复核中',
  correction_needed: '待补正',
  archived: '已归档',
  cancelled: '已取消',
  rejected: '已驳回',
  queued: '队列中',
  registered: '已报名',
};

export const STATUS_COLORS: Record<string, string> = {
  draft: '#6b7280',
  pending_review: '#f59e0b',
  reviewing: '#3b82f6',
  correction_needed: '#ef4444',
  archived: '#10b981',
  cancelled: '#9ca3af',
  rejected: '#dc2626',
  queued: '#8b5cf6',
  registered: '#06b6d4',
};

export const ERROR_TYPE_LABELS: Record<string, string> = {
  missing_evidence: '缺少证据',
  unauthorized: '越权操作',
  old_version: '版本过旧',
  status_conflict: '状态冲突',
  validation_error: '校验错误',
  duplicate: '重复数据',
};

export const ROLE_LABELS: Record<string, string> = {
  registrar: '读者活动登记员',
  supervisor: '读者活动审核主管',
  reviewer: '图书馆复核负责人',
};
