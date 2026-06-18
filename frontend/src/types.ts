export type UserRole = 'rental_staff' | 'maintenance_staff' | 'store_manager';
export type ApplicationStatus = 'pending_dispatch' | 'processing' | 'closed';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type ExceptionType = 'normal' | 'missing_evidence' | 'overdue' | 'returned_for_correction' | 'status_conflict';

export interface User {
  id: number;
  username: string;
  realName: string;
  role: UserRole;
}

export interface RentReturnApplication {
  id: number;
  applicationNo: string;
  tenantName: string;
  tenantPhone: string;
  roomNo: string;
  scheduledReturnDate: string;
  actualReturnDate: string | null;
  status: ApplicationStatus;
  priority: Priority;
  exceptionType: ExceptionType;
  exceptionReason: string | null;
  deadline: string;
  depositAmount: number;
  deductionAmount: number;
  actualRefundAmount: number;
  deductionItems: string | null;
  roomInspectionNotes: string | null;
  evidenceFiles: string | null;
  correctionNotes: string | null;
  creatorId: number | null;
  handlerId: number | null;
  reviewerId: number | null;
  creator: User | null;
  handler: User | null;
  reviewer: User | null;
  createdAt: string;
  updatedAt: string;
}

export interface OperationLog {
  id: number;
  action: string;
  description: string | null;
  oldValue: string | null;
  newValue: string | null;
  operatorId: number;
  applicationId: number | null;
  batchNo: string | null;
  batchOperation: BatchOperation | null;
  operator: User;
  application: RentReturnApplication | null;
  createdAt: string;
}

export type BatchOperationType = 'batch_close';
export type BatchItemResult = 'success' | 'failed' | 'skipped';
export type BatchRuleVersion = 'v1';

export interface BatchOperation {
  id: number;
  batchNo: string;
  operationType: BatchOperationType;
  operatorId: number;
  operator: User;
  totalCount: number;
  successCount: number;
  failedCount: number;
  skippedCount: number;
  ruleVersion: BatchRuleVersion;
  ruleSnapshotDate: string | null;
  summary: string | null;
  items?: BatchOperationItem[];
  createdAt: string;
  updatedAt: string;
}

export interface BatchOperationItem {
  id: number;
  batchId: number;
  batchNo: string;
  applicationId: number;
  applicationNo: string | null;
  result: BatchItemResult;
  reason: string | null;
  deadline: string | null;
  exceptionType: string | null;
  statusBefore: string | null;
  application: RentReturnApplication | null;
  createdAt: string;
}

export interface Stats {
  total: number;
  byStatus: { pending_dispatch: number; processing: number; closed: number };
  byException: {
    normal: number;
    missing_evidence: number;
    overdue: number;
    returned_for_correction: number;
    status_conflict: number;
  };
  overdueCount: number;
  myTasks: number;
  totalDeposit: number;
  totalDeduction: number;
  totalRefund: number;
}

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  pending_dispatch: '待派发',
  processing: '处理中',
  closed: '已关闭',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: '低',
  medium: '中',
  high: '高',
  urgent: '紧急',
};

export const EXCEPTION_LABELS: Record<ExceptionType, string> = {
  normal: '顺利',
  missing_evidence: '缺证据',
  overdue: '逾期',
  returned_for_correction: '退回补正',
  status_conflict: '状态冲突',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  rental_staff: '租务专员',
  maintenance_staff: '维修协调员',
  store_manager: '门店经理',
};

export const STATUS_COLORS: Record<ApplicationStatus, string> = {
  pending_dispatch: '#faad14',
  processing: '#1890ff',
  closed: '#52c41a',
};

export const PRIORITY_COLORS: Record<Priority, string> = {
  low: '#8c8c8c',
  medium: '#1890ff',
  high: '#fa8c16',
  urgent: '#f5222d',
};

export const EXCEPTION_COLORS: Record<ExceptionType, string> = {
  normal: '#52c41a',
  missing_evidence: '#fa8c16',
  overdue: '#f5222d',
  returned_for_correction: '#eb2f96',
  status_conflict: '#722ed1',
};

export function isOverdueByDeadline(
  app: { deadline: string; status: ApplicationStatus },
  today?: string
): boolean {
  const t = today || new Date().toISOString().split('T')[0];
  return app.deadline < t && app.status !== 'closed';
}
