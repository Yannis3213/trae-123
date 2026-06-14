export interface PartItem {
  part_name: string
  part_no: string
  quantity: number
  unit_price: number
  remark?: string
}

export interface SparePartOrder {
  id: number
  order_no: string
  status: string
  order_type: string
  customer_name: string
  vehicle_model: string
  plate_number: string
  vin: string | null
  parts_list: PartItem[]
  total_amount: number
  module: string
  current_handler_id: number | null
  current_handler_role: string | null
  service_advisor_id: number | null
  repair_tech_id: number | null
  after_sales_manager_id: number | null
  deadline: string | null
  version: number
  remark: string | null
  created_at: string
  updated_at: string
  closed_at: string | null
}

export interface OrderProcessingRecord {
  id: number
  order_id: number
  operator_id: number | null
  operator_role: string
  action: string
  from_status: string | null
  to_status: string | null
  module: string | null
  remark: string | null
  evidence: unknown
  created_at: string
}

export interface AuditLog {
  id: number
  order_id: number | null
  operator_id: number | null
  operator_role: string | null
  action: string
  old_status: string | null
  new_status: string | null
  old_version: number | null
  new_version: number | null
  detail: unknown
  failure_reason: string | null
  created_at: string
}

export interface OrderAttachment {
  id: number
  order_id: number
  file_name: string
  uploaded_by: number | null
  uploaded_at: string
}

export interface ExceptionReason {
  id: number
  order_id: number
  record_id: number | null
  reason_type: string
  reason_detail: string
  resolved: number
  created_at: string
}

export interface OrderDetailResponse {
  order: SparePartOrder
  processing_records: OrderProcessingRecord[]
  audit_logs: AuditLog[]
  attachments: OrderAttachment[]
  exception_reasons: ExceptionReason[]
}

export interface OrderListResponse {
  orders: SparePartOrder[]
  total: number
  page: number
  page_size: number
}

export interface OverdueAlertResponse {
  normal: SparePartOrder[]
  near_due: SparePartOrder[]
  overdue: SparePartOrder[]
}

export interface StatsOverview {
  total_orders: number
  pending_count: number
  processing_count: number
  closed_count: number
  normal_type_count: number
  shortage_type_count: number
  overdue_type_count: number
  return_type_count: number
  overdue_count: number
  my_pending: number
  my_processing: number
}

export interface BatchProcessResult {
  order_id: number
  success: boolean
  failure_reason: string | null
}

export interface UserInfo {
  id: number
  username: string
  role: string
  display_name: string
}

export interface CreateOrderRequest {
  customer_name: string
  vehicle_model: string
  plate_number: string
  vin?: string
  parts_list: PartItem[]
  deadline?: string
  remark?: string
}

export interface UpdateOrderStatusRequest {
  version: number
  remark?: string
  evidence?: unknown
  return_reason?: string
  module?: string
}

export const STATUS_LIST = ['待派发', '处理中', '已关闭'] as const
export const ORDER_TYPE_LIST = ['正常', '缺料', '逾期', '退回'] as const
export const MODULE_LIST = ['备件订购', '到货验收', '领料核销'] as const

export const STATUS_COLORS: Record<string, string> = {
  '待派发': 'bg-amber-100 text-amber-800',
  '处理中': 'bg-blue-100 text-blue-800',
  '已关闭': 'bg-green-100 text-green-800',
}

export const MODULE_COLORS: Record<string, string> = {
  '备件订购': 'bg-purple-100 text-purple-800',
  '到货验收': 'bg-teal-100 text-teal-800',
  '领料核销': 'bg-orange-100 text-orange-800',
}

export const ORDER_TYPE_COLORS: Record<string, string> = {
  '正常': 'bg-gray-100 text-gray-800',
  '缺料': 'bg-yellow-100 text-yellow-800',
  '逾期': 'bg-red-100 text-red-800',
  '退回': 'bg-pink-100 text-pink-800',
}

export function formatDateTime(iso?: string | null) {
  if (!iso) return '-'
  const d = new Date(iso)
  return d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDate(iso?: string | null) {
  if (!iso) return '-'
  const d = new Date(iso)
  return d.toLocaleDateString('zh-CN')
}

export function isOverdue(deadline?: string | null) {
  if (!deadline) return false
  return new Date(deadline) < new Date()
}

export function daysUntilDeadline(deadline: string | null | undefined) {
  if (!deadline) return Infinity
  const now = new Date()
  const dl = new Date(deadline)
  const diff = dl.getTime() - now.getTime()
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
}
