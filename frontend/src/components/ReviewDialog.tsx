import { createSignal } from "solid-js";
import { api } from "../lib/api";

interface Application {
  id: string;
  application_no: string;
  enterprise_name: string;
}

interface Props {
  open: boolean;
  application: Application | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function ReviewDialog(props: Props) {
  const [comment, setComment] = createSignal("");
  const [action, setAction] = createSignal<"pass" | "reject">("pass");
  const [submitting, setSubmitting] = createSignal(false);
  const [message, setMessage] = createSignal<{ type: string; text: string } | null>(null);

  const handleSubmit = async () => {
    if (!props.application) return;

    setSubmitting(true);
    setMessage(null);

    try {
      if (action() === "pass") {
        await api.reviewApplication({
          id: props.application.id,
          comment: comment(),
        });
        setMessage({ type: "success", text: "审核通过" });
      } else {
        await api.rejectApplication({
          id: props.application.id,
          comment: comment(),
        });
        setMessage({ type: "success", text: "已退回" });
      }

      setTimeout(() => {
        props.onSuccess?.();
        handleClose();
      }, 1000);
    } catch (e: any) {
      setMessage({ type: "error", text: e.message || "操作失败" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setComment("");
    setAction("pass");
    setMessage(null);
    props.onClose();
  };

  if (!props.open || !props.application) return null;

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && handleClose()}>
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">审核申请</div>
          <button class="modal-close" onClick={handleClose}>
            ×
          </button>
        </div>
        <div class="modal-body">
          {message() && (
            <div class={`alert ${message()!.type === "error" ? "alert-danger" : "alert-info"}`}>
              {message()!.text}
            </div>
          )}

          <div class="form-group">
            <label>申请编号</label>
            <div style="padding: 8px 12px; background: #f5f5f5; border-radius: 4px; font-size: 14px;">
              {props.application.application_no}
            </div>
          </div>

          <div class="form-group">
            <label>企业名称</label>
            <div style="padding: 8px 12px; background: #f5f5f5; border-radius: 4px; font-size: 14px;">
              {props.application.enterprise_name}
            </div>
          </div>

          <div class="form-group">
            <label>
              审核结果 <span class="required">*</span>
            </label>
            <div style="display: flex; gap: 24px; padding: 8px 0;">
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input
                  type="radio"
                  name="review-action"
                  value="pass"
                  checked={action() === "pass"}
                  onChange={() => setAction("pass")}
                  disabled={submitting()}
                />
                <span>通过</span>
              </label>
              <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                <input
                  type="radio"
                  name="review-action"
                  value="reject"
                  checked={action() === "reject"}
                  onChange={() => setAction("reject")}
                  disabled={submitting()}
                />
                <span>退回</span>
              </label>
            </div>
          </div>

          <div class="form-group">
            <label>审核意见</label>
            <textarea
              class="textarea"
              placeholder="请输入审核意见"
              value={comment()}
              onInput={(e) => setComment(e.target.value)}
              disabled={submitting()}
            />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" onClick={handleClose} disabled={submitting()}>
            取消
          </button>
          <button
            class={`btn ${action() === "pass" ? "btn-success" : "btn-danger"}`}
            onClick={handleSubmit}
            disabled={submitting()}
          >
            {submitting() ? "提交中..." : action() === "pass" ? "确认通过" : "确认退回"}
          </button>
        </div>
      </div>
    </div>
  );
}
