import { Show } from "solid-js";
import { mapToUserStatus, statusClass } from "@/lib/types";

interface StatusTagProps {
  status: string;
  overdue?: number;
}

export function StatusTag(props: StatusTagProps) {
  const visibleStatus = () => mapToUserStatus(props.status);
  return (
    <span>
      <span class={`status-tag ${statusClass(props.status)}`}>
        {visibleStatus()}
      </span>
      <Show when={props.overdue && props.overdue > 0}>
        <span class="overdue-tag">逾期</span>
      </Show>
    </span>
  );
}
