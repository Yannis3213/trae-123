export const ROLE_ADMIN = "admin";
export const ROLE_MANAGER = "manager";
export const ROLE_STAFF = "staff";
export const ROLE_USER = "user";

export const ROLE_NAME_REGISTRANT = "器械追溯登记员";
export const ROLE_NAME_AUDITOR = "器械追溯审核主管";
export const ROLE_NAME_REVIEWER = "口腔连锁门诊复核负责人";

export const STATUS_DRAFT = "待提交";
export const STATUS_SUBMITTED = "待核验";
export const STATUS_RETURNED = "已退回";
export const STATUS_RESUBMITTED = "重新提交待核验";
export const STATUS_AUDITED_PASS = "核验通过";
export const STATUS_AUDITED_FAIL = "核验不通过";
export const STATUS_REVIEWED = "复核通过";
export const STATUS_REJECTED = "复核退回";
export const STATUS_ARCHIVED = "已归档";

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
] as const;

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

export interface User {
  id: string;
  username: string;
  email: string;
  role: string;
  department?: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  title: string;
  description: string;
  applicantId: string;
  applicant?: User;
  status: string;
  currentStep: number;
  totalSteps: number;
  amount?: number;
  attachments?: Attachment[];
  processRecords?: ProcessRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ProcessRecord {
  id: string;
  orderId: string;
  step: number;
  operatorId: string;
  operator?: User;
  action: string;
  comment: string;
  createdAt: string;
}

export interface Attachment {
  id: string;
  orderId: string;
  filename: string;
  originalName: string;
  size: number;
  mimeType: string;
  url: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  user?: User;
  action: string;
  resource: string;
  resourceId: string;
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface TraceabilityOrder {
  id: string;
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
  registrantID: string;
  registrantName: string;
  currentHandlerID?: string;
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

export interface OrderFormData {
  patientName: string;
  patientID: string;
  deviceName: string;
  deviceBatchNo: string;
  deviceType: string;
  usageDate: string;
  quantity: number;
  materialList: string;
  evidenceURL: string;
  clinicName: string;
}

export interface BatchResultItem {
  id: string;
  orderNo: string;
  success: boolean;
  message: string;
}

export interface OrderListResponse {
  list: TraceabilityOrder[];
  total: number;
  page: number;
  pageSize: number;
}
