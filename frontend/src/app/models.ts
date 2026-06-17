export const STATUS_MAP: Record<string, string> = {
  pending_review: '待审核',
  review_passed: '审核通过',
  synced: '已同步',
};

export const STATUS_CLASS_MAP: Record<string, string> = {
  pending_review: 'status-pending_review',
  review_passed: 'status-review_passed',
  synced: 'status-synced',
};

export const ROLE_MAP: Record<string, string> = {
  hr_specialist: '人事专员',
  salary_supervisor: '薪酬主管',
  hrbp_lead: 'HRBP负责人',
  demo_admin: '演示管理员',
};

export const BUSINESS_LINE_MAP: Record<string, string> = {
  registration: '离职办理单登记',
  handoff: '离职交接',
  asset: '资产归还',
};

export const EXCEPTION_TYPE_MAP: Record<string, string> = {
  missing_material: '缺材料',
  overdue: '超时/逾期',
  need_supplement: '退回补正',
  status_conflict: '状态冲突',
  missing_evidence: '缺证据',
  unauthorized: '越权',
  old_version: '旧版本',
};

export const ERROR_TYPE_MAP: Record<string, string> = {
  missing_evidence: '缺证据',
  unauthorized: '越权',
  old_version: '旧版本',
  status_conflict: '状态冲突',
  missing_material: '缺材料',
};

export interface UserInfo {
  id: number;
  username: string;
  real_name: string;
  role: string;
  department?: string | null;
}

export interface ResignForm {
  id: number;
  form_no: string;
  employee_name: string;
  employee_id: string;
  department?: string | null;
  position?: string | null;
  resign_date?: string | null;
  last_working_date?: string | null;
  reason?: string | null;
  status: string;
  current_handler?: string | null;
  current_handler_id?: number | null;
  business_line: string;
  has_exception?: number | null;
  has_overdue?: number | null;
  diff_fields?: string | null;
  batch_id?: number | null;
  created_by?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface DiffField {
  field_name: string;
  import_value: string;
  online_value: string;
}

export interface Attachment {
  id: number;
  form_id: number;
  file_name: string;
  file_type?: string | null;
  file_size?: number | null;
  source?: string | null;
  uploaded_by?: number | null;
  created_at?: string | null;
}

export interface ProcessRecord {
  id: number;
  form_id: number;
  action: string;
  operator_id?: number | null;
  operator_name?: string | null;
  operator_role?: string | null;
  from_status?: string | null;
  to_status?: string | null;
  remark?: string | null;
  evidence?: string | null;
  created_at?: string | null;
}

export interface AuditNote {
  id: number;
  target_type: string;
  target_id: number;
  note: string;
  created_by?: number | null;
  created_by_name?: string | null;
  created_by_role?: string | null;
  created_at?: string | null;
}

export interface ExceptionReason {
  id: number;
  form_id: number;
  exception_type: string;
  reason: string;
  resolved?: number | null;
  resolved_at?: string | null;
  resolved_by?: number | null;
  created_at?: string | null;
}

export interface HandoffItem {
  id: number;
  form_id: number;
  item_name: string;
  status?: string | null;
  handler?: string | null;
  completed_at?: string | null;
  remark?: string | null;
}

export interface AssetItem {
  id: number;
  form_id: number;
  asset_name: string;
  asset_code?: string | null;
  quantity?: number | null;
  status?: string | null;
  returned_at?: string | null;
  remark?: string | null;
}

export interface ResignFormDetail {
  form: ResignForm;
  attachments: Attachment[];
  process_records: ProcessRecord[];
  audit_notes: AuditNote[];
  exceptions: ExceptionReason[];
  handoff_items: HandoffItem[];
  asset_items: AssetItem[];
  diff_fields_parsed?: DiffField[] | null;
}

export interface BatchRecord {
  id: number;
  batch_no: string;
  total_count?: number | null;
  success_count?: number | null;
  fail_count?: number | null;
  conflict_count?: number | null;
  overwrite_count?: number | null;
  new_count?: number | null;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at?: string | null;
}

export interface BatchItem {
  id: number;
  batch_id: number;
  row_index?: number | null;
  form_no?: string | null;
  status?: string | null;
  result?: string | null;
  error_type?: string | null;
  error_message?: string | null;
  retry_count?: number | null;
  last_retry_at?: string | null;
  raw_data?: string | null;
  created_at?: string | null;
}

export interface BatchItemEnriched extends BatchItem {
  rule_description?: string | null;
  action_type?: string | null;
  can_retry: boolean;
  can_supplement: boolean;
}

export interface RetryBatchItemResponse {
  item: BatchItemEnriched;
  rule_description: string;
  action_type: string;
  success: boolean;
  message: string;
}

export interface BatchDetail {
  batch: BatchRecord;
  items: BatchItemEnriched[];
  audit_notes: AuditNote[];
  role_retry_allowed: boolean;
  role_supplement_allowed: boolean;
}

export interface BatchImportItem {
  form_no?: string | null;
  employee_name?: string | null;
  employee_id?: string | null;
  department?: string | null;
  position?: string | null;
  resign_date?: string | null;
  last_working_date?: string | null;
  reason?: string | null;
  business_line?: string | null;
  _version?: number | null;
  _mode?: string | null;
}

export interface FormStats {
  pending_review: number;
  review_passed: number;
  synced: number;
  total: number;
  has_exception: number;
  has_overdue: number;
}

export interface ListResponse<T> {
  data: T[];
  total: number;
}
