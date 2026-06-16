import { createSignal, createEffect, For, type Component } from 'solid-js';
import { Layout } from '@/components/Layout';
import { ImportModal } from '@/components/ImportModal';
import { api, CSV_TEMPLATE } from '@/lib/api';
import type { ImportMode, ImportRecord } from '@/lib/types';

const ImportPage: Component = () => {
  const [modalOpen, setModalOpen] = createSignal(false);
  const [importing, setImporting] = createSignal(false);
  const [history, setHistory] = createSignal<ImportRecord[]>([]);
  const [expandedHistory, setExpandedHistory] = createSignal<number | null>(null);

  createEffect(async () => {
    await loadHistory();
  });

  const loadHistory = async () => {
    try {
      const data = await api.getImportHistory();
      setHistory(data);
    } catch {}
  };

  const openModal = () => {
    setModalOpen(true);
  };

  const handleImport = async (file: File, mode: ImportMode) => {
    setImporting(true);
    try {
      await api.importEvents(file, mode);
      alert('导入完成');
      setModalOpen(false);
      await loadHistory();
    } catch (e: any) {
      alert(e.message || '导入失败，请重试');
    } finally {
      setImporting(false);
    }
  };

  const handleRetry = async (id: number) => {
    try {
      await api.retryImport(id);
      alert('重试成功');
      await loadHistory();
    } catch (e: any) {
      alert(e.message || '重试失败');
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'event_import_template.csv';
    link.click();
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

        {importing() && (
          <div class="card">
            <div class="flex items-center gap-3">
              <div class="animate-spin w-5 h-5 border-4 border-primary-500 border-t-transparent rounded-full" />
              <span class="text-sm font-medium text-gray-700">正在导入，请稍候...</span>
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
                          <div class="font-medium">{item.file_name}</div>
                          <div class="text-sm text-gray-500">
                            {item.created_at} · 批次号：{item.import_batch_no} · 模式：
                            {item.import_type}
                          </div>
                        </div>
                      </div>
                      <div class="flex items-center gap-4">
                        <div class="flex gap-3 text-sm">
                          <span class="text-green-600">成功 {item.success_count}</span>
                          <span class="text-red-600">失败 {item.fail_count}</span>
                          <span class="text-gray-500">
                            共 {item.total_count} 条
                          </span>
                        </div>
                        {item.fail_count > 0 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRetry(item.id);
                            }}
                            class="px-3 py-1 text-sm bg-orange-100 text-orange-700 rounded hover:bg-orange-200 transition-colors"
                          >
                            重试
                          </button>
                        )}
                      </div>
                    </button>
                    {expandedHistory() === item.id && item.fail_details && item.fail_details.length > 0 && (
                      <div class="border-t bg-gray-50">
                        <table class="min-w-full">
                          <thead class="bg-gray-100">
                            <tr>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                行号
                              </th>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                事件单号
                              </th>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                患者
                              </th>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                科室
                              </th>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                类型/等级
                              </th>
                              <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">
                                错误信息
                              </th>
                            </tr>
                          </thead>
                          <tbody class="divide-y divide-gray-200">
                            <For each={item.fail_details}>
                              {(detail) => (
                                <tr class="text-sm">
                                  <td class="px-4 py-2">{detail.row}</td>
                                  <td class="px-4 py-2">{detail.event_no || '-'}</td>
                                  <td class="px-4 py-2">{detail.patient_name || '-'}</td>
                                  <td class="px-4 py-2">{detail.department || '-'}</td>
                                  <td class="px-4 py-2">{detail.event_type || '-'}/{detail.event_level || '-'}</td>
                                  <td class="px-4 py-2 text-red-600">{detail.error}</td>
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
            <p>• CSV 文件必须包含以下字段：patient_name, patient_id, department, event_type, event_level, event_date, description</p>
            <p>• 导入失败的记录会保留，支持重试</p>
          </div>
        </div>
      </div>

      <ImportModal
        open={modalOpen()}
        onClose={() => setModalOpen(false)}
        onConfirm={handleImport}
        loading={importing()}
      />
    </Layout>
  );
};

export default ImportPage;
