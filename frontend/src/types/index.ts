export interface FeedingRecord {
  id: number;
  pond_name: string;
  feeding_date: string;
  feed_type: string;
  feed_quantity: number;
  status: string;
  status_display: string;
  category: string;
  category_display: string;
  current_handler_role: string;
  current_handler_role_display: string;
  current_handler_name: string | null;
  is_urgent: boolean;
  is_overdue: boolean;
  version: number;
  feeding_plan_summary: string;
  execution_summary: string;
  material_summary: string;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  attachments: Attachment[];
  transitions: StateTransition[];
  audit_notes: AuditNote[];
}

export interface Attachment {
  id: number;
  file_name: string;
  file_type: string;
  uploaded_by_name: string | null;
  uploaded_at: string;
}

export interface StateTransition {
  id: number;
  from_status: string;
  to_status: string;
  handler_role: string;
  handler_role_display: string;
  handler_name: string | null;
  note: string;
  created_at: string;
}

export interface AuditNote {
  id: number;
  role: string;
  role_display: string;
  author_name: string | null;
  content: string;
  created_at: string;
}

export interface FeedingRecordList {
  items: FeedingRecord[];
  total: number;
  urgent_count: number;
  overdue_count: number;
}

export interface TransitionResult {
  success: boolean;
  record?: FeedingRecord;
  error?: string;
  error_code?: string;
}

export interface UserInfo {
  id: number;
  username: string;
  role: string;
  role_display: string;
}

export interface FeedingRecordInput {
  pond_name: string;
  feeding_date: string;
  feed_type: string;
  feed_quantity: number;
  category?: string;
  feeding_plan_summary?: string;
  execution_summary?: string;
  material_summary?: string;
  is_urgent?: boolean;
  is_overdue?: boolean;
}
