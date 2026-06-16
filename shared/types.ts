export type CalibrationStatus = '待确认' | '异常' | '已复查';
export type AlertLevel = '正常' | '缺材料' | '逾期' | '退回补正' | '状态冲突';
export type UserRole = 'collector' | 'engineer' | 'director';

export interface DisabledReasons {
  supplement: string | null;
  resubmit: string | null;
  modify: string | null;
  process: string | null;
  addUsage: string | null;
  addException: string | null;
  markException: string | null;
  submitReview: string | null;
  confirmClose: string | null;
  returnForm: string | null;
  markReviewed: string | null;
}

export interface User {
  id: number;
  username: string;
  name: string;
  role: UserRole;
}

export interface CalibrationForm {
  id: number;
  formNo: string;
  equipmentName: string;
  equipmentModel: string;
  calibrationDate: string;
  calibrationResult: string;
  status: CalibrationStatus;
  alertLevel: AlertLevel;
  responsiblePersonId: number;
  responsiblePersonName: string;
  deadline: string;
  createdAt: string;
  updatedAt: string;
  processCount?: number;
  auditCount?: number;
  exceptionCount?: number;
  latestExceptionReason?: string | null;
  latestReassignContent?: string | null;
  latestReassignAt?: string | null;
  actionHint?: string | null;
  disabledReasons?: DisabledReasons;
}

export interface Attachment {
  id: number;
  formId: number;
  filename: string;
  fileType: string;
  filePath: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface UsageRecord {
  id: number;
  formId: number;
  usageDate: string;
  usagePerson: string;
  usageDescription: string;
  createdAt: string;
}

export interface ProcessRecord {
  id: number;
  formId: number;
  action: string;
  content: string;
  operatorId: number;
  operatorName: string;
  operatorRole: UserRole;
  status: CalibrationStatus;
  createdAt: string;
}

export interface AuditNote {
  id: number;
  formId: number;
  note: string;
  status: CalibrationStatus;
  createdBy: string;
  createdAt: string;
}

export interface ExceptionRecord {
  id: number;
  formId: number;
  reason: string;
  category: string;
  createdBy: string;
  createdAt: string;
}

export interface CalibrationFormDetail extends CalibrationForm {
  attachments: Attachment[];
  processRecords: ProcessRecord[];
  auditNotes: AuditNote[];
  exceptionReasons: ExceptionRecord[];
  usageRecords: UsageRecord[];
}

export interface QueueItem {
  formId: number;
  formNo: string;
  equipmentName: string;
  responsiblePersonName: string;
  deadline: string;
  alertLevel: AlertLevel;
  status: CalibrationStatus;
  daysOverdue: number;
  auditCount: number;
  exceptionCount: number;
  latestExceptionReason: string | null;
  latestAuditNote: string | null;
  latestReassignContent: string | null;
  latestReassignAt: string | null;
  actionHint: string | null;
  disabledReasons: DisabledReasons;
}

export interface BatchExceptionResult {
  id: number;
  success: boolean;
  reason: string;
}

export interface StatsSummary {
  byStatus: Record<string, number>;
  byResponsible: Array<{ name: string; count: number }>;
  overdue: number;
}

export interface AuthResponse {
  token: string;
  role: UserRole;
  name: string;
}

export interface PaginatedResponse<T> {
  list: T[];
  total: number;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  collector: '收样员',
  engineer: '检测工程师',
  director: '实验室主任',
};

export const STATUS_COLORS: Record<CalibrationStatus, string> = {
  '待确认': 'bg-warning-100 text-warning-700 border-warning-300',
  '异常': 'bg-red-100 text-red-700 border-red-300',
  '已复查': 'bg-primary-100 text-primary-700 border-primary-300',
};

export const ALERT_COLORS: Record<AlertLevel, string> = {
  '正常': 'bg-primary-500',
  '缺材料': 'bg-warning-500',
  '逾期': 'bg-red-500',
  '退回补正': 'bg-orange-500',
  '状态冲突': 'bg-purple-500',
};
