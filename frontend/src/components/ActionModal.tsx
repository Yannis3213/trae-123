import { createSignal, type Component } from 'solid-js';
import type { ActionModalProps, ActionData } from '@/lib/types';

const actionTitles: Record<string, string> = {
  assign: '转办事件单',
  visit: '回访事件单',
  archive: '复核归档',
  return: '退回事件单',
  supplement: '补正材料',
  batch_assign: '批量转办',
  batch_archive: '批量复核归档',
};

export const ActionModal: Component<ActionModalProps> = (props) => {
  const [remark, setRemark] = createSignal('');
  const [evidence, setEvidence] = createSignal('');
  const [reason, setReason] = createSignal('');
  const [abnormalReason, setAbnormalReason] = createSignal('');
  const [errors, setErrors] = createSignal<Record<string, string>>({});

  const isReturnAction = () => props.action === 'return';

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!remark().trim()) {
      newErrors.remark = '请填写处理意见';
    }
    if (isReturnAction() && !reason().trim()) {
      newErrors.reason = '请填写退回原因';
    }
    if (props.action === 'visit' && !evidence().trim()) {
      newErrors.evidence = '请上传回访证据';
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    const data: ActionData = {
      remark: remark(),
      evidence: evidence() || undefined,
      reason: reason() || undefined,
      abnormalReason: abnormalReason() || undefined,
    };
    props.onConfirm(data);
    handleClose();
  };

  const handleClose = () => {
    setRemark('');
    setEvidence('');
    setReason('');
    setAbnormalReason('');
    setErrors({});
    props.onClose();
  };

  if (!props.open) return null;

  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div class="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
        <div class="flex items-center justify-between px-6 py-4 border-b">
          <h3 class="text-lg font-semibold text-gray-900">
            {actionTitles[props.action] || '操作确认'}
          </h3>
          <button
            onClick={handleClose}
            class="text-gray-400 hover:text-gray-600 text-xl"
          >
            ×
          </button>
        </div>
        <div class="p-6 space-y-4">
          {props.event && (
            <div class="p-3 bg-gray-50 rounded text-sm">
              <div class="font-medium">{props.event.event_no}</div>
              <div class="text-gray-600 mt-1">{props.event.description}</div>
            </div>
          )}

          <div>
            <label class="label">
              处理意见 <span class="text-red-500">*</span>
            </label>
            <textarea
              value={remark()}
              onInput={(e) => setRemark(e.target.value)}
              class={`input resize-none ${errors().remark ? 'border-red-500' : ''}`}
              rows={3}
              placeholder="请输入处理意见..."
            />
            {errors().remark && (
              <p class="text-red-500 text-xs mt-1">{errors().remark}</p>
            )}
          </div>

          {isReturnAction() && (
            <div>
              <label class="label">
                退回原因 <span class="text-red-500">*</span>
              </label>
              <textarea
                value={reason()}
                onInput={(e) => setReason(e.target.value)}
                class={`input resize-none ${errors().reason ? 'border-red-500' : ''}`}
                rows={3}
                placeholder="请输入退回原因..."
              />
              {errors().reason && (
                <p class="text-red-500 text-xs mt-1">{errors().reason}</p>
              )}
            </div>
          )}

          {props.action === 'visit' && (
            <div>
              <label class="label">
                回访证据 <span class="text-red-500">*</span>
              </label>
              <input
                type="file"
                onInput={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setEvidence(file.name);
                }}
                class={`input ${errors().evidence ? 'border-red-500' : ''}`}
              />
              {errors().evidence && (
                <p class="text-red-500 text-xs mt-1">{errors().evidence}</p>
              )}
              {evidence() && (
                <p class="text-sm text-gray-500 mt-1">已选择：{evidence()}</p>
              )}
            </div>
          )}

          <div>
            <label class="label">异常原因（如有）</label>
            <textarea
              value={abnormalReason()}
              onInput={(e) => setAbnormalReason(e.target.value)}
              class="input resize-none"
              rows={2}
              placeholder="请描述异常情况..."
            />
          </div>
        </div>
        <div class="flex justify-end gap-3 px-6 py-4 border-t bg-gray-50">
          <button onClick={handleClose} class="btn-secondary">
            取消
          </button>
          <button onClick={handleSubmit} class="btn-primary">
            确认
          </button>
        </div>
      </div>
    </div>
  );
};
