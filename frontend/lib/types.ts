export type Role =
  | 'CASE_ASSISTANT'
  | 'CONTRACT_REGISTRAR'
  | 'REVIEW_SUPERVISOR'
  | 'LAWYER'
  | 'DIRECTOR'
  | 'REVIEW_LEADER';

export type Status = 'PENDING_ASSIGN' | 'ASSIGNED' | 'REVIEWED';

export type Stage = 'CONTRACT_REVIEW' | 'OPINION_CORRECTION' | 'FINAL_ARCHIVE';

export type WarningStatus = 'NORMAL' | 'APPROACHING' | 'OVERDUE';

export type EvidenceType =
  | 'CONTRACT_DOCUMENT'
  | 'REVIEW_OPINION'
  | 'CORRECTION_NOTE'
  | 'FINAL_VERSION'
  | 'ARCHIVE_PROOF';

export interface User {
  id: number;
  username: string;
  role: Role;
  role_name: string;
  department: string;
  phone?: string;
}

export interface UserSimple {
  id: number;
  username: string;
  role_name: string;
}

export interface Attachment {
  id: number;
  evidence_type: EvidenceType;
  evidence_type_name: string;
  file_name: string;
  file_size: number;
  uploaded_by?: UserSimple;
  uploaded_at: string;
  description: string;
  stage: Stage;
}

export interface ProcessingRecord {
  id: number;
  operator?: UserSimple;
  operator_role: Role;
  operator_role_name: string;
  action: string;
  from_status?: Status;
  from_status_name?: string;
  to_status?: Status;
  to_status_name?: string;
  from_stage?: Stage;
  from_stage_name?: string;
  to_stage?: Stage;
  to_stage_name?: string;
  remarks: string;
  correction_content: string;
  created_at: string;
}

export interface AuditNote {
  id: number;
  noted_by?: UserSimple;
  role_name: string;
  note_type: string;
  content: string;
  created_at: string;
}

export interface ExceptionLog {
  id: number;
  exception_type: string;
  error_code: string;
  message: string;
  operator?: UserSimple;
  operator_role_name?: string;
  created_at: string;
  resolved: boolean;
}

export interface ContractReview {
  id: number;
  contract_no: string;
  contract_name: string;
  party_a: string;
  party_b: string;
  amount: number;
  contract_type: string;
  status: Status;
  status_name: string;
  current_stage: Stage;
  current_stage_name: string;
  current_handler?: UserSimple;
  assigned_to?: UserSimple;

  review_entry_complete: boolean;
  correction_complete: boolean;
  archive_evidence_complete: boolean;
  has_required_evidence: boolean;

  deadline?: string;
  stage_deadline?: string;

  warning_status: WarningStatus;
  warning_status_name: string;
  is_overdue: boolean;
  is_approaching: boolean;

  version: number;
  created_by?: UserSimple;
  created_at: string;
  updated_at: string;

  attachments: Attachment[];
  records: ProcessingRecord[];
  audit_notes: AuditNote[];
  exceptions: ExceptionLog[];
}

export interface ContractReviewListItem {
  id: number;
  contract_no: string;
  contract_name: string;
  party_a: string;
  party_b: string;
  amount: number;
  contract_type: string;
  status: Status;
  status_name: string;
  current_stage: Stage;
  current_stage_name: string;
  current_handler_name?: string;
  assigned_to_name?: string;
  has_required_evidence: boolean;
  deadline?: string;
  warning_status: WarningStatus;
  warning_status_name: string;
  is_overdue: boolean;
  is_approaching: boolean;
  created_at: string;
  version: number;
}

export interface ContractReviewListResponse {
  items: ContractReviewListItem[];
  total: number;
  page: number;
  page_size: number;
  statistics: {
    total: number;
    pending_assign: number;
    assigned: number;
    reviewed: number;
    missing_evidence: number;
  };
}

export interface BatchResultItem {
  contract_id: number;
  contract_no: string;
  contract_name: string;
  success: boolean;
  error_code?: string;
  error_message?: string;
}

export interface BatchProcessResponse {
  results: BatchResultItem[];
  success_count: number;
  failed_count: number;
}

export interface WarningQueueItem {
  id: number;
  contract_no: string;
  contract_name: string;
  status_name: string;
  current_stage_name: string;
  deadline: string;
  days_left: number;
  warning_status: WarningStatus;
  warning_status_name: string;
  current_handler_name?: string;
  responsible_person: string;
}

export interface WarningQueueResponse {
  normal: WarningQueueItem[];
  approaching: WarningQueueItem[];
  overdue: WarningQueueItem[];
  statistics: {
    total: number;
    normal: number;
    approaching: number;
    overdue: number;
  };
}

export interface StatisticsResponse {
  total: number;
  pending_assign: number;
  assigned: number;
  reviewed: number;
  normal: number;
  approaching: number;
  overdue: number;
  missing_evidence: number;
  by_stage: Record<string, number>;
  by_handler: Record<string, number>;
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

export interface ProcessRequest {
  action: string;
  target_status?: Status;
  target_stage?: Stage;
  remarks?: string;
  correction_content?: string;
  evidence_complete?: boolean;
  assignee_id?: number;
  version: number;
}

export interface BatchProcessRequest {
  contract_ids: number[];
  action: string;
  target_status?: Status;
  target_stage?: Stage;
  remarks?: string;
  correction_content?: string;
  evidence_complete?: boolean;
  versions: Record<string, number>;
}

export interface AssignRequest {
  contract_ids: number[];
  assignee_id: number;
  remarks?: string;
  versions: Record<string, number>;
}

export interface ErrorResponse {
  detail: string;
  error_code: string;
  contract_no?: string;
  data?: any;
}

export const ROLE_LABELS: Record<Role, string> = {
  CASE_ASSISTANT: '案件助理',
  CONTRACT_REGISTRAR: '合同审查登记员',
  REVIEW_SUPERVISOR: '合同审查审核主管',
  LAWYER: '承办律师',
  DIRECTOR: '律所主任',
  REVIEW_LEADER: '法务服务中心复核负责人',
};

export const STATUS_LABELS: Record<Status, string> = {
  PENDING_ASSIGN: '待分派',
  ASSIGNED: '已转办',
  REVIEWED: '已回访',
};

export const STAGE_LABELS: Record<Stage, string> = {
  CONTRACT_REVIEW: '合同审查',
  OPINION_CORRECTION: '意见补正',
  FINAL_ARCHIVE: '定稿归档',
};

export const WARNING_STATUS_COLORS: Record<WarningStatus, string> = {
  NORMAL: 'green',
  APPROACHING: 'orange',
  OVERDUE: 'red',
};

export const STATUS_COLORS: Record<Status, string> = {
  PENDING_ASSIGN: 'default',
  ASSIGNED: 'processing',
  REVIEWED: 'success',
};
