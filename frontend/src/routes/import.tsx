import { createSignal, createEffect, For, type Component } from 'solid-js';
import { Layout } from '@/components/Layout';
import { ImportModal } from '@/components/ImportModal';
import { api, CSV_TEMPLATE } from '@/lib/api';
import type { ImportMode, ImportPreviewResult, ImportHistory } from '@/lib/types';

const ImportPage: Component = () => {
  const [modalOpen, setModalOpen] = createSignal(false);
  const [preview, setPreview] = createSignal<ImportPreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = createSignal(false);
  const [importProgress, setImportProgress] = createSignal(0);
  const [isImporting, setIsImporting] = createSignal(false);
  const [history, setHistory] = createSignal<ImportHistory[]>([]);
  const [expandedHistory, setExpandedHistory] = createSignal<string | null>(null);

  createEffect(async () => {
    await loadHistory();
  });

  const loadHistory = async () => {
    const response = await api.getImportHistory();
    if (response.code === 200 && response.data) {
      setHistory(response.data);
    }
  };

  const openModal = () => {
    setPreview(null);
    setImportProgress(0);
    setModalOpen(true);
  };

  const handlePreview = async (file: File, mode: ImportMode) => {
    setPreviewLoading(true);
    try {
      const response = await api.previewImport(file, mode);
      if (response.code === 200 && response.data) {
        setPreview(response.data);
      }
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmImport = async (file: File, mode: ImportMode) => {
    setIsImporting(true);
    setImportProgress(0);
    setModalOpen(false);

    const interval = setInterval(() => {
      setImportProgress((p) => Math.min(p + 10, 90));
    }, 300);

    api.confirmImport(file, mode).then((response) => {
      clearInterval(interval);
      setImportProgress(100);

      if (response.code === 200) {
        alert('导入完成');
        loadHistory();
      } else {
        alert(response.message || '导入失败');
      }
      setIsImporting(false);
      setTimeout(() => setImportProgress(0), 2000);
    }).catch(() => {
      clearInterval(interval);
      alert('导入失败，请重试');
      setIsImporting(false);
    });
  };

  const handleRetry = async (historyId: string, recordIndex: number) => {
    try {
      const response = await api.retryImport(historyId, recordIndex);
      if (response.code === 200) {
        alert('重试成功');
        await loadHistory();
      } else {
        alert(response.message || '重试失败');
      }
    } catch {
      alert('重试失败，请重试');
    }
  };

  const handleBatchRetry = async (historyId: string) => {
    try {
      const response = await api.retryBatchImport(historyId);
      if (response.code === 200) {
        alert(`批量重试成功，共处理 ${response.data?.length || 0} 条记录`);
        await loadHistory();
      } else {
        alert(response.message || '重试失败');
      }
    } catch {
      alert('重试失败，请重试');
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'event_import_template.csv';
    link.click();
  };

  const modeLabels: Record<ImportMode, string> = {
    add: '新增',
    overwrite: '覆盖',
    conflict: '冲突检测',
  };

  return (
    <Layout>
      <div class="space-y-6">
        <div class="flex items-center justify-between">
          <h1 class="text-2xl font-bold text-gray-900">批量导入</h1>
          <div class="flex gap-3">
            <button onClick={downloadTemplate} class="btn-secondary">
              📥 下载模板
            </button>
            <button onClick={openModal} class="btn-primary">
              + 开始导入
            </button>
          </div>
        </div>

        {isImporting() && (
          <div class="card">
            <div class="flex items-center justify-between mb-2">
              <span class="text-sm font-medium text-gray-700">导入进度</span>
              <span class="text-sm text-gray-500">{importProgress()}%</span>
            </div>
            <div class="w-full bg-gray-200 rounded-full h-2">
              <div
                class="bg-primary-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${importProgress()}%` }}
              />
            </div>
          </div>
        )}

        <div class="card">
          <h2 class="text-lg font-semibold mb-4">导入历史</h2>
          {history().length === 0 ? (
            <div class="text-center py-12 text-gray-500">
              暂无导入记录
            </div>
          ) : (
            <div class="space-y-3">
              <For each={history()}>
                {(item) => (
                  <div class="border rounded-lg overflow-hidden">
                    <button
                      onClick={() =>
                        setExpandedHistory(
                          expandedHistory() === item.id ? null : item.id
                        )
                      }
                      class="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
                    >
                      <div class="flex items-center gap-4">
                        <span class="text-lg">
                          {expandedHistory() === item.id ? '▼' : '▶'}
                        </span>
                        <div>
                          <div class="font-medium">{item.filename}</div>
                          <div class="text-sm text-gray-500">
                            {item.imported_by} · {item.imported_at} · 模式：
                            {modeLabels[item.mode]}
                          </div>
                        </div>
                      </div>
                      <div class="flex items-center gap-4">
                        <div class="flex gap-3 text-sm">
                          <span class="text-green-600">成功 {item.success}</span>
                          <span class="text-red-600">失败 {item.failed}</span>
                          <span class="text-gray-500">
                            共 {item.total} 条
                          </span>
                        </div>
                        {item.failed > 0 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBatchRetry(item.id);
                            }}
                            class="px-3 py-1 text-sm bg-orange-100 text-orange-700 rounded hover:bg-orange-200 transition-colors"
                          >
                            批量重试
                          </button>
                        )}
                      </div>
                    </button>
                    {expandedHistory() === item.id && item.records.length > 0 && (
                      <div class="border-t bg-gray-50">
                        <table class="min-w-full">
                          <thead class="bg-gray-100">
                            <tr>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                事件单号
                              </th>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                状态
                              </th>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                说明
                              </th>
                              <th class="px-4 py-2 text-right text-xs font-medium text-gray-500">
                                操作
                              </th>
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-gray-200">
                            <For each={item.records}>
                              {(record, index) => (
                                <tr class="text-sm">
                                  <td class="px-4 py-2">{record.event_no}</td>
                                  <td class="px-4 py-2">
                                    <span
                                      class={`px-2 py-0.5 text-xs font-medium rounded-full ${
                                        record.status === 'success'
                                          ? 'bg-green-100 text-green-800'
                                          : record.status === 'failed'
                                          ? 'bg-red-100 text-red-800'
                                          : 'bg-yellow-100 text-yellow-800'
                                      }`}
                                    >
                                      {record.status === 'success'
                                        ? '成功'
                                        : record.status === 'failed'
                                        ? '失败'
                                        : '冲突'}
                                    </span>
                                  </td>
                                  <td class="px-4 py-2 text-gray-600">
                                    {record.message || '-'}
                                  </td>
                                  <td class="px-4 py-2 text-right">
                                    {record.status === 'failed' && (
                                      <button
                                        onClick={() => handleRetry(item.id, index())}
                                        class="text-primary-600 hover:text-primary-800"
                                      >
                                        重试
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              )}
                            </For>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </For>
            </div>
          )}
        </div>

        <div class="card">
          <h2 class="text-lg font-semibold mb-4">导入说明</h2>
          <div class="space-y-2 text-sm text-gray-600">
            <p>• <strong>新增模式：</strong>仅导入系统中不存在的事件单，已存在的跳过</p>
            <p>• <strong>覆盖模式：</strong>导入时如果事件单号已存在，则覆盖原有数据</p>
            <p>• <strong>冲突检测模式：</strong>检测已存在的事件单并标记为冲突，不执行导入</p>
            <p>• CSV 文件必须包含以下字段：event_no, patient_name, patient_id, department, event_type, event_level, description, created_at</p>
            <p>• 导入失败的记录会保留，支持单条或批量重试</p>
          </div>
        </div>
      </div>

      <ImportModal
        open={modalOpen()}
        onClose={() => setModalOpen(false)}
        onConfirm={(file, mode) => {
          handlePreview(file, mode).then(() => handleConfirmImport(file, mode));
        }}
        preview={preview()}
        loading={previewLoading()}
      />
    </Layout>
  );
};

export default ImportPage;
