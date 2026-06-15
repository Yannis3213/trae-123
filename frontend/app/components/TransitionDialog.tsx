import { useState } from "react";
import { transitionTask } from "~/lib/api";
import type { TaskDetail } from "~/lib/types";
import { STATUS_LABELS, STATUS_COLORS } from "~/lib/types";

interface Props {
  detail: TaskDetail;
  action: string;
  onClose: (r: { success: boolean; msg?: string }) => void;
}

export default function TransitionDialog({ detail, action, onClose }: Props) {
  const [opinion, setOpinion] = useState("");
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const t = detail.task;

  const isDanger = action.includes("失败") || action.includes("退回");

  const submit = async () => {
    if (isDanger && opinion.trim() === "") {
      setLocalError("退回/失败操作必须填写意见");
      return;
    }
    setLoading(true);
    setLocalError(null);
    const r = await transitionTask(t.id, {
      action,
      opinion: opinion || `已执行${action}`,
      version: t.version,
    });
    setLoading(false);
    if (r.success) {
      onClose({ success: true, msg: `${action}成功！` });
    } else {
      onClose({ success: false, msg: r.error || "操作失败" });
    }
  };

  return (
    <div className="modal-mask" onClick={() => !loading && onClose({ success: false })}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">确认操作</div>
          <button className="modal-close" onClick={() => onClose({ success: false })}>×</button>
        </div>
        <div className="modal-body">
          <div className={`alert ${isDanger ? "alert-warn" : "alert-info"}`}>
            任务 <b>{t.task_no}</b> · {t.customer_name}<br />
            当前状态：<span className="tag tag-status" style={{ background: STATUS_COLORS[t.status], color: "white" }}>{STATUS_LABELS[t.status]}</span>
            {" → "}
            即将执行：<b style={{ color: isDanger ? "#dc2626" : "#2563eb" }}>{action}</b>
          </div>
          <div className="form-row">
            <label>处理意见<span className="req">*</span></label>
            <textarea
              placeholder={isDanger ? "请详细说明退回/失败原因，便于下一环节补正..." : "请输入处理意见（选填）"}
              value={opinion}
              onChange={(e) => setOpinion(e.target.value)}
              rows={4}
            />
          </div>
          {localError && <div className="alert alert-error">{localError}</div>}
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={() => onClose({ success: false })} disabled={loading}>取消</button>
          <button
            className={`btn ${isDanger ? "btn-danger" : "btn-success"}`}
            onClick={submit}
            disabled={loading}
          >
            {loading ? "处理中..." : `确认${action}`}
          </button>
        </div>
      </div>
    </div>
  );
}
