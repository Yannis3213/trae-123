export type UserRole = 'registrar' | 'auditor' | 'reviewer'

export interface User {
  id: number
  username: string
  real_name: string
  role: UserRole
  created_at: string
}

export type RecordStatus = 'pending_correction' | 'reviewing' | 'completed'

export type RecordStage = 'plan' | 'registration' | 'review'

export type WarningLevel = 'normal' | 'approaching' | 'overdue'

export interface ImmunizationPlan {
  id: number
  plan_no: string
  plan_name: string
  vaccine_type: string
  target_animal: string
  plan_date: string
  dosage: string
  operator: string
  status: 'pending' | 'completed'
  created_by: number
  created_at: string
}

export interface ImmunizationRecord {
  id: number
  record_no: string
  plan_id: number | null
  plan_name?: string | null
  vaccine_type: string
  vaccine_batch: string
  animal_type: string
  animal_count: number
  inoculation_date: string
  operator: string
  status: RecordStatus
  current_stage: RecordStage
  warning_level: WarningLevel
  is_abnormal: boolean
  abnormal_reason: string | null
  material_shortage: boolean
  timeout: boolean
  timeout_reason: string | null
  correction_reason: string | null
  correction_count: number
  registrar_id: number | null
  auditor_id: number | null
  reviewer_id: number | null
  registrar_name?: string | null
  auditor_name?: string | null
  reviewer_name?: string | null
  allowed_operations?: string[]
  registered_at: string | null
  audited_at: string | null
  reviewed_at: string | null
  due_date: string
  created_at: string
  next_owner_role?: string | null
  next_action_label?: string | null
  role_scope?: string | null
}

export interface InoculationRegistration {
  id: number
  record_id: number
  actual_count: number
  vaccination_site: string
  vaccine_manufacturer: string
  operator_signature: string
  remarks: string | null
  created_at: string
}

export interface AbnormalReview {
  id: number
  record_id: number
  abnormal_type: 'vaccine_reaction' | 'material_shortage' | 'other'
  abnormal_count: number
  handling_measures: string
  review_result: string
  reviewer_signature: string
  created_at: string
}

export interface OperationLog {
  id: number
  record_id: number
  operator_id: number
  operation: string
  from_status: string | null
  to_status: string | null
  remark: string | null
  created_at: string
  operator_name?: string | null
  operator?: User
}

export interface RecordDetail extends ImmunizationRecord {
  plan?: ImmunizationPlan | null
  registration?: InoculationRegistration | null
  review?: AbnormalReview | null
  logs?: OperationLog[]
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface CreateRecordRequest {
  plan_id?: number
  vaccine_type: string
  vaccine_batch: string
  animal_type: string
  animal_count: number
  inoculation_date: string
  operator: string
  due_date: string
}

export interface UpdateRecordRequest {
  vaccine_type?: string
  vaccine_batch?: string
  animal_type?: string
  animal_count?: number
  inoculation_date?: string
  operator?: string
  is_abnormal?: boolean
  abnormal_reason?: string
  correction_reason?: string
}

export interface RegistrationRequest {
  actual_count: number
  vaccination_site: string
  vaccine_manufacturer: string
  operator_signature: string
  remarks?: string
}

export interface ReviewRequest {
  abnormal_type: 'vaccine_reaction' | 'material_shortage' | 'other'
  abnormal_count: number
  handling_measures: string
  review_result: string
  reviewer_signature: string
}

export interface ApiResponse<T> {
  code: number
  message: string
  data?: T
}

export const ROLE_LABELS: Record<UserRole, string> = {
  registrar: '免疫登记员',
  auditor: '免疫审核主管',
  reviewer: '场长复核负责人',
}

export const STATUS_LABELS: Record<RecordStatus, string> = {
  pending_correction: '待补正',
  reviewing: '复核中',
  completed: '办结',
}

export const STAGE_LABELS: Record<RecordStage, string> = {
  plan: '免疫计划',
  registration: '接种登记',
  review: '异常复查',
}

export const WARNING_LABELS: Record<WarningLevel, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
}

export const ABNORMAL_TYPE_LABELS: Record<string, string> = {
  vaccine_reaction: '疫苗反应',
  material_shortage: '缺料',
  other: '其他',
}
