export interface UserInfo {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  department: string;
  phone: string;
}

export type Role = '招生顾问' | '教务主管' | '校务负责人';

export type OrderStatus =
  | '草稿'
  | '待接单'
  | '已接单'
  | '使用中'
  | '待验收'
  | '验收通过'
  | '已退回'
  | '已拒绝'
  | '已取消'
  | '已逾期';

export type WarningLevel = '正常' | '临期' | '逾期';

export interface Equipment {
  id: number;
  code: string;
  name: string;
  category: string;
  model: string;
  location: string;
  status: string;
  total_quantity: number;
  available_quantity: number;
  description: string;
}

export interface UserBrief {
  id: number;
  full_name: string;
  role: Role;
}

export interface AttachmentResp {
  id: number;
  file_name: string;
  file_url: string;
  file_type: string;
  evidence_type: string;
  uploaded_by?: string;
  uploaded_at: string;
}

export interface ProcessingRecordResp {
  id: number;
  action: string;
  from_status?: OrderStatus;
  to_status?: OrderStatus;
  comment: string;
  version: number;
  processed_at: string;
  operator: UserBrief;
  evidence_required: boolean;
  evidence_provided: boolean;
  rectification_checked: boolean;
  previous_result_checked: boolean;
}

export interface AuditNoteResp {
  id: number;
  note_type: string;
  content: string;
  detail: Record<string, any>;
  created_by: string;
  created_at: string;
}

export interface LossRecordResp {
  id: number;
  equipment_name: string;
  loss_type: string;
  loss_description: string;
  loss_level: string;
  quantity: number;
  estimated_value: number;
  handler_comment: string;
  registered_by?: string;
  registered_at: string;
}

export interface ReservationResp {
  id: number;
  equipment_id: number;
  equipment_name: string;
  reserved_quantity: number;
  reserve_start: string;
  reserve_end: string;
  actual_start?: string;
  actual_end?: string;
  remarks: string;
}

export interface OrderListItem {
  id: number;
  order_no: string;
  title: string;
  borrower_class: string;
  borrower_name: string;
  equipment_name: string;
  quantity: number;
  expected_start: string;
  expected_end: string;
  status: OrderStatus;
  warning_level: WarningLevel;
  version: number;
  created_at: string;
  updated_at: string;
  created_by: UserBrief;
  current_handler?: UserBrief;
  can_handle: boolean;
  available_actions: string[];
}

export interface OrderDetail extends OrderListItem {
  equipment_model: string;
  borrower_phone: string;
  purpose: string;
  evidence_urls: string[];
  rectification_reason: string;
  return_opinion: string;
  acceptance_comment: string;
  is_overdue_pushed: boolean;
  attachments: AttachmentResp[];
  processing_records: ProcessingRecordResp[];
  audit_notes: AuditNoteResp[];
  reservations: ReservationResp[];
  loss_records: LossRecordResp[];
}

export interface OrderCreate {
  title: string;
  borrower_class: string;
  borrower_name: string;
  borrower_phone?: string;
  equipment_name: string;
  equipment_model?: string;
  quantity: number;
  expected_start: string;
  expected_end: string;
  purpose: string;
  evidence_urls?: string[];
  attachments?: AttachmentCreate[];
  reservation_equipment_id?: number;
}

export interface AttachmentCreate {
  file_name: string;
  file_url: string;
  file_type?: string;
  evidence_type?: string;
}

export interface LossRecordCreate {
  equipment_name: string;
  loss_type: string;
  loss_description: string;
  loss_level?: string;
  quantity?: number;
  estimated_value?: number;
  handler_comment?: string;
}

export interface OrderProcessReq {
  action: string;
  version: number;
  comment?: string;
  rectification_reason?: string;
  return_opinion?: string;
  acceptance_comment?: string;
  evidence_urls?: string[];
  attachments?: AttachmentCreate[];
  loss_records?: LossRecordCreate[];
  start_use?: boolean;
  end_use?: boolean;
}

export interface BatchProcessReq {
  action: string;
  order_ids: number[];
  version_map: Record<number, number>;
  comment?: string;
  auto_push_overdue?: boolean;
}

export interface BatchProcessResult {
  order_id: number;
  order_no?: string;
  success: boolean;
  message: string;
  error_code?: string;
}

export interface WarningQueueItem {
  id: number;
  order_no: string;
  title: string;
  borrower_name: string;
  equipment_name: string;
  expected_start: string;
  expected_end: string;
  status: OrderStatus;
  warning_level: WarningLevel;
  days_left: number;
  responsible_name: string;
  responsible_role: string;
  version: number;
  is_overdue_pushed: boolean;
}

export interface DashboardStats {
  total_count: number;
  pending_count: number;
  accepted_count: number;
  passed_count: number;
  overdue_count: number;
  soon_count: number;
  normal_count: number;
  returned_count: number;
}

export interface ListResponse<T> {
  total: number;
  page: number;
  page_size: number;
  items: T[];
}
