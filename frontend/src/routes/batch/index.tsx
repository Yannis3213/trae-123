import { component$, useSignal, useVisibleTask$, useComputed$, $ } from '@builder.io/qwik';
import type { DocumentHead } from '@builder.io/qwik-city';
import { Link } from '@builder.io/qwik-city';
import { api, STATUS_MAP } from '../../utils/api';

export default component$(() => {
  const applications = useSignal<any[]>([]);
  const loading = useSignal(true);
  const error = useSignal('');
  const selectedIds = useSignal<string[]>([]);
  const batchAction = useSignal('process');
  const batchResult = useSignal('normal');
  const batchNotes = useSignal('');
  const submitting = useSignal(false);
  const results = useSignal<any>(null);

  const selectedCorrectionCount = useComputed$(() => {
    let count = 0;
    for (const id of selectedIds.value) {
      const app = applications.value.find((a) => a.id === id);
      if (app && (app.correction_count || 0) > 0) {
        count++;
      }
    }
    return count;
  });

  const loadApplications = $(async () => {
    loading.value = true;
    error.value = '';
    try {
      const data = await api.getApplications({});
      applications.value = data.filter(
        (app: any) => app.status === 'pending_dispatch' || app.status === 'processing' || app.status === 'pending_review'
      );
    } catch (e: any) {
      error.value = e.message || '加载失败';
    } finally {
      loading.value = false;
    }
  });

  const toggleSelect = $((id: string) => {
    const idx = selectedIds.value.indexOf(id);
    if (idx >= 0) {
      selectedIds.value = selectedIds.value.filter((i) => i !== id);
    } else {
      selectedIds.value = [...selectedIds.value, id];
    }
  });

  const toggleAll = $(() => {
    if (selectedIds.value.length === applications.value.length) {
      selectedIds.value = [];
    } else {
      selectedIds.value = applications.value.map((app) => app.id);
    }
  });

  const handleBatchProcess = $(async () => {
    submitting.value = true;
    results.value = null;
    try {
      const items = selectedIds.value.map((id) => {
        const app = applications.value.find((a) => a.id === id);
        return {
          application_id: id,
          action: batchAction.value,
          result: batchResult.value,
          notes: batchNotes.value,
          version: app?.version ?? 1,
        };
      });
      const data = await api.batchProcess(items);
      results.value = data;
      selectedIds.value = [];
      await loadApplications();
    } catch (e: any) {
      error.value = e.message || '批量处理失败';
    } finally {
      submitting.value = false;
    }
  });

  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async () => {
    await loadApplications();
  });

  return (
    <div>
      <div class="page-header">
        <h1>批量处理</h1>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}

      <div style="display: grid; grid-template-columns: 1fr 320px; gap: 24px; align-items: start;">
        <div class="card">
          <div class="card-header">
            <span>可处理申请</span>
            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-weight: 400; font-size: 13px;">
              <input
                type="checkbox"
                checked={selectedIds.value.length === applications.value.length && applications.value.length > 0}
                onChange$={toggleAll}
                style="width: 16px; height: 16px; cursor: pointer;"
              />
              全选
            </label>
          </div>
          <div class="card-body" style="padding: 0;">
            {loading.value && <div class="loading">加载中</div>}
            {!loading.value && applications.value.length === 0 && (
              <div class="empty-state"><p>暂无可处理申请</p></div>
            )}
            {!loading.value && applications.value.length > 0 && (
              <div class="batch-list">
                {applications.value.map((app) => (
                  <div key={app.id} class="batch-item">
                    <input
                      type="checkbox"
                      checked={selectedIds.value.includes(app.id)}
                      onChange$={() => toggleSelect(app.id)}
                    />
                    <span style="flex: 1;">
                      <strong>{app.applicant_name}</strong>
                      <span style="color: var(--text-secondary); margin-left: 8px;">
                        {app.applicant_phone}
                      </span>
                    </span>
                    <span style="color: var(--text-secondary); font-size: 12px; margin-right: 8px;">
                      {app.current_handler_name || '未分配'}
                    </span>
                    {app.correction_count > 0 && app.status === 'pending_dispatch' && (
                      <span class="correction-badge correction-badge-sm correction-badge-blue" style="margin-right: 8px;">
                        重新派发 · 第{app.correction_count}次
                      </span>
                    )}
                    <span class={`status-badge status-${app.status}`}>
                      {STATUS_MAP[app.status] || app.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div class="card">
          <div class="card-header">批量操作</div>
          <div class="card-body">
            <div class="form-group">
              <label>操作</label>
              <select
                class="form-control"
                value={batchAction.value}
                onChange$={(e) => (batchAction.value = (e.target as HTMLSelectElement).value)}
              >
                <option value="批量受理">批量受理</option>
                <option value="批量审核">批量审核</option>
                <option value="批量标记缺料">批量标记缺料</option>
              </select>
            </div>
            <div class="form-group">
              <label>结果</label>
              <select
                class="form-control"
                value={batchResult.value}
                onChange$={(e) => (batchResult.value = (e.target as HTMLSelectElement).value)}
              >
                <option value="normal">正常</option>
                <option value="missing_materials">资料不全</option>
                <option value="overdue">逾期</option>
              </select>
            </div>
            <div class="form-group">
              <label>备注</label>
              <textarea
                class="form-control"
                placeholder="输入批量处理备注..."
                value={batchNotes.value}
                onInput$={(e) => (batchNotes.value = (e.target as HTMLTextAreaElement).value)}
              />
            </div>
            <div style="margin-bottom: 12px; font-size: 13px; color: var(--text-secondary);">
              已选择 {selectedIds.value.length} 项
              {selectedCorrectionCount.value > 0 && (
                <span style="margin-left: 8px; color: #ef6c00;">
                  (含 {selectedCorrectionCount.value} 项补正后申请)
                </span>
              )}
            </div>
            {batchResult.value === 'missing_materials' && selectedCorrectionCount.value > 0 && (
              <div class="alert alert-warning" style="margin-bottom: 12px; font-size: 12px;">
                ⚠️ 已选择的 {selectedIds.value.length} 项中有 {selectedCorrectionCount.value} 项之前已补正过
              </div>
            )}
            <button
              class="btn btn-primary"
              style="width: 100%;"
              disabled={submitting.value || selectedIds.value.length === 0}
              onClick$={handleBatchProcess}
            >
              {submitting.value ? '处理中...' : `批量处理 (${selectedIds.value.length})`}
            </button>
          </div>
        </div>
      </div>

      {results.value && (
        <div class="card" style="margin-top: 24px;">
          <div class="card-header">
            <span>处理结果</span>
            <div style="display: flex; align-items: center; gap: 12px;">
              <span style="font-size: 13px; color: var(--text-secondary); font-weight: 400;">
                成功 <span style="color: #2e7d32; font-weight: 600;">{results.value.success || 0}</span> /
                失败 <span style="color: #c62828; font-weight: 600;">{results.value.failed || 0}</span> /
                共 {results.value.total || 0}
              </span>
              <button class="btn btn-secondary btn-sm" onClick$={loadApplications}>
                刷新列表
              </button>
            </div>
          </div>
          <div class="card-body" style="padding: 0;">
            {results.value.results && results.value.results.length > 0 ? (
              <div class="batch-results-list">
                {results.value.results.map((r: any, idx: number) => {
                  const app = applications.value.find((a: any) => String(a.id) === String(r.application_id));
                  return (
                    <div key={idx} class={`batch-result-item ${r.success && !r.error_message ? 'success' : r.success && r.error_message ? 'returned' : 'failed'}`}>
                      <div style="display: flex; align-items: center; gap: 12px; flex: 1;">
                        <span class={`status-dot ${r.success && !r.error_message ? 'success' : r.success && r.error_message ? 'returned' : 'failed'}`}>
                          {r.success ? '✓' : '✗'}
                        </span>
                        <div>
                          <div style="font-weight: 600;">
                            <Link href={`/applications/${r.application_id}`} style="color: inherit; text-decoration: none;">
                              申请 #{r.application_id}
                              {app && <span style="color: var(--text-secondary); font-weight: 400; margin-left: 8px;">
                                {app.applicant_name}
                              </span>}
                            </Link>
                          </div>
                          {app && (
                            <div style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">
                              {STATUS_MAP[app.status] || app.status} · {app.address}
                            </div>
                          )}
                        </div>
                      </div>
                      <div style="text-align: right;">
                        {r.success && !r.error_message ? (
                          <span style="color: #2e7d32; font-weight: 600;">处理成功</span>
                        ) : r.success && r.error_message ? (
                          <div style="text-align: right;">
                            <div style="display: flex; align-items: center; gap: 6px; justify-content: flex-end;">
                              <span class="correction-badge correction-badge-sm correction-badge-orange">
                                补正
                              </span>
                              <span style="color: #ef6c00; font-weight: 600;">已退回补正</span>
                            </div>
                            <div style="font-size: 12px; color: var(--text-secondary); margin-top: 2px; max-width: 300px;">
                              {r.error_message}
                            </div>
                          </div>
                        ) : (
                          <div style="text-align: right;">
                            <div style="color: #c62828; font-weight: 600;">处理失败</div>
                            <div style="font-size: 12px; color: var(--text-secondary); margin-top: 2px; max-width: 300px;">
                              {r.error_message || '未知错误'}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div class="empty-state"><p>暂无结果</p></div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: '批量处理 - 燃气开户系统',
};
