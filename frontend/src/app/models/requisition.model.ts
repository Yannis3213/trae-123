export type RequisitionStatus = 'PENDING_VERIFY' | 'VERIFY_FAILED' | 'VERIFY_COMPLETED';
export type FilterStatus = 'ALL' | 'PENDING_VERIFY' | 'PENDING_ARCHIVE' | 'VERIFY_FAILED' | 'VERIFY_COMPLETED';
export type WarningLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type EvidenceType = 'feedStockIn' | 'batchRequisition' | 'consumptionCheck';
export type CheckResult = 'PASS' | 'FAIL';

export interface Attachment {
  id: string;
  name: string;
  url: string;
  size: number;
  uploadTime: string;
}

export interface FeedStockInEvidence {
  id: number;
  requisitionId: number;
  stockInNo: string;
  supplier: string;
  batchNo: string;
  quantity: number;
  unit: string;
  stockInDate: string;
  operator: string;
  attachmentUrl?: string;
  hasEvidence: boolean;
}

export interface BatchRequisitionEvidence {
  id: number;
  requisitionId: number;
  batchNo: string;
  pens: string;
  quantity: number;
  unit: string;
  operator: string;
  requisitionDate: string;
  attachmentUrl?: string;
  hasEvidence: boolean;
}

export interface ConsumptionCheckEvidence {
  id: number;
  requisitionId: number;
  checkDate: string;
  actualConsumption: number;
  theoreticalConsumption: number;
  difference: number;
  checkOperator: string;
  checkResult: CheckResult;
  remark?: string;
  attachmentUrl?: string;
  hasEvidence: boolean;
}

export interface OperationTrace {
  id: number;
  requisitionId: number;
  operator: string;
  role: string;
  action: string;
  time: string;
  remark?: string;
}

export interface ExceptionLog {
  id: number;
  requisitionId: number;
  type: string;
  message: string;
  time: string;
  level: string;
}

export interface FailureReason {
  reason: string;
  detail: string;
  time: string;
  operator: string;
}

export interface Requisition {
  id: number;
  requisitionNo: string;
  feedType: string;
  quantity: number;
  responsiblePerson: string;
  deadline: string;
  warningLevel: WarningLevel;
  status: RequisitionStatus;
  vetVerified: boolean;
  hasFeedStockIn: boolean;
  hasBatchRequisition: boolean;
  hasConsumptionCheck: boolean;
  feedStockIn?: FeedStockInEvidence;
  batchRequisition?: BatchRequisitionEvidence;
  consumptionCheck?: ConsumptionCheckEvidence;
  traces?: OperationTrace[];
  exceptions?: ExceptionLog[];
  failureReason?: FailureReason;
  attachments: Attachment[];
  createdAt: string;
  updatedAt: string;
}

export interface RequisitionQuery {
  status?: RequisitionStatus;
  pendingArchive?: boolean;
  warningLevel?: WarningLevel;
  responsiblePerson?: string;
  keyword?: string;
  page: number;
  pageSize: number;
}

export interface RequisitionListResponse {
  list: Requisition[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Statistics {
  pendingVerify: number;
  pendingArchive: number;
  verifyFailed: number;
  verifyCompleted: number;
}

export interface BatchOperationResult {
  successCount: number;
  failCount: number;
  errors: {
    id: number;
    requisitionNo: string;
    message: string;
  }[];
}

export const statusLabels: Record<RequisitionStatus, string> = {
  PENDING_VERIFY: '待核验',
  VERIFY_FAILED: '核验失败',
  VERIFY_COMPLETED: '核验完成'
};

export const filterStatusLabels: Record<string, string> = {
  ALL: '全部',
  PENDING_VERIFY: '待核验',
  PENDING_ARCHIVE: '待归档',
  VERIFY_FAILED: '核验失败',
  VERIFY_COMPLETED: '核验完成'
};

export function getStatusLabel(status: RequisitionStatus, vetVerified?: boolean): string {
  if (status === 'PENDING_VERIFY' && vetVerified) {
    return '待归档';
  }
  return statusLabels[status] || status;
}

export const warningLevelLabels: Record<WarningLevel, string> = {
  LOW: '低',
  MEDIUM: '中',
  HIGH: '高',
  CRITICAL: '严重'
};

export const checkResultLabels: Record<CheckResult, string> = {
  PASS: '通过',
  FAIL: '不通过'
};

export const feedTypes = [
  '育肥猪配合饲料',
  '仔猪配合饲料',
  '母猪配合饲料',
  '公猪配合饲料',
  '乳猪教槽料'
];
