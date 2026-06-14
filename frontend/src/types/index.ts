export type UserRole = 'STORE_MANAGER' | 'QC_SPECIALIST' | 'OPERATIONS_MANAGER';

export type OrderStatus = 'DRAFT' | 'PENDING_SUBMIT' | 'PENDING_VERIFY' | 
                         'VERIFIED' | 'PENDING_REVIEW' | 'ARCHIVED' | 
                         'REJECTED' | 'EXCEPTION';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type ExceptionType = 'MISSING_EVIDENCE' | 'STATUS_CONFLICT' | 'VERSION_EXPIRED' | 
                            'PERMISSION_DENIED' | 'TIME_OUT' | 'DATA_CONFLICT' | 'DUPLICATE_SUBMIT';

export type EvidenceType = 'MENU' | 'PRICE' | 'STORE' | 'OTHER';

export interface AuthToken {
  userId: string;
  username: string;
  role: UserRole;
  name: string;
}

export interface DishOrder {
  id: string;
  order_no: string;
  title: string;
  status: OrderStatus;
  priority: Priority;
  creator_id: string;
  creator_name: string;
  current_handler_id: string;
  current_handler_name: string;
  deadline?: string;
  version: number;
  dish_name?: string;
  dish_category?: string;
  recipe?: string;
  dish_image?: string;
  cost_price?: number;
  sale_price?: number;
  gross_margin?: number;
  promotion_strategy?: string;
  store_scope?: string;
  launch_date?: string;
  sale_period?: string;
  import_batch_id?: string;
  created_at: string;
  updated_at: string;
}

export interface ProcessRecord {
  id: string;
  order_id: string;
  operator_id: string;
  operator_name: string;
  operator_role: UserRole;
  action: string;
  from_status: OrderStatus;
  to_status: OrderStatus;
  remark?: string;
  created_at: string;
}

export interface Attachment {
  id: string;
  order_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  file_path: string;
  evidence_type: EvidenceType;
  uploaded_by: string;
  uploaded_at: string;
}

export interface ExceptionReason {
  id: string;
  order_id: string;
  type: ExceptionType;
  message: string;
  operator_id: string;
  resolved: boolean;
  created_at: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    type: ExceptionType;
    message: string;
  };
}

export interface BatchProcessRequest {
  ids: string[];
  action: 'SUBMIT' | 'VERIFY' | 'REVIEW' | 'REJECT';
  remark?: string;
}

export interface BatchResultItem {
  id: string;
  orderNo: string;
  success: boolean;
  message: string;
  failReason?: 'DUPLICATE_BATCH' | 'DUPLICATE_ORDER' | 'CREATE_ERROR' | string;
  originalIndex?: number;
}

export interface ImportResult {
  batchId: string;
  batchNo: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  results: BatchResultItem[];
  conflictDetails?: string;
  existingBatch?: {
    id: string;
    batchNo: string;
    source: string;
    total_count: number;
    success_count: number;
    fail_count: number;
    imported_by: string;
    created_at: string;
    conflict_details?: any;
  };
}

export interface BatchProcessResult {
  success: BatchResultItem[];
  failed: BatchResultItem[];
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  DRAFT: '草稿',
  PENDING_SUBMIT: '待提交',
  PENDING_VERIFY: '待核验',
  VERIFIED: '核验通过',
  PENDING_REVIEW: '待复核',
  ARCHIVED: '已归档',
  REJECTED: '已退回',
  EXCEPTION: '异常',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  LOW: '低',
  MEDIUM: '中',
  HIGH: '高',
  URGENT: '紧急',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  STORE_MANAGER: '门店店长',
  QC_SPECIALIST: '品控专员',
  OPERATIONS_MANAGER: '营运经理',
};

export const STATUS_COLORS: Record<OrderStatus, string> = {
  DRAFT: '#95a5a6',
  PENDING_SUBMIT: '#f39c12',
  PENDING_VERIFY: '#3498db',
  VERIFIED: '#9b59b6',
  PENDING_REVIEW: '#e67e22',
  ARCHIVED: '#27ae60',
  REJECTED: '#e74c3c',
  EXCEPTION: '#c0392b',
};

export const PRIORITY_COLORS: Record<Priority, string> = {
  LOW: '#95a5a6',
  MEDIUM: '#3498db',
  HIGH: '#e67e22',
  URGENT: '#e74c3c',
};
