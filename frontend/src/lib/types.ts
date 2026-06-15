export type UserRole = 'dept_secretary' | 'quality_doctor' | 'director';

export interface User {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  department?: string;
}

export type EventStatus = 'pending_assign' | 'assigned' | 'visited' | 'returned' | 'archived';

export type EventType = 'adverse' | 'report' | 'rectification';

export type EventLevel = 'general' | 'important' | 'critical';

export type ImportMode = 'add' | 'overwrite' | 'conflict';

export interface EventItem {
  id: string;
  event_no: string;
  patient_name: string;
  patient_id: string;
  department: string;
  event_type: EventType;
  event_level: EventLevel;
  status: EventStatus;
  description: string;
  created_at: string;
  updated_at: string;
  created_by: string;
  assigned_to?: string;
  expected_date?: string;
  is_overdue?: boolean;
  overdue_days?: number;
  missing_materials?: boolean;
  has_conflict?: boolean;
  conflict_reason?: string;
  return_reason?: string;
  attachments?: Attachment[];
  timeline?: TimelineItem[];
}

export interface TimelineItem {
  id: string;
  action: string;
  operator: string;
  operator_role: string;
  timestamp: string;
  remark?: string;
  evidence?: string;
}

export interface Attachment {
  id: string;
  name: string;
  url: string;
  uploaded_at: string;
  uploaded_by: string;
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T;
}

export interface EventListParams {
  page?: number;
  page_size?: number;
  status?: EventStatus;
  department?: string;
  start_date?: string;
  end_date?: string;
  event_type?: EventType;
}

export interface EventListResponse {
  items: EventItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface ImportPreviewResult {
  success: number;
  failed: number;
  conflict: number;
  preview: ImportRecord[];
}

export interface ImportRecord {
  event_no: string;
  status: 'success' | 'failed' | 'conflict';
  message?: string;
  data?: Partial<EventItem>;
}

export interface ImportHistory {
  id: string;
  filename: string;
  imported_at: string;
  imported_by: string;
  total: number;
  success: number;
  failed: number;
  mode: ImportMode;
  records: ImportRecord[];
}

export interface ActionModalProps {
  open: boolean;
  action: string;
  onClose: () => void;
  onConfirm: (data: ActionData) => void;
  event?: EventItem;
}

export interface ActionData {
  remark: string;
  evidence?: string;
  reason?: string;
  abnormalReason?: string;
}

export interface QueueItem {
  id: string;
  name: string;
  count: number;
  items: EventItem[];
}
