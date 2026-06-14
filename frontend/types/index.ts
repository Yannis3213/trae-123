export type Role = 'station_attendant' | 'maintenance_engineer' | 'operation_manager' | 'auditor'

export type BillingStatus = 
  | 'pending'
  | 'to_verify'
  | 'verifying'
  | 'verify_fail'
  | 'to_review'
  | 'review_fail'
  | 'completed'
  | 'returned'
  | 'expired'

export interface User {
  id: string
  username: string
  name: string
  role: Role
  station?: string
  phone?: string
}

export interface BillingChange {
  id: string
  order_no: string
  station_name: string
  charger_no: string
  change_type: string
  old_rate: number
  new_rate: number
  effective_date: string
  reason: string
  status: BillingStatus
  current_handler: string
  current_handler_name?: string
  current_handler_role: Role
  created_by: string
  created_by_name?: string
  created_at: string
  updated_at: string
  verify_deadline: string
  review_deadline: string
  version: number
  is_expired: boolean
  is_overdue: boolean
  expiration_warning?: string
  exception_reason?: string
  exception_code?: string
  remarks?: string
}

export interface Attachment {
  id: string
  billing_change_id: string
  file_name: string
  file_type: string
  file_size: number
  evidence_type: string
  evidence_type_display?: string
  uploaded_by: string
  uploaded_by_name?: string
  uploaded_at: string
  description: string
}

export interface ProcessingRecord {
  id: string
  billing_change_id: string
  action: string
  from_status: BillingStatus
  to_status: BillingStatus
  operator: string
  operator_name?: string
  operator_role: Role
  processed_at: string
  comments: string
  version: number
  processing_time_seconds: number
}

export interface AuditTrail {
  id: string
  billing_change_id: string
  action: string
  status: BillingStatus
  operator: string
  operator_name?: string
  operator_role: Role
  operated_at: string
  remarks: string
  ip_address?: string
}

export interface ExceptionReason {
  id: string
  billing_change_id: string
  exception_type: string
  exception_code: string
  description: string
  status: BillingStatus
  reported_by: string
  reported_by_name?: string
  reported_at: string
  resolution: string
  resolved_at?: string
  is_resolved: boolean
}

export interface BatchResultDetail {
  id: string
  order_no: string
  success: boolean
  message: string
  error_code?: string
  data?: any
}

export interface LoginResponse {
  token: string
  user: User
}

export const StatusMap: Record<BillingStatus, { label: string; color: string }> = {
  pending: { label: '待提交', color: 'bg-gray-100 text-gray-800' },
  to_verify: { label: '待核验', color: 'bg-yellow-100 text-yellow-800' },
  verifying: { label: '核验中', color: 'bg-blue-100 text-blue-800' },
  verify_fail: { label: '核验失败', color: 'bg-red-100 text-red-800' },
  to_review: { label: '待复核', color: 'bg-teal-100 text-teal-800' },
  review_fail: { label: '复核失败', color: 'bg-red-100 text-red-800' },
  completed: { label: '已完成', color: 'bg-emerald-100 text-emerald-800' },
  returned: { label: '已退回', color: 'bg-orange-100 text-orange-800' },
  expired: { label: '已逾期', color: 'bg-red-200 text-red-900' }
}

export const RoleMap: Record<Role, { label: string; color: string }> = {
  station_attendant: { label: '站点值班员', color: 'bg-blue-100 text-blue-800' },
  maintenance_engineer: { label: '运维工程师', color: 'bg-green-100 text-green-800' },
  operation_manager: { label: '运营经理', color: 'bg-purple-100 text-purple-800' },
  auditor: { label: '审计员', color: 'bg-gray-100 text-gray-800' }
}

export const ChangeTypeMap: Record<string, string> = {
  peak_rate_adjust: '尖峰电价调整',
  flat_rate_adjust: '平时电价调整',
  valley_rate_adjust: '低谷电价调整',
  service_fee_adjust: '服务费调整'
}

export const UrgencyMap: Record<string, { label: string; color: string }> = {
  expired: { label: '已逾期', color: 'text-red-600 font-bold' },
  soon: { label: '临期', color: 'text-orange-600 font-medium' },
  normal: { label: '正常', color: 'text-green-600' }
}

export const EvidenceTypeMap: Record<string, string> = {
  application_form: '申请单',
  operation_log: '运行日志',
  official_document: '官方文件',
  cost_analysis: '成本分析',
  '申请单': '申请单',
  '运行日志': '运行日志',
  '官方文件': '官方文件',
  '成本分析': '成本分析',
  '调价申请单': '申请单',
  '设备运行日志': '运行日志',
  '官方调价文件': '官方文件',
  '成本分析报告': '成本分析'
}

export function getEvidenceDisplayName(type: string): string {
  return EvidenceTypeMap[type] || type
}

export const ExceptionTypeMap: Record<string, string> = {
  evidence: '证据异常',
  timeout: '逾期异常',
  review: '复核异常',
  version_conflict: '版本冲突',
  other: '其他异常',
  missing_evidence: '缺少证据材料',
  invalid_data: '数据填写有误',
  policy_violation: '不符合政策规定',
  rate_exceed: '调整幅度过大',
  invalid_evidence: '核验证据无效',
  procedure_error: '流程不合规'
}

export function getExceptionTypeDisplay(type: string): string {
  return ExceptionTypeMap[type] || type
}
