export interface User {
  id: number;
  username: string;
  real_name: string;
  role: string;
  role_name: string;
}

export interface Attachment {
  id: number;
  file_name: string;
  file_type: string;
  file_url: string;
  uploaded_by: string;
  uploaded_by_name: string;
  uploaded_at: string;
  category: string;
}

export interface ProcessingRecord {
  id: number;
  action: string;
  action_name: string;
  operator: string;
  operator_name: string;
  operator_role: string;
  operator_role_name: string;
  from_status: string;
  to_status: string;
  opinion: string;
  remark: string;
  created_at: string;
}

export interface AuditNote {
  id: number;
  note_type: string;
  content: string;
  operator: string;
  operator_name: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  reason_type: string;
  reason: string;
  reported_by: string;
  reported_by_name: string;
  is_resolved: boolean;
  resolved_at: string | null;
  created_at: string;
}

export interface ScheduleRecord {
  id: number;
  record_no: string;
  store_name: string;
  schedule_month: string;
  shift_count: number;
  attendance_count: number;
  status: string;
  status_name: string;
  version: number;
  created_by: string;
  created_by_name: string;
  created_at: string;
  current_handler: string;
  current_handler_name: string;
  deadline: string | null;
  urgency_level: 'normal' | 'warning' | 'overdue';
  updated_at: string;
  group_name: string;
}

export interface ScheduleRecordDetail extends ScheduleRecord {
  shift_evidence: string;
  attendance_evidence: string;
  last_opinion: string;
  last_operator: string;
  last_operator_name: string;
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
  exception_reasons: ExceptionReason[];
}

export interface PaginatedResponse<T> {
  total: number;
  page: number;
  page_size: number;
  items: T[];
}

export interface StatisticsData {
  total: number;
  pending_confirm: number;
  pending_review: number;
  exception: number;
  rechecked: number;
  archived: number;
  overdue: number;
  warning: number;
  normal: number;
}

export interface ModuleStatistics {
  module: string;
  module_name: string;
  pending: number;
  missing: number;
  completed: number;
  my_pending: number;
  total: number;
}

export interface BatchResultItem {
  id: number;
  record_no: string;
  success: boolean;
  message: string;
}

export interface ActionOption {
  action: string;
  action_name: string;
  action_type: string;
  description: string;
  require_opinion: boolean;
  require_reason_type: boolean;
  is_primary: boolean;
}

export interface RecordActionsResponse {
  record_id: number;
  status: string;
  status_name: string;
  current_handler: string;
  current_handler_name: string;
  version: number;
  is_overdue: boolean;
  can_edit: boolean;
  available_actions: ActionOption[];
  missing_fields: string[];
}

export type RecordStatus = 'draft' | 'pending_confirm' | 'pending_review' | 'exception' | 'rechecked' | 'archived';

export type UrgencyLevel = 'normal' | 'warning' | 'overdue';

export const STATUS_LABELS: Record<string, string> = {
  draft: '草稿',
  pending_confirm: '待确认',
  pending_review: '待审核',
  exception: '异常',
  rechecked: '已复查',
  archived: '已归档',
};

export const URGENCY_LABELS: Record<string, string> = {
  normal: '正常',
  warning: '临期',
  overdue: '逾期',
};

export const URGENCY_COLORS: Record<string, string> = {
  normal: '#52c41a',
  warning: '#faad14',
  overdue: '#ff4d4f',
};

export const STATUS_COLORS: Record<string, string> = {
  draft: '#bfbfbf',
  pending_confirm: '#1890ff',
  pending_review: '#722ed1',
  exception: '#ff4d4f',
  rechecked: '#fa8c16',
  archived: '#52c41a',
};
