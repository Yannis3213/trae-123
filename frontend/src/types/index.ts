export type OrderStatus = 'pending_review' | 'approved' | 'synced' | 'returned'
export type RoleType = 'inspector' | 'engineer' | 'manager'

export interface ReplacementOrder {
  id: string
  order_no: string
  station_name: string
  spare_part_name: string
  spare_part_code: string
  quantity: number
  reason: string
  related_work_order: string | null
  status: OrderStatus
  version: number
  current_handler: string
  current_role: RoleType
  is_overdue: number
  has_exception: number
  import_batch_id: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export interface ProcessRecord {
  id: string
  order_id: string
  role: string
  handler: string
  action: string
  from_status: string
  to_status: string
  version_from: number
  version_to: number
  remark: string
  created_at: string
}

export interface Attachment {
  id: string
  order_id: string
  filename: string
  file_type: string
  file_size: number
  file_path: string
  is_evidence: number
  uploaded_by: string
  uploaded_at: string
}

export interface ExceptionReason {
  id: string
  order_id: string
  type: string
  description: string
  created_by: string
  created_at: string
}

export interface AuditNote {
  id: string
  order_id: string
  content: string
  operator: string
  role: string
  created_at: string
}

export interface ImportBatch {
  id: string
  batch_no: string
  source: string
  total: number
  success_count: number
  fail_count: number
  conflict_count: number
  imported_by: string
  imported_at: string
}

export interface ImportResult {
  id: string
  batch_id: string
  row_index: number
  order_no: string
  success: number
  conflict_type: string | null
  error: string | null
  differences: string | null
}

export interface ImportSource {
  id: string
  batch_no: string
  source: string
  total: number
  success_count: number
  fail_count: number
  conflict_count: number
  imported_by: string
  imported_at: string
}

export interface OrderDetail {
  id: string
  order_no: string
  station_name: string
  spare_part_name: string
  spare_part_code: string
  quantity: number
  reason: string
  related_work_order: string | null
  status: OrderStatus
  version: number
  current_handler: string
  current_role: RoleType
  is_overdue: number
  has_exception: number
  import_batch_id: string | null
  created_by: string
  created_at: string
  updated_at: string
  timeline: ProcessRecord[]
  attachments: Attachment[]
  exception_reasons: ExceptionReason[]
  audit_notes: AuditNote[]
  import_source: ImportSource | null
}

export interface CreateOrderRequest {
  station_name: string
  spare_part_name: string
  spare_part_code: string
  quantity?: number
  reason?: string
  related_work_order?: string
}

export interface ProcessOrderRequest {
  action: string
  remark?: string
  version: number
  exception_reason?: string
}

export interface BatchProcessRequest {
  order_ids: string[]
  action: string
  remark?: string
}

export interface BatchProcessResult {
  order_id: string
  order_no: string
  success: boolean
  error: string | null
  error_code: string | null
}

export interface BatchProcessResponse {
  total: number
  success_count: number
  fail_count: number
  results: BatchProcessResult[]
}

export interface ImportOrderItem {
  station_name: string
  spare_part_name: string
  spare_part_code: string
  quantity?: number
  reason?: string
}

export interface ImportRequest {
  source: string
  orders: ImportOrderItem[]
}

export interface ImportResultItem {
  row_index: number
  order_no: string
  success: boolean
  conflict_type: string | null
  error: string | null
  differences: string | null
}

export interface ImportResponse {
  batch_id: string
  batch_no: string
  total: number
  success_count: number
  fail_count: number
  conflict_count: number
  results: ImportResultItem[]
}

export interface ImportBatchDetail {
  batch: ImportBatch
  results: ImportResult[]
}

export interface CreateAttachmentRequest {
  filename: string
  file_type: string
  file_size?: number
  is_evidence?: number
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  page_size: number
}

export interface ProcessError {
  code: string
  message: string
  detail: string
  current_status: string
  current_version: number
}

export interface ApiError {
  code: string
  message: string
}

export interface ListQueryParams {
  status?: string
  role?: string
  page?: number
  page_size?: number
  keyword?: string
}

export interface AuditTrailQueryParams {
  order_id?: string
  role?: string
  action?: string
  start_date?: string
  end_date?: string
  page?: number
  page_size?: number
}
