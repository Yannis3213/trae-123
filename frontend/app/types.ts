export interface User {
  id: number;
  username: string;
  name: string;
  role: 'inspector' | 'engineer' | 'manager';
  station?: string;
  region?: string;
}

export interface RoleInfo {
  user: User;
  role_name: string;
}

export const ROLE_NAMES: Record<string, string> = {
  inspector: '站点巡检员',
  engineer: '运维工程师',
  manager: '区域负责人',
};

export const STATUS_LABELS = ['待审核', '审核通过', '已同步'] as const;
export type StatusLabel = typeof STATUS_LABELS[number];

export const WARNING_STATUS = {
  normal: '正常',
  warning: '临期',
  overdue: '逾期',
} as const;

export type WarningStatus = keyof typeof WARNING_STATUS;

export const WARNING_COLORS: Record<WarningStatus, string> = {
  normal: 'bg-green-100 text-green-800',
  warning: 'bg-yellow-100 text-yellow-800',
  overdue: 'bg-red-100 text-red-800',
};

export const NODE_NAMES: Record<string, string> = {
  registration: '发电分析单登记',
  verification: '过程核验',
  review: '复核归档',
};

export interface Attachment {
  id: number;
  analysis_id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  category: string;
  uploaded_by?: number;
  uploader_name?: string;
  created_at: string;
}

export const EVIDENCE_CATEGORIES: Record<string, string> = {
  operation_log: '运行日志',
  meter_reading: '电表读数',
  abnormal_report: '异常报告',
};

export interface ProcessingRecord {
  id: number;
  analysis_id: number;
  node: string;
  node_name: string;
  action: string;
  action_name: string;
  user_id: number;
  user_name: string;
  previous_status?: string;
  new_status?: string;
  previous_handler_id?: number;
  previous_handler_name?: string;
  new_handler_id?: number;
  new_handler_name?: string;
  version_before?: number;
  version_after?: number;
  comment?: string;
  correction_reason?: string;
  return_opinion?: string;
  processing_time?: string;
  is_timeout: boolean;
  timeout_responsible_id?: number;
  timeout_responsible_name?: string;
  is_failed: boolean;
  failure_reason?: string;
  created_at: string;
}

export interface AuditNote {
  id: number;
  analysis_id: number;
  user_id: number;
  user_name: string;
  note_type: string;
  content: string;
  reference_record_id?: number;
  created_at: string;
}

export interface ExceptionReason {
  id: number;
  analysis_id: number;
  exception_type: string;
  exception_type_name: string;
  description: string;
  user_id?: number;
  user_name?: string;
  processing_record_id?: number;
  resolved: boolean;
  resolved_at?: string;
  resolved_by?: number;
  resolved_by_name?: string;
  resolution_note?: string;
  created_at: string;
}

export interface PowerGenerationAnalysis {
  id: number;
  analysis_no: string;
  station_name: string;
  month: string;
  power_generation: number;
  theoretical_power: number;
  efficiency: number;
  abnormal_loss: number;
  status: StatusLabel;
  current_node: string;
  current_node_name: string;
  current_handler_id?: number;
  registration_user_id?: number;
  verification_user_id?: number;
  review_user_id?: number;
  current_handler?: User;
  registration_user?: User;
  verification_user?: User;
  review_user?: User;
  deadline: string;
  version: number;
  is_overdue: boolean;
  warning_status: WarningStatus;
  registration_at?: string;
  verification_at?: string;
  review_at?: string;
  created_at: string;
  updated_at: string;
  attachments?: Attachment[];
  processing_records?: ProcessingRecord[];
  audit_notes?: AuditNote[];
  exception_reasons?: ExceptionReason[];
}

export interface AnalysisStats {
  total: number;
  '待审核': number;
  '审核通过': number;
  '已同步': number;
  normal: number;
  warning: number;
  overdue: number;
  by_node: {
    registration: number;
    verification: number;
    review: number;
  };
  my_pending: number;
  pending_total: number;
  overdue_count: number;
}

export interface ApiResponse<T = any> {
  success?: boolean;
  data?: T;
  error?: string;
  error_type?: string;
  message?: string;
}

export interface BatchResult {
  analysis_id: number;
  analysis_no?: string;
  success: boolean;
  error?: string;
  message: string;
  new_status?: string;
  new_node?: string;
  new_node_name?: string;
  record_id?: number;
}

export interface EvidenceCheck {
  has_all_evidence: boolean;
  missing_categories: string[];
  missing_names: string[];
  provided_categories: string[];
  attachments: Attachment[];
}
