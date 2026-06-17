export type OrderStatus =
  | '草稿'
  | '待补正'
  | '待办理'
  | '待复核'
  | '已归档'
  | '已退回';

export type AfterSaleType = '缺货替换' | '退款申请' | '客服回访';

export type UserRole =
  | '团长运营'
  | '履约专员'
  | '城市经理'
  | '售后登记员'
  | '售后审核主管'
  | '社区团购平台复核负责人';

export interface UserInfo {
  id: number;
  username: string;
  name: string;
  role: UserRole;
}

export interface AfterSaleOrder {
  id: number;
  order_no: string;
  title: string;
  type: AfterSaleType;
  status: OrderStatus;
  community_name: string;
  group_leader: string;
  customer_name: string;
  customer_phone: string;
  amount: string;
  description: string;
  has_customer_service_evidence: boolean;
  customer_service_note: string;
  missing_materials_reason: string;
  current_handler: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  deadline_at: string | null;
  fulfillment_verified: boolean;
  city_manager_confirmed: boolean;
  is_overdue: boolean;
  is_near_deadline: boolean;
  exception_types: string[];
}

export interface AuditTrail {
  id: number;
  order_id: number;
  action: string;
  operator: string;
  operator_role: UserRole;
  remark: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus | null;
  created_at: string;
}

export interface OrderDetailResponse {
  order: AfterSaleOrder;
  audit_trails: AuditTrail[];
}

export interface OrderListResponse {
  items: AfterSaleOrder[];
  total: number;
  overdue_count: number;
  near_deadline_count: number;
}

export interface BatchActionItem {
  id: number;
  version?: number;
}

export interface BatchActionRequest {
  ids?: number[];
  items?: BatchActionItem[];
  remark?: string;
  missing_reason?: string;
}

export interface BatchResultItem {
  id: number;
  success: boolean;
  error_type?: string;
  error_message?: string;
  order_no?: string;
}

export interface BatchResult {
  success_ids: number[];
  failed_ids: number[];
  errors: Array<{ id: number; error: string }>;
  details: BatchResultItem[];
}

export interface ActionRequest {
  remark?: string;
  missing_reason?: string;
  version?: number;
}

export interface AfterSaleOrderCreate {
  title: string;
  type: string;
  community_name: string;
  group_leader: string;
  customer_name: string;
  customer_phone: string;
  amount?: string;
  description?: string;
  has_customer_service_evidence?: boolean;
  customer_service_note?: string;
  missing_materials_reason?: string;
  deadline_at?: string | null;
}

export interface AfterSaleOrderUpdate {
  title?: string;
  type?: string;
  community_name?: string;
  group_leader?: string;
  customer_name?: string;
  customer_phone?: string;
  amount?: string;
  description?: string;
  has_customer_service_evidence?: boolean;
  customer_service_note?: string;
  missing_materials_reason?: string;
  deadline_at?: string | null;
  version?: number;
}
