export const API_BASE_URL = "http://localhost:8006/api";

export const ROLES = {
  registrar: "餐食服务登记员",
  auditor: "餐食服务审核主管",
  verifier: "养老护理院复核负责人",
};

export const ORDER_STATUS = {
  draft: "草稿",
  pending_audit: "待审核",
  pending_verify: "待复核",
  returned: "已退回",
  archived: "已归档",
};

export const CHECK_STATUS = {
  not_started: "未开始",
  in_progress: "进行中",
  passed: "通过",
  failed: "不通过",
};

export const STATUS_COLORS: Record<string, string> = {
  draft: "#6b7280",
  pending_audit: "#f59e0b",
  pending_verify: "#3b82f6",
  returned: "#ef4444",
  archived: "#10b981",
};
