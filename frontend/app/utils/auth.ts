import type { Role, User, RecordStatus, AuditStatus } from "./types";

export function setToken(token: string): void {
  if (typeof window !== "undefined") {
    localStorage.setItem("token", token);
  }
}

export function getToken(): string | null {
  if (typeof window !== "undefined") {
    return localStorage.getItem("token");
  }
  return null;
}

export function removeToken(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem("token");
  }
}

export function setUser(user: User): void {
  if (typeof window !== "undefined") {
    localStorage.setItem("user", JSON.stringify(user));
  }
}

export function getUser(): User | null {
  if (typeof window !== "undefined") {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      try {
        return JSON.parse(userStr);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

export type StatusAction = {
  label: string;
  target: RecordStatus;
  audit: AuditStatus;
  needRejectReason: boolean;
  needAbnormalReason: boolean;
};

type TransitionRule = {
  from: RecordStatus;
  to: RecordStatus[];
  role: Role;
};

const TRANSITION_RULES: TransitionRule[] = [
  { from: "pending_submit", to: ["pending_verify", "abnormal"], role: "breeder" },
  { from: "pending_verify", to: ["vet_pass", "verify_reject", "abnormal"], role: "vet" },
  { from: "verify_reject", to: ["pending_verify", "abnormal"], role: "breeder" },
  { from: "vet_pass", to: ["pending_confirm", "abnormal"], role: "vet" },
  { from: "pending_confirm", to: ["confirm_pass", "confirm_reject", "abnormal"], role: "manager" },
  { from: "confirm_reject", to: ["pending_confirm", "abnormal"], role: "vet" },
  { from: "abnormal", to: ["pending_submit", "pending_verify"], role: "manager" },
];

export function canTransition(status: RecordStatus, target: RecordStatus, role: Role): boolean {
  const rule = TRANSITION_RULES.find((r) => r.from === status && r.role === role);
  if (!rule) return false;
  return rule.to.includes(target);
}

const ACTION_LABELS: Partial<Record<RecordStatus, string>> = {
  pending_verify: "提交核验",
  vet_pass: "核验通过",
  verify_reject: "核验退回",
  pending_confirm: "提交确认",
  confirm_pass: "确认通过",
  confirm_reject: "确认退回",
  abnormal: "标记异常",
  pending_submit: "重提提交",
};

const DEFAULT_AUDIT: Partial<Record<RecordStatus, AuditStatus>> = {
  pending_verify: "pending_check",
  vet_pass: "check_completed",
  verify_reject: "check_failed",
  pending_confirm: "pending_check",
  confirm_pass: "check_completed",
  confirm_reject: "check_failed",
  abnormal: "check_failed",
  pending_submit: "pending_check",
};

export function getStatusActions(status: RecordStatus, role: Role): StatusAction[] {
  const rule = TRANSITION_RULES.find((r) => r.from === status && r.role === role);
  if (!rule) return [];

  return rule.to.map((target) => {
    const isReject = target.includes("reject");
    const isAbnormal = target === "abnormal";
    return {
      label: ACTION_LABELS[target] || target,
      target,
      audit: DEFAULT_AUDIT[target] || "pending_check",
      needRejectReason: isReject,
      needAbnormalReason: isAbnormal,
    };
  });
}

export const ROLE_LABEL: Record<Role, string> = {
  breeder: "饲养员",
  vet: "兽医",
  manager: "场长",
};

export const ROLE_ORDER: Role[] = ["breeder", "vet", "manager"];
