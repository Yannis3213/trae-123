export const statusLabels: Record<string, string> = {
  pending: "待处理",
  assigned: "已分派",
  processing: "处理中",
  reviewing: "审核中",
  rejected: "已退回",
  registering: "登记中",
  completed: "已完成",
};

export const subStatusLabels: Record<string, string> = {
  to_assign: "待分派",
  assigned: "已分派",
  transferred: "已转办",
  visited: "已回访",
  to_review: "待审核",
  reviewing: "审核中",
  rejected: "已退回",
  to_confirm: "待确认",
  confirmed: "已确认",
};

export const nodeLabels: Record<string, string> = {
  apply: "入驻申请",
  review: "资质审核",
  register: "企业入驻单登记",
  completed: "已完成",
};

export const warningLabels: Record<string, string> = {
  normal: "正常",
  nearing: "临期",
  overdue: "逾期",
};

export const roleLabels: Record<string, string> = {
  commissioner: "招商专员",
  supervisor: "招商主管",
  director: "园区负责人",
};

export const statusColors: Record<string, string> = {
  pending: "#faad14",
  assigned: "#1890ff",
  processing: "#13c2c2",
  reviewing: "#722ed1",
  rejected: "#f5222d",
  registering: "#52c41a",
  completed: "#52c41a",
};

export const warningColors: Record<string, string> = {
  normal: "#52c41a",
  nearing: "#faad14",
  overdue: "#f5222d",
};

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  const date = new Date(dateStr);
  return date.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function getDaysRemaining(dateStr: string): string {
  if (!dateStr) return "-";
  const deadline = new Date(dateStr);
  const now = new Date();
  const diff = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diff < 0) {
    return `逾期${Math.abs(diff)}天`;
  } else if (diff === 0) {
    return "今天到期";
  } else {
    return `剩余${diff}天`;
  }
}

export function generateApplicationNo(): string {
  const now = new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `RZ${yearMonth}${random}`;
}
