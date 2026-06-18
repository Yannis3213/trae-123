import type { TicketStatus, WarningLevel } from "~/types";
import { TicketStatusDisplay, WarningLevelDisplay } from "~/types";

interface StatusBadgeProps {
  status: string;
  type?: "status" | "warning" | "module";
}

const statusColors: Record<string, string> = {
  pending_correction: "bg-yellow-100 text-yellow-800 border-yellow-300",
  under_review: "bg-blue-100 text-blue-800 border-blue-300",
  completed: "bg-green-100 text-green-800 border-green-300",
};

const warningColors: Record<string, string> = {
  normal: "bg-gray-100 text-gray-800 border-gray-300",
  attention: "bg-yellow-100 text-yellow-800 border-yellow-300",
  urgent: "bg-orange-100 text-orange-800 border-orange-300",
  critical: "bg-red-100 text-red-800 border-red-300",
};

export function StatusBadge({ status, type = "status" }: StatusBadgeProps) {
  let label: string;
  let colorClass: string;

  if (type === "status") {
    label = TicketStatusDisplay[status] || status;
    colorClass = statusColors[status] || "bg-gray-100 text-gray-800 border-gray-300";
  } else if (type === "warning") {
    label = WarningLevelDisplay[status] || status;
    colorClass = warningColors[status] || "bg-gray-100 text-gray-800 border-gray-300";
  } else {
    label = status;
    colorClass = "bg-gray-100 text-gray-800 border-gray-300";
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${colorClass}`}
    >
      {label}
    </span>
  );
}

export default StatusBadge;
