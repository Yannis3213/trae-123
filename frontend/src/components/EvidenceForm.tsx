import { createSignal } from "solid-js";
import type { Evidence } from "~/lib/types";
import { api } from "~/lib/api";

interface EvidenceFormProps {
  billId: string;
  category: "registration" | "verification" | "review";
  stage: string;
  onSuccess?: (evidence: Evidence) => void;
  onClose?: () => void;
}

export function EvidenceForm(props: EvidenceFormProps) {
  const [type, setType] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [difference, setDifference] = createSignal("");
  const [fileName, setFileName] = createSignal("");
  const [file, setFile] = createSignal<File | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!type() || !description()) {
      setError("请填写证据类型和描述");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await api.evidence.add(props.billId, {
        type: type(),
        description: description(),
        stage: props.stage,
        difference: difference() || undefined,
        file_name: fileName() || (file() ? file()?.name : undefined),
        file: file() || undefined,
      });

      setType("");
      setDescription("");
      setDifference("");
      setFileName("");
      setFile(null);

      props.onSuccess?.(result.evidence);
      props.onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "添加证据失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error() && <div class="alert alert-error">{error()}</div>}
      <form onSubmit={handleSubmit}>
        <div class="form-group">
          <label class="form-label">证据类型</label>
          <select
            class="form-select"
            value={type()}
            onChange={(e) => setType(e.currentTarget.value)}
          >
            <option value="">请选择类型</option>
            <option value="发票">发票</option>
            <option value="合同">合同</option>
            <option value="委托函">委托函</option>
            <option value="工作记录">工作记录</option>
            <option value="出庭证明">出庭证明</option>
            <option value="其他">其他</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">证据描述</label>
          <textarea
            class="form-textarea"
            placeholder="请输入证据描述"
            value={description()}
            onInput={(e) => setDescription(e.currentTarget.value)}
          />
        </div>
        <div class="form-group">
          <label class="form-label">差异说明（可选）</label>
          <textarea
            class="form-textarea"
            placeholder="请描述此证据与账单内容的差异，如：补充合同附件、发票金额与账单一致"
            value={difference()}
            onInput={(e) => setDifference(e.currentTarget.value)}
          />
        </div>
        <div class="form-group">
          <label class="form-label">附件名称（可选）</label>
          <input
            type="text"
            class="form-input"
            placeholder="如：service_contract_001.pdf"
            value={fileName()}
            onInput={(e) => setFileName(e.currentTarget.value)}
          />
        </div>
        <div class="form-group">
          <label class="form-label">上传文件（可选）</label>
          <input
            type="file"
            class="form-input"
            onChange={(e) => {
              const files = e.currentTarget.files;
              if (files && files[0]) {
                setFile(files[0]);
                if (!fileName()) {
                  setFileName(files[0].name);
                }
              }
            }}
          />
          {file() && <div style="font-size: 12px; color: #67c23a; margin-top: 4px;">已选择: {file()?.name}</div>}
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onClick={props.onClose}>
            取消
          </button>
          <button type="submit" class="btn btn-primary" disabled={loading()}>
            {loading() ? "提交中..." : "提交"}
          </button>
        </div>
      </form>
    </div>
  );
}
