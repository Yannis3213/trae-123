export interface User {
  id: number;
  username: string;
  real_name: string;
  role: 'registrar' | 'supervisor' | 'reviewer';
  department: string;
  created_at: string;
  updated_at: string;
}

export interface InspectionOrder {
  id: number;
  order_no: string;
  line_name: string;
  inspection_date: string;
  inspector: string;
  status: string;
  current_handler: string;
  due_date: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  inspection_material_count: number;
  exception_count: number;
  rectification_evidence_count: number;
  exception_deadline?: string;
  rectification_deadline?: string;
}

export interface InspectionRecord {
  id: number;
  order_id: number;
  record_type: 'inspection' | 'exception' | 'rectification';
  content: string;
  location?: string;
  abnormal_type?: string;
  abnormal_level?: string;
  reported_at?: string;
  rectification_result?: string;
  rectified_at?: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ExceptionCause {
  id: number;
  record_id: number;
  cause_type: string;
  description: string;
  created_by: string;
  created_at: string;
}

export interface RectificationTracking {
  id: number;
  order_id: number;
  record_id: number;
  tracking_step: string;
  action_description: string;
  operator: string;
  operate_at: string;
  evidence_required: number;
  evidence_provided: number;
  status: string;
  created_at: string;
}

export interface Attachment {
  id: number;
  order_id?: number;
  record_id?: number;
  tracking_id?: number;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  evidence_type?: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessingRecord {
  id: number;
  order_id: number;
  action: string;
  from_status?: string;
  to_status?: string;
  operator: string;
  operate_at: string;
  remark?: string;
  version: number;
}

export interface AuditNote {
  id: number;
  order_id: number;
  note_type: string;
  content: string;
  noted_by: string;
  noted_at: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface ErrorResponse {
  code: string;
  message: string;
  details?: string;
}

export interface OrderListQuery {
  status?: string;
  handler?: string;
  page?: number;
  page_size?: number;
}

export interface OrderListResponse {
  total: number;
  list: InspectionOrder[];
}

export interface OrderDetailResponse {
  order: InspectionOrder;
  records: InspectionRecord[];
  exception_causes: ExceptionCause[];
  trackings: RectificationTracking[];
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
}

export interface OrderCreateRequest {
  line_name: string;
  inspection_date: string;
  inspector: string;
  due_date: string;
}

export interface OrderUpdateRequest {
  id: number;
  version: number;
  line_name: string;
  inspection_date: string;
  inspector: string;
  due_date: string;
}

export interface OrderActionRequest {
  id: number;
  version: number;
  action: string;
  remark?: string;
}

export interface BatchActionItem {
  id: number;
  version: number;
}

export interface BatchActionRequest {
  items: BatchActionItem[];
  action: string;
  remark?: string;
}

export interface BatchResultItem {
  id: number;
  success: boolean;
  message?: string;
  code?: string;
}

export interface BatchActionResponse {
  results: BatchResultItem[];
  success_count: number;
  fail_count: number;
}

export interface RecordCreateRequest {
  order_id: number;
  record_type: 'inspection' | 'exception' | 'rectification';
  content: string;
  location?: string;
  abnormal_type?: string;
  abnormal_level?: string;
}

export interface ExceptionCauseCreateRequest {
  order_id: number;
  record_id: number;
  cause_type: string;
  description: string;
}

export interface RectificationTrackingCreateRequest {
  order_id: number;
  record_id: number;
  tracking_step: string;
  action_description: string;
  evidence_required: number;
}

export interface AttachmentCreateRequest {
  order_id: number;
  record_id?: number;
  tracking_id?: number;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  evidence_type?: string;
}

export interface StatisticsResponse {
  to_confirm: number;
  abnormal: number;
  rechecked: number;
  normal: number;
  near_due: number;
  overdue: number;
}

export interface DeadlineWarningItem {
  id: number;
  order_no: string;
  line_name: string;
  status: string;
  due_date: string;
  warning_level: 'normal' | 'near_due' | 'overdue';
  current_handler: string;
  days_remaining: number;
}

export const STATUS_MAP: Record<string, string> = {
  draft: '草稿',
  pending_review: '待审核',
  reviewing: '审核中',
  pending_confirm: '待确认',
  confirmed: '已确认',
  rejected: '已退回',
  rectifying: '整改中',
  closed: '已归档',
};

export const ROLE_MAP: Record<string, string> = {
  registrar: '线路巡检登记员',
  supervisor: '线路巡检审核主管',
  reviewer: '城市公交公司复核负责人',
};

export const ABNORMAL_LEVEL_MAP: Record<string, string> = {
  minor: '一般',
  major: '较大',
  critical: '重大',
};

export const WARNING_LEVEL_MAP: Record<string, string> = {
  normal: '正常',
  near_due: '临期',
  overdue: '逾期',
};
