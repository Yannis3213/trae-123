export type Role = 'registrar' | 'auditor' | 'reviewer' | 'admin'

export type OrderStatus =
  | 'pending_accept'
  | 'accepted'
  | 'processing'
  | 'pending_review'
  | 'review_passed'
  | 'archived'
  | 'returned'
  | 'rejected'
  | 'overdue'

export interface User {
  id: string
  username: string
  name: string
  role: Role
  token: string
}

export interface AfterSalesOrder {
  id: string
  order_no: string
  live_stream_id: string
  product_id: string
  product_name: string
  buyer_id: string
  buyer_name: string
  refund_amount: number
  reason: string
  status: OrderStatus
  current_handler: Role
  version: number
  is_overdue: boolean
  deadline_at: string
  created_by: string
  created_at: string
  updated_at: string
  import_batch_id?: string
}

export interface Attachment {
  id: string
  order_id: string
  file_name: string
  file_type: string
  file_url: string
  uploaded_by: string
  uploaded_at: string
}

export interface ProcessRecord {
  id: string
  order_id: string
  action: string
  from_status: OrderStatus
  to_status: OrderStatus
  operator_id: string
  operator_name: string
  operator_role: Role
  evidence_required: string[]
  evidence_provided: string[]
  remark: string
  version: number
  created_at: string
}

export interface AuditNote {
  id: string
  order_id: string
  note_type: 'exception' | 'comment' | 'correction'
  content: string
  operator_id: string
  operator_name: string
  created_at: string
}

export interface ExceptionReason {
  id: string
  order_id: string
  reason_code: 'missing_evidence' | 'status_conflict' | 'overdue' | 'unauthorized' | 'duplicate' | 'data_conflict'
  description: string
  detail: string
  resolved: boolean
  created_at: string
  resolved_at?: string
}

export interface ImportBatch {
  id: string
  batch_no: string
  source: string
  file_name?: string
  total_count: number
  success_count: number
  failed_count: number
  imported_by: string
  imported_at: string
  retry_source_id?: string
  remark: string
}

export interface ImportResult {
  order_no: string
  row_num?: number
  success: boolean
  error_code?: string
  message?: string
  retry_batch_id?: string
  original_result_id?: string
  original_error?: string
}

export interface BatchProcessResult {
  order_id: string
  order_no: string
  success: boolean
  error_code?: string
  message?: string
  original_error?: string
}

export interface ApiResponse<T> {
  code: number
  message: string
  data: T
}

export const StatusLabel: Record<OrderStatus, string> = {
  pending_accept: '待接单',
  accepted: '已接单',
  processing: '处理中',
  pending_review: '待复核',
  review_passed: '验收通过',
  archived: '已归档',
  returned: '退回补正',
  rejected: '已驳回',
  overdue: '已超期'
}

export const RoleLabel: Record<Role, string> = {
  registrar: '售后处理登记员',
  auditor: '售后处理审核主管',
  reviewer: '直播电商团队复核负责人',
  admin: '系统管理员'
}

export const ExceptionReasonLabel: Record<string, string> = {
  missing_evidence: '缺少必要证据',
  status_conflict: '状态冲突',
  overdue: '超期未处理',
  unauthorized: '越权操作',
  duplicate: '重复提交',
  data_conflict: '线上线下数据冲突'
}
