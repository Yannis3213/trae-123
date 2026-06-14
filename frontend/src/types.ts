export type Role = 'material_staff' | 'quality_engineer' | 'production_manager';

export type InspectionStatus = 'pending_verify' | 'verify_failed' | 'verify_completed' | 'archived';

export type WarningLevel = 'normal' | 'approaching' | 'overdue';

export interface User {
  id: string;
  username: string;
  real_name: string;
  role: Role;
  create_at?: string;
}

export interface Attachment {
  id: string;
  inspection_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  file_url: string;
  uploaded_by: string;
  uploaded_at: string;
  evidence_type: string;
}

export interface ExceptionReason {
  id: string;
  inspection_id: string;
  reason_code: string;
  reason_desc: string;
  category: string;
  reported_by: string;
  reported_at: string;
  resolved: boolean;
  resolved_by?: string;
  resolved_at?: string;
}

export interface AuditRemark {
  id: string;
  inspection_id: string;
  remark: string;
  operator_id: string;
  operator_name: string;
  create_at: string;
}

export interface ProcessRecord {
  id: string;
  inspection_id: string;
  action: string;
  from_status: InspectionStatus;
  to_status: InspectionStatus;
  operator_id: string;
  operator_name: string;
  operator_role: Role;
  process_opinion: string;
  deadline?: string;
  handler_id?: string;
  handler_name?: string;
  create_at: string;
  exception_flag: boolean;
  exception_desc?: string;
}

export interface FirstInspection {
  id: string;
  inspection_no: string;
  material_code: string;
  material_name: string;
  spec: string;
  batch_no: string;
  quantity: number;
  production_line: string;
  work_order_no: string;
  status: InspectionStatus;
  current_handler_id?: string;
  current_handler?: string;
  initiator_id: string;
  initiator_name: string;
  initiate_time: string;
  deadline: string;
  warning_level: WarningLevel;
  version: number;
  inspection_result?: string;
  defect_description?: string;
  is_archived: boolean;
  archived_at?: string;
  create_at: string;
  update_at: string;
  attachments?: Attachment[];
  exceptions?: ExceptionReason[];
  audit_remarks?: AuditRemark[];
  process_records?: ProcessRecord[];
}

export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data?: T;
}

export interface PaginationResult<T> {
  total: number;
  list: T[];
  page: number;
  size: number;
}

export interface ProcessRequest {
  inspection_id: string;
  action: string;
  process_opinion: string;
  audit_remark?: string;
  handler_id?: string;
  deadline?: string;
  exception_desc?: string;
  exception_codes?: string[];
  evidence_ids?: string[];
  version: number;
}

export interface BatchProcessRequest {
  items: ProcessRequest[];
  action?: string;
  common_opinion?: string;
  common_audit_remark?: string;
}

export interface BatchProcessResultItem {
  inspection_id: string;
  inspection_no: string;
  success: boolean;
  message: string;
  error_code?: string;
  error_category?: string;
  status?: InspectionStatus;
  current_handler?: string;
  version?: number;
}

export interface BatchProcessResult {
  success_count: number;
  fail_count: number;
  items: BatchProcessResultItem[];
}

export interface Statistics {
  total: number;
  pending_verify: number;
  verify_failed: number;
  verify_completed: number;
  archived: number;
  overdue: number;
  approaching: number;
  my_pending: number;
}

export const STATUS_LABEL: Record<InspectionStatus, string> = {
  pending_verify: '待核验',
  verify_failed: '核验失败',
  verify_completed: '核验完成',
  archived: '已归档',
};

export const STATUS_COLOR: Record<InspectionStatus, string> = {
  pending_verify: '#faad14',
  verify_failed: '#ff4d4f',
  verify_completed: '#1890ff',
  archived: '#52c41a',
};

export const WARNING_LABEL: Record<WarningLevel, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};

export const WARNING_COLOR: Record<WarningLevel, string> = {
  normal: '#52c41a',
  approaching: '#faad14',
  overdue: '#ff4d4f',
};

export const ROLE_LABEL: Record<Role, string> = {
  material_staff: '物料员',
  quality_engineer: '品质工程师',
  production_manager: '生产经理',
};

export const ACTION_LABEL: Record<string, string> = {
  initiate: '发起登记',
  submit_verify: '提交/重提核验',
  process_verify: '核验通过',
  reject_verify: '核验驳回',
  confirm_archive: '确认归档',
  reject_archive: '退回补正',
  reassign: '转派处理',
};
