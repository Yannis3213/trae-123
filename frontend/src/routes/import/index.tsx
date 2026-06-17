import { component$, useSignal, $, useTask$ } from '@builder.io/qwik';
import { apiFetch } from '../../utils/api';
import type { ImportBatch, ImportRetry, ImportAuditLog } from '../../types';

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

function auditActionLabel(action: string): string {
  const map: Record<string, string> = {
    create: '新增成功',
    overwrite: '覆盖成功',
    create_failed: '新增失败',
    retry_success: '重试成功',
    retry_failed: '重试失败',
    conflict_skip: '冲突跳过',
  };
  return map[action] || action;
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
  const auditLogs = useSignal<ImportAuditLog[]>([]);
  const showAudit = useSignal(false);

  const loadImports = $(async () => {
    try {
      const data = await apiFetch<ImportBatch[]>('/imports');
      imports.value = data;
    } catch {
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
      uploadResult.value = `导入成功：批次 ${res.batch_no}，成功 ${res.success} 条，失败 ${res.fail} 条，跳过 ${res.skip} 条`;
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
      auditLogs.value = [];
      return;
    }
    selectedBatch.value = batchId;
    showAudit.value = false;
    try {
      const [retryData, auditData] = await Promise.all([
        apiFetch<ImportRetry[]>(`/imports/${batchId}/retries`),
        apiFetch<ImportAuditLog[]>(`/imports/${batchId}/audit`),
      ]);
      retries.value = retryData;
      auditLogs.value = auditData;
    } catch {
      retries.value = [];
      auditLogs.value = [];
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
            { value: 'create', label: '新增（禁止重复）' },
            { value: 'overwrite', label: '覆盖（存在则更新）' },
            { value: 'conflict', label: '冲突检测（存在则跳过）' },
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
            placeholder='[{"requisition_no":"REQ-2026-020","station_id":1,"applicant_id":1,"spare_part_name":"备件名","spare_part_code":"CODE-020","quantity":1,"purpose":"用途","urgency":"normal","scenario":"normal"}]'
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
              <th>跳过</th>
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
                  <td style="color: #fbab18;">{imp.skip}</td>
                  <td><span class={batchStatusBadge(imp.status)}>{batchStatusLabel(imp.status)}</span></td>
                  <td style="font-size: 12px; color: #888;">{imp.created_at}</td>
                  <td>
                    <button
                      class="btn btn-outline"
                      style="padding: 3px 10px; font-size: 12px;"
                      onClick$={() => loadRetries(imp.id)}
                    >
                      {selectedBatch.value === imp.id ? '收起' : '详情'}
                    </button>
                  </td>
                </tr>
                {selectedBatch.value === imp.id && (
                  <tr>
                    <td colSpan={9} style="padding: 0;">
                      <div class="retry-panel">
                        <div style="margin-bottom: 12px;">
                          <button
                            class={`btn ${showAudit.value ? 'btn-primary' : 'btn-outline'}`}
                            style="padding: 3px 12px; font-size: 12px; margin-right: 8px;"
                            onClick$={() => (showAudit.value = false)}
                          >
                            失败重试（{retries.value.length}）
                          </button>
                          <button
                            class={`btn ${!showAudit.value ? 'btn-primary' : 'btn-outline'}`}
                            style="padding: 3px 12px; font-size: 12px;"
                            onClick$={() => (showAudit.value = true)}
                          >
                            审计记录（{auditLogs.value.length}）
                          </button>
                        </div>

                        {!showAudit.value && (
                          <>
                            {retries.value.length > 0 ? retries.value.map((r) => (
                              <div class="retry-item" key={r.id}>
                                <div style="flex: 1;">
                                  <div style="font-weight: 500; margin-bottom: 2px;">{r.error}</div>
                                  <div style="font-size: 11px; color: #999;">
                                    重试 {r.retry_count}/3 次
                                    {r.status === 'exhausted' && <span style="color: #ea4335;"> · 已耗尽</span>}
                                    {r.status === 'success' && <span style="color: #34a853;"> · 已成功</span>}
                                  </div>
                                </div>
                                <button
                                  class="btn btn-warning"
                                  style="padding: 3px 10px; font-size: 12px;"
                                  onClick$={() => doRetry(imp.id, r.id)}
                                  disabled={r.status === 'success' || r.status === 'exhausted'}
                                >
                                  {r.status === 'success' ? '已成功' : r.status === 'exhausted' ? '已耗尽' : '重试'}
                                </button>
                              </div>
                            )) : (
                              <div style="color: #999; font-size: 13px;">无失败记录</div>
                            )}
                          </>
                        )}

                        {showAudit.value && (
                          <>
                            {auditLogs.value.length > 0 ? auditLogs.value.map((l) => (
                              <div class="retry-item" key={l.id}>
                                <div style="flex: 1;">
                                  <span style="font-family: monospace; margin-right: 8px;">{l.requisition_no}</span>
                                  <span class={`badge ${l.action.includes('failed') ? 'badge-red' : 'badge-green'}`} style="font-size: 11px;">
                                    {auditActionLabel(l.action)}
                                  </span>
                                  <div style="font-size: 11px; color: #999; margin-top: 2px;">{l.detail}</div>
                                </div>
                                <span style="font-size: 11px; color: #bbb;">{l.created_at}</span>
                              </div>
                            )) : (
                              <div style="color: #999; font-size: 13px;">无审计记录</div>
                            )}
                          </>
                        )}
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
