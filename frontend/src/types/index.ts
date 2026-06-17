export type UserRole = 'service_advisor' | 'technician' | 'aftersales_manager';

export type OrderStatus = 'pending' | 'approved' | 'synced';

export type AttachmentType = 'process' | 'satisfaction' | 'package';

export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
}

export interface ServiceOrder {
  id: number;
  order_no: string;
  plate_number: string;
  owner_name: string;
  owner_phone: string;
  vehicle_model: string;
  mileage: string;
  service_type: string;
  package_name: string;
  status: OrderStatus;
  reminder_id?: string;
  reminder_sent: boolean;
  package_verified: boolean;
  satisfaction_followed: boolean;
  satisfaction_evidence?: string;
  service_date: string;
  source: string;
  batch_id?: number;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface ServiceOrderDetail extends ServiceOrder {
  attachments: Attachment[];
  process_records: ProcessRecord[];
  audit_notes: AuditNote[];
  exception_reasons: ExceptionReason[];
}

export interface Attachment {
  id: number;
  order_id: number;
  type: AttachmentType;
  name: string;
  file_path: string;
  file_size: string;
  uploader: string;
  uploader_role?: string;
  created_at: string;
}

export interface ProcessRecord {
  id: number;
  order_id: number;
  action: string;
  from_status?: string;
  to_status?: string;
  operator: string;
  operator_role: string;
  remark?: string;
  created_at: string;
}

export interface AuditNote {
  id: number;
  order_id: number;
  content: string;
  author: string;
  author_role?: string;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  order_id: number;
  reason: string;
  type: string;
  reporter: string;
  reporter_role?: string;
  created_at: string;
}

export interface OfflineLedger {
  id: number;
  batch_no: string;
  source: string;
  total_count: number;
  success_count: number;
  diff_count: number;
  duplicate_count: number;
  operator: string;
  created_at: string;
}

export interface ImportDiff {
  order_no: string;
  field_name: string;
  old_value: string;
  new_value: string;
}

export interface ImportDuplicate {
  order_no: string;
  duplicate_reason: string;
}

export interface BatchDetailResponse {
  batch_info: OfflineLedger;
  orders: ServiceOrder[];
  diffs: ImportDiff[];
  duplicates: ImportDuplicate[];
}

export interface BatchImportResult {
  batch_no: string;
  total: number;
  success: number;
  duplicate: number;
  diff: number;
  failures: { order_no: string; reason: string }[];
}

export interface PaginatedResponse<T> {
  list: T[];
  total: number;
  page: number;
  page_size: number;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  service_advisor: '服务顾问',
  technician: '维修技师',
  aftersales_manager: '售后经理',
};

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: '待审核',
  approved: '审核通过',
  synced: '已同步',
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: '#f59e0b',
  approved: '#3b82f6',
  synced: '#10b981',
};

export function checkPermission(role: UserRole | undefined, action: string, status: OrderStatus): boolean {
  if (!role) return false;
  const key = `${role}|${action}|${status}`;
  const allowed: Record<string, boolean> = {
    'service_advisor|create|pending': true,
    'service_advisor|create|approved': true,
    'service_advisor|create|synced': true,
    'service_advisor|update|pending': true,
    'service_advisor|update|approved': true,
    'service_advisor|submit|pending': true,
    'service_advisor|correct|pending': true,
    'service_advisor|correct|approved': true,
    'service_advisor|upload_process|pending': true,
    'service_advisor|upload_process|approved': true,
    'service_advisor|upload_satisfaction|pending': true,
    'service_advisor|upload_satisfaction|approved': true,
    'service_advisor|upload_package|pending': true,
    'service_advisor|upload_package|approved': true,

    'technician|verify_pass|pending': true,
    'technician|verify_reject|pending': true,
    'technician|upload_process|pending': true,
    'technician|upload_process|approved': true,
    'technician|upload_package|pending': true,
    'technician|upload_package|approved': true,

    'aftersales_manager|approve_pass|approved': true,
    'aftersales_manager|approve_reject|approved': true,
    'aftersales_manager|upload_process|pending': true,
    'aftersales_manager|upload_process|approved': true,
    'aftersales_manager|upload_package|pending': true,
    'aftersales_manager|upload_package|approved': true,
    'aftersales_manager|upload_satisfaction|approved': true,
    'aftersales_manager|upload_satisfaction|synced': true,
  };
  return allowed[key] === true;
}
