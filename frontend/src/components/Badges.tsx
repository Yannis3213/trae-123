import type { OrderStatus, Priority, WarningLevel } from "../types"
import { STATUS_LABEL, STATUS_COLOR, PRIORITY_LABEL, PRIORITY_COLOR, WARNING_LABEL, WARNING_COLOR } from "../types"
import { cls } from "../utils/cls"

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={cls("badge", STATUS_COLOR[status])}>
      {STATUS_LABEL[status]}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={cls("badge", PRIORITY_COLOR[priority], "border-transparent")}>
      {PRIORITY_LABEL[priority]}
    </span>
  )
}

export function WarningBadge({
  level,
  isOverdue,
}: {
  level?: WarningLevel
  isOverdue?: boolean
}) {
  const finalLevel: WarningLevel = isOverdue ? "overdue" : level || "normal"
  return (
    <span className={cls("text-xs font-medium", WARNING_COLOR[finalLevel])}>
      {WARNING_LABEL[finalLevel]}
    </span>
  )
}
