export interface User {
  id: number;
  username: string;
  display_name: string;
  role: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: User;
  token: string;
}

export interface MeterReadingRecord {
  id: number;
  meter_code: string;
  customer_name: string;
  customer_address: string;
  reading_value: number;
  previous_reading: number;
  water_usage: number;
  reading_date: string;
  reading_type: string;
  status: string;
  version: number;
  handler_id: number;
  handler_role: string;
  handler_name: string;
  due_date: string;
  has_all_materials: boolean;
  remark: string;
  created_at: string;
  updated_at: string;
}

export interface CreateRecordRequest {
  meter_code: string;
  customer_name: string;
  customer_address: string;
  reading_value: number;
  previous_reading: number;
  reading_date: string;
  reading_type?: string;
  due_date: string;
  remark?: string;
}

export interface UpdateRecordRequest {
  reading_value?: number;
  previous_reading?: number;
  reading_date?: string;
  reading_type?: string;
  due_date?: string;
  remark?: string;
  has_all_materials?: boolean;
  version: number;
}

export interface ProcessRecordRequest {
  action: string;
  remark?: string;
  version: number;
}

export interface ReturnRecordRequest {
  remark: string;
  version: number;
}

export interface BatchProcessRequest {
  record_ids: number[];
  action: string;
  remark?: string;
}

export interface BatchProcessResult {
  record_id: number;
  success: boolean;
  reason: string;
}

export interface BatchProcessResponse {
  results: BatchProcessResult[];
}

export interface Attachment {
  id: number;
  record_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: number;
  uploaded_at: string;
}

export interface AddAttachmentRequest {
  file_name: string;
  file_type: string;
  file_size?: number;
}

export interface ProcessingRecord {
  id: number;
  record_id: number;
  action: string;
  from_status: string;
  to_status: string;
  handler_id: number;
  handler_name: string;
  handler_role: string;
  remark: string;
  created_at: string;
}

export interface AuditNote {
  id: number;
  record_id: number;
  content: string;
  author_id: number;
  author_name: string;
  author_role: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  record_id: number;
  reason: string;
  created_by: number;
  created_by_name: string;
  created_at: string;
}

export interface RecordDetail {
  record: MeterReadingRecord;
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
  exception_reasons: ExceptionReason[];
}

export interface StatsOverview {
  total: number;
  pending_review: number;
  review_passed: number;
  synchronized: number;
  returned: number;
  overdue: number;
  due_soon: number;
  missing_materials: number;
}

export interface DueWarningItem {
  record: MeterReadingRecord;
  due_status: string;
  handler_name: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}
