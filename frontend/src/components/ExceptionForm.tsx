import { createSignal } from "solid-js";
import type { ExceptionRecord } from "~/lib/types";
import { api } from "~/lib/api";

interface ExceptionFormProps {
  billId: string;
  category: "registration" | "verification" | "review";
  stage: string;
  onSuccess?: (exception: ExceptionRecord) => void;
  onClose?: () => void;
}

export function ExceptionForm(props: ExceptionFormProps) {
  const [type, setType] = createSignal("");
  const [reason, setReason] = createSignal("");
  const [originalValue, setOriginalValue] = createSignal("");
  const [correctedValue, setCorrectedValue] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    if (!type() || !reason()) {
      setError("请填写异常类型和原因");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await api.exceptions.add(props.billId, {
        field: type(),
        original_value: originalValue() || "",
        corrected_value: correctedValue() || "",
        reason: reason(),
        stage: props.stage,
      });

      setType("");
      setReason("");
      setOriginalValue("");
      setCorrectedValue("");

      props.onSuccess?.(result.exception);
      props.onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "记录异常失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {error() && <div class="alert alert-error">{error()}</div>}
      <form onSubmit={handleSubmit}>
        <div class="form-group">
          <label class="form-label">异常类型</label>
          <select
            class="form-select"
            value={type()}
            onChange={(e) => setType(e.currentTarget.value)}
          >
            <option value="">请选择类型</option>
            <option value="金额不符">金额不符</option>
            <option value="资料缺失">资料缺失</option>
            <option value="时间冲突">时间冲突</option>
            <option value="信息错误">信息错误</option>
            <option value="格式问题">格式问题</option>
            <option value="其他">其他</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">原始值</label>
          <input
            type="text"
            class="form-input"
            placeholder="请输入异常字段的原始值，如：45000.00"
            value={originalValue()}
            onInput={(e) => setOriginalValue(e.currentTarget.value)}
          />
        </div>
        <div class="form-group">
          <label class="form-label">更正后的值（可选）</label>
          <input
            type="text"
            class="form-input"
            placeholder="请输入更正后的值，如：48000.00"
            value={correctedValue()}
            onInput={(e) => setCorrectedValue(e.currentTarget.value)}
          />
        </div>
        <div class="form-group">
          <label class="form-label">异常原因</label>
          <textarea
            class="form-textarea"
            placeholder="请详细描述异常原因"
            value={reason()}
            onInput={(e) => setReason(e.currentTarget.value)}
          />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onClick={props.onClose}>
            取消
          </button>
          <button type="submit" class="btn btn-warning" disabled={loading()}>
            {loading() ? "提交中..." : "记录异常"}
          </button>
        </div>
      </form>
    </div>
  );
}
