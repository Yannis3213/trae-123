export type Role = "window_staff" | "meter_supervisor" | "business_manager"

export const ROLE_LABEL: Record<Role, string> = {
  window_staff: "窗口人员",
  meter_supervisor: "抄表主管",
  business_manager: "营业经理",
}

export type OrderStatus =
  | "draft"
  | "pending_dispatch"
  | "dispatched"
  | "repairing"
  | "repair_completed"
  | "visit_completed"
  | "pending_review"
  | "returned"
  | "archived"

export const STATUS_LABEL: Record<OrderStatus, string> = {
  draft: "草稿",
  pending_dispatch: "待派单",
  dispatched: "已派单",
  repairing: "抢修中",
  repair_completed: "抢修完成",
  visit_completed: "回访完成",
  pending_review: "待复核",
  returned: "已退回",
  archived: "已归档",
}

export const STATUS_COLOR: Record<OrderStatus, string> = {
  draft: "bg-gray-100 text-gray-700 border-gray-300",
  pending_dispatch: "bg-amber-100 text-amber-700 border-amber-300",
  dispatched: "bg-sky-100 text-sky-700 border-sky-300",
  repairing: "bg-blue-100 text-blue-700 border-blue-300",
  repair_completed: "bg-indigo-100 text-indigo-700 border-indigo-300",
  visit_completed: "bg-teal-100 text-teal-700 border-teal-300",
  pending_review: "bg-purple-100 text-purple-700 border-purple-300",
  returned: "bg-red-100 text-red-700 border-red-300",
  archived: "bg-emerald-100 text-emerald-700 border-emerald-300",
}

export type Priority = "low" | "medium" | "high" | "urgent"

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: "低",
  medium: "中",
  high: "高",
  urgent: "紧急",
}

export const PRIORITY_COLOR: Record<Priority, string> = {
  low: "bg-gray-100 text-gray-600",
  medium: "bg-blue-100 text-blue-600",
  high: "bg-orange-100 text-orange-600",
  urgent: "bg-red-100 text-red-700",
}

export type WarningLevel = "normal" | "approaching" | "overdue"

export const WARNING_LABEL: Record<WarningLevel, string> = {
  normal: "正常",
  approaching: "临期",
  overdue: "逾期",
}

export const WARNING_COLOR: Record<WarningLevel, string> = {
  normal: "text-emerald-600",
  approaching: "text-amber-600",
  overdue: "text-red-600",
}

export interface User {
  id: number
  username: string
  full_name: string
  role: Role
  phone?: string
  is_active: boolean
  created_at?: string
}

export interface ReportSection {
  report_source?: string
  user_name?: string
  user_phone?: string
  user_address?: string
  leak_type?: string
  leak_location?: string
  report_desc?: string
  report_time?: string
}

export interface DispatchSection {
  assigned_to_id?: number | null
  dispatch_note?: string
  repair_team?: string
  repair_start_time?: string
  repair_end_time?: string
  repair_result?: string
  repair_materials?: string
  repair_cost?: string
}

export interface VisitSection {
  visit_result?: string
  visit_remark?: string
  visited_at?: string
  user_satisfaction?: number | null
}

export interface Evidence {
  id: number
  order_id: number
  evidence_type: string
  file_name: string
  file_url?: string
  description?: string
  stage?: string
  uploaded_by?: number
  created_at?: string
}

export interface OperationLog {
  id: number
  order_id: number
  operator_id: number
  operator_name?: string
  operation: string
  stage?: string
  old_status?: string
  new_status?: string
  detail?: string
  created_at?: string
}

export interface RepairOrderListItem {
  id: number
  order_no: string
  status: OrderStatus
  priority: Priority
  warning_level?: WarningLevel
  user_name: string
  user_address: string
  user_phone: string
  leak_type?: string
  deadline?: string
  created_at?: string
  updated_at?: string
  created_by_name?: string
  assigned_to_name?: string
  is_overdue: boolean
}

export interface RepairOrderDetail {
  id: number
  order_no: string
  status: OrderStatus
  priority: Priority
  warning_level?: WarningLevel
  deadline?: string
  created_at?: string
  updated_at?: string
  archived_at?: string
  version: number
  abnormal_reason?: string
  return_reason?: string

  report: ReportSection
  dispatch: DispatchSection
  visit: VisitSection

  report_editable: boolean
  dispatch_editable: boolean
  visit_editable: boolean
  review_editable: boolean

  created_by?: User
  assigned_to?: User

  evidences: Evidence[]
  operation_logs: OperationLog[]
  review_note?: string
  reviewed_at?: string

  is_overdue: boolean
}

export interface ListResponse<T> {
  total: number
  items: T[]
}

export interface QueryParams {
  page?: number
  page_size?: number
  keyword?: string
  status?: OrderStatus[]
  priority?: Priority[]
  warning_level?: WarningLevel[]
  assigned_to_id?: number
  created_by_id?: number
  role_queue?: "window" | "meter" | "manager" | "my"
  date_from?: string
  date_to?: string
  deadline_from?: string
  deadline_to?: string
}

export interface DashboardStats {
  total_count: number
  draft_count: number
  pending_review_count: number
  archived_count: number
  overdue_count: number
  approaching_count: number
  my_queue_count: number
  by_priority: Partial<Record<Priority, number>>
  by_status: Partial<Record<OrderStatus, number>>
}

export interface BatchActionReq {
  order_ids: number[]
  action: string
  payload?: Record<string, any>
}

export interface BatchResultItem {
  order_id: number
  success: boolean
  error?: string
  error_type?: "missing_materials" | "overdue" | "returned" | "conflict" | "other"
}

export interface BatchResult {
  total: number
  success_count: number
  failed_count: number
  results: BatchResultItem[]
}

export const ERROR_TYPE_LABEL: Record<Exclude<BatchResultItem["error_type"], undefined>, string> = {
  missing_materials: "缺材料",
  overdue: "逾期",
  returned: "退回",
  conflict: "并发冲突",
  other: "其他",
}
