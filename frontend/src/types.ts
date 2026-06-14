export interface UserInfo {
  id: number;
  username: string;
  role: 'planner' | 'foreman' | 'manager';
  name: string;
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

export interface InspectionOrder {
  id: number;
  order_no: string;
  title: string;
  description?: string;
  equipment_code: string;
  equipment_name: string;
  priority: 'high' | 'medium' | 'low';
  status: 'pending_dispatch' | 'processing' | 'closed' | 'returned';
  deadline: string;
  responsible_person: string;
  current_handler?: string;
  current_version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  abnormal_tags: string;
  work_type: 'inspection' | 'repair' | 'acceptance';
}

export interface OrderListItem {
  base: InspectionOrder;
  overdue_status: 'normal' | 'urgent' | 'overdue';
  overdue_days: number;
  abnormal_tag_list: string[];
}

export interface OrderListResponse {
  total: number;
  page: number;
  page_size: number;
  items: OrderListItem[];
}

export interface Attachment {
  id: number;
  order_id: number;
  file_name: string;
  file_path: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessingRecord {
  id: number;
  order_id: number;
  order_version: number;
  action: string;
  status_from?: string;
  status_to: string;
  handler_role: string;
  handler_username: string;
  handler_name: string;
  result?: string;
  return_reason?: string;
  correction_reason?: string;
  audit_remark?: string;
  evidence_required: number;
  has_evidence: number;
  abnormal_reason?: string;
  created_at: string;
}

export interface AbnormalLog {
  id: number;
  order_id: number;
  record_id?: number;
  abnormal_type: string;
  description: string;
  evidence_data?: string;
  detected_by?: string;
  detected_at: string;
  resolved: number;
}

export interface InspectionOrderDetail {
  base: InspectionOrder;
  overdue_status: string;
  overdue_days: number;
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  abnormal_logs: AbnormalLog[];
}

export interface ProcessOrderRequest {
  order_id: number;
  current_version: number;
  action: string;
  result?: string;
  return_reason?: string;
  correction_reason?: string;
  audit_remark?: string;
  has_evidence?: boolean;
  evidence_note?: string;
}

export interface BatchProcessRequest {
  actions: ProcessOrderRequest[];
}

export interface BatchResultItem {
  order_id: number;
  order_no: string;
  success: boolean;
  message: string;
  error_code?: string;
}

export interface BatchProcessResponse {
  total: number;
  success_count: number;
  failure_count: number;
  results: BatchResultItem[];
}

export interface StatisticsSummary {
  pending_dispatch: number;
  processing: number;
  closed: number;
  overdue: number;
  urgent: number;
  total: number;
}

export interface CreateOrderRequest {
  title: string;
  description?: string;
  equipment_code: string;
  equipment_name: string;
  priority: string;
  deadline: string;
  responsible_person: string;
  work_type: string;
  abnormal_tags?: string[];
}

export interface SelectedOrderItem {
  id: number;
  order_no: string;
  title: string;
  status: 'pending_dispatch' | 'processing' | 'closed' | 'returned';
  current_version: number;
  current_handler?: string;
  overdue_status: 'normal' | 'urgent' | 'overdue';
}
