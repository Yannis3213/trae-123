import { STATUS_COLORS, STATUS_BG_COLORS } from "../lib/types.ts";

interface StatusBadgeProps {
  status: string;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const color = STATUS_COLORS[status] || "#4b5563";
  const bgColor = STATUS_BG_COLORS[status] || "#f3f4f6";

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "4px 12px",
        fontSize: "13px",
        fontWeight: 500,
        borderRadius: "20px",
        backgroundColor: bgColor,
        color: color,
        border: `1px solid ${color}40`,
      }}
    >
      {status || "未知"}
    </span>
  );
}
