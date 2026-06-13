export const API_BASE = 'http://localhost:8105';

export const STATUS_MAP: Record<string, string> = {
  DRAFT: '待提交',
  PENDING_REVIEW: '待审核',
  RESUBMITTED: '重新提交',
  PENDING_APPROVAL: '待复核',
  RETURNED: '已退回',
  ARCHIVED: '已归档',
  OVERDUE: '已逾期',
};

export const ROLE_MAP: Record<string, string> = {
  REGISTRAR: '复诊登记员',
  SUPERVISOR: '复诊审核主管',
  REVIEWER: '中医馆复核负责人',
  RECEPTION: '接诊助理',
  PHYSICIAN: '坐诊医师',
  PHARMACY: '药房管理员',
};

export const ATTCH_CAT: Record<string, string> = {
  APPOINTMENT: '复诊预约',
  COURSE: '疗程记录',
  FOLLOWUP_EFFECT: '效果回访',
  PRESCRIPTION: '处方笺',
  MEDICAL: '病历摘要',
};

export const ACTION_LABEL: Record<string, string> = {
  CREATE: '新建',
  SUBMIT: '提交',
  REVIEW_PASS: '审核通过',
  REVIEW_RETURN: '审核退回',
  RESUBMIT: '重新提交',
  APPROVE_PASS: '复核通过',
  APPROVE_RETURN: '复核退回',
  ARCHIVE: '归档',
  MARK_OVERDUE: '标记逾期',
  OVERDUE_PUSH: '逾期推进',
  BATCH_OVERDUE_PUSH: '批量逾期推进',
};

export interface User {
  id: string;
  name: string;
  role: string;
}

export interface RoleInfo {
  key: string;
  name: string;
  description: string;
}

export interface WarnInfo {
  level: 'NORMAL' | 'NEAR' | 'OVERDUE';
  label: string;
  days_left: number;
  deadline_type: string;
}

export interface EvidenceItem {
  has: boolean;
  note: string;
  ok: boolean;
  uploaded_at?: string;
  expire_date?: string;
  days_remaining?: number;
  days_since_upload?: number;
}

export interface EvidenceSummary {
  has_appointment: boolean;
  appointment_note: string;
  appointment: EvidenceItem;
  has_course: boolean;
  course_deadline_ok: boolean;
  course_note: string;
  course: EvidenceItem;
  has_followup_effect: boolean;
  followup_note: string;
  followup_effect: EvidenceItem;
  has_prescription: boolean;
  prescription_note: string;
  prescription: EvidenceItem;
}

export interface PermissionResult {
  can_view: boolean;
  can_act: boolean;
  denied_reason?: string;
  allowed_actions: string[];
}

export interface FollowUpRecord {
  id: string;
  patient_name: string;
  patient_id_card?: string;
  contact_phone?: string;
  initial_diagnosis: string;
  follow_up_plan: string;
  next_follow_up_date: string;
  status: string;
  version: number;
  current_handler?: string | null;
  current_responsible_role?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  review_deadline?: string | null;
  approval_deadline?: string | null;
  return_count: number;
  resubmit_count: number;
  clinic_area?: string | null;
}

export interface RecordListItem {
  record: FollowUpRecord;
  warn?: WarnInfo;
  evidence: EvidenceSummary;
  can_act: boolean;
  denied_reason?: string | null;
}

export interface Attachment {
  id: string;
  record_id: string;
  category: string;
  file_name: string;
  file_url: string;
  uploaded_by: string;
  uploaded_at: string;
  expire_date?: string | null;
}

export interface ProcessRecord {
  id: string;
  record_id: string;
  step_order: number;
  action: string;
  from_status: string;
  to_status: string;
  operator_id: string;
  operator_name: string;
  operator_role: string;
  comment?: string | null;
  created_at: string;
}

export interface AuditNote {
  id: string;
  record_id: string;
  note_type: string;
  content: string;
  operator_id: string;
  created_at: string;
}

export interface ExceptionLog {
  id: string;
  record_id: string;
  error_code: string;
  error_message: string;
  operator_id: string;
  operator_role: string;
  attempted_action: string;
  created_at: string;
  batch_id?: string | null;
}

export interface RecordDetail {
  record: FollowUpRecord;
  attachments?: Attachment[] | null;
  process_records?: ProcessRecord[] | null;
  audit_notes?: AuditNote[] | null;
  exceptions?: ExceptionLog[] | null;
  evidence_summary?: EvidenceSummary | null;
  permission: PermissionResult;
}

export interface StatsResult {
  total: number;
  draft: number;
  pending_review: number;
  pending_approval: number;
  returned: number;
  resubmitted: number;
  archived: number;
  overdue: number;
  warn_normal: number;
  warn_near: number;
  warn_overdue: number;
}

export interface BatchResultItem {
  record_id: string;
  patient_name: string;
  success: boolean;
  result?: string | null;
  error?: string | null;
  version?: number | null;
}

export interface AttachmentReq {
  category: string;
  file_name: string;
  file_url: string;
}

export interface ApiResp<T> {
  code: number;
  message: string;
  data?: T;
}

export function statusColor(s: string) {
  switch (s) {
    case 'DRAFT': return '#6b7280';
    case 'PENDING_REVIEW': return '#2563eb';
    case 'RESUBMITTED': return '#7c3aed';
    case 'PENDING_APPROVAL': return '#f59e0b';
    case 'RETURNED': return '#dc2626';
    case 'ARCHIVED': return '#10b981';
    case 'OVERDUE': return '#991b1b';
    default: return '#374151';
  }
}

export function warnColor(w: string) {
  switch (w) {
    case 'OVERDUE': return '#dc2626';
    case 'NEAR': return '#f59e0b';
    case 'NORMAL': return '#10b981';
    default: return '#6b7280';
  }
}

export function fmtDate(v: string) {
  try {
    const d = new Date(v);
    if (isNaN(d.getTime())) return v;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch { return v; }
}
