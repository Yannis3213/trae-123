export type UserRole = "registrant" | "supervisor" | "reviewer" | "case_assistant" | "lawyer" | "director";

export type BillStatus = "pending" | "accepted" | "verified";

export interface User {
  id: number;
  username: string;
  password?: string;
  role: UserRole;
  full_name: string;
  created_at: string;
  role_name: string;
}

export interface Bill {
  id: number;
  bill_no: string;
  batch_no: string;
  source: string;
  client_name: string;
  case_no: string;
  lawyer_name: string;
  amount: number;
  bill_date: string;
  due_date: string;
  status: BillStatus;
  status_name: string;
  registrant_id: number | null;
  supervisor_id: number | null;
  reviewer_id: number | null;
  created_at: string;
  updated_at: string;
  registrant_name?: string;
  supervisor_name?: string;
  reviewer_name?: string;
}

export interface Evidence {
  id: number;
  bill_id: number;
  type: string;
  description: string;
  file_name: string;
  uploaded_by: string;
  uploaded_at: string;
  category: "registration" | "verification" | "review";
  stage: string;
  stage_name: string;
  handler_name: string;
  difference: string;
  audit_remark: string;
}

export interface ExceptionRecord {
  id: number;
  bill_id: number;
  type: string;
  reason: string;
  correction?: string;
  recorded_by: string;
  recorded_at: string;
  category: "registration" | "verification" | "review";
  stage: string;
  stage_name: string;
  handler_name: string;
  difference: string;
  audit_remark: string;
}

export interface AuditLogEntry {
  id: number;
  bill_id: number;
  action: string;
  from_status?: BillStatus;
  to_status?: BillStatus;
  from_status_name?: string;
  to_status_name?: string;
  performed_by: string;
  performed_at: string;
  note?: string;
}

export interface BillStats {
  total_bills: number;
  pending_count: number;
  accepted_count: number;
  verified_count: number;
  total_amount: number;
  exception_count: number;
  evidence_count: number;
  today_count: number;
  my_queue_count: number;
}

export interface BatchImportResult {
  total: number;
  success_count: number;
  failed_count: number;
  duplicate_count: number;
  batch_no: string;
  success_items: Bill[];
  failed_items: Array<{ index: number; bill_no: string; error: string; data?: Record<string, unknown> }>;
  duplicate_items: Array<{ index: number; bill_no: string; error: string }>;
  message: string;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  token: string | null;
}

export interface ApiResponse<T> {
  current_role: UserRole;
  current_role_name: string;
  current_user: User;
  data?: T;
}

export interface BillsResponse extends ApiResponse<Bill[]> {
  bills: Bill[];
}

export interface BillDetailResponse extends ApiResponse<Bill> {
  bill: Bill;
  audits: AuditLogEntry[];
}

export interface StatsResponse extends ApiResponse<BillStats> {
  stats: BillStats;
}

export interface LoginResponse extends ApiResponse<User> {
  token: string;
  user: User;
}

export interface EvidenceResponse extends ApiResponse<Evidence[]> {
  evidence: Evidence[];
}

export interface ExceptionsResponse extends ApiResponse<ExceptionRecord[]> {
  exceptions: ExceptionRecord[];
}

export interface AuditsResponse extends ApiResponse<AuditLogEntry[]> {
  audits: AuditLogEntry[];
}

export interface StatusUpdateResponse extends ApiResponse<Bill> {
  message: string;
  bill: Bill;
}

export interface BatchImportResponse extends ApiResponse<BatchImportResult>, BatchImportResult {
  total: number;
  success_count: number;
  failed_count: number;
  duplicate_count: number;
  batch_no: string;
  success_items: Bill[];
  failed_items: Array<{ index: number; bill_no: string; error: string; data?: Record<string, unknown> }>;
  duplicate_items: Array<{ index: number; bill_no: string; error: string }>;
  message: string;
}
