export interface User {
  id: string;
  username: string;
  role: '行政经理' | '后勤主管' | '行政专员' | '申请人';
  display_name: string;
  department: string;
}

export type RequestStatus = '待审核' | '审核通过' | '已同步';
export type DeadlineGroup = '正常' | '临期' | '逾期';

export interface OfficeSupply {
  id: string;
  name: string;
  category: string;
  unit: string;
  stock: number;
  min_stock: number;
  spec?: string;
  used_qty?: number;
  request_count?: number;
}

export interface RequestItem {
  id: string;
  request_id: string;
  supply_id: string;
  supply_name: string;
  category: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  stock_deducted: number;
}

export interface Attachment {
  id: string;
  request_id: string;
  file_name: string;
  file_type?: string;
  file_size?: number;
  uploaded_by?: string;
  evidence_type?: string;
}

export interface ProcessingRecord {
  id: string;
  request_id: string;
  action: string;
  from_status?: RequestStatus | null;
  to_status?: RequestStatus | null;
  operator_id: string;
  operator_name: string;
  operator_role: string;
  remark?: string;
  evidence_provided?: string;
  exception_detected?: string;
  version_before: number;
  version_after: number;
  created_at: string;
}

export interface AuditNote {
  id: string;
  request_id: string;
  author_id: string;
  author_name: string;
  author_role: string;
  content: string;
  created_at: string;
}

export interface SupplyRequest {
  id: string;
  request_no: string;
  title: string;
  applicant_id: string;
  applicant_name: string;
  department: string;
  status: RequestStatus;
  current_handler?: string | null;
  current_handler_role?: string | null;
  apply_date: string;
  deadline: string;
  urgent: number;
  total_amount: number;
  purpose?: string;
  materials?: string;
  version: number;
  approver_id?: string;
  approver_name?: string;
  approve_time?: string;
  approve_remark?: string;
  stock_operator_id?: string;
  stock_operator_name?: string;
  stock_sync_time?: string;
  stock_evidence?: string;
  exception_reason?: string | null;
  exception_type?: string | null;
  has_exception: number;
  archived: number;
  archived_by?: string | null;
  archived_at?: string | null;
  deadline_group: DeadlineGroup;
  is_overdue: boolean;
  items?: RequestItem[];
  attachments?: Attachment[];
  records?: ProcessingRecord[];
  notes?: AuditNote[];
}

export interface BatchResultDetail {
  request_id: string;
  request_no: string;
  success: boolean;
  message: string;
  status?: RequestStatus;
  version?: number;
  current_version?: number;
  submitted_version?: number;
  type?: string;
  exception?: { type: string };
}

export interface BatchProcessRequest {
  action: string;
  ids: string[];
  versions?: Record<string, number>;
  remark?: string;
  evidence?: string;
  deadline_reset?: string;
}

export interface BatchResult {
  total: number;
  success: number;
  failed: number;
  details: BatchResultDetail[];
}

export interface DashboardStats {
  status: {
    total: number;
    pending: number;
    approved: number;
    synced: number;
    exceptions: number;
    urgent: number;
  };
  deadline: {
    overdue: number;
    near_deadline: number;
    normal: number;
  };
  my_pending: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message: string;
  type?: string;
  exception?: { type: string; reason: string };
}
