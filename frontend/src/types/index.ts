export interface HarvestRecord {
  id: number;
  recordNo: string;
  title: string;
  cropType: string;
  quantity: number;
  unit: string;
  harvestDate: string;
  fieldLocation: string;
  status: HarvestStatus;
  currentHandler: string;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  remark: string;
}

export type HarvestStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'PASSED'
  | 'REVIEWED'
  | 'ARCHIVED'
  | 'LACK_OF_MATERIAL'
  | 'OVERDUE'
  | 'RETURNED';

export const HarvestStatusMap: Record<HarvestStatus, string> = {
  PENDING: '待接单',
  ACCEPTED: '已接单',
  PASSED: '验收通过',
  REVIEWED: '复核通过',
  ARCHIVED: '已归档',
  LACK_OF_MATERIAL: '缺材料',
  OVERDUE: '逾期',
  RETURNED: '退回补正',
};

export const HarvestStatusColor: Record<HarvestStatus, string> = {
  PENDING: 'orange',
  ACCEPTED: 'blue',
  PASSED: 'cyan',
  REVIEWED: 'green',
  ARCHIVED: 'green',
  LACK_OF_MATERIAL: 'red',
  OVERDUE: 'red',
  RETURNED: 'red',
};

export const STATUS_OPTIONS = [
  { value: 'PENDING', label: '待接单' },
  { value: 'ACCEPTED', label: '已接单' },
  { value: 'PASSED', label: '验收通过' },
  { value: 'REVIEWED', label: '复核通过' },
  { value: 'ARCHIVED', label: '已归档' },
  { value: 'LACK_OF_MATERIAL', label: '缺材料' },
  { value: 'OVERDUE', label: '逾期' },
  { value: 'RETURNED', label: '退回补正' },
];

export interface Attachment {
  id: number;
  recordId: number;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  uploadedBy: string;
  category: 'EVIDENCE' | 'RECEIPT' | 'OTHER';
  createdAt: string;
}

export interface ProcessingLog {
  id: number;
  recordId: number;
  action: string;
  fromStatus: string | null;
  toStatus: string;
  operatorId: number;
  operatorName: string;
  remark: string;
  evidenceIds: number[];
  createdAt: string;
}

export interface PageParams {
  page: number;
  pageSize: number;
}

export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface HarvestQueryParams extends PageParams {
  status?: HarvestStatus;
  keyword?: string;
}

export interface HarvestFormData {
  recordNo?: string;
  title: string;
  cropType: string;
  harvestDate: string;
  quantity: number;
  unit: string;
  fieldLocation: string;
  currentHandler: string;
  remark?: string;
}

export type UserRole = 'FIELD_ADMIN' | 'AGRONOMIST' | 'DIRECTOR';

export const RoleMap: Record<UserRole, string> = {
  FIELD_ADMIN: '田间管理员',
  AGRONOMIST: '农技员',
  DIRECTOR: '合作社主任',
};

export interface UserInfo {
  id: number;
  username: string;
  name: string;
  role: UserRole;
  avatar?: string;
}

export interface ImportBatch {
  id: number;
  batchNo: string;
  source: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  status: BatchStatus;
  importedAt: string;
  importedBy: string;
  remark?: string;
}

export type BatchStatus = 'PROCESSING' | 'COMPLETED' | 'FAILED';

export const BatchStatusMap: Record<BatchStatus, string> = {
  PROCESSING: '处理中',
  COMPLETED: '全部成功',
  FAILED: '部分失败',
};

export const BatchStatusColor: Record<BatchStatus, string> = {
  PROCESSING: 'blue',
  COMPLETED: 'green',
  FAILED: 'red',
};

export interface ImportRecord {
  id: number;
  batchId: number;
  rowNo: number;
  recordNo: string;
  rawData: string;
  status: ImportRecordStatus;
  errorMessage?: string;
  recordId?: number;
  createdAt: string;
}

export type ImportRecordStatus = 'SUCCESS' | 'FAILED' | 'PENDING';

export const ImportRecordStatusMap: Record<ImportRecordStatus, string> = {
  SUCCESS: '成功',
  FAILED: '失败',
  PENDING: '待处理',
};

export const ImportRecordStatusColor: Record<ImportRecordStatus, string> = {
  SUCCESS: 'green',
  FAILED: 'red',
  PENDING: 'orange',
};

export interface BatchDiffRecord {
  importRecordId: number;
  recordId: number;
  recordNo: string;
  rawData: any;
  currentData: {
    title: string;
    cropType: string;
    quantity: number;
    unit: string;
    harvestDate: string;
    fieldLocation: string;
    status: string;
    version: number;
  } | null;
  hasChanges: boolean;
}

export interface BatchDiffResult {
  batchId: number;
  batchNo: string;
  diffs: BatchDiffRecord[];
}

export interface ImportResultItem {
  rowNo: number;
  recordNo?: string;
  success: boolean;
  errorMessage?: string;
  recordId?: number;
}

export interface BatchImportResult {
  batchId: number;
  batchNo: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  results: ImportResultItem[];
}

export interface BatchRetryResult {
  batchId: number;
  batchNo: string;
  retryCount: number;
  successCount: number;
  failCount: number;
  results: ImportResultItem[];
}

export interface BatchOperationResult {
  total: number;
  successCount: number;
  failCount: number;
  results: Array<{
    recordId: number;
    recordNo: string;
    success: boolean;
    fromStatus: string;
    toStatus: string;
    message: string;
  }>;
}

export interface ImportBatchDetail extends ImportBatch {
  records: ImportRecord[];
}

export interface StatisticsData {
  total: number;
  pending: number;
  accepted: number;
  passed: number;
  reviewed: number;
  archived: number;
  lackOfMaterial: number;
  overdue: number;
  returned: number;
  abnormal: number;
}

export interface RoleStatistics {
  role: UserRole;
  roleName: string;
  count: number;
}

export interface AuditNote {
  id: number;
  recordId: number;
  note: string;
  authorId: number;
  authorName: string;
  createdAt: string;
}

export interface BatchImportData {
  source: string;
  remark?: string;
  items: HarvestFormData[];
}

export type ExceptionTypeEnum =
  | 'MATERIAL'
  | 'TIME'
  | 'QUALITY'
  | 'LACK_OF_MATERIAL'
  | 'OVERDUE'
  | 'STATUS_CONFLICT'
  | 'OTHER';

export const ExceptionTypeLabelMap: Record<ExceptionTypeEnum, string> = {
  MATERIAL: '材料问题',
  TIME: '时间问题',
  QUALITY: '质量问题',
  LACK_OF_MATERIAL: '缺材料',
  OVERDUE: '逾期',
  STATUS_CONFLICT: '状态冲突',
  OTHER: '其他问题',
};

export interface ExceptionReason {
  id: number;
  recordId: number;
  type: ExceptionTypeEnum;
  reason: string;
  remark?: string;
  operatorId: number;
  operatorName?: string;
  createdAt: string;
}

export type AttachmentCategoryEnum = 'EVIDENCE' | 'RECEIPT' | 'OTHER';

export const AttachmentCategoryLabelMap: Record<AttachmentCategoryEnum, string> = {
  EVIDENCE: '证据附件',
  RECEIPT: '收据凭证',
  OTHER: '其他',
};

export interface CreateAttachmentData {
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  category?: AttachmentCategoryEnum;
}

export interface MarkAbnormalData {
  exceptionType: string;
  reason: string;
  version?: number;
  remark?: string;
}

export interface BatchPassData {
  recordIds: number[];
  remark?: string;
}

export interface BatchReviewData {
  recordIds: number[];
  remark?: string;
}

export interface BatchRejectData {
  recordIds: number[];
  exceptionType: string;
  reason: string;
  remark?: string;
}
