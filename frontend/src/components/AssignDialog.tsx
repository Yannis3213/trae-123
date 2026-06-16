import { createSignal, onMount, For } from "solid-js";
import { api } from "../lib/api";
import { authStore } from "../store/auth";

interface User {
  id: string;
  name: string;
  username: string;
}

interface Props {
  open: boolean;
  applicationIds: string[];
  mode: "assign" | "transfer";
  onClose: () => void;
  onSuccess?: () => void;
}

export default function AssignDialog(props: Props) {
  const [users, setUsers] = createSignal<User[]>([]);
  const [selectedUserId, setSelectedUserId] = createSignal("");
  const [comment, setComment] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [submitting, setSubmitting] = createSignal(false);
  const [message, setMessage] = createSignal<{ type: string; text: string } | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const data = await api.getCommissioners();
      setUsers(data);
    } catch (e) {
      console.error("Failed to load users:", e);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    loadUsers();
  });

  const handleSubmit = async () => {
    if (!selectedUserId()) {
      setMessage({ type: "error", text: "请选择处理人" });
      return;
    }

    setSubmitting(true);
    setMessage(null);

    try {
      const data = {
        ids: props.applicationIds,
        user_id: selectedUserId(),
        comment: comment(),
      };

      if (props.mode === "assign") {
        await api.assignApplications(data);
        setMessage({ type: "success", text: "分派成功" });
      } else {
        await api.transferApplication(data);
        setMessage({ type: "success", text: "转办成功" });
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
    setSelectedUserId("");
    setComment("");
    setMessage(null);
    props.onClose();
  };

  if (!props.open) return null;

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && handleClose()}>
      <div class="modal">
        <div class="modal-header">
          <div class="modal-title">
            {props.mode === "assign" ? "分派任务" : "转办任务"}
          </div>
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
            <label>
              处理数量
            </label>
            <div style="padding: 8px 12px; background: #f5f5f5; border-radius: 4px; font-size: 14px;">
              共 {props.applicationIds.length} 条记录
            </div>
          </div>

          <div class="form-group">
            <label>
              选择处理人 <span class="required">*</span>
            </label>
            <select
              value={selectedUserId()}
              onChange={(e) => setSelectedUserId(e.target.value)}
              disabled={loading() || submitting()}
            >
              <option value="">请选择</option>
              <For each={users()}>
                {(user) => (
                  <option value={user.id}>
                  {user.name} ({user.username})
                </option>
                )}
              </For>
            </select>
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
            class="btn btn-primary"
            onClick={handleSubmit}
            disabled={submitting() || loading()}
          >
            {submitting() ? "提交中..." : "确认"}
          </button>
        </div>
      </div>
    </div>
  );
}
