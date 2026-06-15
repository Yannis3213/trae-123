export type Role = 'REGISTRAR' | 'AUDITOR' | 'REVIEWER';

export type ClaimStatus = 'PENDING_SUPPLEMENT' | 'UNDER_REVIEW' | 'COMPLETED' | 'RETURNED';

export type Priority = 'low' | 'medium' | 'high';

export type WarningLevel = 'NORMAL' | 'APPROACHING' | 'OVERDUE';

export type EvidenceType = 'report' | 'supplement' | 'payout';

export interface User {
  id: number;
  username: string;
  name: string;
  role: Role;
  createdAt?: string;
}

export interface BatchOperation {
  id: number;
  batchNo: string;
  action: string;
  operator: string;
  operatorRole: string;
  totalCount: number;
  successCount: number;
  failedCount: number;
  remark?: string;
  fileSummary?: string;
  createdAt: string;
}

export interface Attachment {
  id: number;
  caseId: number;
  batchId?: number;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  uploadedBy: string;
  uploadedAt: string;
  evidenceType: EvidenceType;
  batch?: BatchOperation;
}

export interface AttachmentInput {
  fileName: string;
  fileType?: string;
  fileSize?: number;
}

export interface ProcessRecord {
  id: number;
  caseId: number;
  batchId?: number;
  operator: string;
  operatorRole: string;
  action: string;
  fromStatus?: ClaimStatus;
  toStatus?: ClaimStatus;
  remark?: string;
  createdAt: string;
  version?: number;
}

export interface ExceptionReason {
  id: number;
  caseId: number;
  type: string;
  reason: string;
  operator: string;
  createdAt: string;
}

export interface AuditNote {
  id: number;
  caseId: number;
  operator: string;
  note: string;
  createdAt: string;
}

export interface ClaimCase {
  id: number;
  caseNo: string;
  title: string;
  customerName: string;
  insuranceType: string;
  claimAmount: number;
  reportTime?: string;
  reportContent?: string;
  status: ClaimStatus;
  priority: Priority;
  deadline?: string;
  currentHandler?: string;
  registrar: string;
  auditor?: string;
  reviewer?: string;
  supplementNotes?: string;
  payoutAmount?: number;
  payoutTime?: string;
  version: number;
  attachments: Attachment[];
  processRecords: ProcessRecord[];
  auditNotes: AuditNote[];
  exceptionReasons: ExceptionReason[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateCaseRequest {
  title: string;
  customerName: string;
  insuranceType: string;
  claimAmount: number;
  priority: Priority;
  deadline?: string;
  reportContent?: string;
  reportAttachments?: AttachmentInput[];
}

export interface SupplementCaseRequest {
  supplementNotes?: string;
  supplementAttachments?: AttachmentInput[];
  version: number;
}

export interface AuditCaseRequest {
  action: 'approve' | 'return';
  version: number;
  remark?: string;
  payoutAmount?: number;
  payoutAttachments?: AttachmentInput[];
}

export interface ReviewCaseRequest {
  action: 'archive' | 'return';
  version: number;
  remark?: string;
  payoutAmount?: number;
}

export interface BatchProcessRequest {
  caseIds: number[];
  action: string;
  remark?: string;
  payoutAmount?: number;
  payoutAttachments?: AttachmentInput[];
}

export interface BatchResult {
  id: number;
  caseNo: string;
  success: boolean;
  message: string;
}

export interface CaseFilter {
  status?: ClaimStatus;
  priority?: Priority;
  handler?: string;
  deadlineFrom?: string;
  deadlineTo?: string;
  page?: number;
  pageSize?: number;
}

export interface ClaimStats {
  total: number;
  pendingSupplement: number;
  underReview: number;
  completed: number;
  returned: number;
  highPriority: number;
}

export interface WarningQueue {
  normal: ClaimCase[];
  approaching: ClaimCase[];
  overdue: ClaimCase[];
}

export interface BatchProcessResponse {
  batchNo?: string;
  successCount: number;
  failedCount: number;
  results: BatchResult[];
}
