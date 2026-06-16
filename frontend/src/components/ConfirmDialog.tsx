import { createSignal } from "solid-js";
import { api } from "../lib/api";

interface Application {
  id: string;
  applicationNo: string;
  enterpriseName: string;
}

interface Props {
  open: boolean;
  application: Application | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function ConfirmDialog(props: Props) {
  const [registrationNo, setRegistrationNo] = createSignal("");
  const [comment, setComment] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);
  const [message, setMessage] = createSignal<{ type: string; text: string } | null>(null);

  const handleSubmit = async () => {
    if (!props.application) return;
    if (!registrationNo()) {
      setMessage({ type: "error", text: "请输入登记编号" });
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      await api.confirmRegistration({
        applicationId: props.application.id,
        registrationNo: registrationNo(),
        parkArea: "",
        floor: "",
        roomNumber: "",
        confirmOpinion: comment(),
        remarks: comment(),
        evidence: "",
      });

      setMessage({ type: "success", text: "登记确认成功" });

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
    setRegistrationNo("");
    setComment("");
    setMessage(null);
    props.onClose();
  };

  if (!props.open || !props.application) return null;

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && handleClose()}>
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">确认登记</div>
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
              {props.application.applicationNo}
            </div>
          </div>

          <div class="form-group">
            <label>企业名称</label>
            <div style="padding: 8px 12px; background: #f5f5f5; border-radius: 4px; font-size: 14px;">
              {props.application.enterpriseName}
            </div>
          </div>

          <div class="form-group">
            <label>
              登记编号 <span class="required">*</span>
            </label>
            <input
              type="text"
              placeholder="请输入工商登记编号"
              value={registrationNo()}
              onInput={(e) => setRegistrationNo(e.target.value)}
              disabled={submitting()}
            />
          </div>

          <div class="form-group">
            <label>备注</label>
            <textarea
              class="textarea"
              placeholder="请输入备注信息"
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
            class="btn btn-success"
            onClick={handleSubmit}
            disabled={submitting()}
          >
            {submitting() ? "提交中..." : "确认登记"}
          </button>
        </div>
      </div>
    </div>
  );
}
