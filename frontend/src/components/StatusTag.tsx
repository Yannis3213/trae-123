import { Show } from "solid-js";

interface StatusTagProps {
  status: string;
  overdue?: number;
}

export function StatusTag(props: StatusTagProps) {
  const getClass = () => {
    switch (props.status) {
      case "待确认": return "status-pending";
      case "异常": return "status-exception";
      case "已复查": return "status-reviewed";
      case "待补录": return "status-supplement";
      case "待复核": return "status-review";
      default: return "status-pending";
    }
  };

  return (
    <span>
      <span class={`status-tag ${getClass()}`}>{props.status}</span>
      <Show when={props.overdue && props.overdue > 0}>
        <span class="overdue-tag">逾期</span>
      </Show>
    </span>
  );
}
