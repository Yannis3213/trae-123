export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  created_at: string;
}

export type UserRole =
  | "REGISTER"
  | "AUDIT"
  | "REVIEW"
  | "POND_ADMIN"
  | "WATER_ENGINEER";

export const ROLE_LABELS: Record<UserRole, string> = {
  REGISTER: "苗种登记员",
  AUDIT: "苗种审核主管",
  REVIEW: "水产养殖基地复核负责人",
  POND_ADMIN: "塘口管理员",
  WATER_ENGINEER: "水质工程师",
};

export type SeedRecordStatus =
  | "DRAFT"
  | "PENDING_AUDIT"
  | "REJECTED_AUDIT"
  | "PENDING_REVIEW"
  | "REJECTED_REVIEW"
  | "ARCHIVED"
  | "EXCEPTION";

export const STATUS_LABELS: Record<SeedRecordStatus, string> = {
  DRAFT: "草稿",
  PENDING_AUDIT: "待审核",
  REJECTED_AUDIT: "审核退回",
  PENDING_REVIEW: "待复核",
  REJECTED_REVIEW: "复核退回",
  ARCHIVED: "已归档",
  EXCEPTION: "异常",
};

export const STATUS_COLORS: Record<SeedRecordStatus, string> = {
  DRAFT: "bg-gray-100 text-gray-800",
  PENDING_AUDIT: "bg-yellow-100 text-yellow-800",
  REJECTED_AUDIT: "bg-red-100 text-red-800",
  PENDING_REVIEW: "bg-blue-100 text-blue-800",
  REJECTED_REVIEW: "bg-orange-100 text-orange-800",
  ARCHIVED: "bg-green-100 text-green-800",
  EXCEPTION: "bg-purple-100 text-purple-800",
};

export type EvidenceType = "SEED_INPUT" | "SURVIVAL_OBSERVATION" | "BATCH_ARCHIVE";

export const EVIDENCE_LABELS: Record<EvidenceType, string> = {
  SEED_INPUT: "苗种入塘证据",
  SURVIVAL_OBSERVATION: "成活观察证据",
  BATCH_ARCHIVE: "批次归档证据",
};

export interface Attachment {
  id: number;
  seed_record_id: number;
  evidence_type: EvidenceType;
  file_name: string;
  file_path: string;
  file_size: number;
  uploaded_by: number;
  uploaded_by_name?: string;
  uploaded_at: string;
}

export interface ProcessingRecord {
  id: number;
  seed_record_id: number;
  action: string;
  from_status?: SeedRecordStatus;
  to_status?: SeedRecordStatus;
  operator_id: number;
  operator_name?: string;
  operator_role: UserRole;
  comment?: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  seed_record_id: number;
  reason_type: string;
  description: string;
  required_action?: string;
  responsible_role?: string;
  resolved: boolean;
  resolved_by?: number;
  resolved_at?: string;
  created_at: string;
}

export interface SeedRecord {
  id: number;
  record_no: string;
  pond_no: string;
  species: string;
  quantity: number;
  unit: string;
  seed_date: string;
  status: SeedRecordStatus;
  version: number;
  created_by: number;
  created_by_name?: string;
  created_at: string;
  updated_by?: number;
  updated_by_name?: string;
  updated_at?: string;
  auditor_id?: number;
  auditor_name?: string;
  auditor_comment?: string;
  reviewed_by?: number;
  reviewer_name?: string;
  review_comment?: string;
  archived_by?: number;
  archived_by_name?: string;
  archived_at?: string;
  exception_reason?: string;
  reception_confirm_status?: string;
  evidence_summary?: Record<string, boolean>;
  attachments?: Attachment[];
  processing_records?: ProcessingRecord[];
  exception_reasons?: ExceptionReason[];
}

export interface ImportRecord {
  id: number;
  batch_id: number;
  line_number?: number;
  record_no: string;
  data: string;
  status: "PENDING" | "SUCCESS" | "FAILED" | "RETRIED";
  seed_record_id?: number;
  error_message?: string;
  conflict_type?: string;
  created_at: string;
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  source: string;
  imported_by: number;
  imported_by_name?: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  created_at: string;
  records?: ImportRecord[];
}

export interface BatchImportResult {
  line_number?: number;
  record_no: string;
  success: boolean;
  seed_record_id?: number;
  error_message?: string;
  conflict_type?: string;
}

export interface BatchImportResponse {
  batch_no: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  results: BatchImportResult[];
}

export interface BatchProcessResult {
  record_id: number;
  record_no: string;
  success: boolean;
  error_code?: string;
  error_message?: string;
}

export interface BatchProcessResponse {
  total_count: number;
  success_count: number;
  failed_count: number;
  results: BatchProcessResult[];
}

export interface StatsSummary {
  draft_count: number;
  pending_audit_count: number;
  pending_review_count: number;
  archived_count: number;
  exception_count: number;
  rejected_audit_count: number;
  rejected_review_count: number;
}

export interface AuditLog {
  id: number;
  user_id: number;
  user_name?: string;
  user_role: string;
  action: string;
  resource_type?: string;
  resource_id?: number;
  old_value?: string;
  new_value?: string;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface ListResponse<T> {
  items: T[];
  total: number;
}

export interface ErrorResponse {
  error: string;
  message: string;
  details?: Record<string, any>;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface CreateSeedRecordRequest {
  pond_no: string;
  species: string;
  quantity: number;
  unit?: string;
  seed_date: string;
}

export interface UpdateSeedRecordRequest {
  pond_no?: string;
  species?: string;
  quantity?: number;
  unit?: string;
  seed_date?: string;
  version: number;
}

export interface ProcessRequest {
  comment?: string;
  version: number;
}

export interface RejectRequest {
  comment: string;
  version: number;
}

export interface BatchImportRequest {
  source: string;
  records: BatchImportRecord[];
}

export interface BatchImportRecord {
  line_number?: number;
  record_no?: string;
  pond_no: string;
  species: string;
  quantity: number;
  unit?: string;
  seed_date: string;
}

export interface BatchProcessItem {
  id: number;
  version: number;
}

export interface BatchProcessRequest {
  items: BatchProcessItem[];
  action: string;
  comment?: string;
}

export interface BatchRetryRequest {
  batch_no: string;
  import_record_ids?: number[];
}
