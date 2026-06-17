export type Role = 'consultant' | 'leader' | 'admin';

export type Status = 'registered' | 'processing' | 'verified' | 'returned' | 'archived' | 'conflict';

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export type ActionType =
  | 'register'
  | 'process'
  | 'verify'
  | 'return'
  | 'correct'
  | 'archive'
  | 'retry'
  | 'import'
  | 'conflict'
  | 'update_status';

export type BatchAction = 'new' | 'overwrite' | 'conflict' | 'fail';

export type BatchStatus = 'pending' | 'processing' | 'partial' | 'completed' | 'failed';

export interface User {
  id: string;
  username: string;
  password: string;
  role: Role;
  display_name: string;
  created_at: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface ServiceTicket {
  id: string;
  ticket_no: string;
  customer_name: string;
  customer_contact: string;
  service_type: string;
  priority: Priority;
  description: string;
  status: Status;
  evidence: string | null;
  exception_reason: string | null;
  assigned_to: string | null;
  created_by: string | null;
  reviewed_by: string | null;
  registered_at: string;
  processed_at: string | null;
  verified_at: string | null;
  archived_at: string | null;
  due_at: string;
  retry_count: number;
  last_retry_at: string | null;
}

export interface AuditTrail {
  id: string;
  ticket_id: string;
  action: ActionType;
  old_status: string | null;
  new_status: string | null;
  operator_id: string | null;
  operator_name: string;
  remark: string | null;
  evidence: string | null;
  created_at: string;
}

export interface CreateTicketRequest {
  ticket_no: string;
  customer_name: string;
  customer_contact: string;
  service_type: string;
  priority: Priority;
  description: string;
  due_at: string;
  assigned_to?: string;
  created_by?: string;
}

export interface UpdateTicketRequest {
  customer_name?: string;
  customer_contact?: string;
  service_type?: string;
  priority?: Priority;
  description?: string;
  due_at?: string;
  assigned_to?: string;
}

export interface ProcessTicketRequest {
  evidence: string;
  operator_id: string;
}

export interface VerifyTicketRequest {
  remark: string;
  operator_id: string;
}

export interface ReturnTicketRequest {
  exception_reason: string;
  operator_id: string;
}

export interface CorrectTicketRequest {
  remark: string;
  operator_id: string;
  description?: string;
  customer_contact?: string;
}

export interface TicketListParams {
  status?: Status;
  priority?: Priority;
  assigned_to?: string;
}

export interface BatchImportRow {
  ticket_no: string;
  customer_name: string;
  customer_contact: string;
  service_type: string;
  priority: Priority;
  description: string;
  due_at: string;
  assigned_to?: string;
  overwrite?: boolean;
}

export interface BatchImport {
  id: string;
  batch_no: string;
  file_name: string;
  total_count: number;
  success_count: number;
  new_count: number;
  overwrite_count: number;
  conflict_count: number;
  fail_count: number;
  status: BatchStatus;
  imported_by: string | null;
  imported_at: string;
  error_log: string | null;
}

export interface BatchImportItem {
  id: string;
  batch_id: string;
  ticket_no: string;
  row_index: number;
  action: BatchAction;
  status: 'pending' | 'success' | 'failed' | 'retried';
  ticket_id: string | null;
  error_message: string | null;
  retry_count: number;
  last_retry_at: string | null;
  raw_data: string;
  created_at: string;
}

export interface BatchImportRequest {
  file_name: string;
  imported_by: string;
  overwrite: boolean;
  rows: BatchImportRow[];
}

export interface BatchImportResult {
  batch: BatchImport;
  items: BatchImportItem[];
}

export interface RetryBatchRequest {
  overwrite?: boolean;
  operator_id: string;
}
