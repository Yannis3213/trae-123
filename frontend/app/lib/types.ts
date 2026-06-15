export type Role =
  | "renewal_registrar"
  | "renewal_auditor"
  | "cs_review_lead"
  | "customer_success_manager"
  | "delivery_consultant"
  | "cs_head";

export const ROLE_LABELS: Record<Role, string> = {
  renewal_registrar: "续费登记员",
  renewal_auditor: "续费审核主管",
  cs_review_lead: "复核负责人",
  customer_success_manager: "客户成功经理",
  delivery_consultant: "交付顾问",
  cs_head: "客户成功负责人",
};

export type TaskStatus =
  | "draft"
  | "pending_verification"
  | "verification_failed"
  | "verified"
  | "pending_review"
  | "review_failed"
  | "archived";

export const STATUS_LABELS: Record<TaskStatus, string> = {
  draft: "草稿",
  pending_verification: "待核验",
  verification_failed: "核验失败",
  verified: "核验完成",
  pending_review: "待复核",
  review_failed: "复核退回",
  archived: "已归档",
};

export const STATUS_COLORS: Record<TaskStatus, string> = {
  draft: "#94a3b8",
  pending_verification: "#f59e0b",
  verification_failed: "#ef4444",
  verified: "#10b981",
  pending_review: "#3b82f6",
  review_failed: "#dc2626",
  archived: "#6b7280",
};

export type ExpiryGroup = "normal" | "imminent" | "overdue";

export const EXPIRY_LABELS: Record<ExpiryGroup, string> = {
  normal: "正常",
  imminent: "临期",
  overdue: "逾期",
};

export const EXPIRY_COLORS: Record<ExpiryGroup, string> = {
  normal: "#10b981",
  imminent: "#f59e0b",
  overdue: "#ef4444",
};

export type AnomalyCategory = "material" | "permission" | "timeline" | "status";

export const ANOMALY_LABELS: Record<AnomalyCategory, string> = {
  material: "材料问题",
  permission: "权限问题",
  timeline: "时限问题",
  status: "状态问题",
};

export const ANOMALY_COLORS: Record<AnomalyCategory, string> = {
  material: "#ef4444",
  permission: "#7c3aed",
  timeline: "#f59e0b",
  status: "#3b82f6",
};

export interface UserInfo {
  username: string;
  display_name: string;
  role: Role;
  role_display: string;
}

export interface RenewalTask {
  id: string;
  task_no: string;
  customer_name: string;
  contract_no: string;
  renewal_amount: number;
  expiry_date: string;
  status: TaskStatus;
  current_handler: string | null;
  current_handler_role: string | null;
  assignee_csm: string | null;
  assignee_consultant: string | null;
  owner_dept: string;
  version: number;
  created_at: string;
  updated_at: string;
  deadline: string;
}

export interface RenewalRisk {
  id: string;
  task_id: string;
  risk_level: string;
  risk_description: string;
  mitigation_plan: string;
  assessment_date: string;
  assessor: string;
  evidence_attachment_id: string | null;
}

export interface FollowUpRecord {
  id: string;
  task_id: string;
  follow_up_date: string;
  content: string;
  customer_feedback: string;
  next_step: string;
  handler: string;
  handler_role: string;
  evidence_attachment_id: string | null;
}

export interface BusinessConfirmation {
  id: string;
  task_id: string;
  confirmed: boolean;
  confirmation_date: string | null;
  confirmer: string | null;
  renewal_terms: string;
  discount_rate: number;
  signed_attachment_id: string | null;
  remarks: string;
}

export interface Attachment {
  id: string;
  task_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
  category: string;
}

export interface ProcessingRecord {
  id: string;
  task_id: string;
  action: string;
  from_status: string;
  to_status: string;
  handler: string;
  handler_role: string;
  opinion: string;
  processed_at: string;
  version_before: number;
  version_after: number;
}

export interface AuditNote {
  id: string;
  task_id: string;
  content: string;
  author: string;
  author_role: string;
  created_at: string;
  record_type: string;
}

export interface AnomalyRecord {
  id: string;
  task_id: string;
  category: AnomalyCategory;
  description: string;
  detected_at: string;
  detected_by: string;
  resolved: boolean;
  resolved_at: string | null;
  resolver: string | null;
  resolution_note: string | null;
  batch_process_id: string | null;
}

export interface TaskDetail {
  task: RenewalTask;
  risks: RenewalRisk[];
  follow_ups: FollowUpRecord[];
  business_confirmation: BusinessConfirmation | null;
  attachments: Attachment[];
  processing_records: ProcessingRecord[];
  audit_notes: AuditNote[];
  anomalies: AnomalyRecord[];
  last_opinion: string | null;
  last_handler: string | null;
}

export interface TaskListItem {
  task: RenewalTask;
  expiry_group: ExpiryGroup;
  has_risk: boolean;
  has_follow_up: boolean;
  has_business_confirmation: boolean;
  anomaly_count: number;
}

export interface QueueStats {
  total: number;
  pending_verification: number;
  verification_failed: number;
  verified: number;
  pending_review: number;
  review_failed: number;
  archived: number;
  normal: number;
  imminent: number;
  overdue: number;
}

export interface BatchResultItem {
  task_id: string;
  task_no: string;
  customer_name: string;
  success: boolean;
  error_category: AnomalyCategory | null;
  error_message: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: string | null;
}

export const ALLOWED_ACTIONS: Record<TaskStatus, { action: string; label: string; roles: Role[] }[]> = {
  draft: [
    { action: "提交核验", label: "提交核验", roles: ["renewal_registrar"] },
  ],
  pending_verification: [
    { action: "核验通过", label: "核验通过", roles: ["renewal_auditor"] },
    { action: "核验失败", label: "核验失败", roles: ["renewal_auditor"] },
  ],
  verification_failed: [
    { action: "补正后重提", label: "补正后重新提交核验", roles: ["renewal_registrar"] },
  ],
  verified: [
    { action: "提交复核", label: "提交复核", roles: ["renewal_auditor"] },
  ],
  pending_review: [
    { action: "复核归档", label: "复核归档", roles: ["cs_review_lead"] },
    { action: "复核退回", label: "复核退回", roles: ["cs_review_lead"] },
  ],
  review_failed: [
    { action: "补正后重提复核", label: "补正后重新提交复核", roles: ["renewal_auditor"] },
  ],
  archived: [],
};

export const MATERIAL_CAN_EDIT: Record<string, Role[]> = {
  risk: ["renewal_registrar", "customer_success_manager", "cs_head"],
  followup: ["renewal_registrar", "customer_success_manager", "delivery_consultant", "cs_head"],
  confirmation: ["renewal_registrar", "renewal_auditor", "cs_head"],
};
