export type Role = 'registrar' | 'auditor' | 'review_director';
export type ApplicationStatus = 'draft' | 'pending_review' | 'archived';
export type ApplicationType = 'normal' | 'missing_docs' | 'overdue' | 'correction' | 'conflict';
export type WarningLevel = 'low' | 'medium' | 'high';
export type BusinessLine = 'registration' | 'verification' | 'review';

export interface User {
  id: number;
  username: string;
  name: string;
  role: Role;
  department: string;
  created_at: string;
}

export interface VisitApplication {
  id: number;
  application_no: string;
  elder_name: string;
  elder_room_no: string;
  visitor_name: string;
  visitor_relation: string;
  visitor_phone: string;
  visit_date: string;
  visit_time_slot: string;
  status: ApplicationStatus;
  application_type: ApplicationType;
  business_line: BusinessLine;
  evidence: string;
  exception_reason: string;
  correction_note: string;
  handled_completed: boolean;
  handled_at?: string;
  created_by: number;
  created_by_name: string;
  handler_id?: number;
  handler_name?: string;
  reviewer_id?: number;
  reviewer_name?: string;
  due_date: string;
  warning_level: WarningLevel;
  created_at: string;
  updated_at: string;
}

export interface OperationLog {
  id: number;
  application_id: number;
  operator_id: number;
  operator_name: string;
  operator_role: Role;
  action: string;
  old_status: ApplicationStatus;
  new_status: ApplicationStatus;
  remark: string;
  business_line: BusinessLine;
  created_at: string;
}

export interface MonthlyQueueItem {
  id: number;
  application_id: number;
  application_no: string;
  elder_name: string;
  status: ApplicationStatus;
  responsible_person: string;
  responsible_role: Role;
  due_date: string;
  warning_level: WarningLevel;
  application_type: ApplicationType;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface UpdateStatusRequest {
  status: ApplicationStatus;
  remark?: string;
  correction_note?: string;
  evidence?: string;
  exception_reason?: string;
  handled?: boolean;
}

export interface Statistics {
  total: number;
  draft: number;
  pending_review: number;
  pending_handle: number;
  pending_archive: number;
  archived: number;
}

export interface UpdateStatusResponse {
  application: VisitApplication;
  statistics: Statistics;
  logs: OperationLog[];
  latest_log: OperationLog;
}

export const RoleLabels: Record<Role, string> = {
  'registrar': '探视登记员',
  'auditor': '探视审核主管',
  'review_director': '养老护理院复核负责人'
};

export const StatusLabels: Record<ApplicationStatus, string> = {
  'draft': '草稿',
  'pending_review': '待复核',
  'archived': '已归档'
};

export const TypeLabels: Record<ApplicationType, string> = {
  'normal': '正常',
  'missing_docs': '缺材料',
  'overdue': '逾期',
  'correction': '退回补正',
  'conflict': '状态冲突'
};

export const WarningLabels: Record<WarningLevel, string> = {
  'low': '低',
  'medium': '中',
  'high': '高'
};

export const BusinessLineLabels: Record<BusinessLine, string> = {
  'registration': '探视申请登记',
  'verification': '过程核验',
  'review': '复核归档'
};
