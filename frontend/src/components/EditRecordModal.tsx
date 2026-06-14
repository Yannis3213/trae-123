import { createSignal, Show } from "solid-js";
import { apiRequest } from "~/api";

export interface EditRecordModalProps {
  record: any;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditRecordModal(props: EditRecordModalProps) {
  const [form, setForm] = createSignal({
    sample_name: props.record?.sample_name || "",
    sample_code: props.record?.sample_code || "",
    applicant: props.record?.applicant || "",
    applicant_dept: props.record?.applicant_dept || "",
    inspection_type: props.record?.inspection_type || "",
    original_result: props.record?.original_result || "",
    review_result: props.record?.review_result || "",
    deadline: props.record?.deadline ? props.record.deadline.slice(0, 16) : "",
    materials_complete: props.record?.materials_complete ?? 1,
    missing_materials: props.record?.missing_materials || "",
    remark: props.record?.remark || "",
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
    const res = await apiRequest(`/api/records/${props.record.id}`, {
      method: "PUT",
      body: JSON.stringify({
        ...f,
        deadline: f.deadline ? new Date(f.deadline).toISOString() : null,
        version: props.record.version,
      }),
    });
    setLoading(false);
    if (res.success) {
      props.onSuccess();
    } else {
      setError(res.error || "保存失败");
    }
  }

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && !loading() && props.onClose()}>
      <div class="modal-box">
        <div class="modal-title">编辑复检资料 - {props.record?.record_no}</div>
        <div class="detail-grid">
          <div class="form-group">
            <label><span class="req">*</span>样品名称</label>
            <input value={form().sample_name} onInput={(e) => updateField("sample_name", e.target.value)} disabled={loading()} />
          </div>
          <div class="form-group">
            <label><span class="req">*</span>样品编号</label>
            <input value={form().sample_code} onInput={(e) => updateField("sample_code", e.target.value)} disabled={loading()} />
          </div>
          <div class="form-group">
            <label>申请方</label>
            <input value={form().applicant} onInput={(e) => updateField("applicant", e.target.value)} disabled={loading()} />
          </div>
          <div class="form-group">
            <label>申请部门</label>
            <input value={form().applicant_dept} onInput={(e) => updateField("applicant_dept", e.target.value)} disabled={loading()} />
          </div>
          <div class="form-group">
            <label><span class="req">*</span>检测类型</label>
            <input value={form().inspection_type} onInput={(e) => updateField("inspection_type", e.target.value)} disabled={loading()} />
          </div>
          <div class="form-group">
            <label>办理截止</label>
            <input type="datetime-local" value={form().deadline} onInput={(e) => updateField("deadline", e.target.value)} disabled={loading()} />
          </div>
          <div class="form-group">
            <label>材料是否齐全</label>
            <select value={form().materials_complete} onChange={(e) => updateField("materials_complete", Number(e.target.value))} disabled={loading()}>
              <option value={1}>齐全</option>
              <option value={0}>缺失</option>
            </select>
          </div>
          <div class="form-group">
            <label>缺失材料</label>
            <input value={form().missing_materials} onInput={(e) => updateField("missing_materials", e.target.value)} disabled={loading()} />
          </div>
        </div>
        <div class="form-group">
          <label><span class="req">*</span>原始检测结果</label>
          <textarea value={form().original_result} onInput={(e) => updateField("original_result", e.target.value)} disabled={loading()} />
        </div>
        <div class="form-group">
          <label>复检结果（工程师填写）</label>
          <textarea value={form().review_result} onInput={(e) => updateField("review_result", e.target.value)} disabled={loading()} />
        </div>
        <div class="form-group">
          <label>备注</label>
          <textarea value={form().remark} onInput={(e) => updateField("remark", e.target.value)} disabled={loading()} />
        </div>

        <Show when={error()}>
          <div class="alert alert-error">{error()}</div>
        </Show>

        <div class="modal-footer">
          <button class="btn" onClick={props.onClose} disabled={loading()}>取消</button>
          <button class="btn btn-primary" onClick={handleSubmit} disabled={loading()}>
            {loading() ? "保存中..." : "保存（v" + (props.record?.version || 1) + "）"}
          </button>
        </div>
      </div>
    </div>
  );
}
