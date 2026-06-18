export interface User {
  id: number
  username: string
  role: string
  real_name: string
}

export interface BaggageEvent {
  id: number
  event_no: string
  event_type: string
  passenger_name: string
  flight_no: string
  flight_date: string
  baggage_tag?: string
  baggage_description?: string
  responsible_person?: string
  priority: string
  deadline?: string
  current_handler?: string
  current_handler_role?: string
  status: string
  version: number
  abnormal_tags?: string
  attachments?: string
  result?: string
  reject_reason?: string
  audit_remark?: string
  created_at: string
  updated_at: string
  is_overdue: boolean
  queue_type: string
  rollback_queue?: string
  correction_handler?: string
  correction_handler_role?: string
  abnormal_reason?: string
}

export interface AuditTrail {
  id: number
  event_id: number
  event_no: string
  operator: string
  operator_role: string
  action: string
  old_status?: string
  new_status?: string
  remark?: string
  timestamp: string
}

export interface BatchResultItem {
  event_id: number
  event_no: string
  event_version: number
  success: boolean
  fail_reason?: string
  fail_detail?: string
  rollback_queue?: string
  correction_handler?: string
  correction_handler_role?: string
  abnormal_reason?: string
  audit_remark?: string
}

export interface BatchResultResponse {
  id: number
  batch_no: string
  event_id: number
  event_no: string
  event_version: number
  success: boolean
  fail_reason?: string
  fail_detail?: string
  rollback_queue?: string
  correction_handler?: string
  correction_handler_role?: string
  abnormal_reason?: string
  operator: string
  operator_role: string
  audit_remark?: string
  created_at: string
}

export interface BatchHistoryItem {
  batch_no: string
  operator: string
  operator_role: string
  action: string
  total_count: number
  success_count: number
  fail_count: number
  created_at: string
  audit_remark?: string
}

export interface BatchProcessResponse {
  batch_no: string
  total_count: number
  success_count: number
  fail_count: number
  results: BatchResultItem[]
}

export interface Stats {
  total: number
  pending: number
  failed: number
  completed: number
  overdue: number
  queue_type: string
}

export const STATUS_OPTIONS = [
  { value: '待核验', label: '待核验', color: 'orange' },
  { value: '核验失败', label: '核验失败', color: 'red' },
  { value: '核验完成', label: '核验完成', color: 'green' }
]

export const EVENT_TYPE_OPTIONS = [
  { value: '遗失行李', label: '遗失行李' },
  { value: '查找派单', label: '查找派单' },
  { value: '赔付确认', label: '赔付确认' }
]

export const PRIORITY_OPTIONS = [
  { value: '紧急', label: '紧急', color: 'red' },
  { value: '高', label: '高', color: 'orange' },
  { value: '普通', label: '普通', color: 'blue' }
]

export const QUEUE_TYPE_MAP: Record<string, string> = {
  '值机员': '值机员队列',
  '行李主管': '行李主管队列',
  '站点经理': '站点经理队列'
}

export interface BatchProcessItem {
  event_id: number
  version: number
}

export interface BatchProcessRequest {
  items: BatchProcessItem[]
  action: string
  remark?: string
}

export interface StatusUpdateRequest {
  status: string
  version: number
  remark?: string
  reject_reason?: string
  result?: string
}

export interface BaggageEventUpdate {
  result?: string
  reject_reason?: string
  audit_remark?: string
  attachments?: string
  abnormal_tags?: string
}

export const FAIL_REASON_OPTIONS = [
  { value: '缺证据', label: '缺证据' },
  { value: '越权', label: '越权' },
  { value: '旧版本', label: '旧版本' },
  { value: '状态冲突', label: '状态冲突' }
]
