import clsx from "clsx";
import type { RecordStatus, AuditStatus } from "~/utils/types";
import { STATUS_LABEL, AUDIT_LABEL } from "~/utils/types";

const STATUS_COLORS: Record<RecordStatus, string> = {
  pending_submit: "bg-gray-100 text-gray-700",
  pending_verify: "bg-blue-100 text-blue-700",
  vet_pass: "bg-indigo-100 text-indigo-700",
  pending_confirm: "bg-orange-100 text-orange-700",
  confirm_pass: "bg-green-100 text-green-700",
  verify_reject: "bg-red-100 text-red-700",
  confirm_reject: "bg-red-100 text-red-700",
  abnormal: "bg-red-600 text-white",
};

const AUDIT_COLORS: Record<AuditStatus, string> = {
  pending_check: "bg-yellow-100 text-yellow-700",
  check_failed: "bg-red-100 text-red-700",
  check_completed: "bg-green-100 text-green-700",
};

type StatusBadgeProps = {
  status: RecordStatus;
  className?: string;
};

export default function StatusBadge({ status, className }: StatusBadgeProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium",
        STATUS_COLORS[status],
        className
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

type AuditBadgeProps = {
  status: AuditStatus;
  className?: string;
};

export function AuditBadge({ status, className }: AuditBadgeProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium",
        AUDIT_COLORS[status],
        className
      )}
    >
      {AUDIT_LABEL[status]}
    </span>
  );
}
