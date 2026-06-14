export interface User {
  id: number;
  username: string;
  real_name: string;
  role: string;
  role_name: string;
  department?: string;
  phone?: string;
  email?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  detail?: string;
  extra?: any;
  code?: number;
}

export interface PaginationParams {
  page?: number;
  page_size?: number;
}

export interface PaginatedResponse {
  items: any[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface PaginationResponse<T> {
  data: {
    items: T[];
    total: number;
    page: number;
    page_size: number;
    total_pages: number;
  };
}

export interface Attachment {
  id: number;
  appointment_id: number;
  file_name: string;
  file_path: string;
  file_type?: string;
  file_size?: number;
  evidence_type: string;
  evidence_type_name: string;
  uploader_id?: number;
  uploaded_at?: string;
  is_required: boolean;
  is_valid: boolean;
}

export interface ProcessingRecord {
  id: number;
  appointment_id: number;
  operation: string;
  from_status?: string;
  from_status_name?: string;
  to_status: string;
  to_status_name: string;
  handler_id: number;
  handler_role: string;
  handler_role_name: string;
  handler_name: string;
  remark?: string;
  evidence?: any;
  version: number;
  created_at: string;
}

export interface AuditRemark {
  id: number;
  appointment_id: number;
  remark: string;
  status_label: string;
  operator_id?: number;
  operator_name?: string;
  operator_role?: string;
  operator_role_name?: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  appointment_id: number;
  exception_type: string;
  exception_type_name: string;
  reason: string;
  correction_advice?: string;
  requester_role?: string;
  reporter_id?: number;
  reporter_name?: string;
  reporter_role?: string;
  reporter_role_name?: string;
  is_resolved: boolean;
  resolved_at?: string;
  resolved_by?: number;
  created_at: string;
}

export interface VisitorAppointment {
  id: number;
  appointment_no: string;
  batch_no?: string;
  import_source?: string;
  visitor_name: string;
  visitor_phone: string;
  visitor_id_card?: string;
  visitor_company?: string;
  host_department: string;
  host_name: string;
  host_phone: string;
  visit_date: string;
  visit_start_time: string;
  visit_end_time: string;
  visit_reason: string;
  visit_area?: string;
  visitor_count: number;
  vehicle_info?: string;
  carry_items?: string;
  status: string;
  status_name: string;
  version: number;
  is_overdue: boolean;
  reception_confirm_status: string;
  departure_archive_status: string;
  deadline?: string;
  current_handler_role?: string;
  current_handler_role_name?: string;
  current_handler_id?: number;
  created_by: number;
  created_at: string;
  updated_at?: string;
  attachments: Attachment[];
  processing_records?: ProcessingRecord[];
  audit_remarks?: AuditRemark[];
  exception_reasons?: ExceptionReason[];
}

export interface StateTransitionRequest {
  target_status: string;
  operation: string;
  remark?: string;
  evidence?: any;
  evidence_types?: string[];
  version?: number;
}

export interface AuditRemarkRequest {
  remark: string;
  status_label: string;
}

export interface BatchProcessRequest {
  appointment_ids: number[];
  operation: string;
  target_status: string;
  remark?: string;
  evidence?: any;
  evidence_types?: string[];
}

export interface BatchProcessResult {
  appointment_id: number;
  appointment_no?: string;
  visitor_name?: string;
  success: boolean;
  error?: string;
  error_detail?: any;
  new_status?: string;
  new_status_name?: string;
}

export interface BatchProcessResponse {
  success: boolean;
  total_count: number;
  success_count: number;
  failed_count: number;
  results: BatchProcessResult[];
}

export interface BatchImportResponse {
  success: boolean;
  message?: string;
  batch_no?: string;
  total_count: number;
  success_count: number;
  failed_count: number;
  created_appointments?: string[];
  results?: any[];
}

export interface VisitorLedger {
  id: number;
  appointment_id: number;
  appointment_no: string;
  visitor_name: string;
  visitor_phone: string;
  host_department?: string;
  visit_date?: string;
  visit_reason?: string;
  final_status?: string;
  final_status_name?: string;
  processing_result?: string;
  reception_confirm_status?: string;
  departure_archive_status?: string;
  batch_no?: string;
  import_source?: string;
  created_at: string;
  updated_at?: string;
}

export interface StatisticsResponse {
  total: number;
  draft: number;
  pending_review: number;
  under_review: number;
  pending_final_review: number;
  approved: number;
  rejected: number;
  returned_for_correction: number;
  departure_archived: number;
  overdue: number;
  is_overdue: number;
}

export interface AppointmentFilter {
  status?: string;
  visitor_name?: string;
  visitor_phone?: string;
  host_department?: string;
  host_name?: string;
  visit_date_start?: string;
  visit_date_end?: string;
  batch_no?: string;
  appointment_no?: string;
  reception_confirm_status?: string;
  departure_archive_status?: string;
}

export interface LedgerFilter {
  visitor_name?: string;
  visitor_phone?: string;
  host_department?: string;
  final_status?: string;
  visit_date_start?: string;
  visit_date_end?: string;
  batch_no?: string;
  appointment_no?: string;
  reception_confirm_status?: string;
  departure_archive_status?: string;
  import_source?: string;
}

export interface UploadFile {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  evidence_type: string;
  is_required: boolean;
  progress: number;
  uploaded: boolean;
  error?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  duration?: number;
}

export interface EvidenceTypeConfig {
  type: string;
  name: string;
  required: boolean;
}
