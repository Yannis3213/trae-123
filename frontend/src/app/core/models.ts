export enum Role {
  SERVICE_ADVISOR = 'service_advisor',
  TECHNICIAN = 'technician',
  SERVICE_MANAGER = 'service_manager'
}

export enum WorkOrderStatus {
  DRAFT = '草稿',
  PENDING_REVIEW = '待复核',
  ARCHIVED = '已归档'
}

export enum Priority {
  LOW = '低',
  MEDIUM = '中',
  HIGH = '高',
  URGENT = '紧急'
}

export enum AbnormalType {
  NORMAL = '顺利办结',
  MATERIAL_SHORTAGE = '缺料',
  OVERTIME = '超时',
  RETURN_FOR_CORRECTION = '退回补正',
  STATUS_CONFLICT = '状态冲突'
}

export enum AppealStatus {
  SUBMITTED = '提交',
  ACCEPTED = '受理',
  REJECTED = '驳回补正',
  RESUBMITTED = '再次提交',
  RESOLVED = '已解决'
}

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  created_at: Date;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface WorkOrder {
  id: number;
  order_no: string;
  status: WorkOrderStatus;
  priority: Priority;
  abnormal_type: AbnormalType;
  abnormal_reason?: string;
  plate_number: string;
  vehicle_model: string;
  customer_name: string;
  customer_phone: string;
  mileage?: number;
  appointment_time?: Date;
  actual_arrival_time?: Date;
  assigned_time?: Date;
  repair_start_time?: Date;
  repair_end_time?: Date;
  delivery_time?: Date;
  follow_up_time?: Date;
  deadline: Date;
  fault_description?: string;
  repair_content?: string;
  parts_used?: string;
  labor_hours: number;
  evidence?: string;
  review_comment?: string;
  follow_up_result?: string;
  created_by_id?: number;
  created_by?: User;
  assigned_to_id?: number;
  assigned_to?: User;
  created_at: Date;
  updated_at: Date;
}

export interface WorkOrderCreate {
  plate_number: string;
  vehicle_model: string;
  customer_name: string;
  customer_phone: string;
  priority: Priority;
  abnormal_type: AbnormalType;
  abnormal_reason?: string;
  mileage?: number;
  appointment_time?: Date;
  actual_arrival_time?: Date;
  assigned_time?: Date;
  repair_start_time?: Date;
  repair_end_time?: Date;
  delivery_time?: Date;
  follow_up_time?: Date;
  deadline: Date;
  fault_description?: string;
  repair_content?: string;
  parts_used?: string;
  labor_hours: number;
  evidence?: string;
  review_comment?: string;
  follow_up_result?: string;
  assigned_to_id?: number;
}

export interface WorkOrderUpdate {
  status?: WorkOrderStatus;
  priority?: Priority;
  abnormal_type?: AbnormalType;
  abnormal_reason?: string;
  plate_number?: string;
  vehicle_model?: string;
  customer_name?: string;
  customer_phone?: string;
  mileage?: number;
  appointment_time?: Date;
  actual_arrival_time?: Date;
  assigned_time?: Date;
  repair_start_time?: Date;
  repair_end_time?: Date;
  delivery_time?: Date;
  follow_up_time?: Date;
  deadline?: Date;
  fault_description?: string;
  repair_content?: string;
  parts_used?: string;
  labor_hours?: number;
  evidence?: string;
  review_comment?: string;
  follow_up_result?: string;
  assigned_to_id?: number;
}

export interface WorkOrderListResponse {
  items: WorkOrder[];
  total: number;
  page: number;
  page_size: number;
}

export interface OperationLog {
  id: number;
  work_order_id: number;
  user: User;
  action: string;
  old_status?: string;
  new_status?: string;
  details?: string;
  created_at: Date;
}

export interface Appeal {
  id: number;
  work_order_id: number;
  user_id: number;
  user: User;
  status: AppealStatus;
  appeal_type: AbnormalType;
  reason: string;
  handler_comment?: string;
  correction_content?: string;
  created_at: Date;
  updated_at: Date;
}

export interface AppealCreate {
  work_order_id: number;
  appeal_type: AbnormalType;
  reason: string;
}

export interface AppealUpdate {
  status?: AppealStatus;
  handler_comment?: string;
  correction_content?: string;
  appeal_type?: AbnormalType;
  reason?: string;
}

export interface Statistics {
  total_orders: number;
  draft_count: number;
  pending_review_count: number;
  archived_count: number;
  normal_count: number;
  abnormal_count: number;
  material_shortage_count: number;
  overtime_count: number;
  return_correction_count: number;
  status_conflict_count: number;
  pending_appeals_count: number;
}
