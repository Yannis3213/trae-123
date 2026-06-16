import { For } from "solid-js";
import { formatDateShort, getDaysRemaining } from "../lib/utils";

interface WorkspaceItem {
  id: string;
  application_no: string;
  enterprise_name: string;
  warning_status: string;
  deadline: string;
  commissioner_name?: string;
}

interface Props {
  title: string;
  items: WorkspaceItem[];
  count?: number;
  onItemClick?: (item: WorkspaceItem) => void;
  loading?: boolean;
}

export default function WorkspaceColumn(props: Props) {
  const getCardClass = (item: WorkspaceItem) => {
    let cls = "workspace-card";
    if (item.warning_status === "overdue") {
      cls += " overdue";
    } else if (item.warning_status === "nearing") {
      cls += " nearing";
    }
    return cls;
  };

  const displayCount = () => {
    if (props.count !== undefined) return props.count;
    return props.items.length;
  };

  return (
    <div class="workspace-column">
      <h3>
        <span>{props.title}</span>
        <span class="count">{displayCount()}</span>
      </h3>

      {props.loading ? (
        <div class="empty">加载中...</div>
      ) : props.items.length === 0 ? (
        <div class="empty">暂无数据</div>
      ) : (
        <div class="workspace-list">
          <For each={props.items}>
            {(item) => (
              <div
                class={getCardClass(item)}
                onClick={() => props.onItemClick && props.onItemClick(item)}
              >
                <div class="title">{item.enterprise_name}</div>
                <div class="meta">
                  <span>{item.application_no}</span>
                  <span>{formatDateShort(item.deadline)}</span>
                </div>
                <div class="meta" style="margin-top: 4px;">
                  <span>{item.commissioner_name || "-"}</span>
                  <span>{getDaysRemaining(item.deadline)}</span>
                </div>
              </div>
            )}
          </For>
        </div>
      )}
    </div>
  );
}
