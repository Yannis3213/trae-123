export type Role = '消防文员' | '防火监督员' | '站点负责人';

export type BusinessType = 'appointment' | 'plan' | 'record';

export type Status = '待审核' | '审核通过' | '已同步' | '已拒绝' | '已归档';

export type AnomalyCauseType = '缺证据' | '越权' | '旧版本' | '状态冲突';

export interface User {
  id: string;
  username: string;
  role: Role;
  created_at: string;
}

export interface DrillAppointment {
  id: string;
  title: string;
  drill_type: string;
  location: string;
  scheduled_at: string;
  status: Status;
  applicant_id: string;
  handler_id?: string;
  evidence_json?: string;
  anomaly_reason?: string;
  deadline_at: string;
  created_at: string;
  updated_at: string;
  version: number;
  overdue?: boolean;
  approaching?: boolean;
}

export interface DrillPlan {
  id: string;
  appointment_id: string;
  title: string;
  plan_content: string;
  status: Status;
  reviewer_id?: string;
  evidence_json?: string;
  anomaly_reason?: string;
  deadline_at: string;
  created_at: string;
  updated_at: string;
  version: number;
  overdue?: boolean;
  approaching?: boolean;
}

export interface DrillRecord {
  id: string;
  plan_id: string;
  title: string;
  record_content: string;
  status: Status;
  final_reviewer_id?: string;
  evidence_json?: string;
  anomaly_reason?: string;
  deadline_at: string;
  created_at: string;
  updated_at: string;
  version: number;
  overdue?: boolean;
  approaching?: boolean;
}

export interface Attachment {
  id: string;
  business_type: BusinessType;
  business_id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  uploaded_by: string;
  created_at: string;
}

export interface ProcessingLog {
  id: string;
  business_type: BusinessType;
  business_id: string;
  action: string;
  operator_id: string;
  old_status?: Status;
  new_status?: Status;
  remark?: string;
  created_at: string;
}

export interface AuditNote {
  id: string;
  business_type: BusinessType;
  business_id: string;
  note: string;
  author_id: string;
  created_at: string;
}

export interface AnomalyCause {
  id: string;
  business_type: BusinessType;
  business_id: string;
  cause_type: AnomalyCauseType;
  description: string;
  reporter_id: string;
  created_at: string;
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface BatchResult {
  success_ids: string[];
  failures: {
    id: string;
    cause_type: AnomalyCauseType;
    message: string;
  }[];
}

export interface BatchRequest {
  ids: string[];
  action: 'approve' | 'sync' | 'reject';
  operator_id: string;
  anomaly_reason?: string;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface ListParams {
  status?: string;
  keyword?: string;
}

export interface CreateAppointmentRequest {
  title: string;
  drill_type: string;
  location: string;
  scheduled_at: string;
  applicant_id: string;
  deadline_at: string;
}

export interface UpdateAppointmentRequest {
  title?: string;
  drill_type?: string;
  location?: string;
  scheduled_at?: string;
  deadline_at?: string;
  evidence_json?: string;
  version: number;
  operator_id: string;
}

export interface CreatePlanRequest {
  appointment_id: string;
  title: string;
  plan_content: string;
  deadline_at: string;
  operator_id: string;
}

export interface UpdatePlanRequest {
  title?: string;
  plan_content?: string;
  deadline_at?: string;
  evidence_json?: string;
  version: number;
  operator_id: string;
}

export interface CreateRecordRequest {
  plan_id: string;
  title: string;
  record_content: string;
  deadline_at: string;
  operator_id: string;
}

export interface UpdateRecordRequest {
  title?: string;
  record_content?: string;
  deadline_at?: string;
  evidence_json?: string;
  version: number;
  operator_id: string;
}

export interface ApproveRequest {
  operator_id: string;
}

export interface SyncRequest {
  operator_id: string;
}

export interface RejectRequest {
  operator_id: string;
  anomaly_reason: string;
}

export interface AuditNoteRequest {
  note: string;
  author_id: string;
}

export interface AnomalyCauseRequest {
  cause_type: AnomalyCauseType;
  description: string;
  reporter_id: string;
}

export interface UpdateEvidenceRequest {
  evidence_json: string;
  operator_id: string;
}

export interface CreateAttachmentRequest {
  business_type: BusinessType;
  business_id: string;
  file_name: string;
  file_path: string;
  file_size: number;
  uploaded_by: string;
}

export interface AppointmentDetail {
  base: DrillAppointment;
  overdue: boolean;
  approaching: boolean;
  attachments: Attachment[];
  processing_logs: ProcessingLog[];
  audit_notes: AuditNote[];
  anomaly_causes: AnomalyCause[];
}

export interface PlanDetail {
  base: DrillPlan;
  overdue: boolean;
  approaching: boolean;
  attachments: Attachment[];
  processing_logs: ProcessingLog[];
  audit_notes: AuditNote[];
  anomaly_causes: AnomalyCause[];
}

export interface RecordDetail {
  base: DrillRecord;
  overdue: boolean;
  approaching: boolean;
  attachments: Attachment[];
  processing_logs: ProcessingLog[];
  audit_notes: AuditNote[];
  anomaly_causes: AnomalyCause[];
}
