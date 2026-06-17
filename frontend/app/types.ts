export interface ProcessChangeOrder {
  id: string;
  order_no: string;
  batch_id: string | null;
  status: string;
  import_source: string;
  product_name: string;
  product_code: string;
  change_type: string;
  change_reason: string | null;
  applicant: string;
  apply_time: string;
  due_time: string | null;
  is_overdue: boolean;
  has_missing_materials: boolean;
  has_status_conflict: boolean;
  has_returned_correction: boolean;
  current_handler: string | null;
  previous_handler: string | null;
  previous_opinion: string | null;
  process_change_content: string | null;
  process_change_evidence: string | null;
  process_change_status: string;
  trial_verification_content: string | null;
  trial_verification_evidence: string | null;
  trial_verification_status: string;
  registration_content: string | null;
  registration_evidence: string | null;
  registration_status: string;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: string;
  order_id: string;
  file_name: string;
  file_type: string | null;
  file_size: number | null;
  upload_time: string;
  uploader: string;
  stage: string;
}

export interface AttachmentInput {
  file_name: string;
  file_type?: string;
  file_size?: number;
  uploader: string;
}

export interface AuditTrail {
  id: string;
  order_id: string;
  action: string;
  operator: string;
  operate_time: string;
  from_status: string | null;
  to_status: string | null;
  remark: string | null;
  stage: string | null;
}

export interface FieldDifference {
  id: string;
  order_id: string;
  field_name: string;
  online_value: string | null;
  import_value: string | null;
  detected_time: string;
}

export interface FailureReason {
  id: string;
  order_id: string;
  batch_id: string | null;
  reason: string;
  detail: string | null;
  stage: string;
  created_at: string;
}

export interface Batch {
  id: string;
  batch_no: string;
  import_source: string;
  import_time: string;
  operator: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  status: string;
  remark: string | null;
}

export interface BatchStatistics {
  total: number;
  success: number;
  fail: number;
  pending: number;
  overdue: number;
  missing_materials: number;
  status_conflict: number;
}

export interface BatchImportResult {
  batch: Batch;
  statistics: BatchStatistics;
  failed_orders: ProcessChangeOrder[];
}

export interface CorrectionRecord {
  id: string;
  order_id: string;
  stage: string;
  correction_content: string;
  corrector: string;
  correct_time: string;
  remark: string | null;
}

export interface OrderDetail {
  order: ProcessChangeOrder;
  attachments: Attachment[];
  audit_trails: AuditTrail[];
  field_differences: FieldDifference[];
  failure_reasons: FailureReason[];
  correction_records: CorrectionRecord[];
}

export interface PaginatedResponse<T> {
  list: T[];
  total: number;
  page: number;
  page_size: number;
}

export const STATUS_LABELS: Record<string, string> = {
  pending_review: "待审核",
  review_passed: "审核通过",
  synced: "已同步",
};

export const STATUS_COLORS: Record<string, string> = {
  pending_review: "bg-yellow-100 text-yellow-800",
  review_passed: "bg-green-100 text-green-800",
  synced: "bg-blue-100 text-blue-800",
};

export const ABNORMAL_LABELS: Record<string, string> = {
  overdue: "逾期",
  missing_materials: "缺材料",
  status_conflict: "状态冲突",
  returned_correction: "退回补正",
};

export const ABNORMAL_COLORS: Record<string, string> = {
  overdue: "bg-red-100 text-red-800",
  missing_materials: "bg-orange-100 text-orange-800",
  status_conflict: "bg-purple-100 text-purple-800",
  returned_correction: "bg-yellow-100 text-yellow-800",
};

export const STAGE_LABELS: Record<string, string> = {
  process_change: "工艺变更",
  trial_verification: "试产验证",
  registration: "工艺变更单登记",
};

export const STAGE_STATUS_LABELS: Record<string, string> = {
  pending: "待处理",
  completed: "已完成",
  returned: "已退回",
};

export const STAGE_STATUS_COLORS: Record<string, string> = {
  pending: "bg-gray-100 text-gray-800",
  completed: "bg-green-100 text-green-800",
  returned: "bg-red-100 text-red-800",
};

export const API_BASE = "/api";
export const SERVER_API_BASE =
  typeof process !== "undefined" && process.env?.SERVER_API_BASE
    ? process.env.SERVER_API_BASE
    : "http://localhost:8007/api";
