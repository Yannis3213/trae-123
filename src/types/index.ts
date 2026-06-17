export type UserRole = 'front_desk' | 'dentist' | 'director';

export type AppointmentStatus = 'pending_assign' | 'transferred' | 'followed_up';

export type WarningLevel = 'normal' | 'approaching' | 'overdue';

export type EvidenceType = 'schedule' | 'arrival' | 'no_show' | 'other';

export type ErrorCode = 'missing_evidence' | 'unauthorized' | 'old_version' | 'status_conflict' | 'duplicate_submit' | 'not_found' | 'system_error';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  avatar?: string;
}

export interface EvidenceSummary {
  count: number;
  lastUpdated: string;
  hasRequired: boolean;
}

export interface Appointment {
  id: string;
  patientName: string;
  patientPhone: string;
  appointmentTime: string;
  status: AppointmentStatus;
  currentHandler: string;
  currentHandlerId: string;
  warningLevel: WarningLevel;
  deadline: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  scheduleEvidence?: EvidenceSummary;
  arrivalEvidence?: EvidenceSummary;
  noShowEvidence?: EvidenceSummary;
}

export interface AppointmentTrack {
  id: string;
  appointmentId: string;
  operatorId: string;
  operatorName: string;
  operatorRole: UserRole;
  action: string;
  fromStatus: AppointmentStatus | null;
  toStatus: AppointmentStatus | null;
  remark: string;
  createdAt: string;
}

export interface Evidence {
  id: string;
  appointmentId: string;
  type: EvidenceType;
  name: string;
  url: string;
  uploadedBy: string;
  createdAt: string;
}

export interface BatchResult {
  appointmentId: string;
  success: boolean;
  errorCode?: ErrorCode;
  errorMessage?: string;
}

export interface ExceptionLog {
  id: string;
  appointmentId: string;
  operatorId: string;
  operatorName: string;
  errorType: string;
  errorMessage: string;
  requestData: string;
  createdAt: string;
}

export interface UpdateAppointmentResponse {
  success: boolean;
  updated: boolean;
  message: string;
  changes?: string[];
  appointment?: Appointment;
}

export interface Statistics {
  statusCounts: Record<AppointmentStatus, number>;
  roleCounts: Record<string, number>;
  actionCounts: Record<string, number>;
  evidenceCounts: Record<string, number>;
  exceptionCounts: Record<string, number>;
  warningCounts: Record<WarningLevel, number>;
  timeoutResponsibilities: Record<string, { role: UserRole; count: number; approaching: number; overdue: number }>;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  front_desk: '前台顾问',
  dentist: '口腔医生',
  director: '门店院长',
};

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending_assign: '待分派',
  transferred: '已转办',
  followed_up: '已回访',
};

export const WARNING_LABELS: Record<WarningLevel, string> = {
  normal: '正常',
  approaching: '临期',
  overdue: '逾期',
};

export const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  schedule: '预约排班',
  arrival: '到诊确认',
  no_show: '爽约处理',
  other: '其他证据',
};

export const ERROR_LABELS: Record<ErrorCode, string> = {
  missing_evidence: '缺少证据',
  unauthorized: '越权操作',
  old_version: '版本冲突',
  status_conflict: '状态冲突',
  duplicate_submit: '重复提交',
  not_found: '记录不存在',
  system_error: '系统错误',
};
