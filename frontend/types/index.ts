export type UserRole = 'clerk' | 'supervisor' | 'station_chief'

export type InspectionStatus = 'pending_sign' | 'exception_return' | 'sign_completed'

export type DataCategory = 'smooth' | 'missing_material' | 'timeout' | 'return_correction' | 'status_conflict'

export type CurrentStep = 'draft' | 'pending_supervisor' | 'correction_resubmitted' | 'pending_chief' | 'correction_pending' | 'completed'

export interface UserInfo {
  id: string
  username: string
  display_name: string
  role: UserRole
  role_display: string
}

export interface ActionInfo {
  action: string
  action_display: string
  required_role: UserRole
  required_role_display: string
}

export interface AssigneeInfo {
  role: UserRole
  role_display: string
  user_id: string | null
  user_name: string | null
}

export interface InspectionCommonFields {
  id: string
  batch_no: string
  unit_name: string
  unit_address: string
  unit_contact: string
  unit_phone: string
  inspection_type: string
  import_source: string
  status: InspectionStatus
  status_display: string
  data_category: DataCategory
  data_category_display: string
  created_by: string
  handled_by: string | null
  reviewed_by: string | null
  created_at: string
  updated_at: string
  submitted_at: string | null
  handled_at: string | null
  reviewed_at: string | null
  current_step: CurrentStep
  current_step_display: string
  current_assignee: AssigneeInfo
  available_actions: ActionInfo[]
}

export interface InspectionSummaryResponse extends InspectionCommonFields {}

export interface InspectionDetailResponse extends InspectionCommonFields {
  evidence: string | null
  exception_reason: string | null
  correction_note: string | null
  imported_record_json: string | null
  online_record_json: string | null
  diff_fields: InspectionDiffField[]
  has_diff: boolean
}

export interface UnitInspection {
  id: string
  batch_no: string
  unit_name: string
  unit_address: string
  unit_contact: string
  unit_phone: string
  inspection_type: string
  import_source: string
  status: InspectionStatus
  data_category: DataCategory
  evidence: string | null
  exception_reason: string | null
  correction_note: string | null
  imported_record_json: string | null
  online_record_json: string | null
  created_by: string
  handled_by: string | null
  reviewed_by: string | null
  created_at: string
  updated_at: string
  submitted_at: string | null
  handled_at: string | null
  reviewed_at: string | null
}

export interface InspectionDiffField {
  field_name: string
  field_label: string
  imported_value: string | null
  online_value: string | null
}

export interface InspectionDetail extends UnitInspection {
  diff_fields: InspectionDiffField[]
  has_diff: boolean
}

export interface AuditLog {
  id: string
  inspection_id: string
  user_id: string
  user_name: string
  user_role: UserRole
  action: string
  from_status: InspectionStatus | null
  to_status: InspectionStatus | null
  remark: string | null
  created_at: string
}

export interface InspectionStatistics {
  total: number
  pending_sign: number
  exception_return: number
  sign_completed: number
  by_category: Record<string, number>
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  user: UserInfo
}

export interface StatusTransitionRequest {
  target_status: InspectionStatus
  evidence?: string
  exception_reason?: string
  correction_note?: string
  remark?: string
}

export interface CreateInspectionRequest {
  batch_no: string
  unit_name: string
  unit_address: string
  unit_contact: string
  unit_phone: string
  inspection_type: string
  import_source: string
  data_category: DataCategory
  imported_record_json?: string
  online_record_json?: string
}

export interface UpdateInspectionRequest {
  batch_no?: string
  unit_name?: string
  unit_address?: string
  unit_contact?: string
  unit_phone?: string
  inspection_type?: string
  import_source?: string
  data_category?: DataCategory
  evidence?: string
  exception_reason?: string
  correction_note?: string
  imported_record_json?: string
  online_record_json?: string
}

export function statusLabel(status: InspectionStatus): string {
  const map: Record<InspectionStatus, string> = {
    pending_sign: '待签收',
    exception_return: '异常回传',
    sign_completed: '签收完成',
  }
  return map[status] || status
}

export function categoryLabel(cat: DataCategory): string {
  const map: Record<DataCategory, string> = {
    smooth: '顺利',
    missing_material: '缺料',
    timeout: '超时',
    return_correction: '退回补正',
    status_conflict: '状态冲突',
  }
  return map[cat] || cat
}

export function roleLabel(role: UserRole): string {
  const map: Record<UserRole, string> = {
    clerk: '消防文员',
    supervisor: '防火监督员',
    station_chief: '站点负责人',
  }
  return map[role] || role
}

export function stepLabel(step: CurrentStep): { label: string; color: string } {
  const map: Record<CurrentStep, { label: string; color: string }> = {
    draft: { label: '草稿', color: 'text-gray-700 bg-gray-100' },
    pending_supervisor: { label: '待监督员办理', color: 'text-yellow-700 bg-yellow-100' },
    correction_resubmitted: { label: '补正重提', color: 'text-orange-700 bg-orange-100' },
    pending_chief: { label: '待负责人复核', color: 'text-blue-700 bg-blue-100' },
    correction_pending: { label: '待文员补正', color: 'text-purple-700 bg-purple-100' },
    completed: { label: '已完成', color: 'text-green-700 bg-green-100' },
  }
  return map[step] || { label: step, color: 'text-gray-700 bg-gray-100' }
}
