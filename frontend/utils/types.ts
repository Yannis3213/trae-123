export const API_BASE_URL = "http://127.0.0.1:8009/api/v1";

export interface UserInfo {
  id: number;
  username: string;
  role: "clerk" | "supervisor" | "reviewer";
  real_name: string;
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

export type OrderStatus = "draft" | "submitted" | "returned" | "corrected" | "approved" | "reviewed" | "archived";

export interface ReplenishmentOrder {
  id: number;
  order_no: string;
  batch_no?: string;
  source: string;
  status: OrderStatus;
  total_amount?: number;
  total_quantity?: number;
  overseas_warehouse: string;
  customs_declaration_no?: string;
  remarks?: string;
  created_by: number;
  created_at?: string;
  updated_at?: string;
  submitted_at?: string;
  returned_at?: string;
  corrected_at?: string;
  approved_at?: string;
  reviewed_at?: string;
  archived_at?: string;
}

export interface OrderItem {
  id: number;
  replenishment_order_id: number;
  sku: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  amount: number;
  currency?: string;
  origin_country?: string;
  hs_code?: string;
  weight_per_unit?: number;
  volume_per_unit?: number;
  remarks?: string;
  created_at?: string;
}

export interface OverseasWarehouseInfo {
  id: number;
  replenishment_order_id: number;
  warehouse_code: string;
  warehouse_name: string;
  expected_delivery_date?: string;
  actual_delivery_date?: string;
  logistics_provider?: string;
  tracking_no?: string;
  shipping_method?: string;
  insurance_amount?: number;
  status?: string;
  exception_reason?: string;
  created_at?: string;
  updated_at?: string;
}

export interface CustomsDocument {
  id: number;
  replenishment_order_id: number;
  declaration_no?: string;
  declaration_date?: string;
  customs_broker?: string;
  declaration_type?: string;
  tax_amount?: number;
  duty_amount?: number;
  vat_amount?: number;
  status?: string;
  documents?: string;
  rejection_reason?: string;
  cleared_at?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AuditTrail {
  id: number;
  replenishment_order_id: number;
  operation_type: string;
  old_status?: string;
  new_status: string;
  operator_id: number;
  operator_name: string;
  evidence?: string;
  exception_reason?: string;
  remarks?: string;
  created_at?: string;
}

export interface OrderDetailResponse {
  order: ReplenishmentOrder;
  items: OrderItem[];
  overseas_info?: OverseasWarehouseInfo;
  customs_info?: CustomsDocument;
  audit_trails: AuditTrail[];
  offline_ledger?: OfflineLedger;
}

export interface DashboardStatistics {
  total_orders: number;
  draft_count: number;
  submitted_count: number;
  approved_count: number;
  archived_count: number;
  returned_count: number;
  corrected_count: number;
  reviewed_count: number;
  pending_review_count: number;
  today_import_count: number;
}

export interface BatchImport {
  id: number;
  batch_no: string;
  source: string;
  file_name: string;
  file_size?: number;
  total_count: number;
  success_count: number;
  failed_count: number;
  duplicate_count: number;
  imported_by: number;
  imported_at?: string;
}

export interface ImportError {
  id: number;
  batch_import_id: number;
  row_number: number;
  order_no?: string;
  error_code: string;
  error_message: string;
  field_name?: string;
  field_value?: string;
  created_at?: string;
}

export interface OfflineLedger {
  id: number;
  replenishment_order_id: number;
  batch_no: string;
  source: string;
  original_data: string;
  current_data?: string;
  diff_data?: string;
  is_duplicate: number;
  duplicate_order_no?: string;
  diff_amount?: number;
  diff_quantity?: number;
  version: number;
  created_at?: string;
}

export interface BatchImportResult {
  batch: BatchImport;
  errors: ImportError[];
  success_orders: ReplenishmentOrder[];
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data?: T;
}

export interface AuditTrailRequest {
  operation_type: string;
  evidence?: string;
  exception_reason?: string;
  remarks?: string;
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  draft: "待提交",
  submitted: "待审核",
  returned: "已退回",
  corrected: "已补正",
  approved: "审核通过",
  reviewed: "已复核",
  archived: "已归档",
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  draft: "bg-gray-100 text-gray-800",
  submitted: "bg-blue-100 text-blue-800",
  returned: "bg-red-100 text-red-800",
  corrected: "bg-yellow-100 text-yellow-800",
  approved: "bg-green-100 text-green-800",
  reviewed: "bg-purple-100 text-purple-800",
  archived: "bg-gray-200 text-gray-600",
};

export const ROLE_LABELS: Record<string, string> = {
  clerk: "补货计划登记员",
  supervisor: "补货计划审核主管",
  reviewer: "跨境电商复核负责人",
};

export const OPERATION_LABELS: Record<string, string> = {
  create: "创建",
  batch_import: "批量导入",
  submit: "提交审核",
  return: "退回补正",
  correct: "补正完成",
  approve: "审核通过",
  review: "复核通过",
  archive: "归档",
};
