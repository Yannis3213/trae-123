export type Role = 'dispatcher' | 'police_officer' | 'station_chief';

export const RoleDisplay: Record<Role, string> = {
  dispatcher: '接警员',
  police_officer: '民警',
  station_chief: '所队负责人',
};

export type VisitStatus = 'pending_dispatch' | 'processing' | 'closed';

export const VisitStatusDisplay: Record<VisitStatus, string> = {
  pending_dispatch: '待派发',
  processing: '处理中',
  closed: '已关闭',
};

export const VisitStatusColor: Record<VisitStatus, string> = {
  pending_dispatch: '#f59e0b',
  processing: '#3b82f6',
  closed: '#10b981',
};

export type RiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';

export const RiskLevelDisplay: Record<RiskLevel, string> = {
  none: '无风险',
  low: '低风险',
  medium: '中风险',
  high: '高风险',
  critical: '紧急风险',
};

export const RiskLevelColor: Record<RiskLevel, string> = {
  none: '#6b7280',
  low: '#10b981',
  medium: '#f59e0b',
  high: '#ef4444',
  critical: '#7f1d1d',
};

export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'needs_recheck';

export const VerificationStatusDisplay: Record<VerificationStatus, string> = {
  pending: '待核验',
  verified: '已核验',
  rejected: '已驳回',
  needs_recheck: '需复查',
};

export interface User {
  id: string;
  username: string;
  display_name: string;
  role: Role;
  station: string;
  created_at: string;
}

export interface VisitRecord {
  id: string;
  batch_id: string | null;
  source: string;
  visit_date: string;
  visitor_name: string;
  visitor_id_card: string;
  visited_person: string;
  visited_address: string;
  visit_purpose: string;
  visit_content: string;
  status: VisitStatus;
  risk_level: RiskLevel;
  verification_status: VerificationStatus;
  current_handler_id: string | null;
  current_handler_name: string | null;
  dispatcher_id: string | null;
  officer_id: string | null;
  chief_id: string | null;
  version: number;
  is_overdue: boolean;
  has_missing_materials: boolean;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: string;
  visit_record_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  evidence_type: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessingRecord {
  id: string;
  visit_record_id: string;
  handler_id: string;
  handler_name: string;
  handler_role: Role;
  action: string;
  from_status: VisitStatus;
  to_status: VisitStatus;
  comment: string | null;
  sequence: number;
  created_at: string;
}

export interface AuditNote {
  id: string;
  visit_record_id: string;
  note_type: string;
  operator_id: string;
  operator_name: string;
  note: string;
  created_at: string;
}

export interface ExceptionReason {
  id: string;
  visit_record_id: string;
  reporter_id: string;
  reporter_name: string;
  exception_type: string;
  reason: string;
  resolved: boolean;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface VisitRecordDetail {
  record: VisitRecord;
  attachments: Attachment[];
  processing_history: ProcessingRecord[];
  audit_notes: AuditNote[];
  exceptions: ExceptionReason[];
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface CreateVisitRecordRequest {
  batch_id?: string;
  source?: string;
  visit_date: string;
  visitor_name: string;
  visitor_id_card: string;
  visited_person: string;
  visited_address: string;
  visit_purpose: string;
  visit_content: string;
  risk_level?: RiskLevel;
}

export interface UpdateStatusRequest {
  target_status: VisitStatus;
  expected_version: number;
  comment?: string;
  evidence_ids?: string[];
  exception_reason?: string;
}

export interface BatchImportItem {
  visit_date: string;
  visitor_name: string;
  visitor_id_card: string;
  visited_person: string;
  visited_address: string;
  visit_purpose: string;
  visit_content: string;
  risk_level?: RiskLevel;
  source?: string;
}

export interface BatchImportRequest {
  batch_id?: string;
  items: BatchImportItem[];
  source: string;
}

export interface BatchItemResult {
  index: number;
  success: boolean;
  record_id: string | null;
  error: string | null;
  error_type: string | null;
}

export interface BatchImportResult {
  batch_id: string;
  total: number;
  success: number;
  failed: number;
  results: BatchItemResult[];
}

export interface BatchProcessRequest {
  record_ids: string[];
  target_status: VisitStatus;
  expected_versions: number[];
  evidence_ids_per_record: string[][];
  comment?: string;
}

export interface BatchProcessItemResult {
  record_id: string;
  success: boolean;
  error: string | null;
  error_type: string | null;
}

export interface BatchProcessResult {
  total: number;
  success: number;
  failed: number;
  results: BatchProcessItemResult[];
}

export interface VisitRecordQuery {
  status?: VisitStatus;
  risk_level?: RiskLevel;
  verification_status?: VerificationStatus;
  handler_id?: string;
  keyword?: string;
  batch_id?: string;
  source?: string;
  is_overdue?: boolean;
  has_missing_materials?: boolean;
  page?: number;
  page_size?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface StatisticsResponse {
  total_records: number;
  pending_dispatch: number;
  processing: number;
  closed: number;
  overdue_count: number;
  missing_materials: number;
  risk_high: number;
  risk_critical: number;
  by_risk: Record<string, number>;
  by_status: Record<string, number>;
}

export interface CreateAttachmentRequest {
  file_name: string;
  file_type: string;
  file_size: number;
  evidence_type: string;
}

export interface CreateAuditNoteRequest {
  note: string;
}

export interface CreateExceptionRequest {
  exception_type: string;
  reason: string;
}

export interface AuthContext {
  user: User;
  token: string;
}
