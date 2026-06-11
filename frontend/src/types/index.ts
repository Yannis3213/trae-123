export type InspectionStatus = '草稿' | '待核验' | '核验中' | '待复核' | '已归档' | '已退回';

export type UserRole = '饲养员' | '兽医主管' | '场长';

export type WarningStatus = '正常' | '临期' | '逾期';

export type ExceptionType = '缺料' | '逾期' | '状态冲突' | '退回补正';

export interface User {
  id: number;
  username: string;
  role: UserRole;
  realName: string;
  token: string;
}

export interface Attachment {
  id: number;
  inspectionId: number;
  filename: string;
  filePath: string;
  fileType: string;
  fileSize: number;
  uploadedBy: number;
  uploadedAt: string;
  evidenceType?: '登记证据' | '核验证据' | '复核证据';
}

export interface ProcessingRecord {
  id: number;
  inspectionId: number;
  action: string;
  operatorId: number;
  operatorName: string;
  operatorRole: string;
  fromStatus?: string;
  toStatus?: string;
  remark?: string;
  version: number;
  createdAt: string;
}

export interface AuditNote {
  id: number;
  inspectionId: number;
  note: string;
  auditorId: number;
  auditorName: string;
  createdAt: string;
}

export interface ExceptionReason {
  id: number;
  inspectionId: number;
  exceptionType: ExceptionType;
  description: string;
  reportedBy: number;
  reporterName: string;
  resolved: boolean;
  resolvedAt?: string;
  createdAt: string;
}

export interface Inspection {
  id: number;
  inspectionNo: string;
  barnNo: string;
  inspectorId: number;
  inspectorName: string;
  inspectionDate: string;
  status: InspectionStatus;
  version: number;
  currentHandlerId?: number;
  currentHandlerName?: string;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
  content?: string;
  feedCheck?: string;
  waterCheck?: string;
  healthCheck?: string;
  environmentCheck?: string;
  warningStatus: WarningStatus;
  remainingDays: number;
  attachments: Attachment[];
  processingRecords: ProcessingRecord[];
  auditNotes: AuditNote[];
  exceptionReasons: ExceptionReason[];
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  code: number;
  message: string;
  data: User;
}

export interface ApiResponse<T = unknown> {
  code: number;
  message: string;
  data: T;
}
