import { createSignal, createEffect, type Component, For, Show } from 'solid-js';
import { useParams, useNavigate, A } from '@solidjs/router';
import { ordersApi } from '../services/api';
import type { AuditLog } from '../types/audit';
import { RoleLabels } from '../types/auth';
import { formatDate } from '../utils/format';
import EmptyState from '../components/EmptyState';

const AuditTrail: Component = () => {
  const params = useParams();
  const navigate = useNavigate();

  const [logs, setLogs] = createSignal<AuditLog[]>([]);
  const [loading, setLoading] = createSignal(false);
  const isOrderDetail = !!params.id;
  const orderId = () => Number(params.id);

  const loadData = async () => {
    setLoading(true);
    try {
      if (isOrderDetail) {
        const data = await ordersApi.getAuditLogs(orderId());
        setLogs(data);
      }
    } catch (err) {
      console.error('加载审计日志失败:', err);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadData();
  });

  const getActionColor = (action: string) => {
    if (action.includes('创建') || action.includes('提交')) return 'bg-blue-100 text-blue-700';
    if (action.includes('核验') || action.includes('复核')) return 'bg-yellow-100 text-yellow-700';
    if (action.includes('通过') || action.includes('归档')) return 'bg-green-100 text-green-700';
    if (action.includes('退回')) return 'bg-red-100 text-red-700';
    if (action.includes('编辑') || action.includes('上传')) return 'bg-purple-100 text-purple-700';
    return 'bg-gray-100 text-gray-700';
  };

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
            <h1 class="text-xl font-semibold text-gray-900">
              {isOrderDetail ? '单据审计轨迹' : '审计轨迹'}
            </h1>
            {isOrderDetail && (
              <p class="text-sm text-gray-500 mt-1">单据 ID: {params.id}</p>
            )}
          </div>
        </div>
      </div>

      <div class="bg-white rounded-lg shadow-sm border border-gray-200">
        <div class="px-6 py-4 border-b border-gray-200">
          <h3 class="text-lg font-medium text-gray-900">操作记录</h3>
        </div>

        <Show when={loading()}>
          <div class="flex items-center justify-center py-12">
            <svg class="animate-spin h-8 w-8 text-blue-600" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          </div>
        </Show>

        <Show when={!loading() && logs().length === 0}>
          <EmptyState icon="search" title="暂无操作记录" description="还没有任何操作记录" />
        </Show>

        <Show when={!loading() && logs().length > 0}>
          <div class="flow-root">
            <ul class="-mb-8 p-6">
              <For each={logs()}>
                {(log, index) => (
                  <li>
                    <div class="relative pb-8">
                    {index() < logs().length - 1 && (
                      <span
                        class="absolute top-4 left-4 -ml-px h-full w-0.5 bg-gray-200"
                        aria-hidden="true"
                      ></span>
                    )}
                    <div class="relative flex space-x-3">
                      <div>
                        <span class="h-8 w-8 rounded-full bg-gray-100 ring-8 ring-white flex items-center justify-center">
                          <svg class="h-4 w-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                          </svg>
                        </span>
                      </div>
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center space-x-2">
                          <span class="text-sm font-medium text-gray-900">{log.operator}</span>
                          <span class="text-xs text-gray-500">
                            {RoleLabels[log.operator_role]}
                          </span>
                          <span class={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${getActionColor(log.action)}`}>
                            {log.action}
                          </span>
                        </div>
                        <div class="mt-1 text-xs text-gray-500">
                          {formatDate(log.created_at)}
                          <span class="mx-2">·</span>
                          IP: {log.ip}
                        </div>
                        {!isOrderDetail && (
                          <div class="mt-1">
                            <A href={`/orders/${log.order_id}`} class="text-xs text-blue-600 hover:text-blue-700">
                              查看单据
                            </A>
                          </div>
                        )}
                        {log.detail && (
                          <div class="mt-2 text-sm text-gray-600 bg-gray-50 p-2 rounded">
                            {log.detail}
                          </div>
                        )}
                      </div>
                    </div>
                    </div>
                  </li>
                )}
              </For>
            </ul>
          </div>
        </Show>
      </div>
    </div>
  );
};

export default AuditTrail;
