export type Role = 'production_manager' | 'quality_supervisor' | 'scheduler_clerk';
export type DeliveryStatus = '待核验' | '核验失败' | '核验完成';
export type Priority = '高' | '中' | '低';
export type ImportResultType = '新增' | '覆盖' | '冲突';
export type BatchFailureType = '缺证据' | '越权' | '旧版本' | '状态冲突';

export interface User {
  id: string;
  username: string;
  realName: string;
  role: Role;
  createdAt: string;
}

export interface Attachment {
  id: string;
  deliveryId: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  uploadedBy: string;
  uploadedAt: string;
  category: string;
}

export interface DeliveryOrder {
  id: string;
  orderNo: string;
  storeName: string;
  deliveryDate: string;
  totalAmount: number;
  status: DeliveryStatus;
  responsiblePerson: string;
  priority: Priority;
  deadline: string;
  currentHandler: string;
  exceptionTags: string[];
  loadingDetail: string;
  signDetail: string;
  differenceNote: string;
  result: string;
  returnReason: string;
  auditRemark: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditTrail {
  id: string;
  deliveryId: string;
  action: string;
  oldStatus: string;
  newStatus: string;
  operatorId: string;
  operatorName: string;
  operatorRole: Role;
  remark: string;
  createdAt: string;
}

export interface ImportRecord {
  id: string;
  batchNo: string;
  importedAt: string;
  importedBy: string;
  totalCount: number;
  successCount: number;
  failureCount: number;
  retryCount: number;
  fileName: string;
}

export interface ImportDetail {
  id: string;
  importRecordId: string;
  deliveryId: string;
  orderNo: string;
  resultType: ImportResultType;
  success: boolean;
  errorMessage: string;
  rowIndex: number;
  processedAt: string;
  isRetry: boolean;
  originalDetailId: string;
  rawRowData: string;
}

export interface BatchProcessItem {
  deliveryId: string;
  version: number;
}

export interface BatchProcessResult {
  deliveryId: string;
  orderNo: string;
  success: boolean;
  failureType?: BatchFailureType;
  errorMessage?: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}
