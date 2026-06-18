export interface User {
  id: number;
  username: string;
  name: string;
  role: 'planner' | 'director' | 'manager';
  department?: string;
}

export interface ApiResponse<T = any> {
  code: number;
  message?: string;
  data: T;
  error?: string;
  pagination?: Pagination;
  stats?: Stats;
  enum?: EnumMap;
}

export interface Pagination {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface Stats {
  pending: number;
  approved: number;
  synced: number;
  returned: number;
  overdue: number;
  lack: number;
  conflict: number;
  total: number;
  inspection_count?: number;
  defect_count?: number;
  registration_count?: number;
  lack_material?: number;
}

export interface EnumMap {
  business_lines: Record<string, string>;
  statuses: Record<string, string>;
  roles: Record<string, string>;
}

export type BusinessLine = 'inspection' | 'defect' | 'registration';
export type OrderStatus = 'pending' | 'approved' | 'synced' | 'returned';
export type InspectionResult = 'qualified' | 'unqualified' | 'partial';
export type DefectJudgment = 'confirmed' | 'excluded' | 'pending';

export interface ProcessingStep {
  index: number;
  role: string;
  role_key: string;
  action: string;
  description: string;
  done: boolean;
  timestamp?: string;
  user?: string;
}

export interface InspectionOrder {
  id: number;
  order_no: string;
  business_line: BusinessLine;
  business_line_name: string;
  material_name: string;
  material_code?: string;
  supplier?: string;
  quantity: number;
  unit: string;
  plan_date?: string;
  deadline?: string;
  status: OrderStatus;
  status_name: string;
  inspection_result?: InspectionResult;
  inspection_result_name?: string;
  defect_judgment?: DefectJudgment;
  defect_judgment_name?: string;
  lack_material: number;
  abnormal_reason?: string;
  evidence?: string;
  created_by?: number;
  created_by_name?: string;
  created_by_role?: string;
  current_handler?: number;
  current_handler_name?: string;
  current_handler_role?: string;
  previous_handler_id?: number;
  previous_handler_name?: string;
  previous_handler_role?: string;
  previous_comment?: string;
  audit_remark?: string;
  is_overdue: number;
  is_concurrent_conflict: number;
  conflict_version: number;
  batch_no?: string;
  production_order?: string;
  remark?: string;
  created_at: string;
  updated_at: string;
  audit_trails?: AuditTrail[];
  attachments?: Attachment[];
  processing_steps?: ProcessingStep[];
  can_correct?: boolean;
  can_process?: boolean;
  can_review?: boolean;
}

export interface AuditTrail {
  id: number;
  order_id: number;
  action_type: string;
  old_status?: OrderStatus;
  new_status?: OrderStatus;
  action_user_id?: number;
  action_user_name: string;
  action_user_role?: string;
  comment?: string;
  abnormal_reason?: string;
  correction_detail?: string;
  ip_address?: string;
  created_at: string;
  user_name?: string;
  user_role?: string;
}

export interface Attachment {
  id: number;
  order_id: number;
  file_name: string;
  file_path: string;
  file_size: number;
  file_type?: string;
  upload_user_id?: number;
  upload_user_name?: string;
  stage?: string;
  created_at: string;
}

export interface BatchResult {
  batch_no: string;
  success: Array<{ id: number; order_no: string }>;
  failed: Array<{ id: number; order_no: string; reason: string }>;
  overdue_ids: number[];
}

export interface BatchRecord {
  id: number;
  batch_no: string;
  order_count: number;
  success_count: number;
  fail_count: number;
  fail_details?: string;
  fail_details_parsed?: Array<{ id: number; order_no: string; reason: string }>;
  operator_id?: number;
  operator_name?: string;
  rule_type?: string;
  rule_type_label?: string;
  audit_summary?: string;
  created_at: string;
  failed_orders?: InspectionOrder[];
  success_orders?: InspectionOrder[];
  overdue_block_note?: string;
  role_status_rules?: any;
  fail_count_total?: number;
}

export const ROLE_LABEL: Record<string, string> = {
  planner: '生产计划员',
  director: '车间主任',
  manager: '厂务经理'
};

export const BUSINESS_LABEL: Record<BusinessLine, string> = {
  inspection: '来料检验',
  defect: '不良判定',
  registration: '来料检验单登记'
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: '待审核',
  approved: '审核通过',
  synced: '已同步',
  returned: '已退回'
};

export const STATUS_TAG_CLASS: Record<OrderStatus, string> = {
  pending: 'tag-orange',
  approved: 'tag-blue',
  synced: 'tag-green',
  returned: 'tag-red'
};

export const RESULT_LABEL: Record<InspectionResult, string> = {
  qualified: '合格',
  unqualified: '不合格',
  partial: '部分合格'
};

export const DEFECT_LABEL: Record<DefectJudgment, string> = {
  confirmed: '确认不良',
  excluded: '排除不良',
  pending: '待判定'
};
