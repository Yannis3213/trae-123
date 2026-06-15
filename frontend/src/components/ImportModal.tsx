import { createSignal, For, type Component } from 'solid-js';
import type { ImportMode, ImportPreviewResult } from '@/lib/types';
import { CSV_TEMPLATE } from '@/lib/api';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (file: File, mode: ImportMode) => void;
  preview?: ImportPreviewResult | null;
  loading?: boolean;
}

const modes: { value: ImportMode; label: string; desc: string }[] = [
  { value: 'add', label: '新增', desc: '仅新增不存在的记录' },
  { value: 'overwrite', label: '覆盖', desc: '覆盖已存在的记录' },
  { value: 'conflict', label: '冲突检测', desc: '检测并标记冲突' },
];

export const ImportModal: Component<ImportModalProps> = (props) => {
  const [file, setFile] = createSignal<File | null>(null);
  const [mode, setMode] = createSignal<ImportMode>('add');
  const [step, setStep] = createSignal<'upload' | 'preview'>('upload');

  const handleClose = () => {
    setFile(null);
    setMode('add');
    setStep('upload');
    props.onClose();
  };

  const handleFileChange = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files[0]) {
      setFile(target.files[0]);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'event_import_template.csv';
    link.click();
  };

  const handleNext = () => {
    if (!file()) return;
    setStep('preview');
  };

  const handleConfirm = () => {
    if (!file()) return;
    props.onConfirm(file()!, mode());
  };

  if (!props.open) return null;

  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div class="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4">
        <div class="flex items-center justify-between px-6 py-4 border-b">
          <h3 class="text-lg font-semibold text-gray-900">
            {step() === 'upload' ? '批量导入事件单' : '导入预览'}
          </h3>
          <button onClick={handleClose} class="text-gray-400 hover:text-gray-600 text-xl">
            ×
          </button>
        </div>

        <div class="p-6">
          {step() === 'upload' ? (
            <div class="space-y-4">
              <div>
                <label class="label">导入模式</label>
                <div class="grid grid-cols-3 gap-3">
                  <For each={modes}>
                    {(m) => (
                      <label
                        class={`p-3 border-2 rounded-lg cursor-pointer transition-colors ${
                          mode() === m.value
                            ? 'border-primary-500 bg-primary-50'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <input
                          type="radio"
                          checked={mode() === m.value}
                          onInput={() => setMode(m.value)}
                          class="sr-only"
                        />
                        <div class="font-medium">{m.label}</div>
                        <div class="text-xs text-gray-500 mt-1">{m.desc}</div>
                      </label>
                    )}
                  </For>
                </div>
              </div>

              <div>
                <label class="label">上传 CSV 文件</label>
                <div class="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-primary-400 transition-colors">
                  <input
                    type="file"
                    accept=".csv"
                    onInput={handleFileChange}
                    class="hidden"
                    id="csv-upload"
                  />
                  <label for="csv-upload" class="cursor-pointer">
                    <div class="text-4xl mb-2">📁</div>
                    {file() ? (
                      <div>
                        <div class="font-medium text-primary-600">{file()!.name}</div>
                        <div class="text-sm text-gray-500 mt-1">
                          {(file()!.size / 1024).toFixed(2)} KB
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div class="font-medium">点击或拖拽上传 CSV 文件</div>
                        <div class="text-sm text-gray-500 mt-1">支持 .csv 格式</div>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              <div class="flex justify-center">
                <button onClick={downloadTemplate} class="text-primary-600 hover:text-primary-700 text-sm">
                  📥 下载 CSV 模板
                </button>
              </div>
            </div>
          ) : (
            <div class="space-y-4">
              {props.loading ? (
                <div class="text-center py-12">
                  <div class="animate-spin w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full mx-auto mb-4" />
                  <div class="text-gray-600">正在分析文件...</div>
                </div>
              ) : props.preview ? (
                <>
                  <div class="grid grid-cols-3 gap-4">
                    <div class="p-4 bg-green-50 rounded-lg text-center">
                      <div class="text-2xl font-bold text-green-600">{props.preview.success}</div>
                      <div class="text-sm text-green-700">成功</div>
                    </div>
                    <div class="p-4 bg-red-50 rounded-lg text-center">
                      <div class="text-2xl font-bold text-red-600">{props.preview.failed}</div>
                      <div class="text-sm text-red-700">失败</div>
                    </div>
                    <div class="p-4 bg-yellow-50 rounded-lg text-center">
                      <div class="text-2xl font-bold text-yellow-600">{props.preview.conflict}</div>
                      <div class="text-sm text-yellow-700">冲突</div>
                    </div>
                  </div>

                  <div class="border rounded-lg overflow-hidden">
                    <table class="min-w-full divide-y divide-gray-200">
                      <thead class="bg-gray-50">
                        <tr>
                          <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">事件单号</th>
                          <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">状态</th>
                          <th class="px-4 py-2 text-left text-xs font-medium text-gray-500">说明</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-gray-200">
                        <For each={props.preview.preview}>
                          {(record) => (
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
                              <td class="px-4 py-2 text-gray-600">{record.message || '-'}</td>
                            </tr>
                          )}
                        </For>
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </div>
          )}
        </div>

        <div class="flex justify-between gap-3 px-6 py-4 border-t bg-gray-50">
          {step() === 'preview' && (
            <button onClick={() => setStep('upload')} class="btn-secondary">
              上一步
            </button>
          )}
          <div class={step() === 'upload' ? 'ml-auto' : ''}>
            <button onClick={handleClose} class="btn-secondary mr-3">
              取消
            </button>
            {step() === 'upload' ? (
              <button onClick={handleNext} disabled={!file()} class="btn-primary disabled:opacity-50">
                下一步
              </button>
            ) : (
              <button onClick={handleConfirm} class="btn-primary">
                确认导入
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
