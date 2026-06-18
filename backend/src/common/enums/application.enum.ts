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

export enum ListGroup {
  PENDING_CORRECTION = 'PENDING_CORRECTION',
  REVIEWING = 'REVIEWING',
  COMPLETED = 'COMPLETED',
}

export const GroupStatusMap: Record<ListGroup, ApplicationStatus[]> = {
  [ListGroup.PENDING_CORRECTION]: [
    ApplicationStatus.PENDING_CORRECTION,
    ApplicationStatus.IMPORTED,
    ApplicationStatus.VET_RETURNED,
    ApplicationStatus.MANAGER_RETURNED,
    ApplicationStatus.OVERDUE,
  ],
  [ListGroup.REVIEWING]: [
    ApplicationStatus.FEEDER_SUBMITTED,
    ApplicationStatus.VET_REVIEWING,
    ApplicationStatus.VET_QUARANTINE_PASS,
    ApplicationStatus.MANAGER_REVIEWING,
    ApplicationStatus.MANAGER_SALES_CONFIRMED,
  ],
  [ListGroup.COMPLETED]: [ApplicationStatus.COMPLETED, ApplicationStatus.REJECTED],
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

export const RequiredAttachmentsByStatus: Record<ApplicationStatus, AttachmentRequiredType[]> = {
  [ApplicationStatus.PENDING_CORRECTION]: [],
  [ApplicationStatus.IMPORTED]: [],
  [ApplicationStatus.FEEDER_SUBMITTED]: [
    AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD,
    AttachmentRequiredType.FEEDER_HEALTH_CERT,
  ],
  [ApplicationStatus.VET_REVIEWING]: [
    AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD,
    AttachmentRequiredType.FEEDER_HEALTH_CERT,
  ],
  [ApplicationStatus.VET_QUARANTINE_PASS]: [
    AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD,
    AttachmentRequiredType.FEEDER_HEALTH_CERT,
    AttachmentRequiredType.VET_QUARANTINE_REPORT,
    AttachmentRequiredType.VET_INSPECTION_PHOTO,
  ],
  [ApplicationStatus.VET_RETURNED]: [],
  [ApplicationStatus.MANAGER_REVIEWING]: [
    AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD,
    AttachmentRequiredType.FEEDER_HEALTH_CERT,
    AttachmentRequiredType.VET_QUARANTINE_REPORT,
    AttachmentRequiredType.VET_INSPECTION_PHOTO,
  ],
  [ApplicationStatus.MANAGER_SALES_CONFIRMED]: [
    AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD,
    AttachmentRequiredType.FEEDER_HEALTH_CERT,
    AttachmentRequiredType.VET_QUARANTINE_REPORT,
    AttachmentRequiredType.VET_INSPECTION_PHOTO,
    AttachmentRequiredType.MANAGER_SALES_CONTRACT,
  ],
  [ApplicationStatus.MANAGER_RETURNED]: [],
  [ApplicationStatus.COMPLETED]: [
    AttachmentRequiredType.FEEDER_LIVESTOCK_RECORD,
    AttachmentRequiredType.FEEDER_HEALTH_CERT,
    AttachmentRequiredType.VET_QUARANTINE_REPORT,
    AttachmentRequiredType.VET_INSPECTION_PHOTO,
    AttachmentRequiredType.MANAGER_SALES_CONTRACT,
    AttachmentRequiredType.MANAGER_DELIVERY_ORDER,
  ],
  [ApplicationStatus.OVERDUE]: [],
  [ApplicationStatus.REJECTED]: [],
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

export const ActionTypeDisplayMap: Record<ActionType, string> = {
  [ActionType.IMPORT]: '批量导入',
  [ActionType.CORRECT]: '补正',
  [ActionType.FEEDER_SUBMIT]: '饲养员提交',
  [ActionType.VET_PICKUP]: '兽医领取',
  [ActionType.VET_QUARANTINE_PASS]: '检疫通过',
  [ActionType.VET_RETURN]: '兽医退回',
  [ActionType.MANAGER_PICKUP]: '场长领取',
  [ActionType.MANAGER_SALES_CONFIRM]: '销售确认',
  [ActionType.MANAGER_COMPLETE]: '办结',
  [ActionType.MANAGER_RETURN]: '场长退回',
  [ActionType.REJECT]: '驳回',
  [ActionType.OVERDUE_MARK]: '逾期标记',
  [ActionType.UPLOAD_ATTACHMENT]: '上传附件',
  [ActionType.BATCH_ADVANCE]: '批量推进',
  [ActionType.CONFLICT_DETECTED]: '并发冲突检测',
};

export const RoleActionStatusMap: Record<string, { action: ActionType; label: string; fromStatuses: ApplicationStatus[] }[]> = {
  FEEDER: [
    { action: ActionType.FEEDER_SUBMIT, label: '补正并提交', fromStatuses: [ApplicationStatus.IMPORTED, ApplicationStatus.PENDING_CORRECTION, ApplicationStatus.VET_RETURNED, ApplicationStatus.MANAGER_RETURNED] },
  ],
  VET_SUPERVISOR: [
    { action: ActionType.VET_PICKUP, label: '领取', fromStatuses: [ApplicationStatus.FEEDER_SUBMITTED] },
    { action: ActionType.VET_QUARANTINE_PASS, label: '检疫通过', fromStatuses: [ApplicationStatus.VET_REVIEWING] },
    { action: ActionType.VET_RETURN, label: '退回', fromStatuses: [ApplicationStatus.VET_REVIEWING] },
  ],
  FARM_MANAGER: [
    { action: ActionType.MANAGER_PICKUP, label: '领取', fromStatuses: [ApplicationStatus.VET_QUARANTINE_PASS] },
    { action: ActionType.MANAGER_SALES_CONFIRM, label: '销售确认', fromStatuses: [ApplicationStatus.MANAGER_REVIEWING] },
    { action: ActionType.MANAGER_COMPLETE, label: '办结', fromStatuses: [ApplicationStatus.MANAGER_SALES_CONFIRMED] },
    { action: ActionType.MANAGER_RETURN, label: '退回', fromStatuses: [ApplicationStatus.MANAGER_REVIEWING, ApplicationStatus.MANAGER_SALES_CONFIRMED] },
  ],
};

export const RoleAdvanceableStatuses: Record<string, ApplicationStatus[]> = {
  FEEDER: [ApplicationStatus.IMPORTED, ApplicationStatus.PENDING_CORRECTION, ApplicationStatus.VET_RETURNED, ApplicationStatus.MANAGER_RETURNED],
  VET_SUPERVISOR: [ApplicationStatus.FEEDER_SUBMITTED, ApplicationStatus.VET_REVIEWING],
  FARM_MANAGER: [ApplicationStatus.VET_QUARANTINE_PASS, ApplicationStatus.MANAGER_REVIEWING, ApplicationStatus.MANAGER_SALES_CONFIRMED],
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

export enum ExceptionType {
  ATTACHMENT_MISSING = 'ATTACHMENT_MISSING',
  RETURN = 'RETURN',
  OVERDUE = 'OVERDUE',
  CONFLICT = 'CONFLICT',
  BATCH_FAIL = 'BATCH_FAIL',
  OTHER = 'OTHER',
}

export enum AuditType {
  IMPORT = 'IMPORT',
  STATUS_CHANGE = 'STATUS_CHANGE',
  BATCH_ADVANCE = 'BATCH_ADVANCE',
  EXCEPTION = 'EXCEPTION',
}

export const AuditTypeDisplayMap: Record<AuditType, string> = {
  [AuditType.IMPORT]: '批量导入',
  [AuditType.STATUS_CHANGE]: '状态变更',
  [AuditType.BATCH_ADVANCE]: '批量推进',
  [AuditType.EXCEPTION]: '异常检测',
};

export const AuditTypeTagMap: Record<AuditType, string> = {
  [AuditType.IMPORT]: 'success',
  [AuditType.STATUS_CHANGE]: 'primary',
  [AuditType.BATCH_ADVANCE]: 'warning',
  [AuditType.EXCEPTION]: 'danger',
};

export const ExceptionTypeDisplayMap: Record<ExceptionType, string> = {
  [ExceptionType.ATTACHMENT_MISSING]: '缺附件',
  [ExceptionType.RETURN]: '退回',
  [ExceptionType.OVERDUE]: '逾期',
  [ExceptionType.CONFLICT]: '并发冲突',
  [ExceptionType.BATCH_FAIL]: '批量失败',
  [ExceptionType.OTHER]: '其他',
};
