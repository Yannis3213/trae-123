import type { BillStatus } from "~/lib/types";

interface StatusBadgeProps {
  status: BillStatus;
  statusName?: string;
}

export function StatusBadge(props: StatusBadgeProps) {
  const getBadgeClass = (status: BillStatus) => {
    switch (status) {
      case "pending":
        return "badge-pending";
      case "accepted":
        return "badge-accepted";
      case "verified":
        return "badge-verified";
      default:
        return "badge-pending";
    }
  };

  const getDisplayText = () => {
    if (props.statusName) {
      return props.statusName;
    }
    switch (props.status) {
      case "pending":
        return "待接单";
      case "accepted":
        return "已接单";
      case "verified":
        return "验收通过";
      default:
        return props.status;
    }
  };

  return <span class={`badge ${getBadgeClass(props.status)}`}>{getDisplayText()}</span>;
}
