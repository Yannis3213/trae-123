export interface User {
  id: number;
  username: string;
  name: string;
  role: string;
  department: string | null;
  created_at: string;
}

export const ROLE_LABELS: Record<string, string> = {
  DEPT_SECRETARY: "科室秘书",
  QC_DOCTOR: "质控医生",
  MEDICAL_DIRECTOR: "医务部主任",
};

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: "草稿",
  PENDING_QC: "待质控",
  QC_PASSED: "质控通过",
  QC_REJECTED: "质控退回",
  PENDING_RECTIFICATION: "待整改",
  RECTIFICATION_SUBMITTED: "整改待复核",
  RECTIFICATION_REJECTED: "整改退回",
  FILED: "已归档",
};

export const WARN_LEVEL_LABELS: Record<string, string> = {
  NORMAL: "正常",
  WARNING: "临期",
  OVERDUE: "逾期",
};

export const WARN_LEVEL_COLORS: Record<string, string> = {
  NORMAL: "#52c41a",
  WARNING: "#faad14",
  OVERDUE: "#ff4d4f",
};

export const STATUS_COLORS: Record<string, string> = {
  DRAFT: "#bfbfbf",
  PENDING_QC: "#1890ff",
  QC_PASSED: "#52c41a",
  QC_REJECTED: "#ff4d4f",
  PENDING_RECTIFICATION: "#fa8c16",
  RECTIFICATION_SUBMITTED: "#13c2c2",
  RECTIFICATION_REJECTED: "#ff4d4f",
  FILED: "#8c8c8c",
};

export interface Attachment {
  id: number;
  file_name: string;
  file_type: string | null;
  file_size: number | null;
  category: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface ProcessLog {
  id: number;
  action: string;
  operator: string;
  operator_role: string | null;
  from_status: string | null;
  to_status: string | null;
  remark: string | null;
  created_at: string;
}

export interface AuditLog {
  id: number;
  operation: string;
  operator: string;
  operator_role: string | null;
  before_status: string | null;
  after_status: string | null;
  before_version: number | null;
  after_version: number | null;
  fail_reason: string | null;
  created_at: string;
}

export interface ExceptionRecord {
  id: number;
  exception_type: string;
  description: string;
  responsible_person: string | null;
  is_resolved: boolean;
  created_at: string;
}

export interface MedicalRecordBase {
  id: number;
  record_no: string;
  patient_name: string;
  gender: string | null;
  age: number | null;
  department: string;
  admitting_diagnosis: string | null;
  discharge_diagnosis: string | null;
  admission_date: string | null;
  discharge_date: string | null;
  attending_doctor: string | null;
  status: string;
  current_handler: string | null;
  version: number;
  qc_deadline: string | null;
  rectification_deadline: string | null;
  warn_level: string | null;
  reject_count: number;
  last_reject_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MedicalRecordDetail extends MedicalRecordBase {
  qc_opinion: string | null;
  qc_doctor: string | null;
  qc_time: string | null;
  rectification_notice: string | null;
  notice_time: string | null;
  rectification_content: string | null;
  rectification_submit_time: string | null;
  rectification_department: string | null;
  review_opinion: string | null;
  reviewer: string | null;
  review_time: string | null;
  is_filed: boolean;
  filed_time: string | null;
  attachments: Attachment[];
  process_logs: ProcessLog[];
  audit_logs: AuditLog[];
  exceptions: ExceptionRecord[];
}

export interface Statistics {
  total: number;
  pending_submit: number;
  rejected: number;
  resubmitted: number;
  pending_qc: number;
  pending_rectification: number;
  pending_review: number;
  filed: number;
  overdue: number;
  warning: number;
  normal: number;
}

export interface PaginatedResponse {
  items: MedicalRecordBase[];
  total: number;
  page: number;
  page_size: number;
  groups: Record<string, number>;
}

export interface BatchOperationResult {
  record_id: number;
  record_no: string;
  success: boolean;
  message: string;
}

export interface BatchOperationResponse {
  total: number;
  success_count: number;
  fail_count: number;
  results: BatchOperationResult[];
}
