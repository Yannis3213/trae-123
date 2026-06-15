export type Role = 'registrar' | 'reviewer' | 'approver';

export type FormStatus = 'pending_verify' | 'verify_failed' | 'verify_complete' | 'recheck_complete' | 'archived';

export type Section = 'report' | 'treatment' | 'recheck';

export type Severity = 'low' | 'medium' | 'high';

export type ExceptionType = 'missing_material' | 'conflict' | 'overdue' | 'returned' | 'recheck_failed';

export interface User {
  id: string;
  username: string;
  role: Role;
  name: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface Attachment {
  id: string;
  form_id: string;
  section: string;
  filename: string;
  filepath: string;
  uploaded_at: string;
}

export interface ReportSection {
  id: string;
  form_id: string;
  reporter_name: string;
  report_time: string;
  field_notes: string;
  attachments: Attachment[];
}

export interface TreatmentSection {
  id: string;
  form_id: string;
  advisor_name: string;
  advice_time: string;
  treatment_advice: string;
  attachments: Attachment[];
}

export interface RecheckSection {
  id: string;
  form_id: string;
  rechecker_name: string;
  recheck_time: string;
  recheck_result: string;
  is_passed: boolean;
  attachments: Attachment[];
}

export interface PestForm {
  id: string;
  title: string;
  location: string;
  pest_type: string;
  description: string;
  severity: Severity;
  status: FormStatus;
  current_section: Section;
  is_overdue: boolean;
  overdue_days: number;
  has_exception: boolean;
  exception_type: ExceptionType | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  deadline: string;
  report: ReportSection | null;
  treatment: TreatmentSection | null;
  recheck: RecheckSection | null;
}

export interface TimelineEvent {
  id: string;
  form_id: string;
  action: string;
  from_status: string;
  to_status: string;
  operator: string;
  operator_role: string;
  comment: string;
  created_at: string;
}

export interface AuditNote {
  id: string;
  form_id: string;
  content: string;
  author: string;
  author_role: string;
  created_at: string;
}

export interface SupplementRecord {
  id: string;
  form_id: string;
  section: Section;
  content: string;
  reason: string;
  operator: string;
  created_at: string;
}

export interface ExceptionRecord {
  id: string;
  form_id: string;
  exception_type: string;
  reason: string;
  operator: string;
  created_at: string;
}

export interface AdvanceRequest {
  action: string;
  advisor_name?: string;
  treatment_advice?: string;
  rechecker_name?: string;
  recheck_result?: string;
  is_passed?: boolean;
  comment?: string;
}

export interface SupplementRequest {
  section: Section;
  content: string;
  reason: string;
}

export interface CreateFormRequest {
  title: string;
  location: string;
  pest_type: string;
  description: string;
  severity: Severity;
  deadline: string;
  reporter_name: string;
  field_notes: string;
}

export interface BatchItem {
  section: Section;
  advisor_name?: string;
  treatment_advice?: string;
  rechecker_name?: string;
  recheck_result?: string;
  is_passed?: boolean;
  comment?: string;
}

export interface BatchRequest {
  form_ids: string[];
  action: string;
  items?: BatchItem[];
}

export interface BatchResult {
  form_id: string;
  success: boolean;
  reason?: string;
}

export interface AuditNoteRequest {
  content: string;
}

export const STATUS_LABELS: Record<FormStatus, string> = {
  pending_verify: '待核验',
  verify_failed: '核验失败',
  verify_complete: '核验完成',
  recheck_complete: '复查完成',
  archived: '已归档',
};

export const ROLE_LABELS: Record<Role, string> = {
  registrar: '登记员',
  reviewer: '审核主管',
  approver: '复核负责人',
};

export const SECTION_LABELS: Record<Section, string> = {
  report: '病虫害上报',
  treatment: '处置建议',
  recheck: '复查登记',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  low: '低',
  medium: '中',
  high: '高',
};

export const EXCEPTION_LABELS: Record<ExceptionType, string> = {
  missing_material: '材料缺失',
  conflict: '信息冲突',
  overdue: '逾期',
  returned: '已退回',
  recheck_failed: '复查未通过',
};
