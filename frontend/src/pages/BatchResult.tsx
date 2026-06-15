import { createSignal, createEffect, type Component, For, Show } from 'solid-js';
import { useParams, useNavigate, A } from '@solidjs/router';
import { batchApi } from '../services/api';
import type { BatchImportResult, BatchProcessResponse } from '../types/batch';
import EmptyState from '../components/EmptyState';

const BatchResult: Component = () => {
  const params = useParams();
  const navigate = useNavigate();

  const [results, setResults] = createSignal<BatchProcessResponse | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [filter, setFilter] = createSignal<'all' | 'success' | 'failed'>('all');

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await batchApi.getResults(params.batchId);
      setResults(data);
    } catch (err) {
      console.error('加载批量结果失败:', err);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    if (params.batchId) {
      loadData();
    }
  });

  const filteredResults = () => {
    const all = results()?.results || [];
    if (filter() === 'all') return all;
    return all.filter(r => r.status === filter());
  };

  const successRate = () => {
    const r = results();
    if (!r || r.total === 0) return 0;
    return ((r.success / r.total) * 100).toFixed(1);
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
            <p class="text-sm text-gray-500 mt-1">批次号：{params.batchId}</p>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
        <div class="grid grid-cols-4 gap-4">
          <div class="text-center p-4 bg-gray-50 rounded-lg">
            <p class="text-3xl font-bold text-gray-900">{results()?.total || 0}</p>
            <p class="text-sm text-gray-500 mt-1">总条数</p>
          </div>
          <div class="text-center p-4 bg-green-50 rounded-lg">
            <p class="text-3xl font-bold text-green-600">{results()?.success || 0}</p>
            <p class="text-sm text-gray-500 mt-1">成功</p>
          </div>
          <div class="text-center p-4 bg-red-50 rounded-lg">
            <p class="text-3xl font-bold text-red-600">{results()?.failed || 0}</p>
            <p class="text-sm text-gray-500 mt-1">失败</p>
          </div>
          <div class="text-center p-4 bg-blue-50 rounded-lg">
            <p class="text-3xl font-bold text-blue-600">{successRate()}%</p>
            <p class="text-sm text-gray-500 mt-1">成功率</p>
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

        <div class="divide-y divide-gray-200">
          <Show when={filteredResults().length > 0} fallback={
            <EmptyState icon="search" title="暂无数据" description="没有符合筛选条件的记录" />
          }>
            <For each={filteredResults()}>
              {(result) => (
                <div class="p-4 hover:bg-gray-50">
                  <div class="flex items-start justify-between">
                    <div class="flex items-start space-x-3">
                      <div class={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center
                        ${result.status === 'success' ? 'bg-green-100' : 'bg-red-100'}
                      `}>
                        {result.status === 'success' ? (
                          <svg class="h-5 w-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                          </svg>
                        ) : (
                          <svg class="h-5 w-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        )}
                      </div>
                      <div>
                        <div class="flex items-center space-x-2">
                          <span class="text-sm font-medium text-gray-900">第 {result.row_index} 行</span>
                          <span class={`text-xs px-2 py-0.5 rounded-full
                            ${result.status === 'success'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-red-100 text-red-700'
                            }
                          `}>
                            {result.status === 'success' ? '成功' : '失败'}
                          </span>
                        </div>
                        <Show when={result.order_no}>
                          <p class="text-sm text-blue-600 mt-1">
                            <A href={`/orders/${result.id}`}>{result.order_no}</A>
                          </p>
                        </Show>
                        <Show when={result.error_message}>
                          <p class="text-sm text-red-600 mt-1">{result.error_message}</p>
                        </Show>
                        <p class="text-xs text-gray-500 mt-2">
                          标题：{(result.data as any).title || '-'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </For>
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
    </div>
  );
};

export default BatchResult;
