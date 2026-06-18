export type TicketStatus =
  | "pending_correction"
  | "under_review"
  | "completed";

export type ProcessModule =
  | "production_order"
  | "process_inspection"
  | "finished_warehousing";

export type WarningLevel =
  | "normal"
  | "attention"
  | "urgent"
  | "critical";

export type Role =
  | "material_clerk"
  | "quality_engineer"
  | "production_manager";

export interface ProductionTicket {
  id: string;
  ticket_no: string;
  product_name: string;
  product_model: string;
  batch_no: string;
  quantity: number;
  process_module: string;
  status: string;
  current_handler: string;
  responsible_person: string;
  deadline: string;
  warning_level: string;
  version: number;
  audit_remark: string | null;
  correction_required: boolean;
  correction_note: string | null;
  last_correction_type: string | null;
  last_correction_operator: string | null;
  last_correction_version: number | null;
  last_correction_version_from: number | null;
  last_correction_audit_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  ticket_id: string;
  ticket_no: string;
  operator: string;
  operator_role: string;
  action: string;
  from_status: string;
  to_status: string;
  failure_reason: string | null;
  remark: string | null;
  correction_type: string | null;
  version_from: number | null;
  version_to: number | null;
  created_at: string;
}

export interface BatchFailure {
  ticket_id: string;
  ticket_no: string;
  reason: string;
}

export interface BatchUpdateResult {
  success_count: number;
  failed_count: number;
  failures: BatchFailure[];
}

export interface TicketListResponse {
  tickets: ProductionTicket[];
  total: number;
  page: number;
  page_size: number;
}

export interface AuditLogListResponse {
  logs: AuditLog[];
  total: number;
  page: number;
  page_size: number;
}

export interface TicketQueryParams {
  status?: string;
  process_module?: string;
  warning_level?: string;
  responsible_person?: string;
  correction_type?: string;
  last_correction_operator?: string;
  version_min?: number;
  version_max?: number;
  keyword?: string;
  page?: number;
  page_size?: number;
}

export interface TicketUpdateRequest {
  status?: string;
  correction_note?: string;
  remark?: string;
  operator: string;
  operator_role: string;
}

export interface BatchUpdateRequest {
  ticket_ids: string[];
  status: string;
  remark?: string;
  operator: string;
  operator_role: string;
}

export interface UserInfo {
  username: string;
  role: string;
  role_display: string;
}

export const TicketStatusDisplay: Record<string, string> = {
  pending_correction: "待补正",
  under_review: "复核中",
  completed: "办结",
};

export const ProcessModuleDisplay: Record<string, string> = {
  production_order: "工单投产",
  process_inspection: "制程巡检",
  finished_warehousing: "完工入库",
};

export const WarningLevelDisplay: Record<string, string> = {
  normal: "正常",
  attention: "注意",
  urgent: "紧急",
  critical: "特急",
};

export const RoleDisplay: Record<string, string> = {
  material_clerk: "物料员",
  quality_engineer: "品质工程师",
  production_manager: "生产经理",
};

export const CorrectionTypeDisplay: Record<string, string> = {
  initial_correction: "初始补正",
  review_supplement: "复核补录",
  manager_remark: "经理备注",
};

export interface AllowedAction {
  status: string;
  label: string;
  targetStatus: string;
}

export function getAllowedActions(role: string, currentStatus: string): AllowedAction[] {
  const actions: AllowedAction[] = [];

  switch (role) {
    case "material_clerk":
      if (currentStatus === "pending_correction") {
        actions.push({
          status: currentStatus,
          label: "提交复核",
          targetStatus: "under_review",
        });
      }
      break;
    case "quality_engineer":
      if (currentStatus === "under_review") {
        actions.push({
          status: currentStatus,
          label: "复核通过",
          targetStatus: "completed",
        });
        actions.push({
          status: currentStatus,
          label: "退回补正",
          targetStatus: "pending_correction",
        });
      }
      break;
    case "production_manager":
      if (currentStatus === "completed") {
        actions.push({
          status: currentStatus,
          label: "重启复核",
          targetStatus: "under_review",
        });
      }
      break;
  }

  return actions;
}

export function canEditCorrection(role: string, currentStatus: string): boolean {
  return (
    (role === "material_clerk" && currentStatus === "pending_correction") ||
    (role === "quality_engineer" && currentStatus === "under_review")
  );
}

export function getBatchAllowedStatuses(role: string): string[] {
  switch (role) {
    case "material_clerk":
      return ["under_review"];
    case "quality_engineer":
      return ["completed", "pending_correction"];
    case "production_manager":
      return ["under_review"];
    default:
      return [];
  }
}

export function canSelectForBatch(role: string, ticketStatus: string, targetStatus: string): boolean {
  switch (role) {
    case "material_clerk":
      return ticketStatus === "pending_correction" && targetStatus === "under_review";
    case "quality_engineer":
      return (
        (ticketStatus === "under_review" && targetStatus === "completed") ||
        (ticketStatus === "under_review" && targetStatus === "pending_correction")
      );
    case "production_manager":
      return ticketStatus === "completed" && targetStatus === "under_review";
    default:
      return false;
  }
}
