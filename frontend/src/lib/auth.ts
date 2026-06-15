import { User, login as apiLogin } from "./api";

const TOKEN_KEY = "token";
const USER_KEY = "user";

export function isAuthenticated(): boolean {
  if (typeof window === "undefined") return false;
  return !!localStorage.getItem(TOKEN_KEY);
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  const userStr = localStorage.getItem(USER_KEY);
  if (userStr) {
    try {
      return JSON.parse(userStr);
    } catch {
      return null;
    }
  }
  return null;
}

export async function login(username: string, password: string) {
  const response = await apiLogin(username, password);
  if (typeof window !== "undefined") {
    localStorage.setItem(TOKEN_KEY, response.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(response.user));
  }
  return response;
}

export function logout() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }
}

export function getRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    "会籍顾问": "会籍顾问",
    "私教主管": "私教主管",
    "门店经理": "门店经理",
  };
  return labels[role] || role;
}

export function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    "待补正": "待补正",
    "复核中": "复核中",
    "办结": "办结",
  };
  return labels[status] || status;
}

export function getStatusClass(status: string, isOverdue?: boolean): string {
  if (isOverdue) return "status-badge status-overdue";
  const classes: Record<string, string> = {
    "待补正": "status-badge status-pending",
    "复核中": "status-badge status-review",
    "办结": "status-badge status-completed",
  };
  return classes[status] || "status-badge";
}

export function getMaterialStatusLabel(status: string): string {
  return status === "缺料" ? "缺料" : "正常";
}

export function getMaterialStatusClass(status: string): string {
  return status === "缺料"
    ? "status-badge material-shortage"
    : "status-badge material-normal";
}

export function canHandleStatus(
  userRole: string,
  orderStatus: string,
  currentHandler?: string
): boolean {
  const rolePermissions: Record<string, string[]> = {
    "会籍顾问": ["待补正"],
    "私教主管": ["待补正", "复核中"],
    "门店经理": ["待补正", "复核中", "办结"],
  };
  if (!rolePermissions[userRole]?.includes(orderStatus)) return false;
  if (currentHandler && currentHandler !== userRole && orderStatus !== "待补正") return false;
  return true;
}

export interface OrderLike {
  status: string;
  anomaly_type?: string | null;
  material_status?: string;
  is_overdue?: boolean;
  deadline?: string | null;
  current_handler?: string;
}

export function isAnomalyOrder(order: OrderLike): boolean {
  if (order.anomaly_type && order.anomaly_type.trim()) return true;
  if (order.material_status === "缺料") return true;
  if (order.is_overdue) return true;
  return false;
}

const ANOMALY_BLOCKED_TARGETS = ["办结"];

export function canTransitionTo(
  userRole: string,
  currentStatus: string,
  targetStatus: string,
  order?: OrderLike | null
): boolean {
  const transitions: Record<string, Record<string, string[]>> = {
    "会籍顾问": {
      "待补正": ["复核中"],
    },
    "私教主管": {
      "待补正": ["复核中"],
      "复核中": ["待补正", "办结"],
    },
    "门店经理": {
      "待补正": ["复核中"],
      "复核中": ["待补正", "办结"],
      "办结": [],
    },
  };
  const allowed = transitions[userRole]?.[currentStatus]?.includes(targetStatus) || false;
  if (!allowed) return false;
  if (order && isAnomalyOrder(order) && ANOMALY_BLOCKED_TARGETS.includes(targetStatus)) return false;
  return true;
}

export function getAvailableTransitions(
  userRole: string,
  currentStatus: string,
  order?: OrderLike | null
): string[] {
  const transitions: Record<string, Record<string, string[]>> = {
    "会籍顾问": {
      "待补正": ["复核中"],
    },
    "私教主管": {
      "待补正": ["复核中"],
      "复核中": ["待补正", "办结"],
    },
    "门店经理": {
      "待补正": ["复核中"],
      "复核中": ["待补正", "办结"],
      "办结": [],
    },
  };
  let base: string[] = transitions[userRole]?.[currentStatus] || [];

  if (order?.current_handler && order.current_handler !== userRole) {
    base = base.filter((t) => t === "待补正");
  }

  if (order && isAnomalyOrder(order)) {
    return base.filter((t) => !ANOMALY_BLOCKED_TARGETS.includes(t));
  }
  return base;
}

export function formatDate(dateStr: string): string {
  if (!dateStr) return "-";
  try {
    const date = new Date(dateStr);
    return date.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

export function formatDateShort(dateStr: string): string {
  if (!dateStr) return "-";
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    return dateStr;
  }
}
