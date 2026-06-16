import { useNavigate } from "@remix-run/react";
import type { Order } from "~/utils/api";
import StatusBadge from "./StatusBadge";

interface OrderTableProps {
  orders: Order[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export default function OrderTable({ orders, total, page, pageSize, onPageChange }: OrderTableProps) {
  const navigate = useNavigate();
  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">单号</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">配送日期</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">路线</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">司机</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">出发温度</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">到达温度</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">温度达标</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">团长站点</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">签收状态</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">异常类型</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">当前处理人</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">版本号</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={13} className="px-4 py-8 text-center text-gray-400">
                  暂无数据
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr
                  key={order.id}
                  onClick={() => navigate(`/orders/${order.id}`)}
                  className="hover:bg-blue-50 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 text-sm text-blue-600 font-medium">{order.order_no}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{order.delivery_date}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{order.route_name}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{order.driver_name}</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{order.departure_temp}°C</td>
                  <td className="px-4 py-3 text-sm text-gray-700">{order.arrival_temp}°C</td>
                  <td className="px-4 py-3 text-sm">
                    {order.temperature_ok ? (
                      <span className="text-green-600">✓</span>
                    ) : (
                      <span className="text-red-600">✗</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700">{order.station_name}</td>
                  <td className="px-4 py-3 text-sm">
                    <StatusBadge status={order.sign_status} type="sign" />
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {order.exception_type && order.exception_type !== "无" ? (
                      <StatusBadge status={order.exception_type} type="exception" />
                    ) : (
                      <span className="text-sm text-gray-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <StatusBadge status={order.status} />
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-700">{order.current_handler}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">v{order.version}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
          <span className="text-sm text-gray-500">
            共 {total} 条记录，第 {page}/{totalPages} 页
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="px-3 py-1.5 text-sm border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              上一页
            </button>
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="px-3 py-1.5 text-sm border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
            >
              下一页
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
