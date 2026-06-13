export const ROLE_REGISTRANT = "器械追溯登记员";
export const ROLE_AUDITOR = "器械追溯审核主管";
export const ROLE_REVIEWER = "口腔连锁门诊复核负责人";

export const STATUS_DRAFT = "待提交";
export const STATUS_SUBMITTED = "待核验";
export const STATUS_RETURNED = "已退回";
export const STATUS_RESUBMITTED = "重新提交待核验";
export const STATUS_AUDITED_PASS = "核验通过";
export const STATUS_AUDITED_FAIL = "核验不通过";
export const STATUS_REVIEWED = "复核通过";
export const STATUS_REJECTED = "复核退回";
export const STATUS_ARCHIVED = "已归档";

export const STATUS_COLORS: Record<string, string> = {
  [STATUS_DRAFT]: "#6b7280",
  [STATUS_SUBMITTED]: "#3b82f6",
  [STATUS_RETURNED]: "#ef4444",
  [STATUS_RESUBMITTED]: "#f97316",
  [STATUS_AUDITED_PASS]: "#86efac",
  [STATUS_AUDITED_FAIL]: "#991b1b",
  [STATUS_REVIEWED]: "#22c55e",
  [STATUS_REJECTED]: "#ea580c",
  [STATUS_ARCHIVED]: "#374151",
};

export const STATUS_BG_COLORS: Record<string, string> = {
  [STATUS_DRAFT]: "#f3f4f6",
  [STATUS_SUBMITTED]: "#dbeafe",
  [STATUS_RETURNED]: "#fee2e2",
  [STATUS_RESUBMITTED]: "#ffedd5",
  [STATUS_AUDITED_PASS]: "#dcfce7",
  [STATUS_AUDITED_FAIL]: "#fecaca",
  [STATUS_REVIEWED]: "#bbf7d0",
  [STATUS_REJECTED]: "#fed7aa",
  [STATUS_ARCHIVED]: "#e5e7eb",
};

export const STATUS_ALL = "全部";
export const STATUS_LIST = [
  STATUS_ALL,
  STATUS_DRAFT,
  STATUS_SUBMITTED,
  STATUS_RETURNED,
  STATUS_RESUBMITTED,
  STATUS_AUDITED_PASS,
  STATUS_AUDITED_FAIL,
  STATUS_REVIEWED,
  STATUS_REJECTED,
  STATUS_ARCHIVED,
];

export interface User {
  id: number;
  username: string;
  realName: string;
  role: string;
  createdAt: string;
}

export interface TraceabilityOrder {
  id: number;
  orderNo: string;
  patientName: string;
  patientID: string;
  deviceName: string;
  deviceBatchNo: string;
  deviceType: string;
  usageDate: string;
  materialList: string;
  evidenceURL: string;
  quantity: number;
  clinicName: string;
  status: string;
  registrantID: number;
  registrantName: string;
  currentHandlerID?: number;
  currentHandlerRole?: string;
  returnReason?: string;
  correctionReason?: string;
  abnormalReason?: string;
  auditRemark?: string;
  version: number;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProcessRecord {
  id: number;
  orderID: number;
  handlerID: number;
  handlerName: string;
  handlerRole: string;
  action: string;
  remark: string;
  evidenceURL: string;
  previousStatus: string;
  currentStatus: string;
  createdAt: string;
}

export interface Attachment {
  id: number;
  orderID: number;
  fileName: string;
  fileURL: string;
  uploaderID: number;
  uploaderName: string;
  type: string;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  orderID: number;
  userID: number;
  userName: string;
  action: string;
  detail: string;
  ipAddress: string;
  createdAt: string;
}

export interface AbnormalRecord {
  id: number;
  orderID: number;
  type: string;
  reason: string;
  createdAt: string;
}

export interface OrderDetailResponse {
  order: TraceabilityOrder;
  attachments: Attachment[];
  processRecords: ProcessRecord[];
  auditLogs: AuditLog[];
  abnormalRecords: AbnormalRecord[];
}

export interface WarningItem {
  order: TraceabilityOrder;
  remainingDays: number;
}

export interface WarningQueueResponse {
  normal: WarningItem[];
  nearDue: WarningItem[];
  overdue: WarningItem[];
}

export interface BatchResultItem {
  orderID: number;
  orderNo: string;
  success: boolean;
  reason: string;
  previousStatus?: string;
  currentStatus?: string;
  evidenceURL?: string;
  actionName?: string;
}

export interface OrderFormData {
  orderNo: string;
  patientName: string;
  patientID: string;
  deviceName: string;
  deviceBatchNo: string;
  deviceType: string;
  usageDate: string;
  materialList: string;
  evidenceURL: string;
  quantity: number;
  clinicName: string;
  dueDate: string;
}

export interface AuditTrailItem {
  id: number;
  orderID: number;
  action: string;
  detail: string;
  userName: string;
  userRole: string;
  createdAt: string;
  type: string;
}

export interface StatisticsResponse {
  statusCounts: Record<string, number>;
  todayCount: number;
  weekCount: number;
  todoCounts: {
    registrant: number;
    auditor: number;
    reviewer: number;
  };
}

export interface OrderListResponse {
  list: TraceabilityOrder[];
  total: number;
  page: number;
  pageSize: number;
}
