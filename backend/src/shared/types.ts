export type UserRole = 'advisor' | 'compliance' | 'manager';

export type CheckStatus = 'pending_correction' | 'under_review' | 'completed';

export type AttachmentCategory =
  | 'abnormal_material'
  | 'registration_evidence'
  | 'review_evidence'
  | 'confirm_evidence';

export type ProcessingAction =
  | 'create'
  | 'submit'
  | 'review_pass'
  | 'review_reject'
  | 'confirm_pass'
  | 'confirm_reject'
  | 'return'
  | 'abnormal_stop';

export type AbnormalReasonCategory =
  | 'missing_material'
  | 'timeout'
  | 'missing_evidence'
  | 'status_conflict'
  | 'version_conflict'
  | 'wrong_role'
  | 'wrong_handler';

export interface UserRow {
  id: string;
  username: string;
  password: string;
  name: string;
  role: UserRole;
}

export interface CheckRow {
  id: string;
  abnormal_trade_id: string;
  abnormal_type: string;
  customer_name: string;
  customer_code: string;
  trade_detail: string;
  trade_time: string;
  abnormal_amount: number;
  status: CheckStatus;
  current_handler_id: string;
  current_handler_role: UserRole;
  version: number;
  deadline: string;
  check_conclusion: string | null;
  supplementary_materials: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  review_opinion: string | null;
  review_passed: number | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  confirm_opinion: string | null;
  confirm_passed: number | null;
  confirmed_at: string | null;
  confirmed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttachmentRow {
  id: string;
  check_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  file_path: string;
  category: AttachmentCategory;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessingRecordRow {
  id: string;
  check_id: string;
  action: ProcessingAction;
  operator_id: string;
  operator_role: UserRole;
  remark: string;
  created_at: string;
}

export interface AbnormalReasonRow {
  id: string;
  check_id: string;
  reason: string;
  category: AbnormalReasonCategory;
  created_at: string;
}

export interface LedgerBatchRow {
  id: string;
  batch_no: string;
  source: string;
  imported_at: string;
  record_count: number;
  conflict_count: number;
  difference_count: number;
}

export interface LedgerMappingRow {
  id: string;
  check_id: string;
  batch_id: string;
  offline_data: string;
  difference_note: string | null;
}

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  token: string;
}

export const STATUS_TRANSITIONS: Record<CheckStatus, UserRole[]> = {
  pending_correction: ['advisor'],
  under_review: ['compliance'],
  completed: ['manager'],
};

export const ACTION_REQUIRED_STATUS: Record<string, CheckStatus> = {
  submit: 'pending_correction',
  review_pass: 'under_review',
  review_reject: 'under_review',
  confirm_pass: 'under_review',
  confirm_reject: 'under_review',
  return: 'under_review',
};

export const ACTION_REQUIRED_ROLE: Record<string, UserRole | UserRole[]> = {
  submit: 'advisor',
  review_pass: 'compliance',
  review_reject: 'compliance',
  confirm_pass: 'manager',
  confirm_reject: 'manager',
  return: ['compliance', 'manager'],
};
