export enum UserRole {
  Registrar = "registrar",
  Auditor = "auditor",
  Reviewer = "reviewer",
}

export enum ReceivableStatus {
  PendingCorrection = "pending_correction",
  UnderReview = "under_review",
  Completed = "completed",
}

export interface UserInfo {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  role_display: string;
}

export interface Receivable {
  id: string;
  receivable_no: string;
  customer_name: string;
  customer_id: string;
  amount: number;
  currency: string;
  due_date: string;
  contract_no: string;
  invoice_no: string;
  status: ReceivableStatus;
  current_handler: string;
  version: number;
  created_at: string;
  updated_at: string;
  remark?: string | null;
  correction_reason?: string | null;
  receivable_type: string;
  business_unit: string;
}

export interface AuditTrail {
  id: string;
  receivable_id: string;
  action: string;
  from_status?: string | null;
  to_status?: string | null;
  operator_id: string;
  operator_name: string;
  operator_role: string;
  remark?: string | null;
  created_at: string;
  batch_id?: string | null;
}

export interface BatchImport {
  id: string;
  batch_no: string;
  operator_id: string;
  operator_name: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  created_at: string;
  file_name: string;
}

export interface BatchItem {
  id: string;
  batch_id: string;
  row_index: number;
  receivable_id?: string | null;
  status: "success" | "fail";
  error_message?: string | null;
  raw_data: string;
  created_at: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface StatisticsResponse {
  total_count: number;
  pending_correction_count: number;
  under_review_count: number;
  completed_count: number;
  total_amount: number;
  pending_correction_amount: number;
  under_review_amount: number;
  completed_amount: number;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

export interface StatusUpdateRequest {
  status: ReceivableStatus;
  remark?: string;
  correction_reason?: string;
}

export interface BatchStatusUpdateRequest {
  ids: string[];
  status: ReceivableStatus;
  remark?: string;
  correction_reason?: string;
}

export interface BatchStatusUpdateFailedItem {
  id: string;
  receivable_no?: string;
  customer_name?: string;
  error: string;
  error_code: string;
}

export interface BatchStatusUpdateResponse {
  success_count: number;
  failed_count: number;
  failed_items: BatchStatusUpdateFailedItem[];
}

export interface StatusTransitionInfo {
  from_status: ReceivableStatus;
  to_status: ReceivableStatus;
  action_name: string;
}

export interface PermissionInfoResponse {
  viewable_statuses: ReceivableStatus[];
  allowed_actions: StatusTransitionInfo[];
  can_create: boolean;
  can_batch_import: boolean;
  can_batch_update: boolean;
}

export interface BatchImportItem {
  receivable_no?: string;
  customer_name: string;
  customer_id?: string;
  amount: number;
  currency?: string;
  due_date: string;
  contract_no?: string;
  invoice_no?: string;
  receivable_type?: string;
  business_unit?: string;
  remark?: string;
}

export interface BatchImportRequest {
  items: BatchImportItem[];
  file_name?: string;
}

export const STATUS_DISPLAY: Record<ReceivableStatus, string> = {
  pending_correction: "待补正",
  under_review: "复核中",
  completed: "办结",
};

export const ROLE_DISPLAY: Record<UserRole, string> = {
  registrar: "应收确权登记员",
  auditor: "应收确权审核主管",
  reviewer: "供应链金融平台复核负责人",
};
