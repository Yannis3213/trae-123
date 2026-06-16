import { h } from 'preact';
import { useState } from 'preact/hooks';
import { apiPost } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';

interface AddUsageRecordModalProps {
  formId: number;
  onClose: () => void;
  onDone: () => void;
}

export function AddUsageRecordModal({ formId, onClose, onDone }: AddUsageRecordModalProps) {
  const { currentUser } = useAuth();
  const [usageDate, setUsageDate] = useState(new Date().toISOString().slice(0, 10));
  const [usagePerson, setUsagePerson] = useState(currentUser?.name || '');
  const [usageDescription, setUsageDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: Event) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await apiPost(`/api/calibrations/${formId}/usage-records`, {
        usageDate,
        usagePerson,
        usageDescription,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div class="bg-white rounded-lg shadow-xl w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
        <div class="px-6 py-4 border-b border-slate-200">
          <h3 class="text-lg font-bold text-slate-800">添加使用记录</h3>
        </div>

        <form onSubmit={handleSubmit} class="p-6 space-y-4">
          {error && (
            <div class="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">{error}</div>
          )}

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">使用日期</label>
            <input type="date" value={usageDate} onInput={(e) => setUsageDate((e.target as HTMLInputElement).value)} class="input-base" required />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">使用人</label>
            <input type="text" value={usagePerson} onInput={(e) => setUsagePerson((e.target as HTMLInputElement).value)} class="input-base" required />
          </div>

          <div>
            <label class="block text-sm font-medium text-slate-700 mb-1">使用说明</label>
            <textarea
              value={usageDescription}
              onInput={(e) => setUsageDescription((e.target as HTMLTextAreaElement).value)}
              class="input-base min-h-[80px] resize-y"
              placeholder="请描述使用情况..."
              required
            />
          </div>

          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="btn-secondary" onClick={onClose}>取消</button>
            <button type="submit" class="btn-primary" disabled={submitting}>
              {submitting ? '提交中...' : '添加'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
