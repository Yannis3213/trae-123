import { format, parseISO, differenceInHours, differenceInMinutes } from "date-fns"
import { zhCN } from "date-fns/locale"
import type { WarningLevel } from "../types"

export function fmtDate(
  d: string | Date | undefined | null,
  pattern: string = "yyyy-MM-dd HH:mm"
): string {
  if (!d) return "-"
  try {
    const dt = typeof d === "string" ? parseISO(d) : d
    return format(dt, pattern, { locale: zhCN })
  } catch {
    return String(d)
  }
}

export function calcWarning(
  deadline: string | Date | undefined | null
): { level: WarningLevel; isOverdue: boolean; hoursLeft: number } {
  if (!deadline) {
    return { level: "normal", isOverdue: false, hoursLeft: Infinity }
  }
  try {
    const dt = typeof deadline === "string" ? parseISO(deadline) : deadline
    const now = new Date()
    const diff = differenceInHours(dt, now)
    if (diff < 0) {
      return { level: "overdue", isOverdue: true, hoursLeft: diff }
    }
    if (diff <= 24) {
      return { level: "approaching", isOverdue: false, hoursLeft: diff }
    }
    return { level: "normal", isOverdue: false, hoursLeft: diff }
  } catch {
    return { level: "normal", isOverdue: false, hoursLeft: Infinity }
  }
}

export function countdownText(deadline: string | Date | undefined | null): string {
  const { level, isOverdue, hoursLeft } = calcWarning(deadline)
  if (!deadline) return "无截止"
  if (isOverdue) {
    const mins = Math.abs(
      differenceInMinutes(
        typeof deadline === "string" ? parseISO(deadline) : deadline,
        new Date()
      )
    )
    if (mins < 60) return `已逾期${mins}分钟`
    return `已逾期${Math.abs(Math.floor(hoursLeft))}小时`
  }
  if (hoursLeft < 1) {
    const mins = differenceInMinutes(
      typeof deadline === "string" ? parseISO(deadline) : deadline,
      new Date()
    )
    return `${Math.max(0, mins)}分钟后截止`
  }
  return `${Math.floor(hoursLeft)}小时后截止`
}
