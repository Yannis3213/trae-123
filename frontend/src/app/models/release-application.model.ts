export enum Role {
  REGISTRAR = 'registrar',
  AUDITOR = 'auditor',
  REVIEWER = 'reviewer',
  PM_ASSISTANT = 'pm_assistant',
  DEV_LEAD = 'dev_lead',
  DELIVERY_MGR = 'delivery_mgr'
}

export enum Status {
  PENDING_CORRECTION = 'pending_correction',
  REVIEWING = 'reviewing',
  COMPLETED = 'completed'
}

export enum Priority {
  NORMAL = 'normal',
  URGENT = 'urgent',
  EXTRA_URGENT = 'extra_urgent'
}

export enum ProcessAction {
  INITIATE = 'initiate',
  CORRECT = 'correct',
  HANDLE = 'handle',
  REVIEW = 'review',
  REJECT = 'reject',
  COMPLETE = 'complete'
}

export interface ReleaseApplication {
  id: number;
  applyNo: string;
  projectCode: string;
  projectName: string;
  contractor?: string;
  projectManager?: string;
  devLeadId?: number;
  deliveryMgrId?: number;
  description?: string;
  status: Status;
  importVersion: number;
  currentHandlerId?: number;
  requiredAttachments: string[];
  applyDate?: string;
  deadline?: string;
  isTimeout: boolean;
  priority: Priority;
  versionNo?: string;
  planReleaseTime?: string;
  actualReleaseTime?: string;
  versionRelease?: {
    changeContent?: string;
    testReport?: string;
    riskAssessment?: string;
  };
  rollbackPlan?: {
    rollbackSteps?: string;
    rollbackOwner?: string;
    rollbackVerify?: string;
  };
  reviewSummary?: {
    problemEncountered?: string;
    solution?: string;
    improvement?: string;
  };
  batchImportId?: number;
  creatorId?: number;
  createdAt?: string;
  updatedAt?: string;
  creatorName?: string;
  currentHandlerName?: string;
  devLeadName?: string;
  deliveryMgrName?: string;
  attachmentsCount?: number;
}

export interface Attachment {
  id: number;
  applicationId: number;
  attachmentType: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  fileUrl: string;
  uploadedBy: number;
  uploadedByName?: string;
  uploadedAt: string;
}

export interface ProcessRecord {
  id: number;
  applicationId: number;
  fromStatus: Status;
  toStatus: Status;
  operatorId: number;
  operatorName: string;
  remark?: string;
  failReason?: string;
  action?: ProcessAction;
  operatedAt: string;
}

export interface AuditLog {
  id: number;
  applicationId: number;
  applicationNo?: string;
  operatorId: number;
  operatorName: string;
  action: string;
  fromStatus: Status;
  toStatus: Status;
  remark: string;
  failReason: string;
  isSuccess: boolean;
  operatedAt: string;
  ipAddress: string;
}

export interface BatchImportBatch {
  id: number;
  batchNo: string;
  operatorId: number;
  operatorName: string;
  fileName: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  duplicateCount: number;
  conflictCount: number;
  overwriteCount: number;
  importedAt: string;
}

export interface BatchImportItem {
  id: number;
  batchId: number;
  rowNo: number;
  applyNo: string;
  isSuccess: boolean;
  conflictType?: string;
  failReason?: string;
  applicationId?: number;
}

export interface BatchProcessBatch {
  id: number;
  batchNo: string;
  actionType: ProcessAction;
  operatorId: number;
  operatorName: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  operatedAt: string;
}

export interface BatchProcessItem {
  id: number;
  batchId: number;
  applicationId: number;
  applicationNo: string;
  isSuccess: boolean;
  failReason: string;
  fromStatus: Status;
  toStatus: Status;
}

export const RoleDisplayNames: Record<Role, string> = {
  [Role.REGISTRAR]: '发布登记员',
  [Role.AUDITOR]: '发布审核主管',
  [Role.REVIEWER]: '软件外包项目组复核负责人',
  [Role.PM_ASSISTANT]: '项目助理',
  [Role.DEV_LEAD]: '开发负责人',
  [Role.DELIVERY_MGR]: '交付经理'
};

export const StatusDisplayNames: Record<Status, string> = {
  [Status.PENDING_CORRECTION]: '待补正',
  [Status.REVIEWING]: '复核中',
  [Status.COMPLETED]: '办结'
};

export const StatusColors: Record<Status, string> = {
  [Status.PENDING_CORRECTION]: 'orange',
  [Status.REVIEWING]: 'blue',
  [Status.COMPLETED]: 'green'
};

export const PriorityDisplayNames: Record<Priority, string> = {
  [Priority.NORMAL]: '普通',
  [Priority.URGENT]: '紧急',
  [Priority.EXTRA_URGENT]: '特急'
};

export const ProcessActionDisplayNames: Record<ProcessAction, string> = {
  [ProcessAction.INITIATE]: '发起申请',
  [ProcessAction.CORRECT]: '补正提交',
  [ProcessAction.HANDLE]: '办理',
  [ProcessAction.REVIEW]: '复核',
  [ProcessAction.REJECT]: '退回',
  [ProcessAction.COMPLETE]: '办结归档'
};

export interface ReleaseApplicationCreate {
  projectCode?: string;
  projectName: string;
  contractor?: string;
  projectManager?: string;
  devLeadId?: number;
  deliveryMgrId?: number;
  description?: string;
  importVersion?: number;
  requiredAttachments?: string[];
  applyDate?: string;
  deadline?: string;
  priority: Priority;
  versionNo?: string;
  planReleaseTime?: string;
  versionRelease?: {
    changeContent?: string;
    testReport?: string;
    riskAssessment?: string;
  };
  rollbackPlan?: {
    rollbackSteps?: string;
    rollbackOwner?: string;
    rollbackVerify?: string;
  };
  batchImportId?: number;
}

export interface ReleaseApplicationUpdate extends Partial<ReleaseApplicationCreate> {}

export interface ReleaseApplicationListParams {
  keyword?: string;
  status?: Status;
  project_code?: string;
  projectManager?: string;
  dev_lead_id?: number;
  delivery_mgr_id?: number;
  apply_date_from?: string;
  apply_date_to?: string;
  is_timeout?: boolean;
  page?: number;
  page_size?: number;
  priority?: Priority;
  myQueue?: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  list?: T[];
}

export interface StatusTransition {
  to_status: Status;
  remark?: string;
  import_version?: number;
  attachments?: any[];
  versionNo?: string;
  targetStatus?: Status;
}

export interface StatusDistributionItem {
  status: Status;
  count: number;
  name: string;
}

export interface StatisticsData {
  pendingMine: number;
  pendingCorrection: number;
  reviewing: number;
  completed: number;
  overdue: number;
  statusDistribution: StatusDistributionItem[];
  pmAssistantQueue?: ReleaseApplication[];
  devLeadQueue?: ReleaseApplication[];
  deliveryMgrQueue?: ReleaseApplication[];
}

