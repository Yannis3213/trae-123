import { createSignal, For, Show } from "solid-js";
import { apiRequest, useAuth, emitRefresh } from "~/api";

export interface TransitionModalProps {
  mode: "single" | "bulk";
  singleRecord?: any;
  selectedIds?: number[];
  selectedVersions?: Record<number, number>;
  onClose: () => void;
  onSuccess: () => void;
  onRetryFailed?: (failed: any[]) => void;
}

interface BulkResult {
  id: number;
  record_no?: string;
  success: boolean;
  error?: string;
  exception_type?: string;
  exception_type_label?: string;
  next_handler?: string;
}

export function TransitionModal(props: TransitionModalProps) {
  const auth = useAuth();
  const [targetStatus, setTargetStatus] = createSignal("");
  const [action, setAction] = createSignal("");
  const [note, setNote] = createSignal("");
  const [evidence, setEvidence] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const [bulkResults, setBulkResults] = createSignal<BulkResult[]>([]);
  const [done, setDone] = createSignal(false);

  const role = auth.user()?.role;

  function getStatusOptions() {
    if (role === "receiver") return [
      { value: "pending", label: "待确认（提交检测）", action: "提交检测" },
      { value: "exception", label: "异常（退回补正）", action: "退回补正" },
    ];
    if (role === "engineer") return [
      { value: "pending", label: "待确认（提交主任复核）", action: "结果比对，提交复核" },
      { value: "exception", label: "异常（标记异常）", action: "标记异常" },
    ];
    if (role === "director") return [
      { value: "reviewed", label: "已复查（确认结果）", action: "确认复检结果" },
      { value: "pending", label: "待确认（退回重检）", action: "退回重检" },
      { value: "exception", label: "异常（标记异常）", action: "标记异常" },
    ];
    return [];
  }

  function handleStatusChange(v: string) {
    setTargetStatus(v);
    const opt = getStatusOptions().find((o) => o.value === v);
    if (opt) setAction(opt.action);
  }

  async function handleSubmit() {
    if (!targetStatus()) {
      setError("请选择目标状态");
      return;
    }
    setError("");
    setLoading(true);
    setBulkResults([]);
    setDone(false);

    const evidenceList = evidence().split(/[,，、\n]+/).map((s) => s.trim()).filter(Boolean);

    if (props.mode === "single" && props.singleRecord) {
      const res = await apiRequest(`/api/records/${props.singleRecord.id}/transition`, {
        method: "POST",
        body: JSON.stringify({
          target_status: targetStatus(),
          action: action(),
          note: note(),
          evidence: evidenceList,
          version: props.singleRecord.version,
        }),
      });
      setLoading(false);
      setDone(true);
      if (res.success) {
        emitRefresh("records");
        setTimeout(() => props.onSuccess(), 800);
      } else {
        setError(res.error || "操作失败");
        setBulkResults([{
          id: props.singleRecord.id,
          record_no: props.singleRecord.record_no,
          success: false,
          error: res.error,
          exception_type: res.exception_type,
          version: props.singleRecord.version,
        }]);
      }
    } else {
      const versions = props.selectedVersions || {};
      const res = await apiRequest("/api/records/batch-transition", {
        method: "POST",
        body: JSON.stringify({
          ids: props.selectedIds || [],
          versions: versions,
          target_status: targetStatus(),
          action: action(),
          note: note(),
          evidence: evidenceList,
        }),
      });
      setLoading(false);
      setDone(true);
      if (res.success && res.data) {
        setBulkResults((res.data as any).results || []);
        const hasSuccess = (res.data as any).summary?.success > 0;
        if (hasSuccess) {
          emitRefresh("records");
          setTimeout(() => props.onSuccess(), 1200);
        }
      } else {
        setError(res.error || "批量操作失败");
      }
    }
  }

  function exceptionBadge(type?: string) {
    if (!type) return "";
    const map: Record<string, string> = {
      material: "材料问题",
      permission: "权限问题",
      timeline: "时限问题",
      status: "状态问题",
    };
    return map[type] || type;
  }

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && !loading() && props.onClose()}>
      <div class="modal-box">
        <div class="modal-title">
          {props.mode === "single" ? `办理：${props.singleRecord?.record_no}` : `批量流转（${props.selectedIds?.length || 0} 条）`}
        </div>

        <Show when={props.mode === "single" && props.singleRecord?.exception_reason}>
          <div class="alert alert-warn">
            当前异常：{exceptionBadge(props.singleRecord?.exception_type)} - {props.singleRecord?.exception_reason}
          </div>
        </Show>

        <div class="form-group">
          <label><span class="req">*</span>流转目标</label>
          <select value={targetStatus()} onChange={(e) => handleStatusChange(e.target.value)} disabled={loading() || done()}>
            <option value="">请选择</option>
            <For each={getStatusOptions()}>
              {(opt) => <option value={opt.value}>{opt.label}</option>}
            </For>
          </select>
          <div class="form-hint">
            当前角色：{auth.user()?.role_label}，操作：{action() || "待选择"}
          </div>
        </div>

        <div class="form-group">
          <label>提交证据（用逗号或换行分隔）</label>
          <textarea
            value={evidence()}
            onInput={(e) => setEvidence(e.target.value)}
            placeholder="例如：复检检测报告.pdf、结果比对记录表.xlsx"
            disabled={loading() || done()}
          />
          <div class="form-hint">
            确认结果（到已复查状态）需至少提供 2 项证据
          </div>
        </div>

        <div class="form-group">
          <label>办理备注 / 审计意见</label>
          <textarea
            value={note()}
            onInput={(e) => setNote(e.target.value)}
            placeholder="请填写办理说明，将写入审计记录"
            disabled={loading() || done()}
          />
        </div>

        <Show when={error()}>
          <div class="alert alert-error">{error()}</div>
        </Show>

        <Show when={bulkResults().length > 0}>
          <div>
            <div style="font-size:13px; font-weight:600; margin-bottom:6px">操作结果明细：</div>
            <div style="font-size:11px; color:#6b7280; margin-bottom:4px">
              四维校验：
              <span class="exc-tag exc-permission">权限</span>
              <span class="exc-tag exc-status">状态</span>
              <span class="exc-tag exc-timeline">时限</span>
              <span class="exc-tag exc-material">材料</span>
            </div>
            <div class="bulk-result">
              <For each={bulkResults()}>
                {(item) => (
                  <div class={`bulk-result-item ${item.success ? "success" : "failed"}`}>
                    <div>
                      <span class="label">{item.success ? "✓ 成功" : "✗ 失败"}</span>
                      <span style="margin-left:6px; color:#6b7280; font-size:11px">
                        {item.record_no || `#${item.id}`}
                      </span>
                      <Show when={!item.success}>
                        <span style="margin-left:6px; font-size:11px">
                          <span style={`color:${item.permission_ok ? '#16a34a' : '#dc2626'}`}>权</span>
                          <span style={`color:${item.status_ok ? '#16a34a' : '#dc2626'}; margin-left:3px`}>态</span>
                          <span style={`color:${item.timeline_ok ? '#16a34a' : '#dc2626'}; margin-left:3px`}>限</span>
                          <span style={`color:${item.material_ok ? '#16a34a' : '#dc2626'}; margin-left:3px`}>料</span>
                        </span>
                      </Show>
                    </div>
                    <div class="error-msg">
                      <Show when={item.exception_type}>
                        <span class={`exc-tag exc-${item.exception_type}`}>{item.exception_type_label}</span>
                      </Show>
                      {item.error || (item.success ? `下一处理：${item.next_handler || "流程结束"}` : "")}
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>
        </Show>

        <div class="modal-footer">
          <button class="btn" onClick={props.onClose} disabled={loading()}>
            {done() ? "关闭" : "取消"}
          </button>
          <Show when={done() && bulkResults().some((r) => !r.success) && props.onRetryFailed && props.mode === "bulk"}>
            <button
              class="btn btn-warn"
              onClick={() => {
                const failed = bulkResults()
                  .filter((r) => !r.success)
                  .map((r) => {
                    const v = (r as any).version;
                    return { id: r.id, record_no: r.record_no, version: typeof v === "number" ? v : 1 };
                  });
                setDone(false);
                setError("");
                setBulkResults([]);
                setTargetStatus("");
                setAction("");
                setNote("");
                setEvidence("");
                props.onRetryFailed!(failed);
              }}
              disabled={loading()}
            >
              重试失败项 ({bulkResults().filter((r) => !r.success).length})
            </button>
          </Show>
          <button class="btn btn-primary" onClick={handleSubmit} disabled={loading() || done()}>
            {loading() ? "处理中..." : "确认提交"}
          </button>
        </div>
      </div>
    </div>
  );
}
