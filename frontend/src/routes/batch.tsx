import { Component, createSignal, onMount, createEffect, Show, For } from 'solid-js';
import { A } from '@solidjs/router';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { ImportBatch } from '../types';

interface DiffItem {
  field: string;
  label: string;
  old_value: string;
  new_value: string;
}

interface ImportResultItem {
  row_index: number;
  application_no: string | null;
  merchant_name: string | null;
  status: 'SUCCESS' | 'FAILED';
  error_message?: string | null;
  error_code?: string | null;
  offline_ledger_no?: string | null;
  source?: string;
  exception_written?: boolean;
  diff_result_parsed?: DiffItem[] | null;
  validation_summary_parsed?: Array<{ code: string; message: string; level: 'FATAL' | 'WARN' }> | null;
}

const CHECK_CATEGORY_LABEL: Record<string, string> = {
  MISSING_MERCHANT_NAME: '商家校验',
  DUPLICATE_BACKFILL: '重复回填',
  ONLINE_OFFLINE_CONFLICT: '来源冲突',
  OVERWRITE_REQUEST: '覆盖请求',
  MISSING_MATERIAL: '账期材料',
  OVERTIME: '额度时限',
  EVIDENCE_MISSING: '生效证据',
  UNKNOWN_ERROR: '系统异常'
};

function getCheckLabel(code: string): string {
  return CHECK_CATEGORY_LABEL[code] || code;
}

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
  const [writeBackExceptions, setWriteBackExceptions] = createSignal(true);

  const [items, setItems] = createSignal<{
    merchant_name: string;
    credit_limit?: number;
    account_period_days?: number;
    application_no?: string;
    offline_ledger_no?: string;
  }[]>([
    { merchant_name: '示例商家1', credit_limit: 100000, account_period_days: 30, offline_ledger_no: 'LZ-2024001' },
    { merchant_name: '示例商家2', credit_limit: 200000, account_period_days: 45, offline_ledger_no: 'LZ-2024002' },
    { merchant_name: '示例商家3', credit_limit: 50000, account_period_days: 15, offline_ledger_no: 'LZ-2024003' }
  ]);

  const [importResult, setImportResult] = createSignal<{
    batch: any;
    results: ImportResultItem[];
    success_count: number;
    fail_count: number;
    exception_written_count?: number;
    total_count: number;
  } | null>(null);

  const [writeBackLoading, setWriteBackLoading] = createSignal(false);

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
        source: source(),
        write_back_exceptions: writeBackExceptions()
      });
      setImportResult(result);
      loadBatches();
    } catch (e: any) {
      alert(e.message || '导入失败');
    } finally {
      setImportLoading(false);
    }
  }

  async function handleManualWriteBack(batchId: number | string) {
    if (!confirm('确认将所有未回写的失败记录异常写入申请队列吗？')) return;
    setWriteBackLoading(true);
    try {
      const result = await api.post(`/batch/${batchId}/write-back-exceptions`, {});
      alert(`异常回写完成：成功 ${result.written_count} 条，跳过 ${result.skipped_count} 条`);
      loadBatches();
    } catch (e: any) {
      alert(e.message || '异常回写失败');
    } finally {
      setWriteBackLoading(false);
    }
  }

  async function handleRetry(batch: any) {
    if (!confirm(`确认重试批次「${batch.batch_no}」的所有失败记录吗？`)) return;
    setWriteBackLoading(true);
    try {
      const result = await api.post(`/batch/${batch.id}/retry`, { write_back_exceptions: writeBackExceptions() });
      alert(`重试完成：成功 ${result.retry_success_count} 条，失败 ${result.retry_fail_count} 条${result.exception_written_count ? `，异常回写 ${result.exception_written_count} 条` : ''}`);
      loadBatches();
    } catch (e: any) {
      alert(e.message || '重试失败');
    } finally {
      setWriteBackLoading(false);
    }
  }

  const sourceMap: Record<string, string> = {
    OFFLINE_LEDGER: '离线台账',
    MERCHANT_OPERATIONS: '商家运营',
    PLATFORM_INVESTMENT: '平台招商',
    ONLINE: '线上创建',
    OFFLINE_IMPORT: '线下导入'
  };

  const statusMap: Record<string, { text: string; color: string }> = {
    PROCESSING: { text: '处理中', color: 'text-blue-600 bg-blue-50' },
    COMPLETED: { text: '已完成', color: 'text-green-600 bg-green-50' },
    FAILED: { text: '失败', color: 'text-red-600 bg-red-50' }
  };

  const canWriteBack = () => {
    const role = auth.user()?.role;
    return ['merchant_operations', 'credit_supervisor', 'platform_reviewer'].includes(role || '');
  };

  const totalPages = Math.ceil(total() / pageSize());

  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">批量处理</h2>
          <p class="text-gray-500 mt-1">批量导入授信申请，支持离线台账导入、异常自动回写申请队列</p>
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
        <div class="grid grid-cols-4 gap-4">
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
              {batches().reduce((sum: number, b: any) => sum + (b.fail_count || 0), 0)}
            </div>
            <div class="text-sm text-red-600 mt-1">累计失败</div>
          </div>
          <div class="flex-1 p-4 bg-orange-50 rounded-xl">
            <div class="text-2xl font-bold text-orange-600">
              {batches().reduce((sum: number, b: any) => sum + ((b as any).exception_pending_count || 0), 0)}
            </div>
            <div class="text-sm text-orange-600 mt-1">待回写异常</div>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <h3 class="font-semibold text-gray-900">导入批次列表</h3>
          <Show when={canWriteBack() && batches().some((b: any) => (b as any).exception_pending_count > 0)}>
            <div class="text-xs text-orange-600 bg-orange-50 px-3 py-1 rounded-full">
              提示：有未回写的异常记录，请点击「回写异常」手动处理
            </div>
          </Show>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[1200px]">
            <thead class="bg-gray-50 border-b border-gray-200">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">批次号</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">文件名</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">来源</th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">总数</th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">成功</th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">失败</th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">异常已回写</th>
                <th class="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">待回写</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">导入人</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">导入时间</th>
                <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              <Show when={loading()}>
                <tr>
                  <td colspan="12" class="px-4 py-12 text-center text-gray-400">加载中...</td>
                </tr>
              </Show>
              <Show when={!loading() && batches().length === 0}>
                <tr>
                  <td colspan="12" class="px-4 py-12 text-center text-gray-400">暂无数据</td>
                </tr>
              </Show>
              <Show when={!loading() && batches().length > 0}>
                <For each={batches()}>
                  {(batch: any) => (
                    <tr key={batch.id} class="hover:bg-gray-50 transition-colors">
                      <td class="px-4 py-3 text-sm font-mono text-gray-900">{batch.batch_no}</td>
                      <td class="px-4 py-3 text-sm text-gray-700">{batch.file_name}</td>
                      <td class="px-4 py-3 text-sm text-gray-600">{sourceMap[batch.source] || batch.source}</td>
                      <td class="px-4 py-3 text-sm text-gray-900 text-center font-medium">{batch.total_count}</td>
                      <td class="px-4 py-3 text-sm text-green-600 text-center font-medium">{batch.success_count}</td>
                      <td class="px-4 py-3 text-sm text-red-600 text-center font-medium">{batch.fail_count}</td>
                      <td class="px-4 py-3 text-sm text-center">
                        <span class="text-green-600 font-medium">{batch.exception_written_count || 0}</span>
                      </td>
                      <td class="px-4 py-3 text-sm text-center">
                        <span class={`font-medium ${batch.exception_pending_count > 0 ? 'text-orange-600' : 'text-gray-400'}`}>
                          {batch.exception_pending_count || 0}
                        </span>
                      </td>
                      <td class="px-4 py-3">
                        <span class={`px-2 py-1 rounded-full text-xs font-medium ${statusMap[batch.status]?.color || ''}`}>
                          {statusMap[batch.status]?.text || batch.status}
                        </span>
                      </td>
                      <td class="px-4 py-3 text-sm text-gray-600">{batch.imported_by}</td>
                      <td class="px-4 py-3 text-sm text-gray-500">{new Date(batch.imported_at).toLocaleString()}</td>
                      <td class="px-4 py-3 text-right whitespace-nowrap">
                        <A href={`/batch/${batch.id}`} class="text-blue-600 hover:text-blue-700 text-sm font-medium mr-3">
                          查看详情
                        </A>
                        <Show when={batch.fail_count > 0}>
                          <button
                            onClick={() => handleRetry(batch)}
                            disabled={writeBackLoading()}
                            class="text-purple-600 hover:text-purple-700 text-sm font-medium mr-3 disabled:opacity-50"
                          >
                            重试
                          </button>
                        </Show>
                        <Show when={canWriteBack() && (batch.exception_pending_count || 0) > 0}>
                          <button
                            onClick={() => handleManualWriteBack(batch.id)}
                            disabled={writeBackLoading()}
                            class="text-orange-600 hover:text-orange-700 text-sm font-medium disabled:opacity-50"
                          >
                            回写异常
                          </button>
                        </Show>
                      </td>
                    </tr>
                  )}
                </For>
              </Show>
            </tbody>
          </table>
        </div>
      </div>

      <Show when={showImport()}>
        <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div class="bg-white rounded-2xl p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-lg font-semibold text-gray-900">批量导入</h3>
              <button onClick={() => setShowImport(false)} class="text-gray-400 hover:text-gray-600">✕</button>
            </div>

            <Show when={importResult() !== null}>
                <div class="space-y-4">
                  <div class="p-4 bg-green-50 border border-green-200 rounded-xl">
                    <div class="text-lg font-semibold text-green-800 mb-2">✅ 导入完成</div>
                    <div class="grid grid-cols-4 gap-4 text-center">
                      <div>
                        <div class="text-2xl font-bold text-gray-900">{importResult()!.total_count}</div>
                        <div class="text-sm text-gray-500">总数</div>
                      </div>
                      <div>
                        <div class="text-2xl font-bold text-green-600">{importResult()!.success_count}</div>
                        <div class="text-sm text-green-600">成功</div>
                      </div>
                      <div>
                        <div class="text-2xl font-bold text-red-600">{importResult()!.fail_count}</div>
                        <div class="text-sm text-red-600">失败</div>
                      </div>
                      <div>
                        <div class="text-2xl font-bold text-orange-600">
                          {importResult()!.exception_written_count || 0}
                        </div>
                        <div class="text-sm text-orange-600">异常已回写</div>
                      </div>
                    </div>
                  </div>

                  <Show when={(importResult()!.exception_written_count || 0) > 0}>
                    <div class="p-3 bg-orange-50 border border-orange-200 rounded-lg text-sm text-orange-700 flex items-start gap-2">
                      <span class="text-lg">⚠️</span>
                      <div>
                        <div class="font-medium">异常已自动回写到申请队列</div>
                        <div class="text-xs mt-1 text-orange-600">
                          {importResult()!.exception_written_count} 条失败记录对应的授信申请已被标记为「异常」状态，并转交给商家运营角色处理。可在「授信申请列表」中按状态筛选查看。
                        </div>
                      </div>
                    </div>
                  </Show>

                  <div>
                    <h4 class="font-medium text-gray-900 mb-2">详细结果</h4>
                    <div class="max-h-80 overflow-y-auto border border-gray-200 rounded-lg">
                      <table class="w-full text-sm min-w-[1100px]">
                        <thead class="bg-gray-50 sticky top-0">
                          <tr>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">行号</th>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">申请单号</th>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">离线台账号</th>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">商家</th>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">状态</th>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">校验结果</th>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">差异</th>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">异常回写</th>
                            <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">说明</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-200">
                          <For each={importResult()!.results}>
                            {(r: ImportResultItem) => (
                              <tr class={r.status === 'FAILED' ? 'bg-red-50/40' : ''}>
                                <td class="px-3 py-2">{r.row_index}</td>
                                <td class="px-3 py-2 font-mono text-xs text-gray-600">{r.application_no || '-'}</td>
                                <td class="px-3 py-2 font-mono text-xs text-gray-600">{r.offline_ledger_no || '-'}</td>
                                <td class="px-3 py-2">{r.merchant_name || '-'}</td>
                                <td class="px-3 py-2">
                                  <span class={`font-medium ${r.status === 'SUCCESS' ? 'text-green-600' : 'text-red-600'}`}>
                                    {r.status === 'SUCCESS' ? '成功' : '失败'}
                                  </span>
                                </td>
                                <td class="px-3 py-2">
                                  <Show when={!r.validation_summary_parsed || r.validation_summary_parsed.length === 0}>
                                    <span class="text-xs text-green-600 font-medium">✅ 通过</span>
                                  </Show>
                                  <Show when={r.validation_summary_parsed && r.validation_summary_parsed.length > 0}>
                                    <div class="flex flex-wrap gap-1 max-w-[200px]">
                                      <For each={r.validation_summary_parsed}>
                                        {(c) => (
                                          <span
                                            class="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200"
                                            title={c.message}
                                          >
                                            ❌ {getCheckLabel(c.code)}
                                          </span>
                                        )}
                                      </For>
                                    </div>
                                  </Show>
                                </td>
                                <td class="px-3 py-2">
                                  <Show when={r.diff_result_parsed && r.diff_result_parsed.length > 0}>
                                    <div class="max-w-xs">
                                      <For each={r.diff_result_parsed}>
                                        {(diff: DiffItem) => (
                                          <div class="text-xs mb-0.5">
                                            <span class="text-gray-500">{diff.label}:</span>
                                            <span class="text-red-500 line-through mx-1">{diff.old_value || '(空)'}</span>
                                            <span class="text-gray-400 mx-1">→</span>
                                            <span class="text-green-600">{diff.new_value || '(空)'}</span>
                                          </div>
                                        )}
                                      </For>
                                    </div>
                                  </Show>
                                  <Show when={!r.diff_result_parsed || r.diff_result_parsed.length === 0}>
                                    <span class="text-xs text-gray-400">-</span>
                                  </Show>
                                </td>
                                <td class="px-3 py-2">
                                  <Show when={r.status === 'FAILED'}>
                                    <span class={`text-xs px-2 py-0.5 rounded-full ${
                                      r.exception_written
                                        ? 'bg-green-100 text-green-700'
                                        : 'bg-gray-100 text-gray-500'
                                    }`}>
                                      {r.exception_written ? '已回写' : '未回写'}
                                    </span>
                                  </Show>
                                </td>
                                <td class="px-3 py-2 text-gray-500 max-w-xs truncate">
                                  {r.error_message
                                    ? <span class="text-xs text-red-600">{r.error_code ? `[${r.error_code}] ` : ''}{r.error_message}</span>
                                    : '-'}
                                </td>
                              </tr>
                            )}
                          </For>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div class="flex justify-end gap-2 pt-2">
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
            </Show>

            <Show when={!importResult()}>
              <div class="space-y-4">
                <div class="grid grid-cols-2 gap-4">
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
                      <option value="OFFLINE_IMPORT">线下导入</option>
                    </select>
                  </div>
                  <div>
                    <label class="flex items-start gap-2 p-2.5 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 h-full">
                      <input
                        type="checkbox"
                        checked={writeBackExceptions()}
                        onChange={(e) => setWriteBackExceptions(e.target.checked)}
                        class="mt-0.5 rounded"
                      />
                      <div>
                        <div class="text-sm font-medium text-gray-700">自动回写异常到申请队列</div>
                        <div class="text-xs text-gray-500 mt-0.5">
                          失败记录若能关联到已有申请，自动将该申请标记为「异常」并转交商家运营
                        </div>
                      </div>
                    </label>
                  </div>
                </div>

                <div>
                  <div class="flex items-center justify-between mb-2">
                    <label class="block text-sm font-medium text-gray-700">导入数据</label>
                    <button onClick={addItem} class="text-sm text-blue-600 hover:text-blue-700">
                      + 添加一行
                    </button>
                  </div>
                  <div class="border border-gray-200 rounded-lg overflow-x-auto">
                    <table class="w-full text-sm min-w-[900px]">
                      <thead class="bg-gray-50">
                        <tr>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">商家名称 *</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">离线台账号</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">授信额度</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">账期天数</th>
                          <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">申请单号</th>
                          <th class="px-3 py-2 w-10"></th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-gray-200">
                        <For each={items()}>
                          {(item, index) => (
                            <tr>
                              <td class="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.merchant_name}
                                  onInput={(e) => updateItem(index(), 'merchant_name', e.target.value)}
                                  class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                  placeholder="商家名称"
                                />
                              </td>
                              <td class="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.offline_ledger_no || ''}
                                  onInput={(e) => updateItem(index(), 'offline_ledger_no', e.target.value)}
                                  class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                  placeholder="LZ-XXXX"
                                />
                              </td>
                              <td class="px-3 py-2">
                                <input
                                  type="number"
                                  value={item.credit_limit || 0}
                                  onInput={(e) => updateItem(index(), 'credit_limit', Number(e.target.value))}
                                  class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                />
                              </td>
                              <td class="px-3 py-2">
                                <input
                                  type="number"
                                  value={item.account_period_days || 0}
                                  onInput={(e) => updateItem(index(), 'account_period_days', Number(e.target.value))}
                                  class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                />
                              </td>
                              <td class="px-3 py-2">
                                <input
                                  type="text"
                                  value={item.application_no || ''}
                                  onInput={(e) => updateItem(index(), 'application_no', e.target.value)}
                                  class="w-full px-2 py-1 border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                  placeholder="选填"
                                />
                              </td>
                              <td class="px-3 py-2">
                                <button
                                  onClick={() => removeItem(index())}
                                  class="text-red-400 hover:text-red-600"
                                >
                                  ✕
                                </button>
                              </td>
                            </tr>
                          )}
                        </For>
                      </tbody>
                    </table>
                  </div>
                </div>

                <div class="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-700">
                  <div class="font-medium mb-1">⚠️ 校验规则（7项拦截）</div>
                  <ul class="list-disc list-inside text-xs space-y-0.5">
                    <li>商家名称为必填项</li>
                    <li>重复申请单号 → 禁止重复回填拦截</li>
                    <li>线上申请不能线下回填，线下申请不能线上覆盖 → 线上线下冲突拦截</li>
                    <li>已被其他批次导入 → 覆盖请求拦截</li>
                    <li>导入失败可关联到申请的：按设置自动回写异常队列</li>
                    <li>更新已有申请时会记录字段差异（可在结果中查看）</li>
                    <li>所有操作均记入审计日志，永久可追溯</li>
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
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
};

export default Batch;
