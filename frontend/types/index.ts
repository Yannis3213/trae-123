export type UserRole =
  | 'registrar'
  | 'auditor'
  | 'reviewer'
  | 'cs'
  | 'dispatcher'
  | 'manager'

export type QuoteStatus =
  | 'pending_review'
  | 'returned'
  | 'audited'
  | 'completed'
  | 'archived'

export type AttachmentType =
  | 'quote_confirm'
  | 'payment'
  | 'invoice'
  | 'warranty'
  | 'other'

export type AbnormalType =
  | 'missing_material'
  | 'overdue'
  | 'state_conflict'
  | 'duplicate_submit'
  | 'version_mismatch'
  | 'evidence_missing'

export interface User {
  id: number
  username: string
  role: UserRole
  name: string
  created_at: string
}

export interface RepairQuote {
  id: string
  quote_no: string
  customer_name: string
  phone: string
  device_type: string
  device_model: string
  fault_desc: string
  estimated_amount: number
  actual_amount: number | null
  status: QuoteStatus
  version: number
  created_by: number
  current_handler: number | null
  is_overdue: boolean
  evidence_checked: boolean
  import_batch_no: string | null
  offline_ledger_no: string | null
  data_source: string
  has_online_conflict: boolean
  need_supplement: boolean
  created_at: string
  updated_at: string
  deadline_at: string | null
  creator?: User | null
  handler?: User | null
  attachments?: QuoteAttachment[]
  processing_records?: ProcessingRecord[]
  audit_notes?: AuditNote[]
  abnormal_reasons?: AbnormalReason[]
  import_batch?: ImportBatch | null
}

export interface QuoteAttachment {
  id: number
  quote_id: string
  type: AttachmentType
  file_name: string
  file_path: string
  file_size: number
  uploaded_by: number
  uploaded_at: string
  uploader?: User | null
}

export interface ProcessingRecord {
  id: number
  quote_id: string
  operator_id: number
  operator_name: string
  operator_role: UserRole
  from_status: QuoteStatus | null
  to_status: QuoteStatus
  action: string
  remark: string
  supplement_reason: string
  return_opinion: string
  previous_handler_result: string
  evidence_check_result: string
  diff_fields?: string[]
  created_at: string
  operator?: User | null
}

export interface AuditNote {
  id: number
  quote_id: string
  operator_id: number
  operator_name: string
  content: string
  created_at: string
  operator?: User | null
}

export interface AbnormalReason {
  id: number
  quote_id: string
  type: AbnormalType
  description: string
  resolved: boolean
  resolved_at: string | null
  created_at: string
}

export interface ImportBatch {
  id: number
  batch_no: string
  file_name: string
  total_count: number
  success_count: number
  fail_count: number
  imported_by: number
  imported_at: string
  source: string
  importer?: User | null
  quotes?: RepairQuote[]
}

export interface RolePermission {
  id: number
  role: UserRole
  can_view: boolean
  can_edit: boolean
  can_audit: boolean
  can_review: boolean
  can_batch_process: boolean
  can_archive: boolean
  created_at: string
  updated_at: string
}

export interface ApiResponse<T = any> {
  code: number
  message: string
  data: T
}

export interface LoginResponse {
  token: string
  user: User
  role: UserRole
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface TransitionRequest {
  to_status: QuoteStatus
  remark?: string
  supplement_reason?: string
  return_opinion?: string
  evidence_ids?: number[]
  version: number
}

export interface BatchItemInput {
  quote_id: string
  version: number
  evidence_ids: number[]
}

export interface BatchTransitionRequest {
  items: BatchItemInput[]
  to_status: QuoteStatus
  remark?: string
  supplement_reason?: string
  return_opinion?: string
}

export interface BatchTransitionResult {
  quote_id: string
  success: boolean
  message: string
}

export interface ImportQuoteItem {
  customer_name: string
  phone: string
  device_type: string
  device_model: string
  fault_desc: string
  estimated_amount: number
  offline_ledger_no: string
}

export interface ImportRequest {
  file_name: string
  source: string
  items: ImportQuoteItem[]
}

export interface ImportItemResult {
  index: number
  offline_ledger_no: string
  success: boolean
  message: string
  diff_fields?: string[]
}

export interface UpdateActualAmountRequest {
  actual_amount: number
  version: number
}
