export interface LoginRequest {
  username: string
  password: string
}

export interface LoginResponse {
  token: string
  role: 'registrar' | 'auditor' | 'reviewer' | 'city_manager'
  display_name: string
  user_id: string
}

export interface GroupOrder {
  id: string
  order_no: string
  product_name: string
  quantity: number
  unit_price: number
  total_amount: number
  community_name: string
  leader_name: string
  leader_phone: string
  status: 'pending' | 'approved' | 'synced'
  created_by: string
  created_at: string
  updated_at: string
  has_correction: boolean
  exception_reason: string | null
  is_correctable: boolean
}

export interface Correction {
  id: string
  order_id: string
  field_name: string
  original_value: string
  corrected_value: string
  corrected_by: string
  corrected_at: string
  reason: string
}

export interface ProcessRecord {
  id: string
  order_id: string
  action: string
  actor: string
  actor_role: string
  performed_at: string
  remark: string
}

export interface Attachment {
  id: string
  order_id: string
  file_name: string
  file_path: string
  uploaded_by: string
  uploaded_at: string
}

export interface AuditNote {
  id: string
  order_id: string
  content: string
  created_by: string
  created_at: string
}

export interface ExceptionReason {
  id: string
  order_id: string
  reason_type: 'missing_evidence' | 'overdue' | 'returned_correction' | 'status_conflict'
  description: string
  created_by: string
  created_at: string
}

export interface GroupOrderDetail extends GroupOrder {
  corrections: Correction[]
  process_records: ProcessRecord[]
  attachments: Attachment[]
  audit_notes: AuditNote[]
  exception_reasons: ExceptionReason[]
}

export interface UserInfo {
  id: string
  username: string
  role: 'registrar' | 'auditor' | 'reviewer' | 'city_manager'
  display_name: string
}

export const STATUS_MAP: Record<string, string> = {
  pending: '待审核',
  approved: '审核通过',
  synced: '已同步',
}

export const EXCEPTION_MAP: Record<string, string> = {
  missing_evidence: '缺证据',
  overdue: '逾期',
  returned_correction: '退回补正',
  status_conflict: '状态冲突',
}

export const ROLE_MAP: Record<string, string> = {
  registrar: '团购登记员',
  auditor: '团购审核主管',
  reviewer: '复核负责人',
  city_manager: '城市经理',
  leader_operator: '团长运营',
  fulfillment_specialist: '履约专员',
}

export const FIELD_MAP: Record<string, string> = {
  product_name: '商品名称',
  quantity: '数量',
  unit_price: '单价',
  total_amount: '总金额',
  community_name: '社区名称',
  leader_name: '团长姓名',
  leader_phone: '团长电话',
}
