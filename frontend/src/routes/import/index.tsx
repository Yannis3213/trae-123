import { component$, useSignal, $, useTask$ } from '@builder.io/qwik';
import { apiFetch } from '../../utils/api';
import type { ImportBatch, ImportRetry } from '../../types';

function modeLabel(mode: string): string {
  const map: Record<string, string> = { create: '新增', overwrite: '覆盖', conflict: '冲突检测' };
  return map[mode] || mode;
}

function batchStatusBadge(status: string): string {
  const map: Record<string, string> = {
    processing: 'badge badge-blue',
    completed: 'badge badge-green',
    failed: 'badge badge-red',
  };
  return map[status] || 'badge';
}

function batchStatusLabel(status: string): string {
  const map: Record<string, string> = { processing: '处理中', completed: '已完成', failed: '失败' };
  return map[status] || status;
}

export default component$(() => {
  const imports = useSignal<ImportBatch[]>([]);
  const loading = useSignal(true);
  const importMode = useSignal('create');
  const importItems = useSignal('');
  const uploading = useSignal(false);
  const uploadResult = useSignal<string>('');
  const selectedBatch = useSignal<number | null>(null);
  const retries = useSignal<ImportRetry[]>([]);

  const loadImports = $(async () => {
    try {
      const data = await apiFetch<ImportBatch[]>('/imports');
      imports.value = data;
    } catch {
      // handled by api
    } finally {
      loading.value = false;
    }
  });

  useTask$(() => loadImports());

  const handleImport = $(async () => {
    if (!importItems.value.trim()) {
      alert('请输入导入数据（JSON 格式）');
      return;
    }
    uploading.value = true;
    uploadResult.value = '';
    try {
      const items = JSON.parse(importItems.value);
      const res = await apiFetch<ImportBatch>('/imports', {
        method: 'POST',
        body: JSON.stringify({ mode: importMode.value, items }),
      });
      uploadResult.value = `导入成功：批次 ${res.batch_no}，成功 ${res.success} 条，失败 ${res.fail} 条`;
      importItems.value = '';
      await loadImports();
    } catch (e: any) {
      uploadResult.value = `导入失败：${e.message}`;
    } finally {
      uploading.value = false;
    }
  });

  const loadRetries = $(async (batchId: number) => {
    if (selectedBatch.value === batchId) {
      selectedBatch.value = null;
      retries.value = [];
      return;
    }
    selectedBatch.value = batchId;
    try {
      const data = await apiFetch<ImportRetry[]>(`/imports/${batchId}/retries`);
      retries.value = data;
    } catch {
      retries.value = [];
    }
  });

  const doRetry = $(async (batchId: number, retryId: number) => {
    try {
      await apiFetch(`/imports/${batchId}/retries/${retryId}/retry`, { method: 'POST' });
      await loadRetries(batchId);
      await loadImports();
    } catch (e: any) {
      alert(e.message || '重试失败');
    }
  });

  return (
    <div>
      <h1 class="page-title">批量导入</h1>

      <div class="import-form">
        <h3>导入备件领用单</h3>
        <div class="mode-selector">
          {[
            { value: 'create', label: '新增' },
            { value: 'overwrite', label: '覆盖' },
            { value: 'conflict', label: '冲突检测' },
          ].map((m) => (
            <label class="mode-option" key={m.value}>
              <input
                type="radio"
                name="import-mode"
                value={m.value}
                checked={importMode.value === m.value}
                onChange$={() => (importMode.value = m.value)}
              />
              {m.label}
            </label>
          ))}
        </div>
        <div class="file-row">
          <textarea
            class="form-input"
            style="width: 100%; min-height: 120px; font-family: monospace; font-size: 12px;"
            placeholder='[{"requisition_no":"REQ-2026-010","station_id":1,"applicant_id":1,"spare_part_name":"备件名","spare_part_code":"CODE-001","quantity":1,"purpose":"用途","urgency":"normal"}]'
            value={importItems.value}
            onInput$={(e) => (importItems.value = (e.target as HTMLTextAreaElement).value)}
          />
          <button
            class="btn btn-primary"
            disabled={uploading.value || !importItems.value.trim()}
            onClick$={handleImport}
          >
            {uploading.value ? '导入中...' : '开始导入'}
          </button>
        </div>
        {uploadResult.value && (
          <div class={`upload-result ${uploadResult.value.includes('成功') ? 'success' : 'error'}`}>
            {uploadResult.value}
          </div>
        )}
      </div>

      <div class="card" style="padding: 0; overflow: hidden;">
        <table>
          <thead>
            <tr>
              <th>批次号</th>
              <th>模式</th>
              <th>总数</th>
              <th>成功</th>
              <th>失败</th>
              <th>状态</th>
              <th>时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {imports.value.map((imp) => (
              <>
                <tr key={imp.id}>
                  <td style="font-family: monospace;">{imp.batch_no}</td>
                  <td>{modeLabel(imp.mode)}</td>
                  <td>{imp.total}</td>
                  <td style="color: #34a853;">{imp.success}</td>
                  <td style="color: #ea4335;">{imp.fail}</td>
                  <td><span class={batchStatusBadge(imp.status)}>{batchStatusLabel(imp.status)}</span></td>
                  <td style="font-size: 12px; color: #888;">{imp.created_at}</td>
                  <td>
                    {imp.fail > 0 && (
                      <button
                        class="btn btn-outline"
                        style="padding: 3px 10px; font-size: 12px;"
                        onClick$={() => loadRetries(imp.id)}
                      >
                        {selectedBatch.value === imp.id ? '收起' : '查看失败'}
                      </button>
                    )}
                  </td>
                </tr>
                {selectedBatch.value === imp.id && retries.value.length > 0 && (
                  <tr>
                    <td colSpan={8} style="padding: 0;">
                      <div class="retry-panel">
                        {retries.value.map((r) => (
                          <div class="retry-item" key={r.id}>
                            <span>{r.error}</span>
                            <button
                              class="btn btn-warning"
                              style="padding: 3px 10px; font-size: 12px;"
                              onClick$={() => doRetry(imp.id, r.id)}
                              disabled={r.retried}
                            >
                              {r.retried ? '已重试' : '重试'}
                            </button>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </>
            ))}
            {imports.value.length === 0 && (
              <tr>
                <td colSpan={8} style="text-align: center; color: #999; padding: 30px;">暂无导入记录</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
});
