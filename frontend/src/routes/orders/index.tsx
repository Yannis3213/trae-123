import { component$, useSignal, useVisibleTask$, $ } from '@builder.io/qwik';
import { Link } from '@builder.io/qwik-city';
import { useAuth } from '../../stores/auth-store';
import { apiGet, apiPost } from '../../utils/api';
import {
  STATUS_LABELS,
  STATUS_COLORS,
  WARNING_LABELS,
  WARNING_COLORS,
  WARNING_DOT_COLORS,
  type OrderStatus,
  type WarningLevel,
} from '../../utils/constants';

interface Order {
  id: string;
  orderNo: string;
  projectName: string;
  hazardDescription: string;
  status: OrderStatus;
  dueDate: string;
  assigneeId: string;
  assigneeName: string;
  evidence: string[];
  correctionNote: string;
  exceptionReason: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

interface PageData {
  items: Order[];
  total: number;
  page: number;
  pageSize: number;
}

interface BatchResultItem {
  orderId: string;
  success: boolean;
  reason?: string;
}

function calcWarningLevel(dueDate: string): WarningLevel {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  const diff = due.getTime() - now.getTime();
  const days = diff / (1000 * 60 * 60 * 24);
  if (days < 0) return 'overdue';
  if (days <= 3) return 'approaching';
  return 'normal';
}

const BATCH_ACTIONS: Record<string, { label: string; action: string }[]> = {
  clerk: [{ label: '提交整改', action: 'correct' }],
  supervisor: [
    { label: '处理', action: 'process' },
    { label: '核验', action: 'inspect' },
  ],
  manager: [
    { label: '复核', action: 'review' },
    { label: '确认', action: 'confirm' },
  ],
};

export default component$(() => {
  const auth = useAuth();

  const orders = useSignal<Order[]>([]);
  const total = useSignal(0);
  const page = useSignal(1);
  const pageSize = 10;
  const loading = useSignal(false);
  const error = useSignal('');
  const keyword = useSignal('');
  const statusFilter = useSignal('');
  const warningFilter = useSignal('');
  const selectedIds = useSignal<Set<string>>(new Set());
  const selectAll = useSignal(false);
  const batchLoading = useSignal(false);
  const batchResults = useSignal<BatchResultItem[] | null>(null);

  const role = auth.role;

  const fetchData = $(async () => {
    loading.value = true;
    error.value = '';
    try {
      const params = new URLSearchParams();
      if (statusFilter.value) params.set('status', statusFilter.value);
      if (warningFilter.value) params.set('warningLevel', warningFilter.value);
      if (keyword.value.trim()) params.set('keyword', keyword.value.trim());
      params.set('page', String(page.value));
      params.set('pageSize', String(pageSize));
      const res = await apiGet<PageData>(`/orders?${params.toString()}`, auth.token);
      orders.value = res.data.items;
      total.value = res.data.total;
      selectedIds.value = new Set();
      selectAll.value = false;
    } catch (e: any) {
      error.value = e.message || '加载数据失败';
    } finally {
      loading.value = false;
    }
  });

  useVisibleTask$(() => {
    fetchData();
  });

  const totalPages = Math.ceil(total.value / pageSize) || 1;

  const handlePageChange = $((p: number) => {
    if (p < 1 || p > totalPages) return;
    page.value = p;
    fetchData();
  });

  const handleSearch = $(() => {
    page.value = 1;
    fetchData();
  });

  const handleFilterChange = $(() => {
    page.value = 1;
    fetchData();
  });

  const toggleSelect = $((id: string) => {
    const next = new Set(selectedIds.value);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    selectedIds.value = next;
    selectAll.value = orders.value.length > 0 && orders.value.every((o) => next.has(o.id));
  });

  const toggleSelectAll = $(() => {
    if (selectAll.value) {
      selectedIds.value = new Set();
      selectAll.value = false;
    } else {
      const next = new Set(orders.value.map((o) => o.id));
      selectedIds.value = next;
      selectAll.value = true;
    }
  });

  const handleBatchAction = $(async (action: string) => {
    if (selectedIds.value.size === 0) return;
    batchLoading.value = true;
    batchResults.value = null;
    const ids = Array.from(selectedIds.value);
    const versions: Record<string, number> = {};
    for (const id of ids) {
      const order = orders.value.find((o) => o.id === id);
      if (order) {
        versions[id] = order.version;
      }
    }
    try {
      const res = await apiPost<{ results: BatchResultItem[]; successCount: number; failCount: number }>('/orders/batch', auth.token, {
        orderIds: ids,
        action,
        payload: {},
        versions,
      });
      batchResults.value = res.data.results;
      selectedIds.value = new Set();
      selectAll.value = false;
      fetchData();
    } catch (e: any) {
      batchResults.value = ids.map((id) => {
        const order = orders.value.find((o) => o.id === id);
        return { orderId: id, success: false, reason: e.message || '操作失败' };
      });
    } finally {
      batchLoading.value = false;
    }
  });

  const closeBatchResults = $(() => {
    batchResults.value = null;
  });

  const pageNumbers = (() => {
    const pages: number[] = [];
    const start = Math.max(1, page.value - 2);
    const end = Math.min(totalPages, page.value + 2);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  })();

  const availableActions = role ? BATCH_ACTIONS[role] || [] : [];

  return (
    <div class="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div class="mx-auto max-w-7xl">
        <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 class="text-2xl font-bold text-[#1e293b]">安全整改通知单</h1>
          {role === 'clerk' && (
            <Link
              href="/orders/new"
              class="inline-flex items-center rounded-lg bg-[#d97706] px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-[#b45309] transition-colors"
            >
              <svg class="mr-1.5 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
              </svg>
              新建整改单
            </Link>
          )}
        </div>

        <div class="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            placeholder="搜索项目名称或隐患描述..."
            value={keyword.value}
            onInput$={(e) => {
              keyword.value = (e.target as HTMLInputElement).value;
            }}
            onKeyDown$={(e) => {
              if (e.key === 'Enter') handleSearch();
            }}
            class="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm shadow-sm focus:border-[#d97706] focus:outline-none focus:ring-1 focus:ring-[#d97706]"
          />
          <select
            value={statusFilter.value}
            onChange$={(e) => {
              statusFilter.value = (e.target as HTMLSelectElement).value;
              handleFilterChange();
            }}
            class="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-[#d97706] focus:outline-none focus:ring-1 focus:ring-[#d97706]"
          >
            <option value="">全部状态</option>
            {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <select
            value={warningFilter.value}
            onChange$={(e) => {
              warningFilter.value = (e.target as HTMLSelectElement).value;
              handleFilterChange();
            }}
            class="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-[#d97706] focus:outline-none focus:ring-1 focus:ring-[#d97706]"
          >
            <option value="">全部预警</option>
            {(Object.keys(WARNING_LABELS) as WarningLevel[]).map((w) => (
              <option key={w} value={w}>
                {WARNING_LABELS[w]}
              </option>
            ))}
          </select>
          <button
            onClick$={handleSearch}
            class="rounded-lg bg-[#1e293b] px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-gray-800 transition-colors"
          >
            搜索
          </button>
        </div>

        {selectedIds.value.size > 0 && (
          <div class="mb-4 flex items-center gap-3 rounded-lg bg-[#1e293b] px-4 py-3 text-white shadow-md">
            <span class="text-sm font-medium">
              已选择 {selectedIds.value.size} 项
            </span>
            <div class="flex gap-2">
              {availableActions.map((a) => (
                <button
                  key={a.action}
                  onClick$={() => handleBatchAction(a.action)}
                  disabled={batchLoading.value}
                  class="rounded-md bg-[#d97706] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#b45309] disabled:opacity-50 transition-colors"
                >
                  {batchLoading.value ? '处理中...' : a.label}
                </button>
              ))}
            </div>
            <button
              onClick$={() => {
                selectedIds.value = new Set();
                selectAll.value = false;
              }}
              class="ml-auto text-xs text-gray-300 hover:text-white transition-colors"
            >
              取消选择
            </button>
          </div>
        )}

        {error.value && (
          <div class="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error.value}
          </div>
        )}

        <div class="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-gray-200 bg-gray-50">
                <th class="w-10 px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    checked={selectAll.value}
                    onChange$={toggleSelectAll}
                    class="h-4 w-4 rounded border-gray-300 text-[#d97706] focus:ring-[#d97706]"
                  />
                </th>
                <th class="px-4 py-3 text-left font-semibold text-[#1e293b]">单号</th>
                <th class="px-4 py-3 text-left font-semibold text-[#1e293b]">项目名称</th>
                <th class="hidden px-4 py-3 text-left font-semibold text-[#1e293b] md:table-cell">隐患描述</th>
                <th class="px-4 py-3 text-left font-semibold text-[#1e293b]">状态</th>
                <th class="px-4 py-3 text-left font-semibold text-[#1e293b]">到期日</th>
                <th class="hidden px-4 py-3 text-left font-semibold text-[#1e293b] sm:table-cell">负责人</th>
                <th class="px-4 py-3 text-left font-semibold text-[#1e293b]">预警</th>
                <th class="px-4 py-3 text-left font-semibold text-[#1e293b]">操作</th>
              </tr>
            </thead>
            <tbody>
              {loading.value ? (
                <tr>
                  <td colSpan={9} class="px-4 py-16 text-center text-gray-400">
                    <div class="flex items-center justify-center gap-2">
                      <svg class="h-5 w-5 animate-spin" viewBox="0 0 24 24" fill="none">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      加载中...
                    </div>
                  </td>
                </tr>
              ) : orders.value.length === 0 ? (
                <tr>
                  <td colSpan={9} class="px-4 py-16 text-center text-gray-400">
                    暂无数据
                  </td>
                </tr>
              ) : (
                orders.value.map((order, idx) => {
                  const wl = calcWarningLevel(order.dueDate);
                  return (
                    <tr
                      key={order.id}
                      class={`border-b border-gray-100 transition-colors hover:bg-amber-50/40 ${
                        idx % 2 === 1 ? 'bg-gray-50/50' : ''
                      }`}
                    >
                      <td class="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.value.has(order.id)}
                          onChange$={() => toggleSelect(order.id)}
                          class="h-4 w-4 rounded border-gray-300 text-[#d97706] focus:ring-[#d97706]"
                        />
                      </td>
                      <td class="px-4 py-3">
                        <Link
                          href={`/orders/${order.id}`}
                          class="font-medium text-[#d97706] hover:underline"
                        >
                          {order.orderNo}
                        </Link>
                      </td>
                      <td class="max-w-[200px] truncate px-4 py-3 text-[#1e293b]">
                        {order.projectName}
                      </td>
                      <td class="hidden max-w-[240px] truncate px-4 py-3 text-gray-600 md:table-cell">
                        {order.hazardDescription}
                      </td>
                      <td class="px-4 py-3">
                        <span
                          class={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[order.status]}`}
                        >
                          {STATUS_LABELS[order.status]}
                        </span>
                      </td>
                      <td class="whitespace-nowrap px-4 py-3 text-gray-600">
                        {order.dueDate}
                      </td>
                      <td class="hidden whitespace-nowrap px-4 py-3 text-gray-600 sm:table-cell">
                        {order.assigneeName}
                      </td>
                      <td class="px-4 py-3">
                        <span class="inline-flex items-center gap-1.5">
                          <span class={`inline-block h-2 w-2 rounded-full ${WARNING_DOT_COLORS[wl]}`} />
                          <span
                            class={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${WARNING_COLORS[wl]}`}
                          >
                            {WARNING_LABELS[wl]}
                          </span>
                        </span>
                      </td>
                      <td class="px-4 py-3">
                        <Link
                          href={`/orders/${order.id}`}
                          class="text-[#d97706] hover:underline"
                        >
                          查看
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {total.value > 0 && (
          <div class="mt-4 flex items-center justify-between">
            <p class="text-sm text-gray-500">
              共 {total.value} 条记录，第 {page.value}/{totalPages} 页
            </p>
            <div class="flex items-center gap-1">
              <button
                onClick$={() => handlePageChange(page.value - 1)}
                disabled={page.value <= 1}
                class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                上一页
              </button>
              {pageNumbers.map((p) => (
                <button
                  key={p}
                  onClick$={() => handlePageChange(p)}
                  class={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
                    p === page.value
                      ? 'border-[#d97706] bg-[#d97706] text-white'
                      : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                onClick$={() => handlePageChange(page.value + 1)}
                disabled={page.value >= totalPages}
                class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>

      {batchResults.value && (
        <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick$={closeBatchResults}>
          <div
            class="mx-4 max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-2xl"
            onClick$={(e) => e.stopPropagation()}
          >
            <div class="mb-4 flex items-center justify-between">
              <h2 class="text-lg font-bold text-[#1e293b]">批量操作结果</h2>
              <button onClick$={closeBatchResults} class="text-gray-400 hover:text-gray-600">
                <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div class="space-y-2">
              {batchResults.value.map((r, i) => {
                const matchedOrder = orders.value.find((o) => o.id === r.orderId);
                const displayNo = matchedOrder?.orderNo || r.orderId;
                return (
                  <div
                    key={i}
                    class={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${
                      r.success
                        ? 'border-green-200 bg-green-50 text-green-700'
                        : 'border-red-200 bg-red-50 text-red-700'
                    }`}
                  >
                    <span class="font-medium">{displayNo}</span>
                    <span>{r.success ? '成功' : (r.reason || '操作失败')}</span>
                  </div>
                );
              })}
            </div>
            <button
              onClick$={closeBatchResults}
              class="mt-4 w-full rounded-lg bg-[#1e293b] py-2 text-sm font-medium text-white hover:bg-gray-800 transition-colors"
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
