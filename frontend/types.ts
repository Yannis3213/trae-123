export interface User {
  id: number;
  username: string;
  role: string;
  display_name: string;
}

export interface PartsOrder {
  id: string;
  order_no: string;
  title: string;
  description?: string;
  status: string;
  current_handler: string;
  owner: string;
  version: number;
  priority: string;
  warning_level: string;
  deadline?: string;
  created_at: string;
  updated_at: string;
  customer_name?: string;
  service_address?: string;
  device_model?: string;
  parts_name?: string;
  parts_quantity: number;
  repair_note?: string;
}

export interface QueueItem {
  id: string;
  order_no: string;
  title: string;
  status: string;
  current_handler: string;
  owner: string;
  warning_level: string;
  priority: string;
  deadline?: string;
  customer_name?: string;
  parts_name?: string;
  overdue_days: number;
}

export interface AuditTrail {
  id: number;
  parts_order_id: string;
  action: string;
  from_status?: string;
  to_status?: string;
  operator: string;
  operator_role: string;
  remark?: string;
  version: number;
  created_at: string;
}

export interface Evidence {
  id: number;
  parts_order_id: string;
  evidence_type: string;
  title: string;
  description?: string;
  url?: string;
  uploaded_by: string;
  created_at: string;
}

export interface BatchProcessItem {
  id: string;
  version: number;
}

export interface BatchResultItem {
  id: string;
  order_no: string;
  success: boolean;
  reason?: string;
  reason_code?: string;
}

export interface BatchProcessResponse {
  total: number;
  success_count: number;
  failed_count: number;
  results: BatchResultItem[];
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message: string;
}

export const ROLE_LABELS: Record<string, string> = {
  customer_service: "客服专员",
  dispatcher: "师傅调度",
  service_manager: "服务经理",
  reviewer: "复核员",
};

export const STATUS_COLORS: Record<string, string> = {
  "待签收": "bg-amber-100 text-amber-800 border-amber-300",
  "异常回传": "bg-rose-100 text-rose-800 border-rose-300",
  "签收完成": "bg-emerald-100 text-emerald-800 border-emerald-300",
};

export const WARNING_COLORS: Record<string, string> = {
  critical: "bg-red-600 text-white",
  high: "bg-orange-500 text-white",
  normal: "bg-sky-500 text-white",
  low: "bg-gray-400 text-white",
};

export const WARNING_LABELS: Record<string, string> = {
  critical: "紧急",
  high: "高",
  normal: "普通",
  low: "低",
};

export const EVIDENCE_TYPE_LABELS: Record<string, string> = {
  parts_application: "备件申请",
  warehouse_outbound: "仓库出库",
  usage_verification: "使用核销",
  repair_photo: "维修照片",
  other: "其他",
};
