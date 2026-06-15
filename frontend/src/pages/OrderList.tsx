import { createSignal, createEffect, type Component, Show, For } from 'solid-js';
import { A, useNavigate } from '@solidjs/router';
import { useAuth } from '../contexts/AuthContext';
import { ordersApi, batchApi } from '../services/api';
import type { AdjustmentOrder, OrderListParams, OrderStatus, ExceptionType } from '../types/order';
import { OrderStatusLabels, SourceTypeLabels, ExceptionTypeLabels } from '../types/order';
import type { BatchProcessResult, BatchProcessItem } from '../types/batch';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import Button from '../components/Button';
import Modal from '../components/Modal';
import ExceptionTag from '../components/ExceptionTag';
import { formatDate } from '../utils/format';
import { canCreate } from '../utils/permissions';
import type { UserRole } from '../types/auth';

interface OrderListProps {
  filterStatus?: OrderStatus | '';
}

type BatchAction = 'submit' | 'review' | 'return' | 'recheck';

const OrderList: Component<OrderListProps> = (props) => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [orders, setOrders] = createSignal<AdjustmentOrder[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [page, setPage] = createSignal(1);
  const [pageSize] = createSignal(10);
  const [total, setTotal] = createSignal(0);
  const [statusFilter, setStatusFilter] = createSignal<OrderStatus | ''>(props.filterStatus || '');
  const [keyword, setKeyword] = createSignal('');

  const [selectedIds, setSelectedIds] = createSignal<Set<number>>(new Set());
  const [showReturnModal, setShowReturnModal] = createSignal(false);
  const [returnType, setReturnType] = createSignal<ExceptionType>('material');
  const [returnReason, setReturnReason] = createSignal('');
  const [returnDetail, setReturnDetail] = createSignal('');
  const [showResultModal, setShowResultModal] = createSignal(false);
  const [batchResults, setBatchResults] = createSignal<BatchProcessResult[]>([]);
  const [batchProcessing, setBatchProcessing] = createSignal(false);
  const [currentBatchAction, setCurrentBatchAction] = createSignal<BatchAction | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const params: OrderListParams = {
        page: page(),
        page_size: pageSize(),
      };
      if (statusFilter()) params.status = statusFilter() as OrderStatus;
      if (keyword()) params.keyword = keyword();

      const response = await ordersApi.list(params);
      setOrders(response.list);
      setTotal(response.total);
      setSelectedIds(new Set());
    } catch (err) {
      console.error('加载订单列表失败:', err);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadData();
  });

  createEffect(() => {
    if (props.filterStatus !== undefined) {
      setStatusFilter(props.filterStatus || '');
      setPage(1);
    }
  });

  const handleSearch = () => {
    setPage(1);
    loadData();
  };

  const handleReset = () => {
    setStatusFilter('');
    setKeyword('');
    setPage(1);
  };

  const statusOptions: (OrderStatus | '')[] = [
    '',
    'draft',
    'submitted',
    'reviewing',
    'returned',
    'resubmitted',
    'rechecking',
    'archived',
  ];

  const toggleSelect = (id: number) => {
    const newSet = new Set(selectedIds());
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedIds(newSet);
  };

  const toggleSelectAll = () => {
    const eligibleOrders = getEligibleOrdersForCurrentRole();
    const eligibleIds = eligibleOrders.map(o => o.id);
    const currentSelected = selectedIds();
    const allSelected = eligibleIds.length > 0 && eligibleIds.every(id => currentSelected.has(id));

    if (allSelected) {
      const newSet = new Set(currentSelected);
      eligibleIds.forEach(id => newSet.delete(id));
      setSelectedIds(newSet);
    } else {
      const newSet = new Set(currentSelected);
      eligibleIds.forEach(id => newSet.add(id));
      setSelectedIds(newSet);
    }
  };

  const isAllSelected = (): boolean => {
    const eligibleOrders = getEligibleOrdersForCurrentRole();
    const eligibleIds = eligibleOrders.map(o => o.id);
    const currentSelected = selectedIds();
    return eligibleIds.length > 0 && eligibleIds.every(id => currentSelected.has(id));
  };

  const isIndeterminate = (): boolean => {
    const eligibleOrders = getEligibleOrdersForCurrentRole();
    const eligibleIds = eligibleOrders.map(o => o.id);
    const currentSelected = selectedIds();
    const selectedCount = eligibleIds.filter(id => currentSelected.has(id)).length;
    return selectedCount > 0 && selectedCount < eligibleIds.length;
  };

  const getEligibleOrdersForCurrentRole = (): AdjustmentOrder[] => {
    const role = user()?.role;
    if (!role) return [];
    return orders().filter(o => isOrderEligible(o, role));
  };

  const isOrderEligible = (order: AdjustmentOrder, role: UserRole): boolean => {
    if (role === 'warehouse_keeper') {
      return order.status === 'draft';
    }
    if (role === 'warehouse_supervisor') {
      return ['submitted', 'resubmitted', 'reviewing'].includes(order.status);
    }
    if (role === 'operation_manager') {
      return order.status === 'rechecking';
    }
    return false;
  };

  const canBatchSubmit = (): boolean => {
    return user()?.role === 'warehouse_keeper' && selectedIds().size > 0;
  };

  const canBatchReview = (): boolean => {
    return user()?.role === 'warehouse_supervisor' && selectedIds().size > 0;
  };

  const canBatchReturn = (): boolean => {
    return user()?.role === 'warehouse_supervisor' && selectedIds().size > 0;
  };

  const canBatchRecheck = (): boolean => {
    return user()?.role === 'operation_manager' && selectedIds().size > 0;
  };

  const getSelectedOrders = (): AdjustmentOrder[] => {
    const ids = selectedIds();
    return orders().filter(o => ids.has(o.id));
  };

  const buildBatchItems = (action: BatchAction): BatchProcessItem[] => {
    const selectedOrders = getSelectedOrders();
    return selectedOrders.map(order => ({
      id: order.id,
      version: order.version,
      action,
    }));
  };

  const handleBatchSubmit = async () => {
    setCurrentBatchAction('submit');
    const items = buildBatchItems('submit').filter(item => {
      const order = orders().find(o => o.id === item.id);
      return order?.status === 'draft';
    });
    if (items.length === 0) {
      alert('请选择状态为"待提交"的单据');
      return;
    }
    await executeBatchAction(items);
  };

  const handleBatchReview = async () => {
    setCurrentBatchAction('review');
    const items = buildBatchItems('review').filter(item => {
      const order = orders().find(o => o.id === item.id);
      return order && ['submitted', 'resubmitted', 'reviewing'].includes(order.status);
    });
    if (items.length === 0) {
      alert('请选择状态为"已提交、重新提交、核验中"的单据');
      return;
    }
    await executeBatchAction(items);
  };

  const handleBatchReturnClick = () => {
    setCurrentBatchAction('return');
    const items = buildBatchItems('return').filter(item => {
      const order = orders().find(o => o.id === item.id);
      return order && ['submitted', 'resubmitted', 'reviewing'].includes(order.status);
    });
    if (items.length === 0) {
      alert('请选择状态为"已提交、重新提交、核验中"的单据');
      return;
    }
    setReturnType('material');
    setReturnReason('');
    setReturnDetail('');
    setShowReturnModal(true);
  };

  const handleBatchReturn = async () => {
    if (!returnReason()) {
      alert('请填写退回原因');
      return;
    }
    const items = buildBatchItems('return').filter(item => {
      const order = orders().find(o => o.id === item.id);
      return order && ['submitted', 'resubmitted', 'reviewing'].includes(order.status);
    }).map(item => ({
      ...item,
      reason_type: returnType(),
      reason: returnReason(),
      detail: returnDetail() || undefined,
    }));
    setShowReturnModal(false);
    await executeBatchAction(items);
  };

  const handleBatchRecheck = async () => {
    setCurrentBatchAction('recheck');
    const items = buildBatchItems('recheck').filter(item => {
      const order = orders().find(o => o.id === item.id);
      return order?.status === 'rechecking';
    });
    if (items.length === 0) {
      alert('请选择状态为"复核中"的单据');
      return;
    }
    await executeBatchAction(items);
  };

  const executeBatchAction = async (items: BatchProcessItem[]) => {
    setBatchProcessing(true);
    try {
      const results = await batchApi.process({ items });
      setBatchResults(results);
      setShowResultModal(true);
      setSelectedIds(new Set());
      await loadData();
    } catch (err) {
      alert('批量操作失败：' + err);
    } finally {
      setBatchProcessing(false);
    }
  };

  const getBatchActionLabel = (action: BatchAction | null): string => {
    const labels: Record<BatchAction, string> = {
      submit: '批量提交',
      review: '批量核验',
      return: '批量退回',
      recheck: '批量复核',
    };
    return action ? labels[action] : '批量操作';
  };

  const successCount = (): number => batchResults().filter(r => r.success).length;
  const failCount = (): number => batchResults().filter(r => !r.success).length;
  const failedResults = (): BatchProcessResult[] => batchResults().filter(r => !r.success);

  return (
    <div class="space-y-6">
      <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div class="flex flex-wrap items-end gap-4">
          <div class="flex-1 min-w-48">
            <label class="block text-sm font-medium text-gray-700 mb-1">状态筛选</label>
            <select
              value={statusFilter()}
              onChange={(e) => setStatusFilter(e.target.value as OrderStatus | '')}
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
            >
              <option value="">全部状态</option>
              {statusOptions.filter(s => s !== '').map(s => (
                <option value={s}>{OrderStatusLabels[s as OrderStatus]}</option>
              ))}
            </select>
          </div>
          <div class="flex-1 min-w-64">
            <label class="block text-sm font-medium text-gray-700 mb-1">关键词搜索</label>
            <div class="relative">
              <input
                type="text"
                value={keyword()}
                onInput={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                placeholder="输入单号、标题、SKU搜索"
                class="w-full px-3 py-2 pl-10 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
              />
              <svg class="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </div>
          <div class="flex items-center space-x-2">
            <Button onClick={handleSearch} size="sm">搜索</Button>
            <Button variant="secondary" onClick={handleReset} size="sm">重置</Button>
          </div>
          {canCreate(user()?.role) && (
            <div class="ml-auto">
              <Button onClick={() => navigate('/orders/new')}>
                <svg class="h-4 w-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                </svg>
                新建调整单
              </Button>
            </div>
          )}
        </div>
      </div>

      <Show when={selectedIds().size > 0}>
        <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex items-center space-x-2">
              <span class="inline-flex items-center justify-center h-6 w-6 rounded-full bg-blue-600 text-white text-xs font-medium">
                {selectedIds().size}
              </span>
              <span class="text-sm font-medium text-blue-900">已选 {selectedIds().size} 条</span>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              {canBatchSubmit() && (
                <Button size="sm" onClick={handleBatchSubmit} loading={batchProcessing()}>
                  批量提交
                </Button>
              )}
              {canBatchReview() && (
                <Button size="sm" onClick={handleBatchReview} loading={batchProcessing()}>
                  批量核验
                </Button>
              )}
              {canBatchReturn() && (
                <Button size="sm" variant="danger" onClick={handleBatchReturnClick} loading={batchProcessing()}>
                  批量退回
                </Button>
              )}
              {canBatchRecheck() && (
                <Button size="sm" onClick={handleBatchRecheck} loading={batchProcessing()}>
                  批量复核
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
                取消选择
              </Button>
            </div>
          </div>
        </div>
      </Show>

      <div class="bg-white rounded-lg shadow-sm border border-gray-200">
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-12">
                  <Show when={getEligibleOrdersForCurrentRole().length > 0}>
                    <input
                      type="checkbox"
                      checked={isAllSelected()}
                      ref={(el) => {
                        if (el) el.indeterminate = isIndeterminate();
                      }}
                      onChange={toggleSelectAll}
                      class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    />
                  </Show>
                </th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">单据编号</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">标题</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">SKU</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">调整数量</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">来源类型</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">创建人</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">更新时间</th>
                <th class="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody class="bg-white divide-y divide-gray-200">
              {loading() ? (
                <tr>
                  <td colspan="10" class="px-6 py-12 text-center text-gray-500">
                    <svg class="animate-spin h-8 w-8 mx-auto text-blue-600" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <p class="mt-2 text-sm">加载中...</p>
                  </td>
                </tr>
              ) : orders().length === 0 ? (
                <tr>
                  <td colspan="10">
                    <EmptyState icon="search" title="暂无数据" description="没有找到符合条件的单据" />
                  </td>
                </tr>
              ) : (
                <For each={orders()}>
                  {(order) => {
                    const role = user()?.role;
                    const eligible = role ? isOrderEligible(order, role) : false;
                    const isSelected = selectedIds().has(order.id);
                    return (
                      <tr
                        key={order.id}
                        class={`hover:bg-gray-50 ${isSelected ? 'bg-blue-50' : ''}`}
                      >
                        <td class="px-6 py-4 whitespace-nowrap">
                          <Show when={eligible}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(order.id)}
                              class="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                            />
                          </Show>
                        </td>
                        <td class="px-6 py-4 whitespace-nowrap">
                          <A href={`/orders/${order.id}`} class="text-blue-600 hover:text-blue-700 font-medium">
                            {order.order_no}
                          </A>
                        </td>
                        <td class="px-6 py-4">
                          <p class="text-sm font-medium text-gray-900">{order.title}</p>
                        </td>
                        <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-600">{order.sku}</td>
                        <td class="px-6 py-4 whitespace-nowrap text-sm">
                          <span class={order.quantity > 0 ? 'text-green-600' : order.quantity < 0 ? 'text-red-600' : 'text-gray-900'}>
                            {order.quantity > 0 ? '+' : ''}{order.quantity}
                          </span>
                        </td>
                        <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                          {SourceTypeLabels[order.source_type] || order.source_type}
                        </td>
                        <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{order.created_by}</td>
                        <td class="px-6 py-4 whitespace-nowrap">
                          <StatusBadge status={order.status} size="sm" />
                        </td>
                        <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                          {formatDate(order.updated_at)}
                        </td>
                        <td class="px-6 py-4 whitespace-nowrap text-right text-sm">
                          <A href={`/orders/${order.id}`} class="text-blue-600 hover:text-blue-700 font-medium mr-4">
                            办理
                          </A>
                          {['draft', 'returned'].includes(order.status) && canCreate(user()?.role) && (
                            <A href={`/orders/${order.id}/edit`} class="text-green-600 hover:text-green-700">
                              编辑
                            </A>
                          )}
                        </td>
                      </tr>
                    );
                  }}
                </For>
              )}
            </tbody>
          </table>
        </div>

        {total() > 0 && (
          <Pagination
            current={page()}
            pageSize={pageSize()}
            total={total()}
            onChange={(p) => {
              setPage(p);
              loadData();
            }}
          />
        )}
      </div>

      <Modal open={showReturnModal()} onClose={() => setShowReturnModal(false)} title="批量退回" width="max-w-md">
        <div class="space-y-4">
          <div class="bg-blue-50 border border-blue-200 rounded-md p-3">
            <p class="text-sm text-blue-800">
              将对已选中的 <span class="font-medium">{selectedIds().size}</span> 条单据执行批量退回操作
            </p>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              异常类型 <span class="text-red-500">*</span>
            </label>
            <div class="grid grid-cols-2 gap-2">
              {(Object.keys(ExceptionTypeLabels) as ExceptionType[]).map((type) => (
                <button
                  type="button"
                  onClick={() => setReturnType(type)}
                  class={`px-3 py-2 text-sm rounded-md border transition-colors
                    ${returnType() === type
                      ? 'bg-blue-50 border-blue-500 text-blue-700'
                      : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }
                  `}
                >
                  {ExceptionTypeLabels[type]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              退回原因 <span class="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={returnReason()}
              onInput={(e) => setReturnReason(e.target.value)}
              placeholder="请输入退回原因"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-2">
              详细说明
            </label>
            <textarea
              value={returnDetail()}
              onInput={(e) => setReturnDetail(e.target.value)}
              rows={3}
              placeholder="请输入详细说明（可选）"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
          </div>
        </div>
        <div class="mt-6 flex justify-end space-x-2">
          <Button variant="secondary" onClick={() => setShowReturnModal(false)}>
            取消
          </Button>
          <Button variant="danger" onClick={handleBatchReturn} loading={batchProcessing()} disabled={!returnReason()}>
            确认退回
          </Button>
        </div>
      </Modal>

      <Modal open={showResultModal()} onClose={() => setShowResultModal(false)} title={`${getBatchActionLabel(currentBatchAction())}结果`} width="max-w-lg">
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <div class="text-center p-4 bg-green-50 rounded-lg">
              <p class="text-3xl font-bold text-green-600">{successCount()}</p>
              <p class="text-sm text-gray-600 mt-1">成功</p>
            </div>
            <div class="text-center p-4 bg-red-50 rounded-lg">
              <p class="text-3xl font-bold text-red-600">{failCount()}</p>
              <p class="text-sm text-gray-600 mt-1">失败</p>
            </div>
          </div>
          <Show when={failedResults().length > 0}>
            <div>
              <h4 class="text-sm font-medium text-gray-900 mb-2">失败详情：</h4>
              <div class="max-h-80 overflow-y-auto">
                <table class="min-w-full divide-y divide-gray-200">
                  <thead class="bg-gray-50 sticky top-0">
                    <tr>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">单据ID</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">单据编号</th>
                      <th class="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">失败原因</th>
                      <th class="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
                    </tr>
                  </thead>
                  <tbody class="bg-white divide-y divide-gray-200">
                    <For each={failedResults()}>
                      {(result) => {
                        const order = orders().find(o => o.id === result.id);
                        const displayOrderId = result.order_id && result.order_id > 0 ? result.order_id : result.id;
                        return (
                          <tr class="bg-red-50">
                            <td class="px-3 py-3 whitespace-nowrap text-sm text-gray-900 font-medium">
                              {displayOrderId}
                            </td>
                            <td class="px-3 py-3 whitespace-nowrap">
                              <A
                                href={`/orders/${displayOrderId}`}
                                class="text-blue-600 hover:text-blue-700 text-sm font-medium"
                              >
                                {order?.order_no || `#${displayOrderId}`}
                              </A>
                            </td>
                            <td class="px-3 py-3">
                              <div class="flex items-start flex-wrap gap-y-1">
                                <ExceptionTag message={result.message} />
                                <span class="text-sm text-red-600">{result.message}</span>
                              </div>
                            </td>
                            <td class="px-3 py-3 whitespace-nowrap text-right text-sm">
                              <A
                                href={`/orders/${displayOrderId}`}
                                class="inline-flex items-center px-2.5 py-1 text-xs font-medium text-blue-600 bg-blue-50 rounded hover:bg-blue-100 transition-colors"
                              >
                                查看单据
                              </A>
                            </td>
                          </tr>
                        );
                      }}
                    </For>
                  </tbody>
                </table>
              </div>
            </div>
          </Show>
        </div>
        <div class="mt-6 flex justify-end">
          <Button onClick={() => setShowResultModal(false)}>
            确定
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default OrderList;
