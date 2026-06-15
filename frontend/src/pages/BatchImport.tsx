import { createSignal, type Component, Show } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { batchApi } from '../services/api';
import type { BatchImportItem, BatchImportResponse } from '../types/batch';
import Button from '../components/Button';

const parseCSV = (text: string): BatchImportItem[] => {
  const lines = text.split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const items: BatchImportItem[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',');
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx]?.trim() || '';
    });

    const quantity = Number(obj.quantity || obj.qty || 0);

    const item: BatchImportItem = {
      title: obj.title || '',
      sku: obj.sku || obj.sku_code || '',
      quantity: isNaN(quantity) ? 0 : quantity,
      reason: obj.reason || '',
      source_type: obj.source_type || obj.sourcetype || 'inventory_check',
      batch_no: obj.batch_no || obj.batchno || undefined,
      offline_ledger: obj.offline_ledger || obj.offledger || undefined,
      description: obj.description || obj.desc || undefined,
      order_no: obj.order_no || obj.orderno || undefined,
    };

    if (item.title && item.sku) {
      items.push(item);
    }
  }

  return items;
};

const parseJSON = (text: string): BatchImportItem[] => {
  try {
    const data = JSON.parse(text);
    if (Array.isArray(data)) {
      return data.map(item => ({
        title: item.title || '',
        sku: item.sku || '',
        quantity: Number(item.quantity || 0),
        reason: item.reason || '',
        source_type: item.source_type || 'inventory_check',
        batch_no: item.batch_no || undefined,
        offline_ledger: item.offline_ledger || undefined,
        description: item.description || undefined,
        order_no: item.order_no || undefined,
      }));
    }
    if (data.items && Array.isArray(data.items)) {
      return data.items.map((item: any) => ({
        title: item.title || '',
        sku: item.sku || '',
        quantity: Number(item.quantity || 0),
        reason: item.reason || '',
        source_type: item.source_type || 'inventory_check',
        batch_no: item.batch_no || undefined,
        offline_ledger: item.offline_ledger || undefined,
        description: item.description || undefined,
        order_no: item.order_no || undefined,
      }));
    }
    return [];
  } catch (e) {
    console.error('JSON 解析失败:', e);
    return [];
  }
};

const parseFile = async (file: File): Promise<BatchImportItem[]> => {
  const text = await file.text();
  const fileName = file.name.toLowerCase();

  if (fileName.endsWith('.csv')) {
    return parseCSV(text);
  } else if (fileName.endsWith('.json')) {
    return parseJSON(text);
  }

  try {
    return parseJSON(text);
  } catch {
    return parseCSV(text);
  }
};

const BatchImport: Component = () => {
  const navigate = useNavigate();
  const [file, setFile] = createSignal<File | null>(null);
  const [importing, setImporting] = createSignal(false);
  const [dragOver, setDragOver] = createSignal(false);
  const [importResult, setImportResult] = createSignal<BatchImportResponse | null>(null);
  const [importMode, setImportMode] = createSignal<'file' | 'demo'>('file');
  const [parsedCount, setParsedCount] = createSignal<number>(0);
  const [parsedItems, setParsedItems] = createSignal<BatchImportItem[]>([]);

  const handleFileChange = async (e: Event) => {
    const target = e.target as HTMLInputElement;
    const selectedFile = target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      try {
        const items = await parseFile(selectedFile);
        setParsedItems(items);
        setParsedCount(items.length);
      } catch (err) {
        console.error('文件解析失败:', err);
        alert('文件解析失败：' + err);
        setParsedItems([]);
        setParsedCount(0);
      }
    }
  };

  const handleDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const droppedFile = e.dataTransfer?.files[0];
    if (droppedFile) {
      setFile(droppedFile);
      try {
        const items = await parseFile(droppedFile);
        setParsedItems(items);
        setParsedCount(items.length);
      } catch (err) {
        console.error('文件解析失败:', err);
        alert('文件解析失败：' + err);
        setParsedItems([]);
        setParsedCount(0);
      }
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const generateDemoData = (): BatchImportItem[] => {
    const items: BatchImportItem[] = [];
    const titles = [
      'A类商品库存调整',
      'B类商品补货调整',
      'C类商品损耗调整',
      'D类商品调拨调整',
      'E类商品盘点调整',
    ];
    const skus = ['SKU001', 'SKU002', 'SKU003', 'SKU004', 'SKU005'];
    const reasons = ['库存盘点差异', '退货入库', '正常损耗', '仓库调拨', '其他原因'];
    const sourceTypes = ['inventory_check', 'return', 'damage', 'transfer', 'other'];

    for (let i = 0; i < 5; i++) {
      items.push({
        title: titles[i],
        sku: skus[i],
        quantity: (i + 1) * 10,
        reason: reasons[i],
        source_type: sourceTypes[i],
        batch_no: `BATCH-DEMO-${String(i + 1).padStart(3, '0')}`,
        offline_ledger: `LEDGER-DEMO-${String(i + 1).padStart(3, '0')}`,
        description: `这是第 ${i + 1} 条演示数据的说明`,
      });
    }

    return items;
  };

  const handleImportDemo = async () => {
    setImporting(true);
    try {
      const items = generateDemoData();
      const result = await batchApi.import({
        file_name: 'demo_data.json',
        source: 'demo',
        items,
      });
      setImportResult(result);
    } catch (err) {
      alert('导入失败：' + err);
    } finally {
      setImporting(false);
    }
  };

  const handleImportFile = async () => {
    if (!file()) return;

    const items = parsedItems();
    if (items.length === 0) {
      alert('未能从文件中解析出有效数据，请检查文件格式');
      return;
    }

    setImporting(true);
    try {
      const result = await batchApi.import({
        file_name: file()!.name,
        source: 'file',
        items,
      });
      setImportResult(result);
    } catch (err) {
      alert('导入失败：' + err);
    } finally {
      setImporting(false);
    }
  };

  const resetForm = () => {
    setFile(null);
    setImportResult(null);
    setParsedCount(0);
    setParsedItems([]);
  };

  const viewResults = () => {
    if (importResult()) {
      navigate(`/batch-result/${importResult()!.batch_no}`);
    }
  };

  return (
    <div class="max-w-3xl mx-auto">
      <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-6">批量导入库存调整单</h2>

        <Show when={!importResult()}>
          <div class="mb-6">
            <div class="flex space-x-4 mb-6">
              <button
                onClick={() => setImportMode('file')}
                class={`flex-1 py-3 px-4 rounded-lg border-2 transition-colors text-center
                  ${importMode() === 'file'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-200 hover:border-gray-300 text-gray-600'
                  }
                `}
              >
                <svg class="h-6 w-6 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                <span class="text-sm font-medium">选择文件导入</span>
              </button>
              <button
                onClick={() => setImportMode('demo')}
                class={`flex-1 py-3 px-4 rounded-lg border-2 transition-colors text-center
                  ${importMode() === 'demo'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-200 hover:border-gray-300 text-gray-600'
                  }
                `}
              >
                <svg class="h-6 w-6 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                <span class="text-sm font-medium">生成演示数据</span>
              </button>
            </div>

            <Show when={importMode() === 'file'}>
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                class={`border-2 border-dashed rounded-lg p-8 text-center transition-colors
                  ${dragOver()
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-gray-300 hover:border-gray-400'
                  }
                `}
              >
                <div class="mx-auto h-16 w-16 text-gray-400 mb-4">
                  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                </div>
                <p class="text-gray-700 font-medium mb-2">
                  拖拽文件到此处，或
                  <label class="text-blue-600 hover:text-blue-700 cursor-pointer ml-1">
                    点击上传
                    <input
                      type="file"
                      class="hidden"
                      accept=".xlsx,.xls,.csv,.json"
                      onChange={handleFileChange}
                    />
                  </label>
                </p>
                <p class="text-sm text-gray-500">支持 .xlsx, .xls, .csv, .json 格式，文件大小不超过 10MB</p>
              </div>

              <Show when={file()}>
                <div class="mt-4 p-4 bg-gray-50 rounded-lg">
                  <div class="flex items-center justify-between mb-4">
                    <div class="flex items-center">
                      <div class="h-10 w-10 bg-green-100 rounded-lg flex items-center justify-center">
                        <svg class="h-5 w-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div class="ml-3">
                        <p class="text-sm font-medium text-gray-900">{file()!.name}</p>
                        <p class="text-xs text-gray-500">
                          {(file()!.size / 1024).toFixed(2)} KB · 
                          <span class="text-green-600 font-medium"> 共解析 {parsedCount()} 条数据</span>
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={resetForm}
                      class="text-gray-400 hover:text-gray-600"
                    >
                      <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  <Show when={parsedItems().length > 0}>
                    <div class="bg-white rounded-lg border border-gray-200 overflow-hidden">
                      <div class="px-4 py-2 bg-gray-100 border-b border-gray-200">
                        <h4 class="text-sm font-medium text-gray-700">数据预览</h4>
                      </div>
                      <div class="max-h-80 overflow-x-auto overflow-y-auto">
                        <table class="min-w-full divide-y divide-gray-200">
                          <thead class="bg-gray-50 sticky top-0">
                            <tr>
                              <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">序号</th>
                              <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">单据编号</th>
                              <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">标题</th>
                              <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">SKU</th>
                              <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">数量</th>
                              <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">来源类型</th>
                              <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">批次号</th>
                              <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">线下台账</th>
                            </tr>
                          </thead>
                          <tbody class="bg-white divide-y divide-gray-200">
                            <For each={parsedItems()}>
                              {(item, index) => (
                                <tr class="hover:bg-gray-50">
                                  <td class="px-3 py-2 whitespace-nowrap text-xs text-gray-500">
                                    {index() + 1}
                                  </td>
                                  <td class="px-3 py-2 whitespace-nowrap text-sm">
                                    <Show when={item.order_no} fallback={<span class="text-gray-400">-</span>}>
                                      <span class="text-gray-900">{item.order_no}</span>
                                    </Show>
                                  </td>
                                  <td class="px-3 py-2">
                                    <p class="text-sm text-gray-900 max-w-xs truncate">{item.title}</p>
                                  </td>
                                  <td class="px-3 py-2 whitespace-nowrap text-sm text-gray-600">
                                    {item.sku}
                                  </td>
                                  <td class="px-3 py-2 whitespace-nowrap text-sm">
                                    <span class={item.quantity > 0 ? 'text-green-600 font-medium' : item.quantity < 0 ? 'text-red-600 font-medium' : 'text-gray-900'}>
                                      {item.quantity > 0 ? '+' : ''}{item.quantity}
                                    </span>
                                  </td>
                                  <td class="px-3 py-2 whitespace-nowrap text-sm text-gray-600">
                                    {item.source_type || '-'}
                                  </td>
                                  <td class="px-3 py-2 whitespace-nowrap text-sm">
                                    <Show when={item.batch_no} fallback={<span class="text-gray-400">-</span>}>
                                      <span class="text-blue-600">{item.batch_no}</span>
                                    </Show>
                                  </td>
                                  <td class="px-3 py-2 whitespace-nowrap text-sm">
                                    <Show when={item.offline_ledger} fallback={<span class="text-gray-400">-</span>}>
                                      <span class="text-gray-700">{item.offline_ledger}</span>
                                    </Show>
                                  </td>
                                </tr>
                              )}
                            </For>
                          </tbody>
                        </table>
                      </div>
                      <Show when={parsedItems().length > 100}>
                        <div class="px-4 py-2 bg-yellow-50 border-t border-yellow-200">
                          <p class="text-xs text-yellow-700">
                            ⚠️ 单次导入最多支持 100 条记录，当前有 {parsedItems().length} 条，超出部分将被忽略
                          </p>
                        </div>
                      </Show>
                    </div>
                  </Show>
                </div>
              </Show>
            </Show>

            <Show when={importMode() === 'demo'}>
              <div class="bg-purple-50 border border-purple-200 rounded-lg p-6 text-center">
                <div class="mx-auto h-16 w-16 text-purple-400 mb-4">
                  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <p class="text-gray-700 font-medium mb-2">生成演示数据</p>
                <p class="text-sm text-gray-500 mb-4">系统将自动生成 5 条演示数据用于测试批量导入功能</p>
                <div class="text-sm text-purple-700 bg-purple-100 rounded-lg p-3">
                  <p>📦 将创建 5 条库存调整单</p>
                  <p>📊 包含不同来源类型和数量</p>
                  <p>🏷️ 自动分配批次号和台账编号</p>
                </div>
              </div>
            </Show>
          </div>

          <div class="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div class="flex">
              <div class="flex-shrink-0">
                <svg class="h-5 w-5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div class="ml-3">
                <h3 class="text-sm font-medium text-blue-800">导入说明</h3>
                <div class="mt-2 text-sm text-blue-700">
                  <ul class="list-disc pl-5 space-y-1">
                    <li>请按照模板格式填写数据，确保必填字段完整</li>
                    <li>标题、SKU、调整数量、调整原因为必填字段</li>
                    <li>调整数量为正数表示增加，负数表示减少</li>
                    <li>单次导入最多支持 100 条记录</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          <div class="flex justify-end space-x-3">
            <Button variant="secondary" onClick={() => navigate('/orders')}>
              返回列表
            </Button>
            <Show when={importMode() === 'file'}>
              <Button onClick={handleImportFile} loading={importing()} disabled={!file()}>
                开始导入
              </Button>
            </Show>
            <Show when={importMode() === 'demo'}>
              <Button onClick={handleImportDemo} loading={importing()}>
                生成并导入
              </Button>
            </Show>
          </div>
        </Show>

        <Show when={importResult()}>
          <div class="text-center py-8">
            <div class="mx-auto h-16 w-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <svg class="h-8 w-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h3 class="text-lg font-medium text-gray-900 mb-2">导入完成</h3>
            <p class="text-gray-500 mb-6">批次号：{importResult()!.batch_no}</p>

            <div class="bg-gray-50 rounded-lg p-6 mb-6">
              <div class="grid grid-cols-3 gap-4 text-center">
                <div class="p-4 bg-white rounded-lg shadow-sm">
                  <p class="text-3xl font-bold text-gray-900">{importResult()!.total_count}</p>
                  <p class="text-sm text-gray-500 mt-1">总条数</p>
                </div>
                <div class="p-4 bg-white rounded-lg shadow-sm">
                  <p class="text-3xl font-bold text-green-600">{importResult()!.success_count}</p>
                  <p class="text-sm text-gray-500 mt-1">成功</p>
                </div>
                <div class="p-4 bg-white rounded-lg shadow-sm">
                  <p class="text-3xl font-bold text-red-600">{importResult()!.fail_count}</p>
                  <p class="text-sm text-gray-500 mt-1">失败</p>
                </div>
              </div>
            </div>

            <div class="flex justify-center space-x-3">
              <Button variant="secondary" onClick={resetForm}>
                继续导入
              </Button>
              <Button onClick={viewResults}>
                查看详情
              </Button>
            </div>
          </div>
        </Show>
      </div>
    </div>
  );
};

export default BatchImport;
