export interface UserInfo {
  id: string;
  username: string;
  real_name: string;
  role: string;
  branch: string | null;
}

export interface LoginResponse {
  token: string;
  user_id: string;
  username: string;
  real_name: string;
  role: string;
}

export interface AttachmentInfo {
  id: string;
  doc_id: string;
  file_name: string;
  file_type: string | null;
  evidence_type: string | null;
  uploader_id: string;
  uploader_name: string | null;
  uploaded_at: string;
}

export interface AuditLogInfo {
  id: string;
  doc_id: string | null;
  operator_id: string;
  operator_name: string | null;
  action: string;
  from_status: string | null;
  to_status: string | null;
  remark: string | null;
  exception_reason: string | null;
  created_at: string;
}

export interface ActionOption {
  action: string;
  label: string;
  target_display_status: UserVisibleStatus;
  need_evidence: boolean;
}

export interface DocDetail {
  id: string;
  doc_no: string;
  customer_name: string;
  customer_no: string;
  doc_type: string;
  doc_year: number;
  status: string;
  display_status: UserVisibleStatus;
  current_handler: string | null;
  current_handler_name: string | null;
  created_by: string;
  creator_name: string;
  handler_role: string;
  exception_reason: string | null;
  next_action: string | null;
  overdue_flag: number;
  missing_docs: string | null;
  evidence_ids: string | null;
  remark: string | null;
  version: number;
  deadline: string | null;
  created_at: string;
  updated_at: string;
  attachments: AttachmentInfo[];
  audit_logs: AuditLogInfo[];
  allowed_actions: ActionOption[];
}

export interface DocListResponse {
  total: number;
  list: DocDetail[];
}

export interface DashboardSummary {
  pending_confirm: number;
  exception: number;
  reviewed: number;
  overdue: number;
  missing_docs: number;
}

export interface EvidenceDocRef {
  doc_id: string;
  doc_no: string;
  customer_name: string;
  status: string;
  display_status: UserVisibleStatus;
}

export interface EvidenceSummary {
  corporate_docs: number;
  corporate_doc_list: EvidenceDocRef[];
  annual_reminders: number;
  annual_reminder_list: EvidenceDocRef[];
  correction_archives: number;
  correction_archive_list: EvidenceDocRef[];
}

export interface ProcessDocRequest {
  doc_id: string;
  action: string;
  target_status?: string | null;
  target_display_status?: UserVisibleStatus | null;
  exception_reason?: string | null;
  next_action?: string | null;
  missing_docs?: string | null;
  remark?: string | null;
  evidence_ids?: string[] | null;
  version: number;
}

export interface BatchProcessRequest {
  items: ProcessDocRequest[];
}

export interface BatchProcessResultItem {
  doc_id: string;
  doc_no: string;
  success: boolean;
  reason: string | null;
}

export interface BatchProcessResponse {
  total: number;
  success_count: number;
  fail_count: number;
  items: BatchProcessResultItem[];
}

export interface ApiResponse<T> {
  code: number;
  message: string;
  data: T | null;
}

export const USER_VISIBLE_STATUSES = ['待确认', '异常', '已复查'] as const;
export type UserVisibleStatus = typeof USER_VISIBLE_STATUSES[number];

export function mapToUserStatus(internalStatus: string | null | undefined): UserVisibleStatus {
  if (!internalStatus) return '待确认';
  if (internalStatus === '待补录' || internalStatus === '待复核') return '待确认';
  if (internalStatus === '异常') return '异常';
  if (internalStatus === '已复查') return '已复查';
  if (internalStatus === '待确认') return '待确认';
  return '待确认';
}

export function statusClass(status: string | null | undefined): string {
  const s = mapToUserStatus(status);
  if (s === '待确认') return 'status-pending';
  if (s === '异常') return 'status-exception';
  if (s === '已复查') return 'status-reviewed';
  return 'status-pending';
}
