export type UserRole = 'registrar' | 'reviewer' | 'approver';
export type ReportModule = 'weekly' | 'deviation' | 'owner';
export type ReportStatus = 'draft' | 'pending_review' | 'pending_approval' | 'approved' | 'returned';
export type ActionType = 'submit' | 'review' | 'approve' | 'return' | 'correct' | 'create' | 'update' | 'batch_import';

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
  content: string;
  createdAt: string;
  updatedAt: string;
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

export interface ImportBatch {
  id: string;
  batchNo: string;
  importSource: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  importedAt: string;
}

export interface ImportResult {
  id: string;
  batchId: string;
  rowNo: number;
  reportNo: string;
  success: number;
  reason: string | null;
  reportId: string | null;
}
