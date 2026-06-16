import { Component } from "solid-js";
import { STATUS_LABELS, MAIN_STATUS_LABELS, STEP_LABELS } from "../types";

export const StatusBadge: Component<{ status: string; type?: "status" | "main" | "step" }> = (
  props
) => {
  const type = props.type || "status";
  const label =
    type === "status"
      ? STATUS_LABELS[props.status] || props.status
      : type === "main"
      ? MAIN_STATUS_LABELS[props.status] || props.status
      : STEP_LABELS[props.status] || props.status;

  const colorMap: Record<string, string> = {
    pending_sign: "bg-yellow-100 text-yellow-800",
    abnormal_return: "bg-red-100 text-red-800",
    sign_completed: "bg-green-100 text-green-800",
    enterprise_internship: "bg-blue-100 text-blue-800",
    position_match: "bg-purple-100 text-purple-800",
    return_visit: "bg-orange-100 text-orange-800",
    completed: "bg-green-100 text-green-800",
    correct: "bg-yellow-100 text-yellow-800",
    process: "bg-blue-100 text-blue-800",
    archive: "bg-gray-100 text-gray-800",
  };

  const colorClass = colorMap[props.status] || "bg-gray-100 text-gray-800";

  return (
    <span class={`inline-block px-2 py-1 text-xs font-medium rounded ${colorClass}`}>
      {label}
    </span>
  );
};
