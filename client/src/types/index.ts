export interface User {
  id: number;
  username: string;
  name: string;
  role: 'trading_specialist' | 'risk_manager' | 'account_manager';
  created_at: string;
  updated_at: string;
}

export interface DeviationOrder {
  id: number;
  order_no: string;
  title: string;
  customer_name: string;
  deviation_amount: number;
  deviation_rate: number;
  record_type: string;
  status: string;
  warning_level: string;
  responsible_id: number;
  responsible_name: string;
  due_date: string;
  processing_opinion: string;
  audit_remark: string;
  failure_reason: string;
  batch_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface QueueItem extends DeviationOrder {
  is_overdue: boolean;
}

export interface DeviationAttachment {
  id: number;
  order_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  file_url: string;
  uploader_id: number;
  uploaded_at: string;
}

export interface ProcessingTrajectory {
  id: number;
  order_id: number;
  operator_id: number;
  operator_name: string;
  action: string;
  from_status: string;
  to_status: string;
  remark: string;
  operated_at: string;
}

export interface BatchOperation {
  id: number;
  batch_no: string;
  operator_id: number;
  operator_name: string;
  action: string;
  total_count: number;
  success_count: number;
  fail_count: number;
  created_at: string;
}

export interface BatchResult {
  id: number;
  batch_id: number;
  order_id: number;
  order_no: string;
  success: boolean;
  error_message: string;
  processed_at: string;
}

export interface DeviationWarning {
  id: number;
  order_id: number;
  warning_type: string;
  content: string;
  level: string;
  evidence_url: string;
  created_at: string;
}

export interface ElectricityReview {
  id: number;
  order_id: number;
  customer_name: string;
  review_month: string;
  actual_usage: number;
  forecast_usage: number;
  deviation: number;
  analysis: string;
  evidence_url: string;
  created_at: string;
}

export interface CompensationConfirmation {
  id: number;
  order_id: number;
  customer_name: string;
  compensation_amount: number;
  confirmation_status: string;
  evidence_url: string;
  confirmed_at: string | null;
  created_at: string;
}

export interface ExceptionLog {
  id: number;
  order_id: number;
  log_type: string;
  content: string;
  operator_id: number;
  created_at: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface OrderListResponse {
  total: number;
  list: DeviationOrder[];
}

export interface StatisticsResponse {
  status_stats: Record<string, number>;
  record_type_stats: Record<string, number>;
}

export interface VerifyResponse {
  has_issues: boolean;
  issue_count: number;
  issue_detail: Array<{
    order_id: number;
    order_no: string;
    title: string;
    issues: string[];
    record_type: string;
  }>;
}

export const ROLE_NAMES: Record<string, string> = {
  trading_specialist: '交易专员',
  risk_manager: '风控经理',
  account_manager: '客户经理',
};

export const STATUS_COLORS: Record<string, string> = {
  '待接单': '#faad14',
  '已接单': '#1890ff',
  '验收通过': '#52c41a',
};

export const RECORD_TYPE_COLORS: Record<string, string> = {
  '正常': '#52c41a',
  '缺材料': '#faad14',
  '逾期': '#ff4d4f',
  '退回补正': '#fa8c16',
  '状态冲突': '#eb2f96',
};

export const WARNING_LEVEL_COLORS: Record<string, string> = {
  '高': '#ff4d4f',
  '中': '#faad14',
  '低': '#52c41a',
};
