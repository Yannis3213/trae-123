export interface User {
  id: string;
  username: string;
  name: string;
  role: '实验助教' | '实验室管理员' | '学院负责人';
  college: string;
}

export type ReservationStatus = '待派发' | '处理中' | '已关闭';

export type RecordSource = '原始记录' | '补录记录';

export interface MaterialItem {
  name: string;
  spec: string;
  quantity: number;
  unit: string;
}

export interface SafetyConfirmation {
  safety_briefing: boolean;
  equipment_check: boolean;
  emergency_kit_check: boolean;
  operator_name: string;
  operator_id: string;
  confirmed_at?: string;
}

export interface ExperimentReservation {
  id: string;
  reservation_no: string;
  course_name: string;
  experiment_name: string;
  lab_room: string;
  class_name: string;
  student_count: number;
  ta_name: string;
  ta_id: string;
  scheduled_date: string;
  scheduled_time_slot: string;
  status: ReservationStatus;
  handler_id?: string;
  handler_name?: string;
  version: number;
  audit_remark?: string;
  created_at: string;
  updated_at: string;
  materials: MaterialItem[];
  safety: SafetyConfirmation;
  experiment_purpose: string;
  experiment_content: string;
  dean_opinion?: string;
  close_reason?: string;
}

export interface ReservationRecord {
  id: string;
  reservation_id: string;
  source: RecordSource;
  submitted_by: string;
  submitted_by_id: string;
  submitted_at: string;
  record_data: Record<string, any>;
  remark?: string;
}

export interface AuditLog {
  id: string;
  reservation_id: string;
  operator_id: string;
  operator_name: string;
  operator_role: string;
  action: string;
  previous_status: string;
  new_status: string;
  failure_reason?: string;
  remark?: string;
  created_at: string;
}

export interface BulkResultItem {
  reservation_id: string;
  reservation_no: string;
  success: boolean;
  message: string;
}

export interface BulkResult {
  total: number;
  success_count: number;
  failure_count: number;
  results: BulkResultItem[];
}

export interface CreateReservationRequest {
  course_name: string;
  experiment_name: string;
  lab_room: string;
  class_name: string;
  student_count: number;
  ta_name: string;
  ta_id: string;
  scheduled_date: string;
  scheduled_time_slot: string;
  materials: MaterialItem[];
  safety: SafetyConfirmation;
  experiment_purpose: string;
  experiment_content: string;
}

export interface UpdateReservationRequest {
  reservation_id: string;
  version: number;
  operator_id: string;
  course_name?: string;
  experiment_name?: string;
  lab_room?: string;
  class_name?: string;
  student_count?: number;
  scheduled_date?: string;
  scheduled_time_slot?: string;
  materials?: MaterialItem[];
  safety?: SafetyConfirmation;
  experiment_purpose?: string;
  experiment_content?: string;
  remark?: string;
}

export interface StatusTransitionRequest {
  reservation_id: string;
  version: number;
  operator_id: string;
  new_status: string;
  remark?: string;
  dean_opinion?: string;
  close_reason?: string;
}

export interface BulkStatusTransitionRequest {
  reservation_ids: string[];
  versions: number[];
  operator_id: string;
  new_status: string;
  remark?: string;
}

export interface SupplementalRecordRequest {
  reservation_id: string;
  operator_id: string;
  record_data: Record<string, any>;
  remark?: string;
}

export interface ExportRequest {
  status_filter?: string;
  date_from?: string;
  date_to?: string;
  keyword?: string;
}
