export type InspectionStatus = '草稿' | '待核验' | '核验中' | '待复核' | '已归档' | '已退回';

export type WarningStatus = '正常' | '临期' | '逾期';

export type UserRole = '饲养员' | '兽医主管' | '场长';

export type ExceptionType = '缺料' | '逾期' | '状态冲突' | '退回补正';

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
  pigCount?: number;
  feedConsumption?: number;
  waterConsumption?: number;
  temperature?: number;
  humidity?: number;
  abnormalSituation?: string;
  remarks?: string;
  evidenceUrls?: string[];
}

export interface CreateInspectionForm {
  inspectionNo: string;
  barnNo: string;
  inspectorId?: number;
  inspectorName?: string;
  inspectionDate: string;
  dueDate: string;
  content?: string;
  feedCheck?: string;
  waterCheck?: string;
  healthCheck?: string;
  environmentCheck?: string;
  attachments?: Attachment[];
  pigCount?: number;
  feedConsumption?: number;
  waterConsumption?: number;
  temperature?: number;
  humidity?: number;
  abnormalSituation?: string;
  remarks?: string;
  evidenceUrls?: string[];
}

export interface UpdateInspectionForm extends Partial<CreateInspectionForm> {
  version: number;
}

export interface FilterParams {
  status?: InspectionStatus[];
  warningStatus?: WarningStatus[];
  barnNo?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface BatchResultItem {
  id: string;
  inspectionNo: string;
  success: boolean;
  message: string;
}

export interface BatchResult {
  total: number;
  successCount: number;
  failCount: number;
  results: BatchResultItem[];
}

export interface LoginParams {
  username: string;
  password: string;
}

export interface UserInfo {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  token: string;
}

export const STATUS_LABELS: Record<InspectionStatus, string> = {
  '草稿': '草稿',
  '待核验': '待核验',
  '核验中': '核验中',
  '待复核': '待复核',
  '已归档': '已归档',
  '已退回': '已退回',
};

export const STATUS_COLORS: Record<InspectionStatus, string> = {
  '草稿': '#909399',
  '待核验': '#409eff',
  '核验中': '#e6a23c',
  '待复核': '#409eff',
  '已归档': '#909399',
  '已退回': '#f56c6c',
};

export const WARNING_LABELS: Record<WarningStatus, string> = {
  '正常': '正常',
  '临期': '临期',
  '逾期': '逾期',
};

export const WARNING_COLORS: Record<WarningStatus, string> = {
  '正常': '#67c23a',
  '临期': '#e6a23c',
  '逾期': '#f56c6c',
};

export const EXCEPTION_TYPE_LABELS: Record<ExceptionType, string> = {
  '缺料': '缺料',
  '逾期': '逾期',
  '状态冲突': '状态冲突',
  '退回补正': '退回补正',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  '饲养员': '饲养员',
  '兽医主管': '兽医主管',
  '场长': '场长',
};
