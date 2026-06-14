import { createSignal, Show } from "solid-js";
import { apiRequest } from "~/api";

export interface CreateRecordModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function CreateRecordModal(props: CreateRecordModalProps) {
  const [form, setForm] = createSignal({
    record_no: "",
    sample_name: "",
    sample_code: "",
    applicant: "",
    applicant_dept: "",
    inspection_type: "",
    original_result: "",
    review_result: "",
    deadline: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 16),
    materials_complete: 1,
    missing_materials: "",
    remark: "",
  });
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");

  function updateField(key: string, value: any) {
    setForm({ ...form(), [key]: value });
  }

  async function handleSubmit() {
    const f = form();
    if (!f.sample_name || !f.sample_code || !f.inspection_type || !f.original_result) {
      setError("请填写所有必填字段");
      return;
    }
    setError("");
    setLoading(true);
    const res = await apiRequest("/api/records", {
      method: "POST",
      body: JSON.stringify({
        ...f,
        deadline: f.deadline ? new Date(f.deadline).toISOString() : null,
      }),
    });
    setLoading(false);
    if (res.success) {
      props.onSuccess();
    } else {
      setError(res.error || "创建失败");
    }
  }

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && !loading() && props.onClose()}>
      <div class="modal-box">
        <div class="modal-title">新建复检记录</div>
        <div class="detail-grid">
          <div class="form-group">
            <label>记录编号</label>
            <input
              value={form().record_no}
              onInput={(e) => updateField("record_no", e.target.value)}
              placeholder="留空自动生成"
              disabled={loading()}
            />
          </div>
          <div class="form-group">
            <label><span class="req">*</span>样品名称</label>
            <input
              value={form().sample_name}
              onInput={(e) => updateField("sample_name", e.target.value)}
              placeholder="如：牛奶-巴氏杀菌乳"
              disabled={loading()}
            />
          </div>
          <div class="form-group">
            <label><span class="req">*</span>样品编号</label>
            <input
              value={form().sample_code}
              onInput={(e) => updateField("sample_code", e.target.value)}
              placeholder="如：YP-2026-0601-001"
              disabled={loading()}
            />
          </div>
          <div class="form-group">
            <label>申请方</label>
            <input
              value={form().applicant}
              onInput={(e) => updateField("applicant", e.target.value)}
              disabled={loading()}
            />
          </div>
          <div class="form-group">
            <label>申请部门</label>
            <input
              value={form().applicant_dept}
              onInput={(e) => updateField("applicant_dept", e.target.value)}
              disabled={loading()}
            />
          </div>
          <div class="form-group">
            <label><span class="req">*</span>检测类型</label>
            <input
              value={form().inspection_type}
              onInput={(e) => updateField("inspection_type", e.target.value)}
              placeholder="如：微生物复检"
              disabled={loading()}
            />
          </div>
          <div class="form-group">
            <label><span class="req">*</span>原始检测结果</label>
            <input
              value={form().original_result}
              onInput={(e) => updateField("original_result", e.target.value)}
              disabled={loading()}
            />
          </div>
          <div class="form-group">
            <label>办理截止</label>
            <input
              type="datetime-local"
              value={form().deadline}
              onInput={(e) => updateField("deadline", e.target.value)}
              disabled={loading()}
            />
          </div>
          <div class="form-group">
            <label>材料是否齐全</label>
            <select
              value={form().materials_complete}
              onChange={(e) => updateField("materials_complete", Number(e.target.value))}
              disabled={loading()}
            >
              <option value={1}>齐全</option>
              <option value={0}>缺失</option>
            </select>
          </div>
          <div class="form-group">
            <label>缺失材料</label>
            <input
              value={form().missing_materials}
              onInput={(e) => updateField("missing_materials", e.target.value)}
              placeholder="如：复检申请表、原始检测报告"
              disabled={loading()}
            />
          </div>
        </div>
        <div class="form-group">
          <label>复检结果（检测工程师填写）</label>
          <textarea
            value={form().review_result}
            onInput={(e) => updateField("review_result", e.target.value)}
            disabled={loading()}
          />
        </div>
        <div class="form-group">
          <label>备注</label>
          <textarea
            value={form().remark}
            onInput={(e) => updateField("remark", e.target.value)}
            disabled={loading()}
          />
        </div>

        <Show when={error()}>
          <div class="alert alert-error">{error()}</div>
        </Show>

        <div class="modal-footer">
          <button class="btn" onClick={props.onClose} disabled={loading()}>取消</button>
          <button class="btn btn-primary" onClick={handleSubmit} disabled={loading()}>
            {loading() ? "提交中..." : "创建"}
          </button>
        </div>
      </div>
    </div>
  );
}
