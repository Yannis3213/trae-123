export interface ApiResponse<T> {
  code: number;
  message: string;
  data?: T;
}

export interface UserInfo {
  username: string;
  name: string;
  role: 'advisor' | 'specialist' | 'manager';
}

export interface LoginResponse {
  token: string;
  user: UserInfo;
}

export type ReviewStatus = 'pending' | 'processing' | 'closed' | 'rejected';
export type Priority = 'high' | 'medium' | 'low';

export interface ReviewItem {
  id: number;
  orderNo: string;
  customerName: string;
  priority: Priority;
  status: ReviewStatus;
  creator: string;
  currentHandler: string;
  deadline: string;
  responsiblePerson: string;
  exceptionTags: string[];
  createdAt: string;
}

export interface ReviewListResponse {
  list: ReviewItem[];
  total: number;
}

export interface ReviewBasicInfo {
  id: number;
  orderNo: string;
  customerName: string;
  idCard: string;
  priority: Priority;
  status: ReviewStatus;
  creator: string;
  currentHandler: string;
  deadline: string;
  responsiblePerson: string;
  exceptionTags: string[];
  version: number;
  auditRemark: string;
  rejectReason: string;
  createdAt: string;
  updatedAt: string;
  isTimeout: boolean;
}

export interface AccountMaterialsInfo {
  idCardFront: boolean;
  idCardBack: boolean;
  bankCard: boolean;
  riskAssessment: boolean;
  accountApplication: boolean;
}

export interface ImageMaterialsInfo {
  signaturePhoto: boolean;
  scenePhoto: boolean;
  idCardHoldPhoto: boolean;
  bankCardHoldPhoto: boolean;
}

export interface ArchiveInfo {
  reviewOpinion: string;
  archiveStatus: 'pending' | 'completed';
  reviewer: string;
  reviewTime: string;
}

export interface AuditLogInfo {
  id: number;
  operator: string;
  operation: string;
  oldStatus: string;
  newStatus: string;
  remark: string;
  createdAt: string;
}

export interface ReviewDetailResponse {
  basicInfo: ReviewBasicInfo;
  accountMaterials: AccountMaterialsInfo;
  imageMaterials: ImageMaterialsInfo;
  archive: ArchiveInfo;
  auditLogs: AuditLogInfo[];
}

export interface CreateReviewRequest {
  customerName: string;
  idCard: string;
  priority: Priority;
  deadline: string;
  responsiblePerson: string;
  auditRemark?: string;
}

export interface UpdateStatusRequest {
  targetStatus: ReviewStatus;
  version: number;
  remark?: string;
  rejectReason?: string;
}

export interface SaveMaterialsRequest {
  idCardFront: boolean;
  idCardBack: boolean;
  bankCard: boolean;
  riskAssessment: boolean;
  accountApplication: boolean;
}

export interface SaveImagesRequest {
  signaturePhoto: boolean;
  scenePhoto: boolean;
  idCardHoldPhoto: boolean;
  bankCardHoldPhoto: boolean;
}

export interface SaveArchiveRequest {
  reviewOpinion: string;
  archiveStatus: 'pending' | 'completed';
}

export interface FailDetail {
  row: number;
  content: string;
  reason: string;
}

export interface BatchImportResponse {
  batchId: number;
  batchNo: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  details?: FailDetail[];
}

export interface AuditStatsResponse {
  totalCount: number;
  pendingCount: number;
  processingCount: number;
  closedCount: number;
  timeoutCount: number;
  missingCount: number;
  exceptionStats: Record<string, number>;
}

export interface AuditLogDetail {
  id: number;
  reviewId: number;
  orderNo: string;
  customerName: string;
  operator: string;
  operation: string;
  oldStatus: string;
  newStatus: string;
  remark: string;
  createdAt: string;
}

export interface AuditLogListResponse {
  list: AuditLogDetail[];
  total: number;
}

export const StatusMap: Record<ReviewStatus, { label: string; color: string }> = {
  pending: { label: '待派发', color: 'bg-warning-50 text-warning-700 border-warning-200' },
  processing: { label: '处理中', color: 'bg-primary-50 text-primary-700 border-primary-200' },
  closed: { label: '已关闭', color: 'bg-success-50 text-success-700 border-success-200' },
  rejected: { label: '退回补正', color: 'bg-danger-50 text-danger-700 border-danger-200' },
};

export const PriorityMap: Record<Priority, { label: string; color: string; dotColor: string }> = {
  high: { label: '高', color: 'text-danger-700', dotColor: 'bg-danger-500' },
  medium: { label: '中', color: 'text-warning-700', dotColor: 'bg-warning-500' },
  low: { label: '低', color: 'text-neutral-500', dotColor: 'bg-neutral-400' },
};

export const RoleMap: Record<string, string> = {
  advisor: '理财顾问',
  specialist: '合规专员',
  manager: '营业部经理',
};

export const ErrorCodeMap: Record<number, string> = {
  40001: '缺少开户资料',
  40002: '缺少影像资料',
  40003: '复核归档信息不完整',
  40004: '该单据已超时',
  40005: '已退回补正，请填写退回原因',
  40009: '单据状态已变更，请刷新后重试',
  40100: '未授权，请先登录',
  40300: '无权限执行此操作',
  40400: '资源不存在',
};
