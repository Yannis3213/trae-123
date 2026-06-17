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

export interface OperationOutcome {
  id: number;
  parts_order_id: string;
  order_no?: string;
  operation_type: string;
  success: boolean;
  reason_code?: string;
  reason?: string;
  operator: string;
  operator_role: string;
  version_submitted?: number;
  version_current?: number;
  audit_trail_id?: number;
  batch_id?: string;
  created_at: string;
}

export interface LatestOutcomeSummary {
  parts_order_id: string;
  order_no?: string;
  last_failure_code?: string;
  last_failure_reason?: string;
  last_failure_at?: string;
  last_failure_operator?: string;
  last_failure_operation?: string;
  last_batch_id?: string;
  latest_success_at?: string;
  total_count: number;
  success_count: number;
  failure_count: number;
}

export const OUTCOME_REASON_LABELS: Record<string, string> = {
  evidence_insufficient: "📭 证据不足",
  permission_denied: "🚫 越权操作",
  version_conflict: "🔄 旧版本冲突",
  status_conflict: "⚠️ 状态冲突",
  not_found: "❓ 单据不存在",
  db_error: "💾 数据库错误",
  invalid_action: "❌ 无效操作",
};

export const OUTCOME_REASON_FILTERS: { key: string; label: string }[] = [
  { key: "", label: "全部回执" },
  { key: "evidence_insufficient", label: OUTCOME_REASON_LABELS.evidence_insufficient },
  { key: "permission_denied", label: OUTCOME_REASON_LABELS.permission_denied },
  { key: "version_conflict", label: OUTCOME_REASON_LABELS.version_conflict },
  { key: "status_conflict", label: OUTCOME_REASON_LABELS.status_conflict },
  { key: "no_failure", label: "✅ 无失败记录" },
];

export const OUTCOME_TYPE_LABELS: Record<string, string> = {
  correct: "补正更新",
  "status:process": "调度处理",
  "status:complete": "调度完成转复核",
  "status:return": "经理退回补正",
  "status:approve": "经理复核通过",
  "status:complete_review": "经理复核完成",
  "batch:process": "【批量】调度处理",
  "batch:complete": "【批量】调度转复核",
  "batch:return": "【批量】退回补正",
  "batch:approve": "【批量】复核通过",
  "batch:complete_review": "【批量】复核完成",
};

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
