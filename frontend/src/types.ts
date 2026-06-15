export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
  roleText: string;
}

export interface CreditApplication {
  id: number;
  application_no: string;
  merchant_name: string;
  credit_limit: number;
  account_period_days: number;
  status: string;
  status_text: string;
  current_module: string | null;
  current_handler: string | null;
  current_handler_role: string | null;
  roleText: string;
  moduleText: string;
  version: number;
  created_by: string;
  created_by_role: string;
  import_batch_id: number | null;
  source: string;
  offline_ledger_no: string | null;
  abnormal_reason: string | null;
  audit_remark: string | null;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: number;
  application_id: number;
  module_type: string;
  evidence_type: string;
  file_name: string;
  file_url: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessingRecord {
  id: number;
  application_id: number;
  module_type: string | null;
  action: string;
  action_text: string;
  from_status: string | null;
  to_status: string | null;
  handler: string;
  handler_role: string;
  handlerRoleText: string;
  remark: string | null;
  evidence_required: number;
  evidence_provided: number;
  version: number | null;
  created_at: string;
}

export interface AuditNote {
  id: number;
  application_id: number;
  batch_id: number | null;
  action: string;
  operator: string;
  operator_role: string;
  operatorRoleText: string;
  detail: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  application_id: number;
  module_type: string;
  reason_type: string;
  description: string;
  reported_by: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  file_name: string;
  source: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  imported_by: string;
  imported_at: string;
  status: string;
  remark: string | null;
}

export interface DiffItem {
  field: string;
  label: string;
  old_value: string;
  new_value: string;
}

export interface ValidationCheckItem {
  code: string;
  message: string;
  level: 'FATAL' | 'WARN';
}

export interface ImportRecord {
  id: number;
  batch_id: number;
  row_index: number;
  application_no: string | null;
  merchant_name: string | null;
  application_id: number | null;
  status: string;
  status_text?: string;
  error_message: string | null;
  error_code?: string | null;
  raw_data: string | null;
  source?: string;
  offline_ledger_no?: string | null;
  is_exception_written?: number | null;
  diff_result_parsed?: DiffItem[] | null;
  validation_summary_parsed?: ValidationCheckItem[];
  created_at: string;
}

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  code?: string;
  [key: string]: any;
}

export type RoleType = 'credit_clerk' | 'credit_supervisor' | 'platform_reviewer' | 'merchant_operations' | 'platform_investment';

export type ModuleType = 'account_period' | 'limit_review' | 'effective_confirmation';
