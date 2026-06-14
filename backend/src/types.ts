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
  assigned_to: string | null
  assigned_role: Role | null
  created_by: string
  created_at: string
  updated_at: string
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

export interface ProcessLog {
  id: string
  record_id: string
  action: string
  from_status: RecordStatus | null
  to_status: RecordStatus | null
  operator_id: string
  operator_role: Role
  remark: string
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

export interface SessionData {
  userId: string
  username: string
  role: Role
  displayName: string
}
