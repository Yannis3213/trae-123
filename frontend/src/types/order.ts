export type OrderStatus =
  | 'draft'
  | 'submitted'
  | 'reviewing'
  | 'returned'
  | 'resubmitted'
  | 'rechecking'
  | 'archived';

export type ExceptionType = 'material' | 'authority' | 'time' | 'status';

export type SourceType = 'inventory_check' | 'return' | 'damage' | 'transfer' | 'other';

export const OrderStatusLabels: Record<OrderStatus, string> = {
  draft: '待提交',
  submitted: '已提交',
  reviewing: '核验中',
  returned: '已退回',
  resubmitted: '重新提交',
  rechecking: '复核中',
  archived: '已归档',
};

export const OrderStatusColors: Record<OrderStatus, string> = {
  draft: 'bg-gray-100 text-gray-800',
  submitted: 'bg-blue-100 text-blue-800',
  reviewing: 'bg-yellow-100 text-yellow-800',
  returned: 'bg-red-100 text-red-800',
  resubmitted: 'bg-purple-100 text-purple-800',
  rechecking: 'bg-orange-100 text-orange-800',
  archived: 'bg-green-100 text-green-800',
};

export const ExceptionTypeLabels: Record<ExceptionType, string> = {
  material: '材料问题',
  authority: '权限问题',
  time: '时限问题',
  status: '状态问题',
};

export const SourceTypeLabels: Record<SourceType, string> = {
  inventory_check: '库存盘点',
  return: '退货',
  damage: '损耗',
  transfer: '调拨',
  other: '其他',
};

export interface AdjustmentOrder {
  id: number;
  order_no: string;
  title: string;
  description: string | null;
  sku: string;
  quantity: number;
  reason: string;
  source_type: SourceType;
  batch_no: string | null;
  offline_ledger: string | null;
  status: OrderStatus;
  current_handler: string | null;
  created_by: string;
  version: number;
  created_at: string;
  updated_at: string;
  deadline_at: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  archived_at: string | null;
}

export interface OrderListParams {
  page?: number;
  page_size?: number;
  status?: OrderStatus | '';
  keyword?: string;
}

export interface OrderListResponse {
  list: AdjustmentOrder[];
  total: number;
  page: number;
  page_size: number;
}

export interface ExceptionReason {
  id: number;
  order_id: number;
  type: ExceptionType;
  reason: string;
  detail: string | null;
  raised_by: string;
  raised_at: string;
  resolved_at: string | null;
}

export interface ProcessingRecord {
  id: number;
  order_id: number;
  action: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus | null;
  operator: string;
  operator_role: string;
  remark: string | null;
  created_at: string;
}
