import { Show, For } from "solid-js";

export interface BatchResultItem {
  id: string;
  name: string;
  success: boolean;
  message?: string;
}

interface BatchResultProps {
  open: boolean;
  title: string;
  items: BatchResultItem[];
  onClose: () => void;
}

export default function BatchResult(props: BatchResultProps) {
  function getSuccessCount() {
    return props.items.filter((item) => item.success).length;
  }

  function getErrorCount() {
    return props.items.filter((item) => !item.success).length;
  }

  return (
    <Show when={props.open}>
      <div class="modal-overlay" onClick={props.onClose}>
        <div class="modal" onClick={(e) => e.stopPropagation()}>
          <div class="modal-header">
            <div class="modal-title">{props.title}</div>
            <button class="modal-close" onClick={props.onClose}>
              ×
            </button>
          </div>
          <div class="modal-body">
            <div style={{ display: "flex", gap: "24px", marginBottom: "20px", padding: "16px", background: "#fafafa", borderRadius: "8px" }}>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: "24px", fontWeight: "600", color: "#52c41a" }}>
                  {getSuccessCount()}
                </div>
                <div style={{ fontSize: "13px", color: "#888", marginTop: "4px" }}>
                  成功
                </div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: "24px", fontWeight: "600", color: "#f5222d" }}>
                  {getErrorCount()}
                </div>
                <div style={{ fontSize: "13px", color: "#888", marginTop: "4px" }}>
                  失败
                </div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: "24px", fontWeight: "600", color: "#1890ff" }}>
                  {props.items.length}
                </div>
                <div style={{ fontSize: "13px", color: "#888", marginTop: "4px" }}>
                  总计
                </div>
              </div>
            </div>

            <div style={{ maxHeight: "400px", overflowY: "auto" }}>
              <For each={props.items}>
                {(item) => (
                  <div
                    class={`batch-result-item ${item.success ? "success" : "error"}`}
                  >
                    <div>
                      <span class={`tag ${item.success ? "tag-green" : "tag-red"}`} style={{ marginRight: "12px" }}>
                        {item.success ? "成功" : "失败"}
                      </span>
                      <span style={{ fontWeight: "500" }}>{item.name}</span>
                    </div>
                    <Show when={item.message}>
                      <span style={{ fontSize: "12px", color: item.success ? "#52c41a" : "#f5222d" }}>
                        {item.message}
                      </span>
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-primary" onClick={props.onClose}>
              确定
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
