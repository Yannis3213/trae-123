export type Role = 'REGISTRAR' | 'AUDITOR' | 'REVIEWER';

export type ClaimStatus = 'PENDING_SUPPLEMENT' | 'UNDER_REVIEW' | 'COMPLETED' | 'RETURNED';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type WarningLevel = 'NORMAL' | 'APPROACHING' | 'OVERDUE';

export interface User {
  id: string;
  name: string;
  role: Role;
  avatar?: string;
}

export interface ProcessRecord {
  id: string;
  action: string;
  operator: string;
  remark?: string;
  createdAt: string;
}

export interface ExceptionReason {
  id: string;
  reason: string;
  level: string;
  createdAt: string;
}

export interface ClaimCase {
  id: string;
  caseNo: string;
  title?: string;
  customerName: string;
  insuranceType: string;
  claimAmount: number;
  reportTime: string;
  reportContent: string;
  status: ClaimStatus;
  priority: Priority;
  deadline: string;
  registrar: string;
  auditor?: string;
  reviewer?: string;
  supplementNote?: string;
  supplementAttachment?: string;
  payoutAmount?: number;
  payoutTime?: string;
  reviewNote?: string;
  version?: number;
  attachments?: string[];
  processRecords?: ProcessRecord[];
  auditNotes?: string[];
  exceptionReasons?: ExceptionReason[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateCaseRequest {
  customerName: string;
  insuranceType: string;
  claimAmount: number;
  reportContent: string;
  priority: Priority;
  deadline: string;
}

export interface UpdateCaseRequest {
  customerName?: string;
  insuranceType?: string;
  claimAmount?: number;
  reportContent?: string;
  priority?: Priority;
  deadline?: string;
  supplementNote?: string;
  supplementAttachment?: string;
}

export interface AuditRequest {
  passed: boolean;
  note?: string;
  payoutAmount?: number;
}

export interface BatchResult {
  id: string;
  caseNo: string;
  success: boolean;
  message: string;
}

export interface CaseFilter {
  registrar?: string;
  priority?: Priority;
  status?: ClaimStatus;
  deadlineFrom?: string;
  deadlineTo?: string;
  page?: number;
  pageSize?: number;
}
