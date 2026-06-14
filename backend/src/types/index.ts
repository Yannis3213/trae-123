export type UserRole = 'STORE_MANAGER' | 'QC_SPECIALIST' | 'OPERATIONS_MANAGER';

export type OrderStatus = 'DRAFT' | 'PENDING_SUBMIT' | 'PENDING_VERIFY' | 
                         'VERIFIED' | 'PENDING_REVIEW' | 'ARCHIVED' | 
                         'REJECTED' | 'EXCEPTION';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type ExceptionType = 'MISSING_EVIDENCE' | 'STATUS_CONFLICT' | 'VERSION_EXPIRED' | 
                            'PERMISSION_DENIED' | 'TIME_OUT' | 'DATA_CONFLICT' | 'DUPLICATE_SUBMIT';

export type EvidenceType = 'MENU' | 'PRICE' | 'STORE' | 'OTHER';

export interface User {
  id: string;
  username: string;
  password: string;
  role: UserRole;
  name: string;
  store?: string;
  created_at: string;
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

export interface ExceptionReason {
  id: string;
  order_id: string;
  type: ExceptionType;
  message: string;
  operator_id: string;
  resolved: boolean;
  created_at: string;
}

export interface ImportBatch {
  id: string;
  batch_no: string;
  source: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  imported_by: string;
  conflict_details?: string;
  created_at: string;
}

export interface AuthToken {
  userId: string;
  username: string;
  role: UserRole;
  name: string;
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
}

export interface BatchProcessResult {
  success: BatchResultItem[];
  failed: BatchResultItem[];
}
