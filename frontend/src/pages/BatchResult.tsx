import { createSignal, createEffect, type Component, For, Show } from 'solid-js';
import { useParams, useNavigate, A } from '@solidjs/router';
import { batchApi } from '../services/api';
import type { BatchResultsResponse, ImportResult, BatchRetryResponse } from '../types/batch';
import EmptyState from '../components/EmptyState';
import Button from '../components/Button';
import ExceptionTag from '../components/ExceptionTag';
import { formatDate } from '../utils/format';

const BatchResult: Component = () => {
  const params = useParams();
  const navigate = useNavigate();

  const [results, setResults] = createSignal<BatchResultsResponse | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [filter, setFilter] = createSignal<'all' | 'success' | 'failed'>('all');
  const [retrying, setRetrying] = createSignal(false);

  const batchNo = () => params.batchId || params.batch_no || '';

  const loadData = async () => {
    if (!batchNo()) return;

    setLoading(true);
    try {
      const data = await batchApi.getResults(batchNo());
      setResults(data);
    } catch (err) {
      console.error('加载批量结果失败:', err);
      alert('加载批量结果失败：' + err);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (batchNo()) {
      loadData();
    }
  });

  const filteredResults = (): ImportResult[] => {
    const all = results()?.results || [];
    if (filter() === 'all') return all;
    if (filter() === 'success') return all.filter(r => r.success);
    return all.filter(r => !r.success);
  };

  const successCount = () => results()?.batch.success_count || 0;
  const failCount = () => results()?.batch.fail_count || 0;
  const totalCount = () => results()?.batch.total_count || 0;

  const successRate = () => {
    const total = totalCount();
    if (total === 0) return '0';
    return ((successCount() / total) * 100).toFixed(1);
  };

  const handleRetryFailed = async () => {
    const failedItems = results()?.results.filter(r => !r.success) || [];
    if (failedItems.length === 0) {
      alert('没有失败的条目需要重试');
      return;
    }

    if (!confirm(`确定要重试 ${failedItems.length} 条失败的记录吗？`)) {
      return;
    }

    setRetrying(true);
    try {
      const retryResult: BatchRetryResponse = await batchApi.retry(batchNo());
      await loadData();
      alert(`重试完成：成功 ${retryResult.success_count} 条，失败 ${retryResult.fail_count} 条`);
    } catch (err) {
      alert('重试失败：' + err);
    } finally {
      setRetrying(false);
    }
  };

  if (loading()) {
    return (
      <div class="flex items-center justify-center py-20">
        <svg class="animate-spin h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
      </div>
    );
  }

  return (
    <div class="max-w-4xl mx-auto">
      <div class="flex items-center justify-between mb-6">
        <div class="flex items-center space-x-4">
          <button
            onClick={() => navigate(-1)}
            class="p-2 rounded-lg hover:bg-gray-100 text-gray-600"
          >
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <h1 class="text-xl font-semibold text-gray-900">批量导入结果</h1>
            <p class="text-sm text-gray-500 mt-1">批次号：{batchNo()}</p>
          </div>
        </div>
        <Show when={failCount() > 0}>
          <Button variant="secondary" onClick={handleRetryFailed} loading={retrying()}>
            重试失败项
          </Button>
        </Show>
      </div>

      <Show when={results()}>
        <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
          <h3 class="text-lg font-medium text-gray-900 mb-4">批次信息</h3>
          <div class="grid grid-cols-4 gap-4">
            <div class="text-center p-4 bg-gray-50 rounded-lg">
              <p class="text-3xl font-bold text-gray-900">{totalCount()}</p>
              <p class="text-sm text-gray-500 mt-1">总条数</p>
            </div>
            <div class="text-center p-4 bg-green-50 rounded-lg">
              <p class="text-3xl font-bold text-green-600">{successCount()}</p>
              <p class="text-sm text-gray-500 mt-1">成功</p>
            </div>
            <div class="text-center p-4 bg-red-50 rounded-lg">
              <p class="text-3xl font-bold text-red-600">{failCount()}</p>
              <p class="text-sm text-gray-500 mt-1">失败</p>
            </div>
            <div class="text-center p-4 bg-blue-50 rounded-lg">
              <p class="text-3xl font-bold text-blue-600">{successRate()}%</p>
              <p class="text-sm text-gray-500 mt-1">成功率</p>
            </div>
          </div>
          <div class="mt-4 pt-4 border-t border-gray-200 grid grid-cols-3 gap-4 text-sm">
            <div>
              <span class="text-gray-500">文件名：</span>
              <span class="text-gray-900">{results()!.batch.file_name || '-'}</span>
            </div>
            <div>
              <span class="text-gray-500">导入人：</span>
              <span class="text-gray-900">{results()!.batch.imported_by || '-'}</span>
            </div>
            <div>
              <span class="text-gray-500">导入时间：</span>
              <span class="text-gray-900">{formatDate(results()!.batch.imported_at)}</span>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-lg shadow-sm border border-gray-200">
          <div class="px-6 py-4 border-b border-gray-200">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-medium text-gray-900">处理详情</h3>
              <div class="flex items-center space-x-2">
                <button
                  onClick={() => setFilter('all')}
                  class={`px-3 py-1.5 text-sm rounded-md transition-colors
                    ${filter() === 'all'
                      ? 'bg-blue-100 text-blue-700'
                      : 'text-gray-600 hover:bg-gray-100'
                    }
                  `}
                >
                  全部
                </button>
                <button
                  onClick={() => setFilter('success')}
                  class={`px-3 py-1.5 text-sm rounded-md transition-colors
                    ${filter() === 'success'
                      ? 'bg-green-100 text-green-700'
                      : 'text-gray-600 hover:bg-gray-100'
                    }
                  `}
                >
                  成功
                </button>
                <button
                  onClick={() => setFilter('failed')}
                  class={`px-3 py-1.5 text-sm rounded-md transition-colors
                    ${filter() === 'failed'
                      ? 'bg-red-100 text-red-700'
                      : 'text-gray-600 hover:bg-gray-100'
                    }
                  `}
                >
                  失败
                </button>
              </div>
            </div>
          </div>

          <div class="overflow-x-auto">
            <Show when={filteredResults().length > 0} fallback={
              <EmptyState icon="search" title="暂无数据" description="没有符合筛选条件的记录" />
            }>
              <table class="min-w-full divide-y divide-gray-200">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">行号</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">单据编号</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">关联单据ID</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">标题</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">SKU</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">数量</th>
                    <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">消息</th>
                    <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
                  </tr>
                </thead>
                <tbody class="bg-white divide-y divide-gray-200">
                  <For each={filteredResults()}>
                    {(result) => (
                      <tr class={!result.success ? 'bg-red-50' : 'hover:bg-gray-50'}>
                        <td class="px-4 py-4 whitespace-nowrap text-sm text-gray-900">
                          第 {result.row_index} 行
                        </td>
                        <td class="px-4 py-4 whitespace-nowrap">
                          <span class={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium
                            ${result.success
                              ? 'bg-green-100 text-green-700'
                              : 'bg-red-100 text-red-700'
                            }
                          `}>
                            {result.success ? '成功' : '失败'}
                          </span>
                        </td>
                        <td class="px-4 py-4 whitespace-nowrap">
                          <Show when={result.order_no} fallback={<span class="text-gray-400 text-sm">-</span>}>
                            <A
                              href={`/orders/${result.order_id > 0 ? result.order_id : result.id}`}
                              class="text-blue-600 hover:text-blue-700 text-sm font-medium"
                            >
                              {result.order_no}
                            </A>
                          </Show>
                        </td>
                        <td class="px-4 py-4 whitespace-nowrap text-sm">
                          <Show when={result.order_id > 0} fallback={<span class="text-gray-400">-</span>}>
                            <span class="text-gray-900 font-medium">{result.order_id}</span>
                          </Show>
                        </td>
                        <td class="px-4 py-4">
                          <p class="text-sm text-gray-900 max-w-xs truncate">{result.title}</p>
                        </td>
                        <td class="px-4 py-4 whitespace-nowrap text-sm text-gray-600">
                          {result.sku}
                        </td>
                        <td class="px-4 py-4 whitespace-nowrap text-sm">
                          <span class={result.quantity > 0 ? 'text-green-600' : result.quantity < 0 ? 'text-red-600' : 'text-gray-900'}>
                            {result.quantity > 0 ? '+' : ''}{result.quantity}
                          </span>
                        </td>
                        <td class="px-4 py-4">
                          <Show when={!result.success && result.message}>
                            <div class="flex items-start flex-wrap">
                              <ExceptionTag message={result.message} />
                              <p class="text-sm text-red-600">{result.message}</p>
                            </div>
                          </Show>
                          <Show when={result.success && result.message}>
                            <p class="text-sm text-green-600">{result.message}</p>
                          </Show>
                        </td>
                        <td class="px-4 py-4 whitespace-nowrap text-right text-sm">
                          <Show when={result.order_id > 0}>
                            <A
                              href={`/orders/${result.order_id}`}
                              class="inline-flex items-center px-3 py-1.5 text-sm font-medium text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors"
                            >
                              查看单据
                            </A>
                          </Show>
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </Show>
          </div>
        </div>

        <div class="mt-6 flex justify-between items-center">
          <button
            onClick={() => navigate('/batch-import')}
            class="text-blue-600 hover:text-blue-700 text-sm"
          >
            继续导入
          </button>
          <button
            onClick={() => navigate('/orders')}
            class="text-sm text-gray-600 hover:text-gray-900"
          >
            返回列表
          </button>
        </div>
      </Show>
    </div>
  );
};

export default BatchResult;
