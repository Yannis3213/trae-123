export type Role = 'registrar' | 'reviewer' | 'archiver';

export type ComplaintStatus = 'draft' | 'submitted' | 'under_review' | 'reviewed' | 'under_archive' | 'archived' | 'returned';

export interface User {
  id: number;
  username: string;
  role: Role;
  display_name: string;
}

export interface Complaint {
  id: number;
  complaint_no: string;
  title: string;
  status: ComplaintStatus;
  assignee_id: number | null;
  creator_id: number;
  deadline: string | null;
  batch_no: string | null;
  source: string | null;
  created_at: string;
  updated_at: string;
  is_overdue: boolean;
}

export interface ComplaintHandling {
  id?: number;
  complaint_id?: number;
  complaint_type: string;
  complaint_content: string;
  occurrence_date: string;
  store_name: string;
  product_name: string;
  customer_name: string;
  customer_contact: string;
  handling_opinion: string;
}

export interface CompensationRegistration {
  id?: number;
  complaint_id?: number;
  compensation_type: string;
  compensation_amount: number | null;
  compensation_reason: string;
  approval_status: string;
  verifier: string;
  verified_at: string;
}

export interface ReturnVisitClosure {
  id?: number;
  complaint_id?: number;
  visit_method: string;
  visit_result: string;
  customer_satisfaction: string;
  closure_evidence: string;
  visited_by: string;
  visited_at: string;
}

export interface AuditTrailEntry {
  id: number;
  complaint_id: number;
  operator_id: number;
  action: string;
  from_status: string | null;
  to_status: string | null;
  opinion: string | null;
  audit_note: string | null;
  created_at: string;
}

export interface TriCheckResult {
  complaint_handling: { complete: boolean; fields: CheckField[] };
  compensation_registration: { complete: boolean; fields: CheckField[] };
  return_visit_closure: { complete: boolean; fields: CheckField[] };
}

export interface CheckField {
  name: string;
  label: string;
  filled: boolean;
}

export interface Attachment {
  id: number;
  complaint_id: number;
  uploader_id: number;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  category: string;
  created_at: string;
}

export interface LoginRequest {
  username: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface ComplaintDetail {
  complaint: Complaint;
  handling: ComplaintHandling | null;
  compensation: CompensationRegistration | null;
  return_visit: ReturnVisitClosure | null;
  attachments: Attachment[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface ImportValidationResult {
  row: number;
  field?: string;
  error_type: string;
  detail: string;
  original_value?: string;
}

export interface StatisticsData {
  total: number;
  by_status: Record<string, number>;
  overdue_count: number;
  return_rate: number;
  failure_reasons: { reason: string; count: number }[];
  blocked_counts: Record<string, number>;
  attachment_stats: { total: number; total_size: number; by_category: Record<string, number> };
}
