export type ApplicationStatus = 'pending_correction' | 'reviewing' | 'completed';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';
export type AttachmentType = 'test_report' | 'approval_form' | 'launch_checklist' | 'rollback_plan' | 'change_request';
export type UserRole = 'registrar' | 'auditor' | 'reviewer' | 'project_assistant' | 'dev_lead' | 'delivery_manager';
export type ActionType = 'create' | 'submit' | 'approve' | 'reject' | 'correct' | 'complete' | 'fail';
export type RejectType = 'return_correction' | 'return_refill';

export const ATTACHMENT_TYPE_LABELS: Record<AttachmentType, string> = {
  test_report: '测试报告',
  approval_form: '审批单',
  launch_checklist: '上线清单',
  rollback_plan: '回滚预案',
  change_request: '变更申请'
};

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  pending_correction: '待补正',
  reviewing: '复核中',
  completed: '办结'
};

export const STATUS_COLORS: Record<ApplicationStatus, string> = {
  pending_correction: 'orange',
  reviewing: 'blue',
  completed: 'green'
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  low: '低',
  medium: '中',
  high: '高',
  urgent: '紧急'
};

export const PRIORITY_COLORS: Record<PriorityLevel, string> = {
  low: 'default',
  medium: 'blue',
  high: 'orange',
  urgent: 'red'
};

export const ROLE_LABELS: Record<UserRole, string> = {
  registrar: '发布登记员',
  auditor: '审核主管',
  reviewer: '复核负责人',
  project_assistant: '项目助理',
  dev_lead: '开发负责人',
  delivery_manager: '交付经理'
};

export const ACTION_LABELS: Record<ActionType, string> = {
  create: '发起',
  submit: '提交',
  approve: '办理',
  reject: '退回',
  correct: '补正',
  complete: '办结',
  fail: '失败'
};

export const ACTION_COLORS: Record<ActionType, string> = {
  create: 'blue',
  submit: 'blue',
  approve: 'green',
  reject: 'orange',
  correct: 'cyan',
  complete: 'purple',
  fail: 'red'
};

export interface Attachment {
  id?: number;
  type: AttachmentType;
  name: string;
  url: string;
  size?: number;
  uploadedBy?: string;
  uploadedAt?: string;
}

export interface ProcessRecord {
  id: number;
  applicationId: number;
  operatorId: number;
  operatorName: string;
  action: ActionType;
  prevStatus?: ApplicationStatus;
  nextStatus?: ApplicationStatus;
  remark?: string;
  failReason?: string;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  applicationId: number;
  operatorId: number;
  operatorName: string;
  actionType: ActionType;
  prevStatus?: ApplicationStatus;
  nextStatus?: ApplicationStatus;
  failReason?: string;
  ipAddress?: string;
  createdAt: string;
}

export interface BatchImportResult {
  batchId: string;
  batchName: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  items: {
    rowIndex: number;
    applicationNo?: string;
    projectName: string;
    success: boolean;
    errorMessage?: string;
  }[];
}

export interface BatchProcessResult {
  batchId: string;
  batchName: string;
  action: ActionType;
  totalCount: number;
  successCount: number;
  failCount: number;
  items: {
    applicationId: number;
    applicationNo: string;
    projectName: string;
    success: boolean;
    errorMessage?: string;
  }[];
}

export interface ReleaseApplication {
  id: number;
  applicationNo: string;
  projectName: string;
  outsourcingCompany: string;
  versionNo: string;
  plannedLaunchTime: string;
  priority: PriorityLevel;
  deadline: string;
  requiredAttachments: AttachmentType[];

  changeContent: string;
  testReportDescription: string;
  riskAssessment: string;

  rollbackSteps: string;
  rollbackOwner: string;
  rollbackVerifyMethod: string;

  encounteredProblems?: string;
  solutions?: string;
  improvementMeasures?: string;

  attachments: Attachment[];
  processRecords: ProcessRecord[];
  auditLogs: AuditLog[];
  batchImport?: BatchImportResult;
  batchProcesses: BatchProcessResult[];

  status: ApplicationStatus;
  handlerId?: number;
  handlerName?: string;
  isOverdue: boolean;
  needCorrectionFields?: string[];
  rejectReason?: string;
  rejectType?: RejectType;

  createdBy: number;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationListParams {
  page: number;
  pageSize: number;
  applicationNo?: string;
  projectName?: string;
  outsourcingCompany?: string;
  status?: ApplicationStatus | 'all';
  priority?: PriorityLevel;
  isOverdue?: boolean;
  createdFrom?: string;
  createdTo?: string;
  queueType?: string;
}

export interface ApplicationListResponse {
  list: ReleaseApplication[];
  total: number;
  page: number;
  pageSize: number;
}
