interface StatCardProps {
  label: string;
  value: number;
  variant?: "default" | "success" | "warning" | "info";
}

export function StatCard(props: StatCardProps) {
  const variantClass = () => {
    switch (props.variant) {
      case "success":
        return "success";
      case "warning":
        return "warning";
      case "info":
        return "info";
      default:
        return "";
    }
  };

  return (
    <div class={`stat-card ${variantClass()}`}>
      <div class="stat-label">{props.label}</div>
      <div class="stat-value">{props.value}</div>
    </div>
  );
}
