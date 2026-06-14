export type Role = 'warehouse_keeper' | 'temp_control_supervisor' | 'warehouse_manager';

export type OrderStatus = '待派发' | '处理中' | '已关闭';

export type Priority = '高' | '中' | '低';

export type WarningLevel = '正常' | '临期' | '逾期';

export type ProcessingNode = '出库复核' | '装车交接' | '签收回写';

export type ExceptionTag = '缺材料' | '超时逾期' | '退回补正' | '状态冲突' | '温控异常';

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  created_at: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Attachment {
  id: number;
  order_id: number;
  file_name: string;
  file_type?: string;
  file_size?: number;
  is_required: boolean;
  node: ProcessingNode;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ProcessingRecord {
  id: number;
  order_id: number;
  node: ProcessingNode;
  action: string;
  from_status?: OrderStatus;
  to_status?: OrderStatus;
  handler: string;
  handler_role: Role;
  result?: string;
  return_reason?: string;
  processing_result?: string;
  exception_tag?: ExceptionTag;
  created_at: string;
}

export interface AuditRemark {
  id: number;
  order_id: number;
  remark: string;
  created_by: string;
  created_by_role?: Role;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  order_id: number;
  exception_tag: ExceptionTag;
  reason: string;
  node: ProcessingNode;
  reported_by: string;
  created_at: string;
  resolved: boolean;
  resolved_at?: string;
  resolved_by?: string;
  correction_note?: string;
}

export interface ColdChainOutboundOrder {
  id: number;
  order_no: string;
  customer_name: string;
  product_name: string;
  quantity: number;
  temperature_requirement: string;
  priority: Priority;
  status: OrderStatus;
  current_node: ProcessingNode;
  responsible_person: string;
  current_handler?: string;
  deadline: string;
  exception_tag?: ExceptionTag;
  exception_reason?: string;
  version: number;
  created_by: string;
  created_at: string;
  updated_at?: string;
  warning_level: WarningLevel;
}

export interface ColdChainOutboundOrderDetail extends ColdChainOutboundOrder {
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_remarks: AuditRemark[];
  exception_reasons: ExceptionReason[];
}

export interface OrderTransitionRequest {
  order_id: number;
  current_version: number;
  action: string;
  processing_result?: string;
  return_reason?: string;
  to_status?: OrderStatus;
  next_handler?: string;
  exception_tag?: ExceptionTag;
  exception_reason?: string;
  correction_note?: string;
}

export interface BatchProcessingItem {
  order_id: number;
  current_version: number;
  action: string;
  processing_result?: string;
  return_reason?: string;
  to_status?: OrderStatus;
  next_handler?: string;
  exception_tag?: ExceptionTag;
  exception_reason?: string;
  correction_note?: string;
}

export interface BatchProcessingRequest {
  items: BatchProcessingItem[];
}

export interface BatchProcessingResultItem {
  order_id: number;
  order_no: string;
  success: boolean;
  message: string;
  status?: OrderStatus;
  version?: number;
  warning_level?: WarningLevel;
  current_handler?: string | null;
}

export interface BatchProcessingResponse {
  total: number;
  success_count: number;
  failed_count: number;
  results: BatchProcessingResultItem[];
}

export interface StatisticsResponse {
  total: number;
  pending_assignment: number;
  processing: number;
  closed: number;
  normal: number;
  near_expiry: number;
  overdue: number;
  my_pending: number;
}

export interface ListResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ListFilterParams {
  status?: OrderStatus;
  priority?: Priority;
  warning_level?: WarningLevel;
  exception_tag?: ExceptionTag;
  current_node?: ProcessingNode;
  responsible_person?: string;
  current_handler?: string;
  search?: string;
  page?: number;
  page_size?: number;
}

export const RoleLabels: Record<Role, string> = {
  warehouse_keeper: '仓管员',
  temp_control_supervisor: '温控主管',
  warehouse_manager: '仓储经理',
};

export const StatusColors: Record<OrderStatus, string> = {
  '待派发': '#faad14',
  '处理中': '#1890ff',
  '已关闭': '#52c41a',
};

export const WarningLevelColors: Record<WarningLevel, string> = {
  '正常': '#52c41a',
  '临期': '#faad14',
  '逾期': '#ff4d4f',
};

export const PriorityColors: Record<Priority, string> = {
  '高': '#ff4d4f',
  '中': '#faad14',
  '低': '#52c41a',
};

export const ExceptionTagColors: Record<ExceptionTag, string> = {
  '缺材料': '#fa8c16',
  '超时逾期': '#ff4d4f',
  '退回补正': '#eb2f96',
  '状态冲突': '#722ed1',
  '温控异常': '#fa541c',
};

export interface ColdChainOutboundOrderCreate {
  order_no: string;
  customer_name: string;
  product_name: string;
  quantity: number;
  temperature_requirement: string;
  priority: Priority;
  current_node: ProcessingNode;
  responsible_person: string;
  deadline: string;
}

export interface AuditRemarkCreate {
  remark: string;
}
