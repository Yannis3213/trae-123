export type RecordStatus = '待提交' | '审核中' | '已退回' | '重新提交' | '复核中' | '已归档';
export type BusinessModule = '损耗登记' | '盘点复核' | '损耗记录登记';
export type ExceptionType = '材料缺失' | '权限不足' | '时限超期' | '状态冲突' | null;
export type WarningGroup = '正常' | '临期' | '逾期';

export interface LossRecord {
  id: string;
  recordNo: string;
  productName: string;
  productCategory: string;
  lossQuantity: number;
  lossAmount: number;
  lossReason: string;
  exceptionType: ExceptionType;
  status: RecordStatus;
  businessModule: BusinessModule;
  currentHandler: string;
  currentHandlerRole: string;
  createdBy: string;
  deadline: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  isOverdue?: boolean;
  warningGroup?: WarningGroup;
  isMyTask?: boolean;
  canAct?: boolean;
  remainingHours?: number;
}

export interface ProcessingRecord {
  id: string;
  recordId: string;
  handlerName: string;
  handlerRole: string;
  action: string;
  opinion: string;
  auditNote: string;
  attachments: ProcessingAttachment[];
  createdAt: string;
}

export interface Attachment {
  id: string;
  recordId: string;
  fileName: string;
  fileUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ProcessingAttachment {
  id: string;
  processingId: string;
  fileName: string;
  fileUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface AuditNote {
  id: string;
  recordId: string;
  content: string;
  createdBy: string;
  createdAt: string;
}

export interface BatchResult {
  recordId: string;
  recordNo: string;
  success: boolean;
  reason: string | null;
}

export interface WarningItem {
  recordId: string;
  recordNo: string;
  productName: string;
  currentHandler: string;
  deadline: string;
  remainingHours: number;
  group: WarningGroup;
}

export interface ApiError {
  code: number;
  message: string;
  type: ExceptionType;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: string;
}

export interface LossRecordDetail extends LossRecord {
  attachments: Attachment[];
  processingRecords: ProcessingRecord[];
  auditNotes: AuditNote[];
  lastOpinion?: string;
  lastAuditNote?: string;
  lastHandlerName?: string;
  lastHandlerRole?: string;
}

export const ROLE_MAP: Record<string, string> = {
  clerk01: '损耗登记员',
  supervisor01: '损耗审核主管',
  reviewer01: '生鲜超市复核负责人',
};

export const STATUS_FLOW: Record<string, { action: string; nextStatus: RecordStatus; requiredRole: string }[]> = {
  '待提交': [
    { action: 'submit', nextStatus: '审核中', requiredRole: '损耗登记员' },
  ],
  '审核中': [
    { action: 'approve', nextStatus: '复核中', requiredRole: '损耗审核主管' },
    { action: 'reject', nextStatus: '已退回', requiredRole: '损耗审核主管' },
  ],
  '已退回': [
    { action: 'resubmit', nextStatus: '重新提交', requiredRole: '损耗登记员' },
  ],
  '重新提交': [
    { action: 'submit', nextStatus: '审核中', requiredRole: '损耗登记员' },
  ],
  '复核中': [
    { action: 'archive', nextStatus: '已归档', requiredRole: '生鲜超市复核负责人' },
    { action: 'reject', nextStatus: '已退回', requiredRole: '生鲜超市复核负责人' },
  ],
  '已归档': [],
};
