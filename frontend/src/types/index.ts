export interface User {
  id: number;
  username: string;
  role: 'specialist' | 'supervisor' | 'director';
  name: string;
}

export interface EnterpriseServiceOrder {
  id: number;
  order_no: string;
  enterprise_name: string;
  service_type: string;
  description: string;
  status: '待接单' | '已接单' | '验收通过' | '已退回';
  priority: OrderPriority;
  assignee_id: number | null;
  assignee_name: string;
  evidence_files: string;
  exception_reason: string;
  version: number;
  created_by: number;
  creator_name: string;
  created_at: string;
  updated_at: string;
}

export interface OrderAuditTrail {
  id: number;
  order_id: number;
  action: string;
  from_status: string;
  to_status: string;
  operator_id: number;
  operator_name: string;
  reason: string;
  created_at: string;
}

export type OrderPriority = '普通' | '紧急' | '特急';

export interface BatchImport {
  id: number;
  batch_no: string;
  source: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  status: '处理中' | '已完成' | '部分成功';
  imported_by: number;
  importer_name: string;
  created_at: string;
}

export interface BatchImportDetail {
  id: number;
  batch_id: number;
  row_index: number;
  enterprise_name: string;
  service_type: string;
  result: '成功' | '失败';
  fail_reason: string;
  order_id: number | null;
  created_at: string;
  source: string;
  diff_description: string;
  duplicate_order_id: number | null;
  duplicate_order_no: string;
}

export interface OfflineLedger {
  id: number;
  order_id: number;
  batch_no: string;
  source: string;
  original_content: string;
  diff_description: string;
  is_duplicate: boolean;
  duplicate_order_id: number | null;
  created_at: string;
}

export interface PaginatedResponse<T> {
  total: number;
  page: number;
  page_size: number;
  items: T[];
}

export interface StatsResponse {
  status_counts: Record<string, number>;
  total_orders: number;
  today_orders: number;
}

export type RoleLabel = {
  specialist: string;
  supervisor: string;
  director: string;
};

export const ROLE_LABELS: RoleLabel = {
  specialist: '招商专员',
  supervisor: '招商主管',
  director: '园区负责人',
};

export const STATUS_COLORS: Record<string, string> = {
  '待接单': '#e6a23c',
  '已接单': '#409eff',
  '验收通过': '#67c23a',
  '已退回': '#f56c6c',
};

export const PRIORITY_COLORS: Record<string, string> = {
  '普通': '#909399',
  '紧急': '#e6a23c',
  '特急': '#f56c6c',
};
