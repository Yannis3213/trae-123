export type FormStatus =
  | 'draft'
  | 'pending_rectify'
  | 'rectifying'
  | 'pending_process'
  | 'processing'
  | 'pending_review'
  | 'reviewing'
  | 'archived'
  | 'rejected'

export type ConflictType = '' | 'version_conflict' | 'status_conflict'

export type UserRole = 'registrar' | 'supervisor' | 'reviewer'

export type AuditAction =
  | 'create'
  | 'rectify'
  | 'process'
  | 'review'
  | 'reject'
  | 'batch_import'
  | 'batch_advance'

export type FailReason = '' | 'missing_evidence' | 'unauthorized' | 'old_version' | 'status_conflict'

export type BatchStatus = 'importing' | 'completed'

export interface ConfirmationForm {
  id: number
  form_no: string
  title: string
  version: number
  status: FormStatus
  conflict_type: ConflictType
  conflict_reason: string
  created_by: string
  current_handler: string
  created_at: string
  updated_at: string
}

export interface AuditTrail {
  id: number
  form_id: number
  form_no: string
  action: AuditAction
  operator: string
  operator_role: string
  from_status: string
  to_status: string
  evidence_ids: string
  exception_reason: string
  created_at: string
}

export interface BatchImport {
  id: number
  batch_no: string
  total: number
  success_count: number
  fail_count: number
  status: BatchStatus
  created_at: string
}

export interface BatchImportItem {
  id: number
  batch_id: number
  form_no: string
  title: string
  result: 'success' | 'fail'
  fail_reason: FailReason
  fail_detail: string
  current_status?: FormStatus
  conflict_type?: '' | 'version_conflict' | 'status_conflict'
  conflict_reason?: string
  unavailable_reason?: string
}

export interface BatchAdvanceItemInput {
  form_no: string
  target_status: FormStatus
  evidence_ids: string
  client_version: string
}

export interface BatchAdvanceResultItem {
  form_no: string
  result: 'success' | 'fail'
  fail_reason?: 'missing_evidence' | 'unauthorized' | 'old_version' | 'status_conflict'
  fail_detail?: string
  from_status?: FormStatus
  to_status?: FormStatus
  conflict_type?: '' | 'version_conflict' | 'status_conflict'
  conflict_reason?: string
  evidence_ids?: string
  client_version?: string
  current_status?: FormStatus
  unavailable_reason?: string
  batch_id?: number
  batch_no?: string
}

export interface BatchAdvanceResult {
  batch_id: number
  batch_no: string
  advanced_count: number
  fail_count: number
  results: BatchAdvanceResultItem[]
}

export interface FormEvidence {
  id: number
  form_id: number
  file_name: string
  file_path: string
  uploaded_by: string
  uploaded_at: string
}

export interface User {
  id: number
  username: string
  role: UserRole
  display_name: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  role: UserRole
  username: string
  display_name: string
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  page_size: number
}

export const STATUS_LABELS: Record<FormStatus, string> = {
  draft: '草稿',
  pending_rectify: '待补正',
  rectifying: '补正中',
  pending_process: '待办理',
  processing: '办理中',
  pending_review: '待复核',
  reviewing: '复核中',
  archived: '已归档',
  rejected: '已退回',
}

export const FAIL_REASON_LABELS: Record<FailReason, string> = {
  '': '',
  missing_evidence: '缺证据',
  unauthorized: '越权',
  old_version: '旧版本',
  status_conflict: '状态冲突',
}

export const ROLE_LABELS: Record<UserRole, string> = {
  registrar: '发布确认登记员',
  supervisor: '发布确认审核主管',
  reviewer: '公关传播团队复核负责人',
}

export const ACTION_LABELS: Record<AuditAction, string> = {
  create: '创建',
  rectify: '补正',
  process: '办理',
  review: '复核归档',
  reject: '退回',
  batch_import: '批量导入',
  batch_advance: '批量推进',
}

export const STATUS_OPTIONS: { value: FormStatus; label: string }[] = [
  { value: 'draft', label: '草稿' },
  { value: 'pending_rectify', label: '待补正' },
  { value: 'rectifying', label: '补正中' },
  { value: 'pending_process', label: '待办理' },
  { value: 'processing', label: '办理中' },
  { value: 'pending_review', label: '待复核' },
  { value: 'reviewing', label: '复核中' },
  { value: 'archived', label: '已归档' },
  { value: 'rejected', label: '已退回' },
]
