export function formatDate(
  d?: string | Date | null,
  withTime = false
): string {
  if (!d) return "-";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "-";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const base = `${y}-${m}-${day}`;
  if (!withTime) return base;
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${base} ${hh}:${mm}`;
}

export function todayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function addDays(d: string | Date, days: number): string {
  const date = typeof d === "string" ? new Date(d) : new Date(d);
  date.setDate(date.getDate() + days);
  return formatDate(date);
}

export type DeadlineGroup = "overdue" | "upcoming" | "normal" | "done";

export function deadlineGroup(
  deadline: string,
  status: string
): DeadlineGroup {
  if (status === "签收完成") return "done";
  const d = new Date(deadline);
  if (isNaN(d.getTime())) return "normal";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  const diffDay = Math.floor((d.getTime() - today.getTime()) / 86400000);
  if (diffDay < 0) return "overdue";
  if (diffDay <= 7) return "upcoming";
  return "normal";
}

export function deadlineClass(
  deadline: string,
  status: string
): string {
  const g = deadlineGroup(deadline, status);
  if (g === "overdue") return "deadline-overdue";
  if (g === "upcoming") return "deadline-upcoming";
  if (g === "done") return "deadline-done";
  return "deadline-normal";
}

export const STATUS_CLASSES: Record<string, string> = {
  待签收: "pending",
  异常回传: "exception",
  签收完成: "done",
};

export const PRIORITY_ORDER: Record<string, number> = {
  高: 3,
  中: 2,
  低: 1,
};

export function groupDeadlines<T extends { deadline: string; status: string; priority: string }>(
  list: T[]
) {
  const groups: Record<DeadlineGroup, T[]> = {
    overdue: [],
    upcoming: [],
    normal: [],
    done: [],
  };
  list.forEach((item) => {
    groups[deadlineGroup(item.deadline, item.status)].push(item);
  });
  (Object.keys(groups) as DeadlineGroup[]).forEach((k) => {
    groups[k].sort((a, b) => {
      const pa = PRIORITY_ORDER[a.priority as keyof typeof PRIORITY_ORDER] ?? 0;
      const pb = PRIORITY_ORDER[b.priority as keyof typeof PRIORITY_ORDER] ?? 0;
      if (pb !== pa) return pb - pa;
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    });
  });
  return groups;
}

export const GROUP_LABELS: Record<DeadlineGroup, string> = {
  overdue: "⚠ 逾期未处理",
  upcoming: "⏰ 临期（7天内）",
  normal: "📌 正常进行",
  done: "✅ 已签收完成",
};
