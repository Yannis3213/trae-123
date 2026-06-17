export type ApplicationStatus = 'pending_review' | 'review_passed' | 'synced';
export type ExceptionReasonCode = 'missing_evidence' | 'unauthorized' | 'old_version' | 'status_conflict';
export type EvidenceType = 'id_card' | 'driving_license' | 'signature' | 'other';
export type WarningLevel = 'normal' | 'warning' | 'danger';
export type UserRole = 'advisor' | 'technician' | 'manager';

export interface User {
  token: string;
  userId: string;
  username: string;
  name: string;
  role: UserRole;
}

export interface Evidence {
  id: string;
  applicationId: string;
  type: EvidenceType;
  name: string;
  url: string;
  uploadedAt: string;
}

export interface ProcessRecord {
  id: string;
  applicationId: string;
  operator: string;
  operatorRole: string;
  action: string;
  fromStatus?: string;
  toStatus?: string;
  remark?: string;
  createdAt: string;
}

export interface AuditNote {
  id: string;
  applicationId: string;
  author: string;
  content: string;
  createdAt: string;
}

export interface ExceptionReason {
  id: string;
  applicationId: string;
  reasonCode: ExceptionReasonCode;
  reasonDetail: string;
  reportedBy: string;
  createdAt: string;
}

export interface TestDriveApplication {
  id: string;
  customerName: string;
  phone: string;
  idCard: string;
  carModel: string;
  testDriveDate: string;
  testDriveTime: string;
  status: ApplicationStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  exceptionReason?: string;
  rectificationNote?: string;
  evidences: Evidence[];
  processRecords: ProcessRecord[];
  auditNotes: AuditNote[];
  exceptionReasons: ExceptionReason[];
}

export interface BatchFailure {
  id: string;
  reason: ExceptionReasonCode;
  message: string;
}

export interface BatchResult {
  success: string[];
  failed: BatchFailure[];
}

export interface QueueStats {
  advisor: number;
  technician: number;
  manager: number;
}

export interface MonthlyBoardItem {
  applicationId: string;
  customerName: string;
  carModel: string;
  status: ApplicationStatus;
  responsiblePerson: string;
  deadline: string;
  warningLevel: WarningLevel;
}

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  pending_review: '待审核',
  review_passed: '审核通过',
  synced: '已同步',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  advisor: '服务顾问',
  technician: '维修技师',
  manager: '售后经理',
};

export const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  id_card: '身份证',
  driving_license: '驾驶证',
  signature: '签字确认',
  other: '其他',
};

export const EXCEPTION_REASON_LABELS: Record<ExceptionReasonCode, string> = {
  missing_evidence: '缺证据',
  unauthorized: '越权操作',
  old_version: '版本过期',
  status_conflict: '状态冲突',
};

export interface StatusUpdateRequest {
  status: ApplicationStatus;
  currentVersion: number;
  remark?: string;
}

export interface BatchProcessItem {
  id: string;
  currentVersion: number;
}

export interface BatchProcessRequest {
  items: BatchProcessItem[];
  targetStatus: ApplicationStatus;
  remark?: string;
}

export interface TestDriveApplicationRectify {
  rectificationNote: string;
  evidences?: Array<{ type: EvidenceType; name: string; url: string }>;
}
