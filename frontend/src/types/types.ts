export const ROLE_REGISTRAR = 'registrar'
export const ROLE_SUPERVISOR = 'supervisor'
export const ROLE_REVIEWER = 'reviewer'

export const STATUS_REGISTERED = 'registered'
export const STATUS_PENDING_CHECK = 'pending_check'
export const STATUS_CHECKING = 'checking'
export const STATUS_CHECKED = 'checked'
export const STATUS_PENDING_REVIEW = 'pending_review'
export const STATUS_ARCHIVED = 'archived'
export const STATUS_RETURNED = 'returned'
export const STATUS_SHORTAGE = 'shortage'
export const STATUS_OVERDUE = 'overdue'
export const STATUS_CONFLICT = 'conflict'

export const DATA_TYPE_SMOOTH = 'smooth'
export const DATA_TYPE_SHORTAGE = 'shortage'
export const DATA_TYPE_OVERDUE = 'overdue'
export const DATA_TYPE_RETURNED = 'returned'
export const DATA_TYPE_CONFLICT = 'conflict'

export const GROUP_NORMAL = 'normal'
export const GROUP_EXPIRING = 'expiring'
export const GROUP_OVERDUE = 'overdue'

export type Role = typeof ROLE_REGISTRAR | typeof ROLE_SUPERVISOR | typeof ROLE_REVIEWER
export type OrderStatus = typeof STATUS_REGISTERED | typeof STATUS_PENDING_CHECK | typeof STATUS_CHECKING | typeof STATUS_CHECKED | typeof STATUS_PENDING_REVIEW | typeof STATUS_ARCHIVED | typeof STATUS_RETURNED | typeof STATUS_SHORTAGE | typeof STATUS_OVERDUE | typeof STATUS_CONFLICT
export type DataType = typeof DATA_TYPE_SMOOTH | typeof DATA_TYPE_SHORTAGE | typeof DATA_TYPE_OVERDUE | typeof DATA_TYPE_RETURNED | typeof DATA_TYPE_CONFLICT
export type GroupType = typeof GROUP_NORMAL | typeof GROUP_EXPIRING | typeof GROUP_OVERDUE

export interface ApiResponse<T = unknown> {
  code: number
  message: string
  data: T
}

export interface User {
  id: number
  username: string
  role: Role
  name: string
  password?: string
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface OutsourcingOrder {
  id: number
  order_no: string
  style_name: string
  quantity: number
  unit_price: number
  total_amount: number
  supplier: string
  delivery_date: string
  status: OrderStatus
  data_type: DataType
  registrar_id: number
  registrar_name: string
  supervisor_id?: number
  supervisor_name?: string
  reviewer_id?: number
  reviewer_name?: string
  registered_at: string
  checked_at?: string
  reviewed_at?: string
  deadline: string
  current_group: GroupType
  remark: string
}

export interface OrderEvidence {
  id: number
  order_id: number
  uploader_id: number
  uploader_name: string
  type: string
  file_name: string
  file_url: string
  description: string
  uploaded_at: string
}

export interface OrderException {
  id: number
  order_id: number
  handler_id: number
  handler_name: string
  exception_type: string
  description: string
  resolved: boolean
  resolved_at?: string
  created_at: string
}

export interface AuditLog {
  id: number
  order_id: number
  operator_id: number
  operator_name: string
  operator_role: Role
  action: string
  old_status: string
  new_status: string
  remark: string
  created_at: string
}

export interface OrderCorrection {
  id: number
  order_id: number
  proposer_id: number
  proposer_name: string
  correction_type: string
  content: string
  status: string
  handler_id?: number
  handler_name?: string
  handle_remark?: string
  created_at: string
  handled_at?: string
}

export interface Statistics {
  total: number
  registered: number
  pending_check: number
  checking: number
  checked: number
  pending_review: number
  archived: number
  returned: number
  shortage: number
  overdue: number
  conflict: number
  normal_group: number
  expiring_group: number
  overdue_group: number
}

export interface StatisticsResponse {
  status: Statistics
  data_types: Record<string, number>
  groups: Record<string, number>
}

export interface CreateOrderRequest {
  order_no: string
  style_name: string
  quantity: number
  unit_price: number
  supplier: string
  delivery_date: string
  deadline: string
  data_type: DataType
  remark: string
}

export interface UpdateOrderRequest {
  style_name: string
  quantity: number
  unit_price: number
  supplier: string
  delivery_date: string
  deadline: string
  remark: string
}

export interface HandleOrderRequest {
  action?: string
  remark?: string
  evidence_ids?: number[]
}

export interface BatchHandleRequest {
  ids: number[]
  action: string
  remark?: string
}

export interface BatchResult {
  success_ids: number[]
  failed_ids: number[]
  fail_reasons: Record<number, string>
}

export interface OrderDetailResponse {
  order: OutsourcingOrder
  evidence: OrderEvidence[]
  exceptions: OrderException[]
  corrections: OrderCorrection[]
  audit_logs: AuditLog[]
}

export interface OrderListResponse {
  list: OutsourcingOrder[]
  total: number
  page: number
  size: number
}

export interface ListParams {
  status?: OrderStatus
  data_type?: DataType
  current_group?: GroupType
  page?: number
  page_size?: number
}

export interface UploadEvidenceRequest {
  order_id: number
  type: string
  file_name: string
  file_url: string
  description: string
}

export interface ReturnCorrectionRequest {
  correction_type: string
  content: string
  remark: string
}

export interface MarkExceptionRequest {
  description: string
  remark: string
}

export interface HandleCorrectionRequest {
  handle_remark: string
}
