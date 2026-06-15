import { createSignal, createEffect, type Component } from 'solid-js';
import { A, useNavigate } from '@solidjs/router';
import { useAuth } from '../contexts/AuthContext';
import { ordersApi } from '../services/api';
import type { AdjustmentOrder, OrderListParams, OrderStatus } from '../types/order';
import { OrderStatusLabels, SourceTypeLabels } from '../types/order';
import StatusBadge from '../components/StatusBadge';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import Button from '../components/Button';
import { formatDate } from '../utils/format';
import { canCreate } from '../utils/permissions';

interface OrderListProps {
  filterStatus?: OrderStatus | '';
}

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

      <div class="bg-white rounded-lg shadow-sm border border-gray-200">
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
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
                  <td colspan="9" class="px-6 py-12 text-center text-gray-500">
                    <svg class="animate-spin h-8 w-8 mx-auto text-blue-600" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <p class="mt-2 text-sm">加载中...</p>
                  </td>
                </tr>
              ) : orders().length === 0 ? (
                <tr>
                  <td colspan="9">
                    <EmptyState icon="search" title="暂无数据" description="没有找到符合条件的单据" />
                  </td>
                </tr>
              ) : (
                orders().map((order) => (
                  <tr key={order.id} class="hover:bg-gray-50">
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
                ))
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
    </div>
  );
};

export default OrderList;
