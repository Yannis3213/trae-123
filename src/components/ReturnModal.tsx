import { h } from 'preact';
import { useState } from 'preact/hooks';
import { apiPut } from '../hooks/useApi';

interface ReturnModalProps {
  formId: number;
  onClose: () => void;
  onDone: () => void;
}

const RETURN_TARGETS = [
  { value: 'collector', label: '收样员' },
  { value: 'engineer', label: '检测工程师' },
];

export function ReturnModal({ formId, onClose, onDone }: ReturnModalProps) {
  const [target, setTarget] = useState('collector');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!reason.trim()) {
      setError('请填写退回原因');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await apiPut(`/api/calibrations/${formId}/return`, {
        returnTarget: target,
        reason,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div class="bg-white rounded-lg shadow-xl w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
        <div class="px-6 py-4 border-b border-slate-200">
          <h3 class="text-lg font-bold text-slate-800">退回补正</h3>
        </div>

        <form onSubmit={handleSubmit} class="p-6 space-y-4">
          {error && (
            <div class="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">{error}</div>
          )}

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">退回对象</label>
            <select value={target} onChange={(e) => setTarget((e.target as HTMLSelectElement).value)} class="select-base w-full">
              {RETURN_TARGETS.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">退回原因</label>
            <textarea
              value={reason}
              onInput={(e) => setReason((e.target as HTMLTextAreaElement).value)}
              class="input-base min-h-[100px] resize-y"
              placeholder="请填写退回原因..."
              required
            />
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn-secondary" onClick={onClose}>取消</button>
            <button type="submit" class="btn-warning" disabled={submitting}>
              {submitting ? '提交中...' : '确认退回'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
