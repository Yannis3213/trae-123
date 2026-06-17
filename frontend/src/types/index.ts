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

export interface Attachment {
  id: number;
  name: string;
  type: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
  url: string;
  category: 'idcard_front' | 'idcard_back' | 'bankcard' | 'risk_assessment' | 'account_application' | 'signature_photo' | 'scene_photo' | 'idcard_hold' | 'bankcard_hold' | 'other';
}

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
  version: number;
  batchId?: number;
  batchNo?: string;
  processingResult?: string;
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
  batchId?: number;
  batchNo?: string;
  processingResult?: string;
  processingTime?: string;
  processor?: string;
}

export interface AccountMaterialsInfo {
  idCardFront: boolean;
  idCardBack: boolean;
  bankCard: boolean;
  riskAssessment: boolean;
  accountApplication: boolean;
  missingItems: string[];
}

export interface ImageMaterialsInfo {
  signaturePhoto: boolean;
  scenePhoto: boolean;
  idCardHoldPhoto: boolean;
  bankCardHoldPhoto: boolean;
  missingItems: string[];
}

export interface ArchiveInfo {
  reviewOpinion: string;
  archiveStatus: 'pending' | 'completed';
  reviewer: string;
  reviewTime: string;
  archiveNumber: string;
  archiveLocation: string;
}

export interface AuditLogInfo {
  id: number;
  operator: string;
  operatorRole: string;
  operation: string;
  oldStatus: string;
  newStatus: string;
  remark: string;
  createdAt: string;
  ipAddress?: string;
}

export interface ReviewDetailResponse {
  basicInfo: ReviewBasicInfo;
  accountMaterials: AccountMaterialsInfo;
  imageMaterials: ImageMaterialsInfo;
  archive: ArchiveInfo;
  attachments: Attachment[];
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
  processingResult?: string;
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
  archiveNumber?: string;
  archiveLocation?: string;
}

export interface FailDetail {
  row: number;
  content: string;
  reason: string;
  errorCode?: number;
}

export interface BatchImportResponse {
  batchId: number;
  batchNo: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  importTime: string;
  importedBy: string;
  details?: FailDetail[];
}

export interface BatchInfo {
  id: number;
  batchNo: string;
  fileName: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  importTime: string;
  importedBy: string;
  status: 'processing' | 'completed' | 'failed';
}

export interface BatchListResponse {
  list: BatchInfo[];
  total: number;
}

export interface AuditStatsResponse {
  totalCount: number;
  pendingCount: number;
  processingCount: number;
  closedCount: number;
  timeoutCount: number;
  missingCount: number;
  exceptionStats: Record<string, number>;
  todayCount: number;
  avgProcessingTime: number;
}

export interface AuditLogDetail {
  id: number;
  reviewId: number;
  orderNo: string;
  customerName: string;
  operator: string;
  operatorRole: string;
  operation: string;
  oldStatus: string;
  newStatus: string;
  remark: string;
  createdAt: string;
  ipAddress?: string;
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
  0: '操作成功',
  40000: '请求参数错误',
  40001: '缺少开户资料',
  40002: '缺少影像资料',
  40003: '复核归档信息不完整',
  40004: '该单据已超时，请先处理超时预警',
  40005: '已退回补正，请填写退回原因',
  40006: '当前状态不允许执行此操作',
  40007: '该用户无权处理此单据',
  40008: '处理结果必填',
  40009: '单据状态已变更，请刷新后重试',
  40010: '批次不存在',
  40011: 'CSV格式错误',
  40012: '数据校验失败',
  40100: '未授权，请先登录',
  40101: 'Token已过期，请重新登录',
  40300: '无权限执行此操作',
  40400: '资源不存在',
  40900: '版本冲突',
  50000: '服务器内部错误',
  50001: '数据库错误',
  50002: '文件上传失败',
  50003: '第三方服务错误',
};

export const MaterialItemMap: Record<string, string> = {
  idCardFront: '身份证正面',
  idCardBack: '身份证反面',
  bankCard: '银行卡',
  riskAssessment: '风险测评报告',
  accountApplication: '开户申请书',
};

export const ImageItemMap: Record<string, string> = {
  signaturePhoto: '签名照',
  scenePhoto: '场景照',
  idCardHoldPhoto: '手持身份证照',
  bankCardHoldPhoto: '手持银行卡照',
};

export const ExceptionTagMap: Record<string, { label: string; color: string }> = {
  缺料: { label: '缺料', color: 'bg-warning-100 text-warning-700' },
  超时: { label: '超时', color: 'bg-danger-100 text-danger-700' },
  退回: { label: '退回', color: 'bg-danger-100 text-danger-700' },
};
