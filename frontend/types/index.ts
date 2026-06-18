export enum UserRole {
  FEEDER = 'FEEDER',
  VET_SUPERVISOR = 'VET_SUPERVISOR',
  FARM_MANAGER = 'FARM_MANAGER',
}

export const RoleDisplayMap: Record<UserRole, string> = {
  [UserRole.FEEDER]: '饲养员',
  [UserRole.VET_SUPERVISOR]: '兽医主管',
  [UserRole.FARM_MANAGER]: '场长',
};

export enum ApplicationStatus {
  PENDING_CORRECTION = 'PENDING_CORRECTION',
  IMPORTED = 'IMPORTED',
  FEEDER_SUBMITTED = 'FEEDER_SUBMITTED',
  VET_REVIEWING = 'VET_REVIEWING',
  VET_QUARANTINE_PASS = 'VET_QUARANTINE_PASS',
  VET_RETURNED = 'VET_RETURNED',
  MANAGER_REVIEWING = 'MANAGER_REVIEWING',
  MANAGER_SALES_CONFIRMED = 'MANAGER_SALES_CONFIRMED',
  MANAGER_RETURNED = 'MANAGER_RETURNED',
  COMPLETED = 'COMPLETED',
  OVERDUE = 'OVERDUE',
  REJECTED = 'REJECTED',
}

export const StatusDisplayMap: Record<ApplicationStatus, string> = {
  [ApplicationStatus.PENDING_CORRECTION]: '待补正',
  [ApplicationStatus.IMPORTED]: '已导入',
  [ApplicationStatus.FEEDER_SUBMITTED]: '饲养员已提交',
  [ApplicationStatus.VET_REVIEWING]: '复核中',
  [ApplicationStatus.VET_QUARANTINE_PASS]: '检疫通过',
  [ApplicationStatus.VET_RETURNED]: '兽医退回',
  [ApplicationStatus.MANAGER_REVIEWING]: '场长复核中',
  [ApplicationStatus.MANAGER_SALES_CONFIRMED]: '销售确认',
  [ApplicationStatus.MANAGER_RETURNED]: '场长退回',
  [ApplicationStatus.COMPLETED]: '办结',
  [ApplicationStatus.OVERDUE]: '逾期',
  [ApplicationStatus.REJECTED]: '已驳回',
};

export const StatusTagTypeMap: Record<ApplicationStatus, string> = {
  [ApplicationStatus.PENDING_CORRECTION]: 'warning',
  [ApplicationStatus.IMPORTED]: 'info',
  [ApplicationStatus.FEEDER_SUBMITTED]: 'primary',
  [ApplicationStatus.VET_REVIEWING]: '',
  [ApplicationStatus.VET_QUARANTINE_PASS]: 'success',
  [ApplicationStatus.VET_RETURNED]: 'danger',
  [ApplicationStatus.MANAGER_REVIEWING]: '',
  [ApplicationStatus.MANAGER_SALES_CONFIRMED]: 'success',
  [ApplicationStatus.MANAGER_RETURNED]: 'danger',
  [ApplicationStatus.COMPLETED]: 'success',
  [ApplicationStatus.OVERDUE]: 'danger',
  [ApplicationStatus.REJECTED]: 'info',
};

export enum ListGroup {
  PENDING_CORRECTION = 'PENDING_CORRECTION',
  REVIEWING = 'REVIEWING',
  COMPLETED = 'COMPLETED',
}

export const GroupDisplayMap: Record<ListGroup, string> = {
  [ListGroup.PENDING_CORRECTION]: '待补正',
  [ListGroup.REVIEWING]: '复核中',
  [ListGroup.COMPLETED]: '办结',
};

export enum AttachmentRequiredType {
  FEEDER_LIVESTOCK_RECORD = 'FEEDER_LIVESTOCK_RECORD',
  FEEDER_HEALTH_CERT = 'FEEDER_HEALTH_CERT',
  VET_QUARANTINE_REPORT = 'VET_QUARANTINE_REPORT',
  VET_INSPECTION_PHOTO = 'VET_INSPECTION_PHOTO',
  MANAGER_SALES_CONTRACT = 'MANAGER_SALES_CONTRACT',
  MANAGER_DELIVERY_ORDER = 'MANAGER_DELIVERY_ORDER',
}

export const AttachmentDisplayMap: Record<AttachmentRequiredType, string> = {
  [AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD]: '养殖记录',
  [AttachmentRequiredType.FEEDER_HEALTH_CERT]: '健康证明',
  [AttachmentRequiredType.VET_QUARANTINE_REPORT]: '检疫报告',
  [AttachmentRequiredType.VET_INSPECTION_PHOTO]: '现场查验照片',
  [AttachmentRequiredType.MANAGER_SALES_CONTRACT]: '销售合同',
  [AttachmentRequiredType.MANAGER_DELIVERY_ORDER]: '出库单',
};

export enum ActionType {
  IMPORT = 'IMPORT',
  CORRECT = 'CORRECT',
  FEEDER_SUBMIT = 'FEEDER_SUBMIT',
  VET_PICKUP = 'VET_PICKUP',
  VET_QUARANTINE_PASS = 'VET_QUARANTINE_PASS',
  VET_RETURN = 'VET_RETURN',
  MANAGER_PICKUP = 'MANAGER_PICKUP',
  MANAGER_SALES_CONFIRM = 'MANAGER_SALES_CONFIRM',
  MANAGER_COMPLETE = 'MANAGER_COMPLETE',
  MANAGER_RETURN = 'MANAGER_RETURN',
  REJECT = 'REJECT',
  OVERDUE_MARK = 'OVERDUE_MARK',
  UPLOAD_ATTACHMENT = 'UPLOAD_ATTACHMENT',
  BATCH_ADVANCE = 'BATCH_ADVANCE',
  CONFLICT_DETECTED = 'CONFLICT_DETECTED',
}

export const ActionDisplayMap: Record<ActionType, string> = {
  [ActionType.IMPORT]: '批量导入',
  [ActionType.CORRECT]: '信息补正',
  [ActionType.FEEDER_SUBMIT]: '饲养员提交',
  [ActionType.VET_PICKUP]: '兽医领取',
  [ActionType.VET_QUARANTINE_PASS]: '检疫通过',
  [ActionType.VET_RETURN]: '兽医退回',
  [ActionType.MANAGER_PICKUP]: '场长领取',
  [ActionType.MANAGER_SALES_CONFIRM]: '销售确认',
  [ActionType.MANAGER_COMPLETE]: '办结出库',
  [ActionType.MANAGER_RETURN]: '场长退回',
  [ActionType.REJECT]: '驳回',
  [ActionType.OVERDUE_MARK]: '逾期标记',
  [ActionType.UPLOAD_ATTACHMENT]: '附件上传',
  [ActionType.BATCH_ADVANCE]: '批量推进',
  [ActionType.CONFLICT_DETECTED]: '并发冲突',
};

export enum ImportRecordStatus {
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  PARTIAL = 'PARTIAL',
}

export const ImportStatusDisplayMap: Record<ImportRecordStatus, string> = {
  [ImportRecordStatus.SUCCESS]: '成功',
  [ImportRecordStatus.FAILED]: '失败',
  [ImportRecordStatus.PARTIAL]: '部分成功',
};

export interface LoginUser {
  id: string;
  username: string;
  realName: string;
  role: UserRole;
  roleName: string;
}

export interface ApiResult<T = any> {
  code?: number;
  message?: string;
  data?: T;
  [key: string]: any;
}

export interface PageResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SlaughterApplicationItem {
  id: string;
  applicationNo: string;
  farmName: string;
  livestockType: string;
  quantity: number;
  totalWeight: number | null;
  barnNo: string | null;
  batchNo: string | null;
  plannedDate: string | null;
  remark: string | null;
  status: ApplicationStatus;
  statusName: string;
  currentHandler: string | null;
  rejectReason: string | null;
  exceptionReason: string | null;
  hasException: boolean;
  isOverdue: boolean;
  deadline: string | null;
  correctionCount: number;
  importBatchId: string | null;
  createdBy: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationDetail extends SlaughterApplicationItem {
  attachments: ApplicationAttachment[];
  logs: ApplicationLogItem[];
}

export interface ApplicationAttachment {
  id: string;
  applicationId: string;
  attachmentType: AttachmentRequiredType;
  attachmentTypeName: string;
  fileName: string;
  filePath: string;
  fileSize: number | null;
  fileType: string | null;
  uploadedBy: string | null;
  isValid: boolean;
  createdAt: string;
}

export interface ApplicationLogItem {
  id: string;
  applicationId: string;
  actionType: ActionType;
  actionTypeName: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  operatorRole: UserRole | null;
  operatorRoleName: string | null;
  operatorId: string | null;
  operatorName: string | null;
  remark: string | null;
  exceptionDetail: string | null;
  extraData: Record<string, any> | null;
  createdAt: string;
}

export interface StatsResult {
  pendingCorrection: number;
  reviewing: number;
  completed: number;
  total: number;
  advanceableStatuses: ApplicationStatus[];
  actionMap: ActionMapItem[];
}

export interface ActionMapItem {
  action: ActionType;
  label: string;
  fromStatuses: ApplicationStatus[];
}

export interface RoleActionMapResult {
  role: UserRole;
  roleName: string;
  advanceableStatuses: ApplicationStatus[];
  actionMap: ActionMapItem[];
}

export interface BatchAdvanceResult {
  successIds: string[];
  failedIds: Array<{ id: string; reason: string }>;
  totalSuccess: number;
  totalFailed: number;
}

export interface ImportBatchItem {
  id: string;
  batchNo: string;
  fileName: string | null;
  totalCount: number;
  successCount: number;
  failedCount: number;
  status: ImportRecordStatus;
  statusName: string;
  importedBy: string | null;
  importedByName: string | null;
  remark: string | null;
  createdAt: string;
}

export interface ImportRecordItem {
  id: string;
  batchId: string;
  rowIndex: number;
  applicationNo: string | null;
  isSuccess: boolean;
  errorMessage: string | null;
  generatedApplicationId: string | null;
  rowData: Record<string, any> | null;
  createdAt: string;
}

export const ExceptionTypes = {
  ATTACHMENT_MISSING: 'ATTACHMENT_MISSING',
  RETURN: 'RETURN',
  OVERDUE: 'OVERDUE',
  CONFLICT: 'CONFLICT',
  BATCH_FAIL: 'BATCH_FAIL',
  OTHER: 'OTHER',
} as const;

export const AuditTypes = {
  IMPORT: 'IMPORT',
  STATUS_CHANGE: 'STATUS_CHANGE',
  BATCH_ADVANCE: 'BATCH_ADVANCE',
  EXCEPTION: 'EXCEPTION',
} as const;

export type ExceptionType = typeof ExceptionTypes[keyof typeof ExceptionTypes];
export type AuditType = typeof AuditTypes[keyof typeof AuditTypes];

export const AuditTypeDisplayMap: Record<AuditType, string> = {
  [AuditTypes.IMPORT]: '批量导入',
  [AuditTypes.STATUS_CHANGE]: '状态变更',
  [AuditTypes.BATCH_ADVANCE]: '批量推进',
  [AuditTypes.EXCEPTION]: '异常检测',
};

export const AuditTypeTagMap: Record<AuditType, string> = {
  [AuditTypes.IMPORT]: 'success',
  [AuditTypes.STATUS_CHANGE]: 'primary',
  [AuditTypes.BATCH_ADVANCE]: 'warning',
  [AuditTypes.EXCEPTION]: 'danger',
};

export const ExceptionTypeDisplayMap: Record<ExceptionType, string> = {
  [ExceptionTypes.ATTACHMENT_MISSING]: '缺附件',
  [ExceptionTypes.RETURN]: '退回',
  [ExceptionTypes.OVERDUE]: '逾期',
  [ExceptionTypes.CONFLICT]: '并发冲突',
  [ExceptionTypes.BATCH_FAIL]: '批量失败',
  [ExceptionTypes.OTHER]: '其他',
};

export interface AuditLogItem {
  id: string;
  auditType: AuditType;
  relatedId: string | null;
  relatedBatchId: string | null;
  actionDetail: string | null;
  changedData: Record<string, any> & { exceptionType?: ExceptionType } | null;
  operatorId: string | null;
  operatorName: string | null;
  operatorRole: string | null;
  operatorRoleName: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface BatchDetail {
  batch: ImportBatchItem;
  successRecords: ImportRecordItem[];
  failedRecords: ImportRecordItem[];
  totalCount: number;
  successCount: number;
  failedCount: number;
}
