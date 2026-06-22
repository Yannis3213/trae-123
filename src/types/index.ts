export type Role = 'registrar' | 'audit_supervisor' | 'review_manager' | 'purchaser' | 'store_manager' | 'area_supervisor'

export type Status = 'pending_verify' | 'verify_failed' | 'verify_passed' | 'reviewed' | 'archived' | 'rejected'

export type FailureType = 'missing_material' | 'overdue' | 'returned' | 'concurrent_conflict'

export type EvidenceType = 'supplier_quote' | 'purchase_order' | 'arrival_inspection'

export type OrderAction = 'verify_pass' | 'verify_fail' | 'review' | 'archive' | 'reject' | 'correct'

export type BatchAction = 'batch_verify_pass' | 'batch_verify_fail' | 'batch_archive'

export interface User {
  id: number
  username: string
  role: Role
  display_name: string
}

export interface PurchaseOrder {
  id: number
  order_no: string
  supplier_name: string
  amount: number
  status: Status
  created_by: number
  created_by_name: string
  status_label: string
  created_at: string
  updated_at: string
  is_demo?: boolean
  failure_type?: FailureType
  failure_summary?: string
}

export interface DemoExample {
  id: number
  order_no: string
  failure_type: FailureType
  description: string
  status: Status
  supplier_name: string
  amount: number
  is_demo: boolean
}

export interface OrderItem {
  id?: number
  product_name: string
  quantity: number
  unit: string
  unit_price: number
}

export interface OrderRecord {
  id: number
  order_id: number
  record_type: 'original' | 'supplementary'
  source: string
  submitted_by: number
  submitted_by_name: string
  submitted_at: string
  content: string
  items: OrderItem[]
}

export interface OrderTrace {
  id: number
  order_id: number
  action: string
  operator_id: number
  operator_name: string
  operator_role: string
  operated_at: string
  detail: string
}

export interface FailureRecord {
  id: number
  order_id: number
  trace_id: number
  failure_type: FailureType
  description: string
  occurred_at: string
  resolved: boolean
}

export interface EvidenceSummary {
  id: number
  order_id: number
  evidence_type: EvidenceType
  summary: string
  attachment_ids: number[]
  created_at: string
  created_by: number
  created_by_name: string
}

export interface Attachment {
  id: number
  order_id: number
  file_name: string
  file_path: string
  file_type: string
  uploaded_by: number
  uploaded_at: string
}

export interface OrderDetail {
  order: PurchaseOrder
  records: OrderRecord[]
  traces: OrderTrace[]
  failures: FailureRecord[]
  evidences: EvidenceSummary[]
  attachments: Attachment[]
}

export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface OrderListRequest {
  page: number
  page_size: number
  status?: string
  supplier?: string
  date_from?: string
  date_to?: string
  created_by?: number
  failure_type?: FailureType
}

export interface OrderListResponse {
  total: number
  page: number
  size: number
  items: PurchaseOrder[]
}

export interface OrderCreateRequest {
  supplier_name: string
  items: OrderItem[]
  remark?: string
}

export interface OrderActionRequest {
  action: OrderAction
  reason?: string
  items?: OrderItem[]
  remark?: string
}

export interface BatchActionRequest {
  order_ids: number[]
  action: BatchAction
  reason?: string
  failure_type?: FailureType
}

export interface BackendActionRequest {
  action: OrderAction
  detail?: string
  failure_type?: FailureType
  description?: string
  items?: OrderItem[]
}

export interface BackendBatchActionRequest {
  order_ids: number[]
  action: BatchAction
  detail?: string
  failure_type?: FailureType
}

export interface StatisticsData {
  total: number
  pending_verify: number
  verify_failed: number
  verify_passed: number
  reviewed: number
  archived: number
  failure_rate: number
  status_counts: Record<string, number>
  total_amount: number
}
