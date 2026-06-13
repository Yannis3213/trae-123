export const API_BASE_URL = "http://localhost:8104/api";

export interface User {
  id: string;
  username: string;
  name: string;
  role: string;
  roleName: string;
}

export interface EvidenceItem {
  name: string;
  url: string;
  type: string;
}

export interface WorkOrder {
  id: string;
  orderNo: string;
  status: string;
  statusName: string;
  version: number;
  isOverdue: number;
  isTimeout: number;
  dueDate: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  reportSource: string;
  reportTime: string;
  reportContent: string;
  reportEvidence: EvidenceItem[];
  leakType: string;
  leakLocation: string;
  reportBy: string;
  reportByName: string;
  reportVerified: number;
  dispatchTime: string;
  dispatchPerson: string;
  dispatchPersonName: string;
  repairTeam: string;
  repairContent: string;
  materialUsed: string;
  repairEvidence: EvidenceItem[];
  costAmount: number;
  dispatchVerified: number;
  visitTime: string;
  visitPerson: string;
  visitPersonName: string;
  visitResult: string;
  customerSatisfaction: number;
  visitEvidence: EvidenceItem[];
  visitVerified: number;
  currentHandler: string;
  currentHandlerName: string;
  batchId: string;
  batchNo: string;
  ledgerId: string;
  ledgerNo: string;
  source: string;
  importDiff: string;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  canApprove: boolean;
  canReturn: boolean;
  hasAllMaterials: boolean;
  missingMaterials: string[];
  exceptions: ExceptionReason[];
  records: ProcessingRecord[];
  auditNotes: AuditNote[];
  attachments: Attachment[];
}

export interface WorkOrderStat {
  pendingReview: number;
  reviewPassed: number;
  synced: number;
  returned: number;
  overdue: number;
  timeout: number;
  total: number;
}

export interface ProcessingRecord {
  id: string;
  workOrderId: string;
  action: string;
  module: string;
  fromStatus: string;
  toStatus: string;
  operator: string;
  operatorName: string;
  operatorRole: string;
  operatorRoleName: string;
  remarks: string;
  createdAt: string;
}

export interface AuditNote {
  id: string;
  workOrderId: string;
  note: string;
  operator: string;
  operatorName: string;
  operatorRole: string;
  operatorRoleName: string;
  createdAt: string;
}

export interface ExceptionReason {
  id: string;
  workOrderId: string;
  batchId: string;
  exceptionType: string;
  exceptionCode: string;
  reason: string;
  module: string;
  handler: string;
  handlerName: string;
  handlerRole: string;
  isResolved: number;
  resolvedAt: string;
  createdAt: string;
}

export interface Attachment {
  id: string;
  workOrderId: string;
  module: string;
  fileName: string;
  filePath: string;
  fileType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface BatchResultItem {
  id: string;
  orderNo: string;
  success: boolean;
  message: string;
  exceptionCode?: string;
}

export interface BatchResult {
  total: number;
  success: number;
  fail: number;
  items: BatchResultItem[];
  batchId: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}

export interface WorkOrderCreate {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  reportSource: string;
  reportContent: string;
  leakType: string;
  leakLocation: string;
  reportEvidence: EvidenceItem[];
  dueDate: string;
}

export interface ReportUpdate {
  reportSource: string;
  reportContent: string;
  leakType: string;
  leakLocation: string;
  reportEvidence: EvidenceItem[];
}

export interface DispatchUpdate {
  repairTeam: string;
  repairContent: string;
  materialUsed: string;
  repairEvidence: EvidenceItem[];
  costAmount: number;
}

export interface VisitUpdate {
  visitResult: string;
  customerSatisfaction: number;
  visitEvidence: EvidenceItem[];
}

export interface StatusUpdateRequest {
  workOrderId: string;
  targetStatus: string;
  version: number;
  reason: string;
  auditNote: string;
  requiredEvidence?: string[];
}

export interface BatchStatusRequest {
  workOrderIds: string[];
  targetStatus: string;
  reason: string;
}

export interface WorkOrderImportItem {
  ledgerNo: string;
  orderNo: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  reportSource: string;
  reportContent: string;
  leakType: string;
  leakLocation: string;
  dueDate: string;
  sourceSystem: string;
  originalData: string;
}

export interface ImportRequest {
  source: string;
  remarks: string;
  items: WorkOrderImportItem[];
}

export interface FailedItem {
  id: string;
  batchId: string;
  ledgerNo: string;
  orderNo: string;
  sourceSystem: string;
  originalData: string;
  errorCode: string;
  reason: string;
  retryStatus: string;
  retryStatusName: string;
  retryCount: number;
  lastRetryAt: string;
  createdAt: string;
}

export interface RetryRequest {
  batchId: string;
  itemIds: string[];
  errorCodes: string[];
  force?: boolean;
}

export interface RetryResult {
  total: number;
  success: number;
  fail: number;
  items: BatchResultItem[];
}

export interface BatchDetail {
  id: string;
  batchNo: string;
  source: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  importedAt: string;
  remarks: string;
  importedByName: string;
  importDiff?: string;
  ledgers: LedgerItem[];
  exceptions: BatchException[];
  auditNotes: BatchAuditNote[];
  failedItems: FailedItem[];
}

export interface BatchException {
  id: string;
  exceptionType: string;
  exceptionCode: string;
  reason: string;
  module: string;
  handlerName: string;
  isResolved: number;
  createdAt: string;
}

export interface BatchAuditNote {
  id: string;
  note: string;
  operatorName: string;
  operatorRole: string;
  createdAt: string;
}

export interface LedgerItem {
  id: string;
  ledgerNo: string;
  orderNo?: string;
  sourceSystem: string;
  importDiff: string;
  workOrderId?: string;
  status?: string;
  statusName?: string;
  createdAt: string;
  success: boolean;
}

export const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending_review: { label: "待审核", color: "bg-yellow-100 text-yellow-800" },
  review_passed: { label: "审核通过", color: "bg-blue-100 text-blue-800" },
  synced: { label: "已同步", color: "bg-green-100 text-green-800" },
  returned: { label: "退回补正", color: "bg-red-100 text-red-800" },
  rejected: { label: "已驳回", color: "bg-gray-100 text-gray-800" },
};

export const ROLE_MAP: Record<string, string> = {
  window_staff: "窗口人员",
  meter_supervisor: "抄表主管",
  business_manager: "营业经理",
};

export const MODULE_MAP: Record<string, string> = {
  report: "报漏报修",
  dispatch: "抢修派单",
  visit: "用户回访",
};
