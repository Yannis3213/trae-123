export interface User {
  id: number;
  username: string;
  real_name: string;
  role: string;
  role_name: string;
  department?: string;
}

export interface MerchantFiling {
  id: number;
  filing_no: string;
  merchant_name: string;
  merchant_type?: string;
  business_license?: string;
  legal_person?: string;
  contact_phone?: string;
  address?: string;
  business_scope?: string;
  responsible_person?: string;
  priority: string;
  priority_name: string;
  deadline?: string;
  current_handler?: string;
  current_handler_id?: number;
  status: string;
  status_name: string;
  workflow_stage: string;
  workflow_stage_name: string;
  version: number;
  has_materials: boolean;
  has_evidence: boolean;
  review_deadline?: string;
  site_check_deadline?: string;
  return_reason?: string;
  exception_tags: string[];
  batch_id?: number;
  created_by?: number;
  created_at?: string;
  updated_at?: string;
  attachments?: Attachment[];
  processing_records?: ProcessingRecord[];
  audit_notes?: AuditNote[];
  exception_reasons?: ExceptionReason[];
}

export interface Attachment {
  id: number;
  filing_id: number;
  file_name: string;
  file_type?: string;
  file_size?: number;
  category: string;
  category_name: string;
  uploaded_by?: number;
  uploaded_at?: string;
}

export interface ProcessingRecord {
  id: number;
  filing_id: number;
  action: string;
  action_name: string;
  from_status?: string;
  from_status_name?: string;
  to_status?: string;
  to_status_name?: string;
  operator_id?: number;
  operator_name?: string;
  operator_role?: string;
  operator_role_name?: string;
  result?: string;
  remark?: string;
  created_at?: string;
}

export interface AuditNote {
  id: number;
  filing_id: number;
  note_content: string;
  operator_id?: number;
  operator_name?: string;
  operator_role?: string;
  operator_role_name?: string;
  created_at?: string;
}

export interface ExceptionReason {
  id: number;
  filing_id: number;
  reason_type: string;
  reason_type_name: string;
  reason_detail?: string;
  operator_id?: number;
  operator_name?: string;
  resolved: boolean;
  resolved_at?: string;
  created_at?: string;
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  batch_name?: string;
  source?: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  status: string;
  status_name: string;
  imported_by?: number;
  imported_by_name?: string;
  audit_note?: string;
  audited: boolean;
  audited_by?: number;
  audited_at?: string;
  created_at?: string;
  items?: BatchItemResult[];
}

export interface BatchItemResult {
  id: number;
  batch_id: number;
  filing_id?: number;
  row_index?: number;
  merchant_name?: string;
  business_license?: string;
  success: boolean;
  error_code?: string;
  error_code_name?: string;
  error_message?: string;
  conflict_filing_id?: number;
  conflict_filing_no?: string;
  conflict_status?: string;
  is_override?: boolean;
  retry_count: number;
  last_retry_at?: string;
  created_at?: string;
}

export interface ImportRow {
  merchant_name: string;
  business_license?: string;
  merchant_type?: string;
  legal_person?: string;
  contact_phone?: string;
  address?: string;
  business_scope?: string;
  deadline?: string;
  priority?: string;
  override_existing_id?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  error_code?: string;
  message?: string;
}

export interface PaginationData<T> {
  items: T[];
  total: number;
  page: number;
  per_page: number;
}

export interface Statistics {
  total: number;
  by_status: Record<string, { name: string; count: number }>;
  by_stage: Record<string, { name: string; count: number }>;
  my_todo: number;
  exception_count: number;
  overdue_count: number;
}
