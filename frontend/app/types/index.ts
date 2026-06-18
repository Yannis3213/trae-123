export interface User {
  id: string;
  username: string;
  real_name: string;
  role: string;
  created_at: string;
}

export interface MeterReplacementApplication {
  id: string;
  application_no: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  old_meter_no: string;
  new_meter_no?: string;
  meter_type: string;
  replacement_reason: string;
  status: string;
  priority: string;
  deadline: string;
  is_overdue: number;
  applicant_id: string;
  applicant_name: string;
  accepted_by?: string;
  accepted_at?: string;
  construction_team?: string;
  construction_start_at?: string;
  construction_finish_at?: string;
  inspector?: string;
  inspected_at?: string;
  inspection_result?: string;
  remark?: string;
  created_at: string;
  updated_at: string;
}

export interface OperationLog {
  id: string;
  application_id: string;
  operator_id: string;
  operator_name: string;
  operation_type: string;
  from_status?: string;
  to_status?: string;
  remark?: string;
  exception_type?: string;
  exception_reason?: string;
  correction_content?: string;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  content: string;
  is_read: number;
  related_application_id?: string;
  created_at: string;
}

export interface StatisticsData {
  total: number;
  pending_accept: number;
  accepted: number;
  under_construction: number;
  pending_inspection: number;
  completed: number;
  overdue: number;
  urgent: number;
}

export interface ListResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  exception_type?: string;
}

export interface BatchActionRequest {
  ids: string[];
  operator_id: string;
  operator_name: string;
  action: string;
  construction_team?: string;
}

export interface BatchResultItem {
  id: string;
  application_no: string;
  success: boolean;
  error_type?: string;
  error_message?: string;
  log_id?: string;
  batch_id?: string;
  from_status?: string;
  to_status?: string;
  status_summary?: string;
}

export interface BatchActionResponse {
  total: number;
  success_count: number;
  failed_count: number;
  results: BatchResultItem[];
}

export const STATUS_MAP: Record<string, string> = {
  pending_accept: "待受理",
  accepted: "已受理",
  under_construction: "施工中",
  pending_inspection: "待验收",
  completed: "已完成",
  rejected: "已驳回",
};

export const STATUS_CLASS_MAP: Record<string, string> = {
  pending_accept: "badge-pending",
  accepted: "badge-accepted",
  under_construction: "badge-construction",
  pending_inspection: "badge-inspection",
  completed: "badge-completed",
  rejected: "badge-overdue",
};

export const PRIORITY_MAP: Record<string, string> = {
  low: "低",
  normal: "普通",
  high: "高",
  urgent: "紧急",
};

export const PRIORITY_CLASS_MAP: Record<string, string> = {
  low: "badge-normal",
  normal: "badge-normal",
  high: "badge-urgent",
  urgent: "badge-urgent",
};

export const ROLE_MAP: Record<string, string> = {
  admin: "管理员",
  customer_service: "客服专员",
  construction: "施工主管",
  inspector: "验收员",
  operations: "运营管理员",
};

export const EXCEPTION_TYPE_MAP: Record<string, string> = {
  material: "材料问题",
  permission: "权限问题",
  deadline: "时限问题",
  status: "状态问题",
  other: "其他问题",
};

export const OPERATION_TYPE_MAP: Record<string, string> = {
  accept: "受理申请",
  batch_accept: "批量受理",
  dispatch: "派单施工",
  batch_dispatch: "批量派单",
  start_construction: "开始施工",
  finish_construction: "完成施工",
  batch_finish_construction: "批量完工",
  inspect: "验收确认",
  correction: "补正通知",
  exception: "异常记录",
};
