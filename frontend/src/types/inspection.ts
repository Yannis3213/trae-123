export type InspectionStatus = '草稿' | '待核验' | '核验中' | '待复核' | '已归档' | '已退回';

export type WarningStatus = '正常' | '临期' | '逾期';

export type UserRole = '饲养员' | '兽医主管' | '场长';

export type ExceptionType = '缺料' | '逾期' | '状态冲突' | '退回补正';

export type EvidenceType = '登记证据' | '核验证据' | '复核证据';

export type InspectionResult = 'normal' | 'lack_feed' | 'overdue' | 'returned';

export interface Attachment {
  id: number;
  inspectionId: number;
  fileName: string;
  filePath: string;
  fileType: string;
  uploaderId: number;
  evidenceType: EvidenceType;
  uploadedAt: string;
}

export interface ProcessingRecord {
  id: number;
  inspectionId: number;
  handlerId: number;
  handlerRole: string;
  action: string;
  fromStatus?: InspectionStatus;
  toStatus?: InspectionStatus;
  remark?: string;
  processedAt: string;
  version: number;
}

export interface AuditNote {
  id: number;
  inspectionId: number;
  noteType: string;
  content: string;
  operatorId: number;
  createdAt: string;
}

export interface ExceptionReason {
  id: number;
  inspectionId: number;
  exceptionType: ExceptionType;
  description: string;
  reportedBy: number;
  resolved: boolean;
  resolvedAt?: string;
  resolverId?: number;
  createdAt: string;
}

export interface Inspection {
  id: number;
  inspectionNo: string;
  barnNo: string;
  inspectorId: number;
  inspectorName: string;
  inspectionDate: string;
  content: string;
  feedCheck: string;
  waterCheck: string;
  healthCheck: string;
  environmentCheck: string;
  status: InspectionStatus;
  result?: InspectionResult;
  version: number;
  dueDate: string;
  vetSupervisorId?: number;
  vetSupervisorName?: string;
  farmManagerId?: number;
  farmManagerName?: string;
  currentHandlerId?: number;
  currentHandlerName?: string;
  currentHandlerRole?: string;
  abnormalReason?: string;
  abnormalDetail?: string;
  warningStatus: WarningStatus;
  remainingDays: number;
  attachmentsCount: number;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  verifiedAt?: string;
  reviewedAt?: string;
  attachments: Attachment[];
  processingRecords: ProcessingRecord[];
  auditNotes: AuditNote[];
  exceptionReasons: ExceptionReason[];
}

export interface CreateInspectionForm {
  inspectionNo: string;
  barnNo: string;
  inspectionDate: string;
  dueDate: string;
  content?: string;
  feedCheck?: string;
  waterCheck?: string;
  healthCheck?: string;
  environmentCheck?: string;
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
  totalPages?: number;
}

export interface BatchResultItem {
  id: number;
  inspectionNo: string;
  success: boolean;
  message?: string;
  error?: string;
}

export interface BatchResult {
  results: BatchResultItem[];
  successCount: number;
  failedCount: number;
  total?: number;
}

export interface LoginParams {
  username: string;
  password: string;
}

export interface UserInfo {
  id: number;
  username: string;
  realName: string;
  role: UserRole;
}

export interface LoginResponse {
  accessToken: string;
  user: UserInfo;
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

export const RESULT_LABELS: Record<InspectionResult, string> = {
  'normal': '正常',
  'lack_feed': '缺料',
  'overdue': '逾期',
  'returned': '退回',
};

export const RESULT_COLORS: Record<InspectionResult, string> = {
  'normal': '#67c23a',
  'lack_feed': '#e6a23c',
  'overdue': '#f56c6c',
  'returned': '#f56c6c',
};
