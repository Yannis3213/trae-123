export type Role = "breeder" | "vet" | "manager";

export const ROLE_LABEL: Record<Role, string> = {
  breeder: "饲养员",
  vet: "兽医主管",
  manager: "场长",
};

export type RecordStatus =
  | "pending_submit"
  | "pending_verify"
  | "vet_pass"
  | "pending_confirm"
  | "confirm_pass"
  | "verify_reject"
  | "confirm_reject"
  | "abnormal";

export const STATUS_LABEL: Record<RecordStatus, string> = {
  pending_submit: "待提交",
  pending_verify: "待核验",
  vet_pass: "核验通过",
  pending_confirm: "待确认",
  confirm_pass: "已完成",
  verify_reject: "核验失败",
  confirm_reject: "确认退回",
  abnormal: "异常",
};

export type AuditStatus = "pending_check" | "check_failed" | "check_completed";

export const AUDIT_LABEL: Record<AuditStatus, string> = {
  pending_check: "待核验",
  check_failed: "核验失败",
  check_completed: "核验完成",
};

export type User = {
  id: number;
  username: string;
  role: Role;
  name: string;
  createdAt?: string;
};

export type ImmuneRecord = {
  id: number;
  recordNo: string;
  planId?: number;
  animalType: string;
  earTag: string;
  vaccineName: string;
  inoculateDate?: string;
  inoculator?: string;
  batchNo?: string;
  nextDate?: string;
  status: RecordStatus;
  currentHandler?: number;
  currentHandlerName?: string;
  createdBy?: number;
  createdByName?: string;
  createdAt?: string;
  version: number;
  deadline?: string;
  overdueFlag: number;
  abnormalReason?: string;
  rejectReason?: string;
  plan?: ImmunePlan | null;
  allowedActions?: AllowedAction[];
  disallowedActions?: AllowedAction[];
};

export type AllowedAction = {
  targetStatus: string;
  label: string;
  allowed: boolean;
  reasons?: string[] | null;
};

export type EvidenceCategory = "plan" | "record" | "recheck";

export type EvidenceType = "plan_evidence" | "inoculate_registry" | "abnormal_recheck";

export type Evidence = {
  id: number;
  recordId?: number;
  planId?: number;
  type: EvidenceCategory;
  filename: string;
  size?: number;
  uploadedBy?: number;
  uploadedAt?: string;
  evidenceType?: EvidenceType;
};

export type ImmunePlan = {
  id: number;
  planNo: string;
  animalType: string;
  vaccineName: string;
  planDate: string;
  dose?: string;
  createdBy?: number;
  createdAt?: string;
};

export type ProcessLog = {
  id: number;
  recordId: number;
  action: string;
  fromStatus?: RecordStatus | null;
  toStatus?: RecordStatus | null;
  operator?: number;
  operatorName?: string;
  operatorRole?: Role;
  handlerAfter?: number;
  comment?: string;
  createdAt?: string;
  ip?: string;
};

export type AuditNote = {
  id: number;
  recordId: number;
  auditor?: number;
  auditorName?: string;
  auditorRole?: Role;
  auditStatus?: AuditStatus;
  comment?: string;
  evidenceChecked?: number;
  createdAt?: string;
};

export type ApiResponse<T = any> = {
  success: boolean;
  code: string;
  data: T;
  error?: string;
  message?: string;
};

export type ListResponse<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  summary?: Record<string, number>;
};

export type RecordFilter = {
  status?: RecordStatus;
  keyword?: string;
  onlyMine?: boolean;
  isOverdue?: boolean;
  isAbnormal?: boolean;
};

export type BatchImportResultItem = {
  row?: number;
  recordNo?: string;
  success: boolean;
  error?: string;
  flags?: {
    duplicate: boolean;
    conflict: boolean;
    override: boolean;
  };
  processLogId?: number | null;
  auditNoteId?: number | null;
};

export type BatchImportResult = {
  batchNo: string;
  totalCount: number;
  successCount: number;
  failCount: number;
  duplicateCount?: number;
  conflictCount?: number;
  overrideCount?: number;
  results: BatchImportResultItem[];
};

export type ImportBatch = {
  id: number;
  batchNo: string;
  source?: string;
  fileName?: string;
  totalCount?: number;
  successCount?: number;
  failCount?: number;
  importedBy?: number;
  importedAt?: string;
  status?: string;
  remark?: string;
  records?: Array<{
    id: number;
    recordNo?: string;
    status: string;
    errorMsg?: string;
    duplicateFlag: number;
    conflictFlag: number;
    overrideFlag: number;
    processLogId?: number;
    auditNoteId?: number;
    createdAt?: string;
  }>;
};

export type BatchUpdateResultItem = {
  id: number | string;
  success: boolean;
  error?: string;
  fromStatus?: RecordStatus | null;
  toStatus?: RecordStatus | null;
  allowedActions?: AllowedAction[];
  disallowedActions?: AllowedAction[];
  processLogId?: number | null;
  auditNoteId?: number | null;
  flags?: {
    duplicate?: boolean;
    conflict?: boolean;
    override?: boolean;
  };
};

export type BatchUpdateResult = {
  total: number;
  successCount: number;
  failCount: number;
  results: BatchUpdateResultItem[];
};

export type StatsData = {
  role: Role;
  userId: number;
  todoCount: number;
  overdueCount: number;
  abnormalCount: number;
  todayDeadline: number;
  statusCounts: Record<RecordStatus, number>;
  createdLast7Days: number;
  completedTotal: number;
  userStats: {
    breeders: number;
    vets: number;
    managers: number;
  };
};

export type TrendItem = {
  date: string;
  created: number;
  completed: number;
};
