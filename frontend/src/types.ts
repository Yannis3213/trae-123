export type Role = 'customer_service' | 'safety_supervisor' | 'operations_manager';
export type Status =
  | 'pending_dispatch'
  | 'material_missing'
  | 'processing'
  | 'returned_correction'
  | 'timeout_overdue'
  | 'closed';
export type EvidenceType =
  | 'customer_application'
  | 'identity_verification'
  | 'site_survey'
  | 'meter_replacement'
  | 'construction_dispatch'
  | 'acceptance_confirmation'
  | 'pressure_test'
  | 'other';
export type ActionType =
  | 'create'
  | 'dispatch'
  | 'submit_material'
  | 'return_material'
  | 'start_process'
  | 'verify_meter'
  | 'verify_dispatch'
  | 'confirm_acceptance'
  | 'assign_handler'
  | 'return_correction'
  | 'mark_timeout'
  | 'close'
  | 'reopen'
  | 'note';

export interface User {
  id: string;
  username: string;
  realName: string;
  role: Role;
  roleLabel: string;
}

export interface ApplicationSummary {
  id: string;
  applicationNo: string;
  batchNo?: string;
  customerName: string;
  customerAddress: string;
  customerPhone?: string;
  oldMeterNo: string;
  newMeterNo?: string;
  meterType?: string;
  replaceReason?: string;
  deadlineDate?: string;
  currentStatus: Status;
  currentStatusLabel: string;
  handlerId?: string;
  handlerName?: string;
  assigneeId?: string;
  assigneeName?: string;
  dispatchVerified?: boolean;
  dispatchVerifiedAt?: string;
  dispatchVerifiedBy?: string;
  exceptionReason?: string;
  nextAction?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Attachment {
  id: string;
  evidenceType: EvidenceType;
  evidenceTypeLabel: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  uploadedBy: string;
  uploaderName: string;
  uploadedAt: string;
  remark?: string;
}

export interface ProcessingRecord {
  id: string;
  actionType: ActionType;
  fromStatus?: string;
  toStatus?: string;
  operatorId: string;
  operatorName: string;
  operatorRole: string;
  remark?: string;
  operationAt: string;
  batchOperationId?: string;
  versionBefore?: number;
  versionAfter?: number;
}

export interface AuditNote {
  id: string;
  content: string;
  noteType: string;
  userId: string;
  userName: string;
  userRole: string;
  createdAt: string;
}

export interface ProcessingException {
  id: string;
  exceptionType: string;
  errorCode?: string;
  detail: string;
  retryable?: boolean;
  versionBefore?: number;
  versionAfter?: number;
  operatorId?: string;
  operatorRole?: string;
  isResolved: boolean;
  resolution?: string;
  applicationId?: string;
  batchOperationId?: string;
  importBatchId?: string;
  createdAt: string;
}

export interface ApplicationDetail {
  application: ApplicationSummary & {
    batchSource?: string;
    offlineLedgerNo?: string;
  };
  attachments: Attachment[];
  records: ProcessingRecord[];
  audits: AuditNote[];
  exceptions: ProcessingException[];
  evidenceSummary: Record<string, { id: string; fileName: string; uploadedAt: string; uploaderName: string }[]>;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}
