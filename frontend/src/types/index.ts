export type UserRole = 'agent' | 'supervisor' | 'manager';

export interface User {
  id: number;
  username: string;
  realName: string;
  role: UserRole;
  phone?: string;
  department?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Token {
  accessToken: string;
  tokenType: string;
  user?: User;
}

export type ComplaintStatus =
  | '待提交'
  | '重新提交'
  | '待质检'
  | '已退回'
  | '待复核'
  | '主管退回'
  | '已完成';

export interface Evidence {
  id: number;
  complaintId: number;
  uploadBy: number;
  evidenceType: string;
  fileName: string;
  fileUrl: string;
  description?: string;
  createdAt: string;
}

export interface OperationLog {
  id: number;
  complaintId: number;
  operatorId: number;
  operatorRole: UserRole;
  action: string;
  fromStatus: ComplaintStatus;
  toStatus: ComplaintStatus;
  remark?: string;
  exceptionReason?: string;
  evidenceRef?: any[];
  extraData?: any;
  createdAt: string;
  operatorName?: string;
}

export interface UpgradeComplaint {
  id: number;
  complaintNo: string;
  batchNo?: string;
  customerName: string;
  customerPhone: string;
  idCard?: string;
  address?: string;
  source: string;
  channel?: string;
  complaintType?: string;
  complaintContent: string;
  complaintLevel?: string;
  involvedProduct?: string;
  involvedAmount: number;
  originalDept?: string;
  originalHandler?: string;
  originalStatus?: string;
  status: ComplaintStatus;
  subStatus?: string;
  agentSubmitBy?: number;
  agentSubmitAt?: string;
  agentEvidence?: string;
  agentRemark?: string;
  supervisorHandleBy?: number;
  supervisorHandleAt?: string;
  supervisorResult?: string;
  supervisorEvidence?: string;
  supervisorRemark?: string;
  exceptionReason?: string;
  assignedDept?: string;
  assignedHandler?: string;
  managerConfirmBy?: number;
  managerConfirmAt?: string;
  managerResult?: string;
  managerEvidence?: string;
  managerRemark?: string;
  compensationAmount?: number;
  compensationMethod?: string;
  isDuplicate?: boolean;
  duplicateOf?: number;
  hasDifference?: boolean;
  differenceDetail?: string;
  resubmitCount?: number;
  createdAt: string;
  updatedAt: string;
  evidences?: Evidence[];
  operations?: OperationLog[];
}

export interface ImportBatch {
  id: number;
  batchNo: string;
  source: string;
  importCount: number;
  successCount: number;
  failCount: number;
  duplicateCount: number;
  differenceCount: number;
  fileName?: string;
  importedBy?: number;
  importedAt?: string;
  remark?: string;
}

export interface ComplaintListGrouped {
  pendingSubmit: UpgradeComplaint[];
  resubmitted: UpgradeComplaint[];
  pendingQuality: UpgradeComplaint[];
  returned: UpgradeComplaint[];
  pendingReview: UpgradeComplaint[];
  supervisorReturned: UpgradeComplaint[];
  completed: UpgradeComplaint[];
  allItems: UpgradeComplaint[];
  total: number;
}

export interface EvidencePayload {
  evidenceType: string;
  fileName: string;
  fileUrl: string;
  description?: string;
}

export interface UpgradePayload {
  remark?: string;
  evidences?: EvidencePayload[];
}

export interface TransferPayload {
  result: string;
  assignedDept?: string;
  assignedHandler?: string;
  exceptionReason?: string;
  remark?: string;
  evidences?: EvidencePayload[];
}

export interface ConfirmPayload {
  result: string;
  compensationAmount?: number;
  compensationMethod?: string;
  remark?: string;
  evidences?: EvidencePayload[];
}

export interface RejectPayload {
  remark?: string;
  evidences?: EvidencePayload[];
}

export interface ResubmitPayload {
  remark?: string;
  evidences?: EvidencePayload[];
}

export interface BatchActionRequest {
  ids: number[];
  payload?: any;
}

export interface StatItem {
  label: string;
  value: number;
  key: string;
}

export interface RoleStats {
  role: UserRole;
  total: number;
  pending: number;
  completed: number;
  returned: number;
  items: StatItem[];
}

export interface StatOverall {
  total: number;
  pendingSubmit: number;
  resubmitted: number;
  pendingQuality: number;
  returned: number;
  pendingReview: number;
  supervisorReturned: number;
  completed: number;
  totalAmount: number;
}

export interface StatResponse {
  agent: RoleStats;
  supervisor: RoleStats;
  manager: RoleStats;
  overall: StatOverall;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface ComplaintQueryParams {
  keyword?: string;
  source?: string;
  batchId?: number;
  status?: ComplaintStatus;
  page?: number;
  pageSize?: number;
}

export interface BatchActionItem {
  id: number;
  complaintNo?: string;
  success: boolean;
  reason?: string;
  newStatus?: ComplaintStatus;
}

export interface BatchActionResult {
  successCount: number;
  failCount: number;
  items: BatchActionItem[];
}

export interface LedgerRecord {
  id: number;
  complaintNo: string;
  batchNo?: string;
  source?: string;
  originalContent?: string;
  originalParsed?: Record<string, any>;
  hasDifference: boolean;
  differenceFields?: Record<string, any>;
  differenceDetail?: string;
  isDuplicate: boolean;
  duplicateOf?: string;
  duplicateCheckFields?: Record<string, any>;
  interceptReason?: string;
  importStatus: string;
  relatedComplaintStatus?: string;
  relatedComplaintId?: number;
  createdAt?: string;
}
