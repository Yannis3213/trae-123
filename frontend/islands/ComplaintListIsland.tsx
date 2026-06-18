// 退货入库单列表 island：筛选、统计、列表
import { useEffect, useState } from "preact/hooks";
import {
  apiRequest,
  OrderStatistics,
  ReturnOrder,
  STATUS_COLORS,
  TYPE_COLORS,
} from "../utils/api.ts";
import AppLayout from "./AppLayout.tsx";
import ProtectedRoute from "./ProtectedRoute.tsx";

export default function ComplaintListIsland() {
  const [orders, setOrders] = useState<ReturnOrder[]>([]);
  const [stats, setStats] = useState<OrderStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [keyword, setKeyword] = useState<string>("");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [ordersRes, statsRes] = await Promise.all([
        apiRequest<ReturnOrder[]>("/api/orders/"),
        apiRequest<OrderStatistics>("/api/orders/statistics"),
      ]);
      setOrders(ordersRes.data);
      setStats(statsRes.data);
    } catch (err: any) {
      setError(err.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  const filtered = orders.filter((o) => {
    if (statusFilter && o.status !== statusFilter) return false;
    if (typeFilter && o.order_type !== typeFilter) return false;
    if (keyword) {
      const kw = keyword.toLowerCase();
      return (
        o.order_no.toLowerCase().includes(kw) ||
        o.customer_name.toLowerCase().includes(kw) ||
        o.product_name.toLowerCase().includes(kw) ||
        o.product_sku.toLowerCase().includes(kw)
      );
    }
    return true;
  });

  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <span>📦</span>
            退货入库单队列
          </h1>
          <p className="text-gray-500 mt-1">
            按责任链分配的待处理单据列表
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-6">
            {error}
          </div>
        )}

        {stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-5 text-white shadow-md">
              <div className="text-sm opacity-90">当前处理中</div>
              <div className="text-3xl font-bold mt-1">{stats.total}</div>
            </div>
            {Object.entries(stats.by_status).map(([status, count]) => (
              <div
                key={status}
                className="bg-white rounded-xl p-5 shadow-sm border border-gray-100"
              >
                <div className="text-sm text-gray-500">{status}</div>
                <div className="text-2xl font-bold text-gray-900 mt-1">
                  {count}
                </div>
              </div>
            ))}
          </div>
        )}

        {stats && (
          <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100 mb-6">
            <h3 className="font-semibold text-gray-800 mb-3">按单据类型统计</h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {Object.entries(stats.by_type).map(([type, count]) => (
                <div
                  key={type}
                  className={`rounded-lg px-3 py-2 text-center border ${
                    (TYPE_COLORS as any)[type] || "bg-gray-50 text-gray-700 border-gray-200"
                  }`}
                >
                  <div className="text-xs font-medium">{type}</div>
                  <div className="text-xl font-bold mt-0.5">{count}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 mb-6">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={statusFilter}
              onInput={(e) => setStatusFilter((e.target as HTMLSelectElement).value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">全部状态</option>
              <option value="待分派">待分派</option>
              <option value="已转办">已转办</option>
              <option value="已回访">已回访</option>
            </select>
            <select
              value={typeFilter}
              onInput={(e) => setTypeFilter((e.target as HTMLSelectElement).value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">全部类型</option>
              <option value="正常">正常</option>
              <option value="缺材料">缺材料</option>
              <option value="逾期">逾期</option>
              <option value="退回补正">退回补正</option>
              <option value="状态冲突">状态冲突</option>
            </select>
            <input
              type="text"
              placeholder="搜索单号/客户/产品/SKU..."
              value={keyword}
              onInput={(e) => setKeyword((e.target as HTMLInputElement).value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 w-64"
            />
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-gray-500">加载中...</div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-gray-500">
              暂无符合条件的单据
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      单据号
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      客户
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                      产品
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-20">
                      数量
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-28">
                      类型
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-28">
                      状态
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-40">
                      创建时间
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase w-24">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((o) => (
                    <tr key={o.id} className="hover:bg-gray-50 transition">
                      <td className="px-4 py-3">
                        <span className="font-mono text-sm font-medium text-gray-900">
                          {o.order_no}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">
                        {o.customer_name}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">
                        <div className="font-medium">{o.product_name}</div>
                        <div className="text-xs text-gray-500 font-mono">
                          {o.product_sku}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">
                        {o.quantity}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                            (TYPE_COLORS as any)[o.order_type] ||
                            "bg-gray-100 text-gray-700 border-gray-200"
                          }`}
                        >
                          {o.order_type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                            STATUS_COLORS[o.status]
                          }`}
                        >
                          {o.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-500">
                        {new Date(o.created_at).toLocaleString("zh-CN")}
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={`/complaints/${o.id}`}
                          className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                        >
                          详情 →
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}
