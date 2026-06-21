export const API_BASE = (import.meta as any).env?.PUBLIC_API_BASE || 'http://localhost:3004';
export const FRONTEND_PORT = 8004;
export const BACKEND_PORT = 3004;

export type UserRole = 'CS_AGENT' | 'QC_SUPERVISOR' | 'CS_MANAGER' | 'ADMIN';

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  active?: boolean;
}

export interface LoginResponse {
  accessToken: string;
  user: User;
}

export type OrderStatus = 'PENDING_AUDIT' | 'AUDIT_PASSED' | 'SYNCED';
export type OrderStage = 'REGISTER' | 'VERIFY' | 'ARCHIVE';
export type WarningLevel = 'NORMAL' | 'WARNING' | 'DANGER';
export type EvidenceType = 'SCREENSHOT' | 'LOG' | 'AUDIO' | 'DOCUMENT' | 'OTHER';
export type QueueStatus = 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE';
export type AuditAction = 'CREATE' | 'UPDATE' | 'ADVANCE' | 'ADVANCE_FAILED' | 'ARCHIVE' | 'REJECT' | 'BATCH_ADVANCE' | 'NOTE' | 'UPLOAD_EVIDENCE';

export interface EvidenceFile {
  id: string;
  fileName: string;
  storedName: string;
  evidenceType: EvidenceType;
  description?: string;
  verifyStatus: string;
  uploadedById?: string;
  uploadedBy?: User;
  orderId: string;
  createdAt: string;
}

export interface KnowledgeOrder {
  id: string;
  orderNo: string;
  title: string;
  content: string;
  status: OrderStatus;
  stage: OrderStage;
  knowledgeCategory?: string;
  hasEvidence: boolean;
  anomalyNote?: string;
  lastFailureReason?: BatchFailureReason;
  lastFailureMessage?: string;
  warningLevel: WarningLevel;
  deadline?: string;
  registeredById?: string;
  registeredBy?: User;
  verifiedById?: string;
  verifiedBy?: User;
  archivedById?: string;
  archivedBy?: User;
  nextHandlerId?: string;
  nextHandler?: User;
  ownerId?: string;
  owner?: User;
  evidences?: EvidenceFile[];
  registeredAt?: string;
  verifiedAt?: string;
  archivedAt?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderPage {
  list: KnowledgeOrder[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AuditTrail {
  id: string;
  orderId: string;
  action: AuditAction;
  before: unknown;
  after: unknown;
  detail: unknown;
  note?: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  createdAt: string;
}

export interface AuditPage {
  list: AuditTrail[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MonthlyQueueItem {
  id: string;
  orderId: string;
  order?: KnowledgeOrder;
  monthTag: string;
  ownerId?: string;
  owner?: User;
  deadline?: string;
  warningLevel: WarningLevel;
  queueStatus: QueueStatus;
  reminderCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface QueuePage {
  list: MonthlyQueueItem[];
  total: number;
  page: number;
  pageSize: number;
  monthTag: string;
}

export type BatchFailureReason = 'MISSING_EVIDENCE' | 'UNAUTHORIZED' | 'OLD_VERSION' | 'STATUS_CONFLICT' | 'OTHER';

export interface BatchItemResult {
  id: string;
  success: boolean;
  reason?: BatchFailureReason;
  message?: string;
  status?: OrderStatus;
  stage?: OrderStage;
  nextHandlerId?: string;
}

export interface BatchAdvanceResponse {
  success: number;
  failed: number;
  results: BatchItemResult[];
  updatedOrders: KnowledgeOrder[];
}

export interface Dashboard {
  summary: {
    total: number;
    PENDING_AUDIT: number;
    AUDIT_PASSED: number;
    SYNCED: number;
    completionRate: number;
    syncedLast7Days: number;
  };
  byStage: Record<OrderStage | string, number>;
  byLevel: Record<WarningLevel | string, number>;
  byOwner: Array<{ userId: string; name: string; total: number; done: number; pending: number; overdue: number }>;
  mine: Record<string, number>;
  recentOps: AuditTrail[];
}

export interface QueueOverview extends Record<string, number> {
  total: number;
  OPEN: number;
  IN_PROGRESS: number;
  DONE: number;
  OVERDUE: number;
  NORMAL: number;
  WARNING: number;
  DANGER: number;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_AUDIT: '待审核',
  AUDIT_PASSED: '审核通过',
  SYNCED: '已同步',
};

export const STAGE_LABEL: Record<OrderStage, string> = {
  REGISTER: '登记',
  VERIFY: '过程核验',
  ARCHIVE: '复核归档',
};

export const LEVEL_LABEL: Record<WarningLevel, string> = {
  NORMAL: '正常',
  WARNING: '预警',
  DANGER: '紧急',
};

export const QUEUE_LABEL: Record<QueueStatus, string> = {
  OPEN: '待处理',
  IN_PROGRESS: '处理中',
  DONE: '已完成',
  OVERDUE: '已逾期',
};

export const REASON_LABEL: Record<BatchFailureReason, string> = {
  MISSING_EVIDENCE: '缺证据',
  UNAUTHORIZED: '越权',
  OLD_VERSION: '旧版本',
  STATUS_CONFLICT: '状态冲突',
  OTHER: '其他',
};

export const ROLE_LABEL: Record<UserRole, string> = {
  CS_AGENT: '客服坐席',
  QC_SUPERVISOR: '质检主管',
  CS_MANAGER: '客服经理',
  ADMIN: '管理员',
};
