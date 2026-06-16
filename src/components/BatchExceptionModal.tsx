import { h } from 'preact';
import { useState } from 'preact/hooks';
import { apiPost } from '../hooks/useApi';
import type { BatchExceptionResult } from '@shared/types';

interface BatchExceptionModalProps {
  ids: number[];
  onClose: () => void;
  onDone: () => void;
}

export function BatchExceptionModal({ ids, onClose, onDone }: BatchExceptionModalProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<BatchExceptionResult[] | null>(null);

  async function handleSubmit(e: Event) {
    e.preventDefault();
    if (!reason.trim()) {
      setError('请填写异常原因');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const data = await apiPost<{ results: BatchExceptionResult[] }>('/api/calibrations/batch-exception', {
        ids,
        reason,
        category: '批量异常',
      });
      setResults(data.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    } finally {
      setSubmitting(false);
    }
  }

  const hasFailure = results?.some((r) => !r.success);
  const allSuccess = results?.every((r) => r.success);
  const successCount = results?.filter((r) => r.success).length || 0;

  return (
    <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div class="bg-white rounded-lg shadow-xl w-full max-w-lg mx-4" onClick={(e) => e.stopPropagation()}>
        <div class="px-6 py-4 border-b border-slate-200">
          <h3 class="text-lg font-bold text-slate-800">批量标记异常</h3>
        </div>

        <div class="p-6">
          {results ? (
            <div class="space-y-4">
              <div class={`p-3 rounded-md text-sm ${allSuccess ? 'bg-primary-50 text-primary-700' : 'bg-warning-50 text-warning-700'}`}>
                {allSuccess
                  ? `全部 ${results.length} 项标记成功`
                  : `${successCount}/${results.length} 项标记成功，部分标记失败`}
              </div>
              <ul class="space-y-2 max-h-60 overflow-y-auto">
                {results.map((r) => (
                  <li key={r.id} class={`flex items-center justify-between text-sm p-2 rounded ${r.success ? 'bg-primary-50' : 'bg-red-50'}`}>
                    <span class="text-slate-700">校准单 ID: {r.id}</span>
                    {r.success ? (
                      <span class="text-primary-600 font-medium">✓ 成功</span>
                    ) : (
                      <span class="text-red-600 font-medium">✗ 失败: {r.reason}</span>
                    )}
                  </li>
                ))}
              </ul>
              <div class="flex justify-end">
                <button class="btn-primary" onClick={onDone}>确定</button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} class="space-y-4">
              {error && (
                <div class="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">{error}</div>
              )}

              <div>
                <label class="block text-sm font-medium text-slate-700 mb-1">
                  已选择 <span class="text-primary-700 font-bold">{ids.length}</span> 项
                </label>
                <div class="flex flex-wrap gap-1 mb-3">
                  {ids.map((id) => (
                    <span key={id} class="inline-block px-2 py-0.5 bg-slate-100 rounded text-xs text-slate-600">
                      ID:{id}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label class="block text-sm font-medium text-slate-700 mb-1">异常原因</label>
                <textarea
                  value={reason}
                  onInput={(e) => setReason((e.target as HTMLTextAreaElement).value)}
                  class="input-base min-h-[100px] resize-y"
                  placeholder="请填写异常原因..."
                  required
                />
              </div>

              <div class="flex justify-end gap-2 pt-2">
                <button type="button" class="btn-secondary" onClick={onClose}>取消</button>
                <button type="submit" class="btn-danger" disabled={submitting}>
                  {submitting ? '提交中...' : '确认标记异常'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
