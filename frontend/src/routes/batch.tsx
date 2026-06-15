import { Component, createSignal, onMount, createEffect } from 'solid-js';
import { A } from '@solidjs/router';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { ImportBatch } from '../types';

const Batch: Component = () => {
  const auth = useAuth();
  const [batches, setBatches] = createSignal<ImportBatch[]>([]);
  const [total, setTotal] = createSignal(0);
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(20);
  const [loading, setLoading] = createSignal(false);
  const [showImport, setShowImport] = createSignal(false);
  const [importLoading, setImportLoading] = createSignal(false);
  const [source, setSource] = createSignal('OFFLINE_LEDGER');
  const [items, setItems] = createSignal<{ merchant_name: string; credit_limit?: number; account_period_days?: number; application_no?: string; offline_ledger_no?: string }[]>([
    { merchant_name: '示例商家1', credit_limit: 100000, account_period_days: 30 },
    { merchant_name: '示例商家2', credit_limit: 200000, account_period_days: 45 },
    { merchant_name: '示例商家3', credit_limit: 50000, account_period_days: 15 }
  ]);
  const [importResult, setImportResult] = createSignal<any>(null);
  
  async function loadBatches() {
    setLoading(true);
    try {
      const result = await api.get<{ list: ImportBatch[]; total: number }>('/batch', {
        page: page(),
        pageSize: pageSize()
      });
      setBatches(result.list);
      setTotal(result.total);
    } catch (e) {
      console.error('加载批次列表失败', e);
    } finally {
      setLoading(false);
    }
  }
  
  onMount(() => {
    if (auth.user()) {
      loadBatches();
    }
  });
  
  createEffect(() => {
    if (auth.user()) {
      loadBatches();
    }
  });
  
  function addItem() {
    setItems(items => [...items, { merchant_name: '', credit_limit: 0, account_period_days: 30 }]);
  }
  
  function removeItem(index: number) {
    setItems(items => items.filter((_, i) => i !== index));
  }
  
  function updateItem(index: number, field: string, value: any) {
    setItems(items => items.map((item, i) => i === index ? { ...item, [field]: value } : item));
  }
  
  async function handleImport() {
    const validItems = items().filter(item => item.merchant_name?.trim());
    if (validItems.length === 0) {
      alert('请至少添加一条有效数据');
      return;
    }
    
    setImportLoading(true);
    try {
      const result = await api.post('/batch/import', {
        items: validItems,
        file_name: `批量导入_${new Date().toLocaleDateString()}.xlsx`,
        source: source()
      });
      setImportResult(result);
      loadBatches();
    } catch (e: any) {
      alert(e.message || '导入失败');
    } finally {
      setImportLoading(false);
    }
  }
  
  const sourceMap: Record<string, string> = {
    OFFLINE_LEDGER: '离线台账',
    MERCHANT_OPERATIONS: '商家运营',
    PLATFORM_INVESTMENT: '平台招商'
  };
  
  const statusMap: Record<string, { text: string; color: string }> = {
    PROCESSING: { text: '处理中', color: 'text-blue-600 bg-blue-50' },
    COMPLETED: { text: '已完成', color: 'text-green-600 bg-green-50' },
    FAILED: { text: '失败', color: 'text-red-600 bg-red-50' }
  };
  
  const totalPages = Math.ceil(total() / pageSize());
  
  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">批量处理</h2>
          <p class="text-gray-500 mt-1">批量导入授信申请，支持离线台账导入</p>
        </div>
        <button
          onClick={() => { setShowImport(true); setImportResult(null); }}
          class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
        >
          <span>+</span>
          批量导入
        </button>
      </div>
      
      <div class="bg-white rounded-xl border border-gray-200 p-4">
        <div class="flex gap-4 mb-4">
          <div class="flex-1 p-4 bg-blue-50 rounded-xl">
            <div class="text-2xl font-bold text-blue-600">{total()}</div>
            <div class="text-sm text-blue-600 mt-1">总批次数</div>
          </div>
          <div class="flex-1 p-4 bg-green-50 rounded-xl">
            <div class="text-2xl font-bold text-green-600">
              {batches().filter(b => b.status === 'COMPLETED').length}
            </div>
            <div class="text-sm text-green-600 mt-1">已完成</div>
          </div>
          <div class="flex-1 p-4 bg-red-50 rounded-xl">
            <div class="text-2xl font-bold text-red-600">
              {batches().reduce((sum, b) => sum + b.fail_count, 0)}
            </div>
            <div class="text-sm text-red-600 mt-1">累计失败</div>
          </div>
        </div>
      </div>
      
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-4 py-3 border-b border-gray-200">
          <h3 class="font-semibold text-gray-900">导入批次列表</h3>
        </div>
        <table class="w-full">
          <thead class="bg-gray-50 border-b border-gray-200">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">批次号</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">文件名</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">来源</th>
              <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">总数</th>
              <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">成功</th>
              <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">失败</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">导入人</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">导入时间</th>
              <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200">
            {loading() ? (
              <tr>
                <td colspan="10" class="px-4 py-12 text-center text-gray-400">加载中...</td>
              </tr>
            ) : batches().length === 0 ? (
              <tr>
                <td colspan="10" class="px-4 py-12 text-center text-gray-400">暂无数据</td>
              </tr>
            ) : (
              batches().map(batch => (
                <tr key={batch.id} class="hover:bg-gray-50 transition-colors">
                  <td class="px-4 py-3 text-sm font-mono text-gray-900">{batch.batch_no}</td>
                  <td class="px-4 py-3 text-sm text-gray-700">{batch.file_name}</td>
                  <td class="px-4 py-3 text-sm text-gray-600">{sourceMap[batch.source] || batch.source}</td>
                  <td class="px-4 py-3 text-sm text-gray-900 text-center font-medium">{batch.total_count}</td>
                  <td class="px-4 py-3 text-sm text-green-600 text-center font-medium">{batch.success_count}</td>
                  <td class="px-4 py-3 text-sm text-red-600 text-center font-medium">{batch.fail_count}</td>
                  <td class="px-4 py-3">
                    <span class={`px-2 py-1 rounded-full text-xs font-medium ${statusMap[batch.status]?.color || ''}`}>
                      {statusMap[batch.status]?.text || batch.status}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-sm text-gray-600">{batch.imported_by}</td>
                  <td class="px-4 py-3 text-sm text-gray-500">{new Date(batch.imported_at).toLocaleString()}</td>
                  <td class="px-4 py-3 text-right">
                    <A href={`/batch/${batch.id}`} class="text-blue-600 hover:text-blue-700 text-sm font-medium">
                      查看详情
                    </A>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      
      {showImport() && (
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-semibold text-gray-900">批量导入</h3>
              <button onClick={() => setShowImport(false)} class="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            
            {importResult() ? (
              <div class="space-y-4">
                <div class="p-4 bg-green-50 border border-green-200 rounded-xl">
                  <div class="text-lg font-semibold text-green-800 mb-2">导入完成</div>
                  <div class="grid grid-cols-3 gap-4 text-center">
                    <div>
                      <div class="text-2xl font-bold text-gray-900">{importResult().total_count}</div>
                      <div class="text-sm text-gray-500">总数</div>
                    </div>
                    <div>
                      <div class="text-2xl font-bold text-green-600">{importResult().success_count}</div>
                      <div class="text-sm text-green-600">成功</div>
                    </div>
                    <div>
                      <div class="text-2xl font-bold text-red-600">{importResult().fail_count}</div>
                      <div class="text-sm text-red-600">失败</div>
                    </div>
                  </div>
                </div>
                
                <div>
                  <h4 class="font-medium text-gray-900 mb-2">详细结果</h4>
                  <div class="max-h-64 overflow-y-auto border border-gray-200 rounded-lg">
                    <table class="w-full text-sm">
                      <thead class="bg-gray-50 sticky top-0">
                        <tr>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">行号</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">商家</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">状态</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">说明</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-gray-200">
                        {importResult().results?.map((r: any) => (
                          <tr key={r.row_index}>
                            <td class="px-3 py-2">{r.row_index}</td>
                            <td class="px-3 py-2">{r.merchant_name || '-'}</td>
                            <td class="px-3 py-2">
                              <span class={r.status === 'SUCCESS' ? 'text-green-600' : 'text-red-600'}>
                                {r.status === 'SUCCESS' ? '成功' : '失败'}
                              </span>
                            </td>
                            <td class="px-3 py-2 text-gray-500">{r.error_message || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                
                <div class="flex justify-end gap-2">
                  <button
                    onClick={() => setShowImport(false)}
                    class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors"
                  >
                    关闭
                  </button>
                  <button
                    onClick={() => setImportResult(null)}
                    class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors"
                  >
                    继续导入
                  </button>
                </div>
              </div>
            ) : (
              <div class="space-y-4">
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">导入来源</label>
                  <select
                    value={source()}
                    onChange={(e) => setSource(e.target.value)}
                    class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  >
                    <option value="OFFLINE_LEDGER">离线台账</option>
                    <option value="MERCHANT_OPERATIONS">商家运营</option>
                    <option value="PLATFORM_INVESTMENT">平台招商</option>
                  </select>
                </div>
                
                <div>
                  <div class="flex items-center justify-between mb-2">
                    <label class="block text-sm font-medium text-gray-700">导入数据</label>
                    <button
                      onClick={addItem}
                      class="text-sm text-blue-600 hover:text-blue-700"
                    >
                      + 添加一行
                    </button>
                  </div>
                  <div class="border border-gray-200 rounded-lg overflow-hidden">
                    <table class="w-full text-sm">
                      <thead class="bg-gray-50">
                        <tr>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">商家名称 *</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">授信额度</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">账期天数</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">申请单号</th>
                          <th class="px-3 py-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-gray-200">
                        {items().map((item, index) => (
                          <tr key={index}>
                            <td class="px-3 py-2">
                              <input
                                type="text"
                                value={item.merchant_name}
                                onInput={(e) => updateItem(index, 'merchant_name', e.target.value)}
                                class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                placeholder="商家名称"
                              />
                            </td>
                            <td class="px-3 py-2">
                              <input
                                type="number"
                                value={item.credit_limit || 0}
                                onInput={(e) => updateItem(index, 'credit_limit', Number(e.target.value))}
                                class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                              />
                            </td>
                            <td class="px-3 py-2">
                              <input
                                type="number"
                                value={item.account_period_days || 0}
                                onInput={(e) => updateItem(index, 'account_period_days', Number(e.target.value))}
                                class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                              />
                            </td>
                            <td class="px-3 py-2">
                              <input
                                type="text"
                                value={item.application_no || ''}
                                onInput={(e) => updateItem(index, 'application_no', e.target.value)}
                                class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                placeholder="选填"
                              />
                            </td>
                            <td class="px-3 py-2">
                              <button
                                onClick={() => removeItem(index)}
                                class="text-red-400 hover:text-red-600"
                              >
                                ✕
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                
                <div class="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-700">
                  <div class="font-medium mb-1">⚠️ 校验规则</div>
                  <ul class="list-disc list-inside text-xs space-y-0.5">
                    <li>商家名称为必填项</li>
                    <li>重复的申请单号会被拦截（禁止重复回填）</li>
                    <li>线上线下冲突会被拦截</li>
                    <li>已被其他批次导入的申请禁止覆盖</li>
                  </ul>
                </div>
                
                <div class="flex justify-end gap-2">
                  <button
                    onClick={() => setShowImport(false)}
                    class="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg text-sm hover:bg-gray-200 transition-colors"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleImport}
                    disabled={importLoading()}
                    class="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors disabled:opacity-50"
                  >
                    {importLoading() ? '导入中...' : '开始导入'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Batch;
