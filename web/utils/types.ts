export type Role = 'community_worker' | 'street_clerk' | 'leader'

export interface User {
  id: string
  name: string
  role: Role
  department: string
  username: string
}

export type EventStatus = 'pending_receipt' | 'abnormal_return' | 'receipt_completed'
export type Priority = 'high' | 'medium' | 'low'

export interface GridEvent {
  id: string
  event_no: string
  title: string
  description: string
  location: string
  grid_code: string
  responsible_person: string
  priority: Priority
  deadline: string
  submitter_id: string
  submitter_name: string
  current_handler_id: string
  current_handler_name: string
  current_handler_role: Role
  status: EventStatus
  result: string
  return_reason: string
  abnormal_tags: string
  attachments: string
  audit_remark: string
  is_overdue: boolean
  created_at: string
  updated_at: string
}

export interface AuditLog {
  id: string
  event_id: string
  action: string
  operator_id: string
  operator_name: string
  operator_role: Role
  old_status: string
  new_status: string
  remark: string
  created_at: string
}

export interface BatchResult {
  event_id: string
  event_no: string
  success: boolean
  message: string
}

export const ROLE_LABEL: Record<Role, string> = {
  community_worker: '社区专干',
  street_clerk: '街道科员',
  leader: '分管领导'
}

export const STATUS_LABEL: Record<EventStatus, string> = {
  pending_receipt: '待签收',
  abnormal_return: '异常回传',
  receipt_completed: '签收完成'
}

export const STATUS_COLOR: Record<EventStatus, string> = {
  pending_receipt: '#f59e0b',
  abnormal_return: '#ef4444',
  receipt_completed: '#10b981'
}

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: '高',
  medium: '中',
  low: '低'
}

export const PRIORITY_COLOR: Record<Priority, string> = {
  high: '#dc2626',
  medium: '#d97706',
  low: '#2563eb'
}
