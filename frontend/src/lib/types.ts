export type UserRole = '科室秘书' | '质控医生' | '医务部主任';
export type EventStatus = '待分派' | '已转办' | '已回访' | '已退回' | '已归档';
export type EventType = '不良事件' | '事件上报' | '整改追踪';
export type EventLevel = '一般' | '严重' | '重大';
export type ImportMode = '新增' | '覆盖' | '冲突';

export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  department?: string;
}

export interface EventItem {
  id: number;
  event_no: string;
  patient_name: string;
  patient_id: string;
  department: string;
  event_type: EventType;
  event_level: EventLevel;
  event_date: string;
  description: string;
  status: EventStatus;
  created_at: string;
  updated_at: string;
  created_by: number | null;
  current_handler: number | null;
  version: number;
  is_overdue: number;
  is_missing_material: number;
  conflict_flag: number;
  created_by_name: string | null;
  current_handler_name: string | null;
  attachments?: Attachment[];
  processing_records?: ProcessingRecord[];
  audit_notes?: AuditNote[];
  exceptions?: ExceptionReason[];
}

export interface Attachment {
  id: number;
  event_id: number;
  file_name: string;
  file_size: number | null;
  upload_by: number | null;
  upload_at: string;
  upload_by_name: string | null;
}

export interface ProcessingRecord {
  id: number;
  event_id: number;
  action: string;
  operator: number | null;
  operator_role: string | null;
  status_before: string | null;
  status_after: string | null;
  evidence: string | null;
  remark: string | null;
  description: string | null;
  created_at: string;
  operator_name: string | null;
}

export interface AuditNote {
  id: number;
  event_id: number;
  note_type: string;
  content: string;
  author: number | null;
  created_at: string;
  author_name: string | null;
}

export interface ExceptionReason {
  id: number;
  event_id: number;
  exception_type: string;
  reason: string;
  detail: string | null;
  handled: number;
  created_at: string;
  handled_at: string | null;
}

export interface EventListParams {
  page?: number;
  page_size?: number;
  status?: EventStatus;
  department?: string;
  keyword?: string;
}

export interface EventListResponse {
  items: EventItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface ImportRecord {
  id: number;
  import_batch_no: string;
  file_name: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  import_type: string;
  status: string;
  created_at: string;
  retry_count: number;
  fail_details: FailDetail[] | null;
}

export interface FailDetail {
  row: number;
  event_no: string;
  patient_name: string;
  patient_id: string;
  department: string;
  event_type: string;
  event_level: string;
  event_date: string;
  description: string;
  error: string;
}

export interface ActionData {
  remark?: string;
  evidence?: string;
  reason?: string;
  handler_id?: number;
  description?: string;
}

export interface ActionModalProps {
  open: boolean;
  action: string;
  onClose: () => void;
  onConfirm: (data: ActionData) => void;
  event?: EventItem;
}

export interface QueueItem {
  id: string;
  name: string;
  count: number;
  items: EventItem[];
}
