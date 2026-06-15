export type Role = "enterprise_customer_service" | "engineering_supervisor" | "park_manager";

export type BillStatus =
  | "pending_assign"
  | "assigned"
  | "in_process"
  | "transferred"
  | "materials_missing"
  | "overdue"
  | "returned"
  | "rectified"
  | "reviewed"
  | "visited"
  | "approved"
  | "rejected"
  | "paid"
  | "cancelled";

export type ProcessModule = "meter_reading" | "bill_generation" | "payment_verification";

export type EnergyType = "electricity" | "water" | "gas" | "heat";

export type OperationType =
  | "create"
  | "update"
  | "assign"
  | "transfer"
  | "process"
  | "return"
  | "rectify"
  | "review"
  | "approve"
  | "reject"
  | "visit"
  | "pay"
  | "import"
  | "export"
  | "batch_process"
  | "materials_missing";

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  role_name: string;
  department?: string;
  phone?: string;
  email?: string;
  is_active: boolean;
  created_at: string;
  token?: string;
}

export interface EnergyBill {
  id: number;
  bill_no: string;
  batch_no?: string;
  import_source?: string;
  
  park_name: string;
  building_no?: string;
  floor_no?: string;
  room_no?: string;
  enterprise_name: string;
  
  energy_type: EnergyType;
  energy_type_name: string;
  billing_period: string;
  bill_date?: string;
  due_date?: string;
  
  last_reading?: number;
  current_reading?: number;
  consumption?: number;
  unit_price?: number;
  total_amount?: number;
  penalty_amount?: number;
  paid_amount?: number;
  
  meter_no?: string;
  meter_location?: string;
  reader_name?: string;
  reading_date?: string;
  
  status: BillStatus;
  status_name: string;
  current_module: ProcessModule;
  current_module_name: string;
  
  current_handler?: string;
  assignee?: string;
  assigned_at?: string;
  processed_at?: string;
  
  version: number;
  is_overdue: boolean;
  has_conflict: boolean;
  conflict_note?: string;
  
  processing_opinion?: string;
  audit_remark?: string;
  exception_reason?: string;
  
  created_by?: string;
  created_at: string;
  updated_at?: string;
  updated_by?: string;
  
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_logs: AuditLog[];
}

export interface Attachment {
  id: number;
  bill_id: number;
  file_name: string;
  file_path: string;
  file_size?: number;
  file_type?: string;
  evidence_type?: string;
  uploader?: string;
  description?: string;
  created_at: string;
}

export interface ProcessingRecord {
  id: number;
  bill_id: number;
  operation_type: OperationType;
  operation_type_name: string;
  operator: string;
  operator_role?: Role;
  operator_role_name?: string;
  previous_status?: BillStatus;
  previous_status_name?: string;
  current_status: BillStatus;
  current_status_name: string;
  processing_opinion?: string;
  audit_remark?: string;
  exception_reason?: string;
  deadline?: string;
  responsible_person?: string;
  created_at: string;
}

export interface AuditLog {
  id: number;
  bill_id?: number;
  batch_no?: string;
  operation_type: OperationType;
  operation_type_name: string;
  operator: string;
  operator_role?: Role;
  operator_role_name?: string;
  previous_status?: BillStatus;
  previous_status_name?: string;
  current_status?: BillStatus;
  current_status_name?: string;
  previous_handler?: string;
  current_handler?: string;
  bill_version?: number;
  change_content?: string;
  failure_reason?: string;
  audit_remark?: string;
  ip_address?: string;
  created_at: string;
}

export interface ProcessingRequest {
  bill_id?: number;
  target_status: BillStatus;
  bill_version?: number;
  responsible_person: string;
  deadline: string;
  processing_opinion: string;
  audit_remark?: string;
  exception_reason?: string;
  evidence?: Record<string, any>;
  transfer_to?: string;
}

export interface BatchProcessItem {
  bill_id: number;
  bill_no?: string;
  target_status: BillStatus;
  bill_version?: number;
  evidence?: Record<string, any>;
}

export interface BatchProcessRequest {
  items: BatchProcessItem[];
  processing_opinion: string;
  audit_remark?: string;
  responsible_person: string;
  deadline: string;
}

export interface BatchProcessItemResult {
  bill_id: number;
  bill_no: string;
  success: boolean;
  previous_status?: string;
  current_status?: string;
  reason?: string;
  error_code?: string;
}

export interface BatchProcessResult {
  batch_no: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  items: BatchProcessItemResult[];
  process_time: string;
  operator: string;
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  import_source?: string;
  file_name?: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  conflict_count: number;
  import_time: string;
  importer?: string;
  error_details?: string;
  conflict_details?: string;
  data_time?: string;
  created_at: string;
}

export interface OfflineLedger {
  id: number;
  ledger_no: string;
  batch_no?: string;
  bill_no?: string;
  park_name?: string;
  enterprise_name?: string;
  energy_type?: string;
  energy_type_name?: string;
  billing_period?: string;
  last_reading?: number;
  current_reading?: number;
  consumption?: number;
  total_amount?: number;
  source_type?: string;
  source_note?: string;
  has_diff: boolean;
  diff_field?: string;
  diff_value?: string;
  imported_at: string;
  data_time?: string;
}

export interface FilterParams {
  status?: string;
  energy_type?: string;
  park_name?: string;
  enterprise_name?: string;
  billing_period?: string;
  current_module?: string;
  bill_no?: string;
  batch_no?: string;
  is_overdue?: boolean;
  has_conflict?: boolean;
  current_handler?: string;
  keyword?: string;
  start_date?: string;
  end_date?: string;
}

export interface PaginationParams {
  page?: number;
  page_size?: number;
}

export interface BillListResponse {
  items: EnergyBill[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  statistics: {
    total_count: number;
    total_amount: number;
    status_distribution: Record<string, { name: string; count: number }>;
    module_distribution: Record<string, { name: string; count: number }>;
    overdue_count: number;
    conflict_count: number;
  };
}

export interface AuditLogListResponse {
  items: AuditLog[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ProcessingRecordListResponse {
  items: ProcessingRecord[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface QueueStatistics {
  total: number;
  pending_assign: number;
  transferred: number;
  visited: number;
  overdue: number;
  conflict: number;
  my_todo: number;
  my_processing: number;
  reviewed: number;
  approved: number;
  materials_missing: number;
}

export interface QueueTabItem {
  tab_key: string;
  tab_label: string;
  count: number;
}

export interface QueueResponse {
  items: EnergyBill[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  active_tab: string;
  tabs: QueueTabItem[];
  statistics: QueueStatistics;
}

export interface ExportResponse {
  filename: string;
  download_url: string;
  total_count: number;
  data_time: string;
  filters?: string;
  exporter?: string;
}

export const ROLE_NAMES: Record<Role, string> = {
  enterprise_customer_service: "企业客服",
  engineering_supervisor: "工程主管",
  park_manager: "园区经理",
};

export const STATUS_NAMES: Record<BillStatus, string> = {
  pending_assign: "待分派",
  assigned: "已分派",
  in_process: "处理中",
  transferred: "已转办",
  materials_missing: "缺材料",
  overdue: "已逾期",
  returned: "已退回",
  rectified: "已补正",
  reviewed: "已复核",
  visited: "已回访",
  approved: "已通过",
  rejected: "已驳回",
  paid: "已缴费",
  cancelled: "已取消",
};

export const MODULE_NAMES: Record<ProcessModule, string> = {
  meter_reading: "能耗抄表",
  bill_generation: "账单生成",
  payment_verification: "缴费核销",
};

export const ENERGY_TYPE_NAMES: Record<EnergyType, string> = {
  electricity: "电费",
  water: "水费",
  gas: "燃气费",
  heat: "供暖费",
};

export const OPERATION_NAMES: Record<OperationType, string> = {
  create: "创建",
  update: "更新",
  assign: "分派",
  transfer: "转办",
  process: "处理",
  return: "退回",
  rectify: "补正",
  review: "复核",
  approve: "通过",
  reject: "驳回",
  visit: "回访",
  pay: "缴费",
  import: "导入",
  export: "导出",
  batch_process: "批量处理",
  materials_missing: "缺材料",
};

export const STATUS_COLORS: Record<BillStatus, string> = {
  pending_assign: "bg-yellow-100 text-yellow-700",
  assigned: "bg-blue-100 text-blue-700",
  in_process: "bg-cyan-100 text-cyan-700",
  transferred: "bg-purple-100 text-purple-700",
  materials_missing: "bg-red-100 text-red-700",
  overdue: "bg-red-100 text-red-700",
  returned: "bg-orange-100 text-orange-700",
  rectified: "bg-green-100 text-green-700",
  reviewed: "bg-indigo-100 text-indigo-700",
  visited: "bg-blue-100 text-blue-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  paid: "bg-green-100 text-green-700",
  cancelled: "bg-gray-100 text-gray-700",
};
