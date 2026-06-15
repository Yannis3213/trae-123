export type UserRole = 'clerk' | 'supervisor' | 'reviewer';

export type DocStatus = 'pending' | 'accepted' | 'verified';

export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  created_at: string;
}

export interface OfficialDocument {
  id: number;
  doc_no: string;
  title: string;
  doc_type: string;
  applicant: string;
  patent_no: string;
  status: DocStatus;
  priority: string;
  due_date: string;
  import_batch_id: number;
  import_source: string;
  registered_by: number;
  registered_at: string;
  accepted_by: number;
  accepted_at: string;
  verified_by: number;
  verified_at: string;
  exception_reason: string;
  is_overdue: boolean;
  correction_count: number;
  remark: string;
  created_at: string;
  updated_at: string;
}

export interface DocEvidence {
  id: number;
  doc_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: number;
  uploaded_at: string;
}

export interface ImportBatch {
  id: number;
  batch_no: string;
  file_name: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  imported_by: number;
  imported_at: string;
  status: string;
}

export interface ImportRecord {
  id: number;
  batch_id: number;
  row_number: number;
  doc_no: string;
  title: string;
  status: string;
  fail_reason: string;
  is_duplicate: boolean;
  doc_id: number;
}

export interface AuditLog {
  id: number;
  doc_id: number;
  action: string;
  old_status: string;
  new_status: string;
  user_id: number;
  user_name: string;
  user_role: string;
  remark: string;
  created_at: string;
}

export interface FieldDiff {
  id: number;
  doc_id: number;
  field: string;
  field_cn: string;
  old_value: string;
  new_value: string;
  source: string;
  detected_at: string;
}

export interface ActionReceipt {
  id: number;
  receipt_no: string;
  doc_id: number;
  action: string;
  old_status: string;
  new_status: string;
  handler_id: number;
  handler_name: string;
  handler_role: string;
  summary: string;
  audit_log_id: number;
  created_at: string;
}

export interface ActionResponse {
  status: string;
  message: string;
  old_status: DocStatus;
  new_status: DocStatus;
  receipt: ActionReceipt | null;
  document: OfficialDocument;
  evidences: DocEvidence[];
  audit_logs: AuditLog[];
  field_diffs: FieldDiff[];
  stats: DocStats;
}

export type ActionType = 'accept' | 'verify' | 'correction_request' | 'correction_submit' | 'return_correction';

export interface DocStateChangedDetail {
  action: ActionType;
  document: OfficialDocument;
  evidences: DocEvidence[];
  audit_logs: AuditLog[];
  field_diffs: FieldDiff[];
  receipts: ActionReceipt[];
  stats: DocStats;
  old_status: DocStatus;
  new_status: DocStatus;
  receipt: ActionReceipt | null;
}

export interface DocStats {
  pending_count: number;
  accepted_count: number;
  verified_count: number;
  overdue_count: number;
}

export interface DocListResponse {
  list: OfficialDocument[];
  total: number;
  stats: DocStats;
}

export interface DocDetailResponse {
  document: OfficialDocument;
  evidences: DocEvidence[];
  audit_logs: AuditLog[];
  field_diffs: FieldDiff[];
  receipts: ActionReceipt[];
  stats: DocStats;
}

export const STATUS_MAP: Record<DocStatus, string> = {
  pending: '待接单',
  accepted: '已接单',
  verified: '验收通过',
};

export const ROLE_MAP: Record<UserRole, string> = {
  clerk: '官文处理登记员',
  supervisor: '官文处理审核主管',
  reviewer: '知识产权代理所复核负责人',
};

export const ACTION_MAP: Record<string, string> = {
  register: '登记',
  accept: '接单',
  verify: '验收通过',
  correction_request: '发起补正',
  correction_submit: '提交补正',
  return_correction: '退回补正',
};
