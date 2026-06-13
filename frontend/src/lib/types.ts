export type UserRole = 'registrar' | 'reviewer' | 'approver';
export type ReportModule = 'weekly' | 'deviation' | 'owner';
export type ReportStatus = 'draft' | 'pending_review' | 'pending_approval' | 'approved' | 'returned';

export interface User {
  id: string;
  name: string;
  role: UserRole;
}

export interface ProgressReport {
  id: string;
  reportNo: string;
  title: string;
  module: ReportModule;
  status: ReportStatus;
  currentHandlerId: string;
  currentHandlerRole: UserRole;
  creatorId: string;
  version: number;
  importBatchId: string | null;
  importSource: string | null;
  offlineLedgerNo: string | null;
  content: any;
  createdAt: string;
  updatedAt: string;
  processingRecords?: ProcessingRecord[];
}

export interface ProcessingRecord {
  id: string;
  reportId: string;
  action: string;
  fromStatus: string;
  toStatus: string;
  operatorId: string;
  operatorRole: string;
  comment: string | null;
  processedAt: string;
}

export interface AuditLog {
  id: string;
  reportId: string | null;
  action: string;
  operatorId: string;
  operatorRole: string;
  beforeStatus: string | null;
  afterStatus: string | null;
  detail: string | null;
  failureReason: string | null;
  createdAt: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  registrar: '进度登记员',
  reviewer: '进度审核主管',
  approver: '复核负责人',
};

export const STATUS_LABELS: Record<ReportStatus, string> = {
  draft: '草稿',
  pending_review: '待审核',
  pending_approval: '待复核',
  approved: '已归档',
  returned: '已退回',
};

export const MODULE_LABELS: Record<ReportModule, string> = {
  weekly: '进度周报',
  deviation: '偏差分析',
  owner: '业主汇报',
};

export const STATUS_COLORS: Record<ReportStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  pending_review: 'bg-amber-100 text-amber-700',
  pending_approval: 'bg-blue-100 text-blue-700',
  approved: 'bg-emerald-100 text-emerald-700',
  returned: 'bg-red-100 text-red-700',
};
