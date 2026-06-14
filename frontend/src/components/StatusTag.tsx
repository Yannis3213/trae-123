import { Show } from "solid-js";
import { mapToUserStatus, statusClass } from "@/lib/types";

interface StatusTagProps {
  status: string;
  overdue?: number;
}

export function StatusTag(props: StatusTagProps) {
  const visibleStatus = () => mapToUserStatus(props.status);
  const hasSubStatus = () =>
    props.status === "待补录" || props.status === "待复核";

  return (
    <span>
      <span class={`status-tag ${statusClass(props.status)}`}>
        {visibleStatus()}
        <Show when={hasSubStatus()}>
          <span style="font-size:10px;margin-left:4px;opacity:0.75">
            ({props.status})
          </span>
        </Show>
      </span>
      <Show when={props.overdue && props.overdue > 0}>
        <span class="overdue-tag">逾期</span>
      </Show>
    </span>
  );
}
