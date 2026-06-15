import { useState, useMemo } from "react";
import { batchProcess } from "~/lib/api";
import type { TaskListItem, BatchResultItem } from "~/lib/types";
import {
  STATUS_LABELS, STATUS_COLORS, ANOMALY_LABELS, ANOMALY_COLORS,
} from "~/lib/types";

interface Props {
  items: TaskListItem[];
  actions: string[];
  initialAction?: string;
  onClose: () => void;
}

export default function BatchDialog({ items, actions, initialAction, onClose }: Props) {
  const [selectedAction, setSelectedAction] = useState<string>(initialAction || actions[0] || "");
  const [opinion, setOpinion] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<BatchResultItem[] | null>(null);

  const isDanger = useMemo(
    () => selectedAction.includes("失败") || selectedAction.includes("退回"),
    [selectedAction]
  );

  const submit = async () => {
    if (!selectedAction) return;
    setLoading(true);
    setResults(null);
    const version_map: Record<string, number> = {};
    items.forEach((it) => {
      version_map[it.task.id] = it.task.version;
    });
    const r = await batchProcess({
      task_ids: items.map((it) => it.task.id),
      action: selectedAction,
      opinion: opinion || `批量${selectedAction}`,
      version_map,
    });
    setLoading(false);
    if (r.success && r.data) {
      setResults(r.data);
    }
  };

  const successCount = results?.filter((r) => r.success).length || 0;
  const failCount = results ? results.length - successCount : 0;

  return (
    <div className="modal-mask" onClick={() => !loading && onClose()}>
      <div className="modal lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">批量处理 · {items.length} 条任务</div>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div className={`alert ${isDanger ? "alert-warn" : "alert-info"}`}>
            已选择 {items.length} 条任务
            {items.length <= 5 ? (
              <ul style={{ marginTop: 6, paddingLeft: 18, fontSize: 12 }}>
                {items.map((it) => (
                  <li key={it.task.id}>
                    {it.task.task_no} · {it.task.customer_name} —
                    <span className="tag tag-status" style={{
                      background: STATUS_COLORS[it.task.status],
                      color: "white",
                      margin: "0 4px",
                    }}>
                      {STATUS_LABELS[it.task.status]}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {!results && (
            <>
              <div className="form-row">
                <label>批量操作<span className="req">*</span></label>
                <select value={selectedAction} onChange={(e) => setSelectedAction(e.target.value)}>
                  {actions.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div className="form-row">
                <label>统一处理意见</label>
                <textarea
                  placeholder={isDanger ? "请说明退回/失败的原因（建议填）" : "可选，不填将使用系统默认意见"}
                  value={opinion}
                  onChange={(e) => setOpinion(e.target.value)}
                  rows={3}
                />
              </div>
            </>
          )}

          {results && (
            <div className="batch-results">
              <div style={{
                padding: "10px 0",
                display: "flex",
                gap: 16,
                alignItems: "center",
                borderBottom: "1px solid #e2e8f0",
                marginBottom: 10,
              }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>
                  处理结果
                </span>
                <span className="tag tag-status" style={{ background: "#10b981", color: "white" }}>
                  ✅ 成功 {successCount}
                </span>
                {failCount > 0 && (
                  <span className="tag tag-status" style={{ background: "#ef4444", color: "white" }}>
                    ❌ 失败 {failCount}
                  </span>
                )}
              </div>
              {results.map((r) => (
                <div key={r.task_id} className={`batch-item ${r.success ? "success" : "fail"}`}>
                  <span className="status-icon">{r.success ? "✅" : "❌"}</span>
                  <span style={{ fontWeight: 500 }}>{r.task_no} · {r.customer_name}</span>
                  {r.error_message && (
                    <span style={{ marginLeft: "auto", color: r.success ? "#166534" : "#991b1b" }}>
                      {r.success
                        ? "处理完成"
                        : `${r.error_category ? `[${ANOMALY_LABELS[r.error_category]}]` : ""} ${r.error_message}`}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="modal-footer">
          {!results ? (
            <>
              <button className="btn btn-secondary" onClick={onClose} disabled={loading}>取消</button>
              <button
                className={`btn ${isDanger ? "btn-danger" : "btn-success"}`}
                onClick={submit}
                disabled={loading || !selectedAction}
              >
                {loading ? "执行中..." : `确认批量${selectedAction}`}
              </button>
            </>
          ) : (
            <button className="btn btn-primary" onClick={onClose}>完成</button>
          )}
        </div>
      </div>
    </div>
  );
}
