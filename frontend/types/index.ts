export type UserRole = 'registrar' | 'supervisor' | 'reviewer'
export type FormStatus = 'draft' | 'pending_supervisor' | 'pending_reviewer' | 'returned' | 'archived'
export type OverdueLevel = 'normal' | 'approaching' | 'overdue'

export interface User {
  id: number
  username: string
  display_name: string
  role: UserRole
}

export interface WitnessSamplingForm {
  id: number
  form_no: string
  project_name: string
  sampling_location: string
  sampling_date: string
  material_name: string
  material_spec: string
  sample_quantity: string
  sample_unit: string
  deadline: string
  status: FormStatus
  current_handler_role: string
  current_handler_id: number
  version: number
  return_reason: string
  created_by: number
  created_at: string
  updated_at: string
  overdue_level?: OverdueLevel
  current_handler_name?: string
  overdue_responsible?: string
  material_witnesses?: MaterialWitness[]
  testing_registrations?: TestingRegistration[]
  report_recoveries?: ReportRecovery[]
  processing_records?: ProcessingRecord[]
}

export interface MaterialWitness {
  id?: number
  form_id?: number
  witness_method: string
  witness_result: string
  witness_person: string
  witness_date: string
  description: string
}

export interface TestingRegistration {
  id?: number
  form_id?: number
  test_item: string
  test_standard: string
  test_institution: string
  sent_date: string
  expected_return_date: string
  sample_condition: string
  description: string
}

export interface ReportRecovery {
  id?: number
  form_id?: number
  report_no: string
  report_date: string
  test_result: string
  conclusion: string
  receiver: string
  receive_date: string
  description: string
}

export interface ProcessingRecord {
  id: number
  form_id: number
  action: string
  from_status: string
  to_status: string
  operator_id: number
  operator_name: string
  operator_role: string
  opinion: string
  created_at: string
}

export interface AuditLog {
  id: number
  form_id: number
  action: string
  before_status: string
  after_status: string
  operator_id: number
  operator_name: string
  operator_role: string
  detail: string
  failure_reason: string
  created_at: string
}

export interface BatchResult {
  form_id: number
  form_no?: string
  success: boolean
  reason?: string
}

export interface FormListResponse {
  list: WitnessSamplingForm[]
  total: number
  stats: { draft: number; pending: number; archived: number }
}

export interface FormStatsResponse {
  draft: number
  pending: number
  archived: number
  overdue_count: number
}

export interface BatchFormItem {
  form_id: number
  version: number
}

export interface BatchResponse {
  results: BatchResult[]
  total: number
  success_count: number
  fail_count: number
}

export interface ApiError {
  error: string
  code: string
}

export const STATUS_DISPLAY: Record<FormStatus, string> = {
  draft: '草稿',
  pending_supervisor: '待审核主管办理',
  pending_reviewer: '待复核负责人复核',
  returned: '退回补正',
  archived: '已归档'
}

export const OVERDUE_DISPLAY: Record<OverdueLevel, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期'
}

export const ROLE_DISPLAY: Record<UserRole, string> = {
  registrar: '登记员',
  supervisor: '审核主管',
  reviewer: '复核负责人'
}

export const STATUS_GROUPS: Record<string, FormStatus[]> = {
  draft: ['draft', 'returned'],
  pending: ['pending_supervisor', 'pending_reviewer'],
  archived: ['archived']
}

export const ERROR_CODE_MESSAGES: Record<string, string> = {
  ROLE_DENIED: '当前角色无权执行此操作',
  STATUS_CONFLICT: '当前状态不允许此操作',
  VERSION_CONFLICT: '数据已被他人修改，请刷新后重试',
  MISSING_EVIDENCE: '缺少必要的见证材料信息',
  OVERDUE_BLOCKED: '逾期见证取样单需逐条处理',
  HANDLER_MISMATCH: '当前处理人不是您，无法执行此操作',
  NOT_FOUND: '见证取样单不存在',
  UNAUTHORIZED: '未登录或登录已过期',
  BAD_REQUEST: '请求格式错误',
  INTERNAL_ERROR: '服务器内部错误'
}
