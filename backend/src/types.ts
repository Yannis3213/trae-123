declare module 'hono' {
  interface ContextVariableMap {
    session: {
      userId: string
      username: string
      role: 'production_clerk' | 'qc_supervisor' | 'production_manager'
      displayName: string
    }
  }
}

export type Role = 'production_clerk' | 'qc_supervisor' | 'production_manager'

export type RecordStatus = 'draft' | 'pending_review' | 'archived'

export type RecordStep = 'food_sample' | 'temperature' | 'anomaly'

export type ProcessingStage = 'clerk' | 'qc_review' | 'manager_approval' | 'completed'

export type EvidenceType = 'food_sample' | 'temperature' | 'anomaly' | 'signature' | 'audit' | 'other'

export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical'

export interface User {
  id: string
  username: string
  password_hash: string
  role: Role
  display_name: string
  created_at: string
}

export interface SampleRecord {
  id: string
  batch_no: string
  source: string
  status: RecordStatus
  version: number
  current_step: RecordStep
  processing_stage: ProcessingStage
  assigned_to: string | null
  assigned_role: Role | null
  created_by: string
  created_at: string
  updated_at: string
  sla_deadline: string | null
  is_overdue: boolean
  returned_count: number
}

export interface FoodSample {
  id: string
  record_id: string
  sample_name: string
  sample_amount: string
  sample_time: string
  sample_method: string
  keeper: string
  storage_location: string
  created_at: string
  updated_at: string
}

export interface TemperatureRecord {
  id: string
  record_id: string
  temp_value: number
  unit: string
  recorded_at: string
  recorder: string
  equipment: string
  is_normal: boolean
  created_at: string
  updated_at: string
}

export interface AnomalyDisposal {
  id: string
  record_id: string
  has_anomaly: boolean
  anomaly_type: string
  anomaly_desc: string
  disposal_method: string
  disposal_result: string
  handler: string
  handled_at: string
  created_at: string
  updated_at: string
}

export interface AnomalyReason {
  id: string
  record_id: string
  reason_code: string
  reason_text: string
  severity: SeverityLevel
  created_by: string
  created_at: string
}

export interface Attachment {
  id: string
  record_id: string
  file_name: string
  file_type: string
  file_size: number
  file_url: string
  stored_path: string
  evidence_type: EvidenceType
  uploaded_by: string
  uploaded_at: string
}

export interface ProcessLog {
  id: string
  record_id: string
  action: string
  from_status: RecordStatus | null
  to_status: RecordStatus | null
  from_stage: ProcessingStage | null
  to_stage: ProcessingStage | null
  operator_id: string
  operator_role: Role
  remark: string
  version: number | null
  created_at: string
}

export interface AuditNote {
  id: string
  record_id: string
  note: string
  author_id: string
  author_role: Role
  created_at: string
}

export interface BatchImport {
  id: string
  batch_no: string
  source: string
  total_count: number
  success_count: number
  fail_count: number
  imported_by: string
  imported_at: string
}

export interface BatchImportDetail {
  id: string
  batch_id: string
  row_index: number
  raw_data: string
  status: 'success' | 'failed' | 'pending'
  error_message: string | null
  record_id: string | null
}

export interface BatchAuditRecord {
  id: string
  operation_type: 'submit' | 'return' | 'archive' | 'qc_approve' | 'forward_manager'
  total_count: number
  success_count: number
  fail_count: number
  operator_id: string
  operator_role: Role
  remark: string
  created_at: string
}

export interface BatchAuditDetail {
  id: string
  audit_id: string
  record_id: string
  action_result: 'success' | 'failed'
  error_message: string | null
}

export interface SessionData {
  userId: string
  username: string
  role: Role
  displayName: string
}
