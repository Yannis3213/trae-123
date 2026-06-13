export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
}

export interface DeviationOrder {
  id: number;
  order_no: string;
  status: string;
  current_handler: string | null;
  current_handler_role: string | null;
  version: number;
  customer_name: string;
  electricity_account: string;
  deviation_amount: number;
  deviation_rate: number;
  warning_level: string;
  warning_date: string;
  import_batch_no: string | null;
  import_source: string | null;
  ledger_ref: string | null;
  difference_detail: string | null;
  warning_material_complete: boolean;
  review_deadline: string | null;
  review_completed: boolean;
  review_note: string | null;
  compensation_evidence_complete: boolean;
  compensation_amount: number | null;
  compensation_note: string | null;
  exception_reason: string | null;
  exception_type: string | null;
  created_by: string;
  created_by_role: string;
  created_at: string;
  updated_at: string;
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
}

export interface DeviationOrderListItem {
  id: number;
  order_no: string;
  status: string;
  current_handler: string | null;
  current_handler_role: string | null;
  customer_name: string;
  electricity_account: string;
  deviation_amount: number;
  deviation_rate: number;
  warning_level: string;
  warning_date: string;
  version: number;
  exception_type: string | null;
  created_at: string;
}

export interface Attachment {
  id: number;
  deviation_order_id: number;
  file_name: string;
  file_type: string | null;
  category: string;
  upload_by: string;
  upload_at: string;
  file_size: number;
}

export interface ProcessingRecord {
  id: number;
  deviation_order_id: number;
  action: string;
  from_status: string | null;
  to_status: string | null;
  operator: string;
  operator_role: string;
  remark: string | null;
  version_before: number | null;
  version_after: number | null;
  original_handler: string | null;
  created_at: string;
}

export interface AuditNote {
  id: number;
  deviation_order_id: number;
  note_type: string;
  content: string;
  operator: string;
  operator_role: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  code: string;
  name: string;
  description: string | null;
  category: string;
}

export interface Statistics {
  total: number;
  pending: number;
  processing: number;
  completed: number;
  exception: number;
}

export interface PaginatedResponse<T> {
  total: number;
  items: T[];
}

export interface BatchResultItem {
  order_id: number;
  order_no: string;
  success: boolean;
  reason: string | null;
}

export interface BatchProcessResponse {
  batch_id: string;
  total: number;
  success_count: number;
  fail_count: number;
  results: BatchResultItem[];
}

export interface ExceptionCleanupSummary {
  had_exception: boolean;
  old_exception_type: string | null;
  old_exception_reason: string | null;
  cleared: boolean;
  new_exception_reason: string | null;
}

export interface OperationResult {
  order: DeviationOrder;
  operation: string;
  handler: string | null;
  handler_role: string | null;
  version: number;
  exception_cleanup: ExceptionCleanupSummary | null;
}
