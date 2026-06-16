import { ReplenishmentOrder, STATUS_LABELS, STATUS_COLORS } from "../utils/types.ts";
import { formatDate, formatCurrency } from "../utils/api.ts";

interface OrderListProps {
  orders: ReplenishmentOrder[];
  onViewDetail: (order: ReplenishmentOrder) => void;
}

export default function OrderList({ orders, onViewDetail }: OrderListProps) {
  if (orders.length === 0) {
    return (
      <div class="bg-white rounded-lg shadow-sm p-12 text-center">
        <div class="text-gray-400 text-6xl mb-4">📋</div>
        <p class="text-gray-500">暂无补货计划单数据</p>
      </div>
    );
  }

  return (
    <div class="bg-white rounded-lg shadow-sm overflow-hidden">
      <table class="min-w-full divide-y divide-gray-200">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">补货计划单号</th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">批次号</th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">来源</th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">海外仓</th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">数量</th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">金额</th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
            <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">创建时间</th>
            <th class="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
          </tr>
        </thead>
        <tbody class="bg-white divide-y divide-gray-200">
          {orders.map((order) => (
            <tr key={order.id} class="hover:bg-gray-50">
              <td class="px-6 py-4 whitespace-nowrap">
                <span class="font-medium text-primary-600">{order.order_no}</span>
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {order.batch_no || "-"}
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {order.source}
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {order.overseas_warehouse}
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                {order.total_quantity || 0}
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-medium">
                {formatCurrency(order.total_amount)}
              </td>
              <td class="px-6 py-4 whitespace-nowrap">
                <span class={`px-2 py-1 text-xs font-medium rounded-full ${STATUS_COLORS[order.status]}`}>
                  {STATUS_LABELS[order.status]}
                </span>
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                {formatDate(order.created_at)}
              </td>
              <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                <button
                  onClick={() => onViewDetail(order)}
                  class="text-primary-600 hover:text-primary-900"
                >
                  查看详情
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
