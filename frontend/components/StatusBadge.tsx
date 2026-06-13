interface StatusBadgeProps {
  status: string;
}

const statusConfig: Record<string, { label: string; bg: string; color: string; border: string }> = {
  pending: { label: "待核验", bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  submitted: { label: "待核验", bg: "#fef3c7", color: "#92400e", border: "#fcd34d" },
  resubmitted: { label: "重新提交", bg: "#dbeafe", color: "#1e40af", border: "#93c5fd" },
  verify_passed: { label: "核验通过", bg: "#dcfce7", color: "#166534", border: "#86efac" },
  verify_rejected: { label: "核验退回", bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" },
  archive_passed: { label: "复核归档", bg: "#dcfce7", color: "#166534", border: "#86efac" },
  archive_rejected: { label: "复核退回", bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" },
  completed: { label: "已完成", bg: "#dcfce7", color: "#166534", border: "#86efac" },
  rejected: { label: "已退回", bg: "#fee2e2", color: "#991b1b", border: "#fca5a5" },
  processing: { label: "处理中", bg: "#dbeafe", color: "#1e40af", border: "#93c5fd" },
  approved: { label: "已通过", bg: "#dcfce7", color: "#166534", border: "#86efac" },
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status] || {
    label: status || "未知",
    bg: "#f3f4f6",
    color: "#4b5563",
    border: "#e5e7eb",
  };

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "4px 12px",
        fontSize: "13px",
        fontWeight: 500,
        borderRadius: "20px",
        backgroundColor: config.bg,
        color: config.color,
        border: `1px solid ${config.border}`,
      }}
    >
      {config.label}
    </span>
  );
}
