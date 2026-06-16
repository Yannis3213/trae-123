import { useState, useEffect } from "preact/hooks";
import {
  ReplenishmentOrder,
  PaginatedResponse,
  BatchImportResult,
  UserInfo,
  STATUS_LABELS,
  STATUS_COLORS,
  OrderStatus,
} from "../utils/types.ts";
import { apiRequest, formatCurrency, formatDate } from "../utils/api.ts";
import PageLayout from "../components/PageLayout.tsx";
import OrderList from "../components/OrderList.tsx";
import BatchImportForm from "./BatchImportForm.tsx";

interface OrderListPageProps {
  currentPage: string;
  pageTitle: string;
  pageDescription: string;
  showImport?: boolean;
  statusFilter?: OrderStatus[];
}

export default function OrderListPage({
  currentPage,
  pageTitle,
  pageDescription,
  showImport = false,
  statusFilter,
}: OrderListPageProps) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [orders, setOrders] = useState<ReplenishmentOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchOrderNo, setSearchOrderNo] = useState("");
  const [searchBatchNo, setSearchBatchNo] = useState("");
  const [status, setStatus] = useState("");
  const [importResult, setImportResult] = useState<BatchImportResult | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    const token = localStorage.getItem("token");

    if (!token || !userStr) {
      window.location.href = "/login";
      return;
    }

    try {
      const userData = JSON.parse(userStr);
      setUser(userData);
      loadOrders();
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
      return;
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadOrders();
    }
  }, [page, status]);

  const loadOrders = async () => {
    setLoading(true);
    setError("");
    try {
      const queryParams = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });

      if (searchOrderNo) {
        queryParams.append("order_no", searchOrderNo);
      }
      if (searchBatchNo) {
        queryParams.append("batch_no", searchBatchNo);
      }
      if (status) {
        queryParams.append("status", status);
      }

      const response = await apiRequest<PaginatedResponse<ReplenishmentOrder>>(
        `/replenishment-orders?${queryParams.toString()}`
      );

      if (response.code === 0 && response.data) {
        let filteredOrders = response.data.data;
        if (statusFilter && statusFilter.length > 0) {
          filteredOrders = filteredOrders.filter((o) =>
            statusFilter.includes(o.status as OrderStatus)
          );
        }
        setOrders(filteredOrders);
        setTotal(response.data.total);
      } else {
        setError(response.message || "加载失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e: Event) => {
    e.preventDefault();
    setPage(1);
    loadOrders();
  };

  const handleViewDetail = (order: ReplenishmentOrder) => {
    window.location.href = `/orders/${order.id}`;
  };

  const handleImportSuccess = (result: BatchImportResult) => {
    setImportResult(result);
    loadOrders();
  };

  const handleLogout = (e: Event) => {
    e.preventDefault();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  const totalPages = Math.ceil(total / pageSize);

  if (!user) {
    return (
      <div class="min-h-screen bg-gray-50 flex items-center justify-center">
        <div class="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <PageLayout user={user} currentPage={currentPage} onLogout={handleLogout}>
      <div class="mb-6">
        <h2 class="text-2xl font-bold text-gray-900">{pageTitle}</h2>
        <p class="text-gray-500 mt-1">{pageDescription}</p>
      </div>

      {showImport && (
        <div class="mb-6">
          <BatchImportForm onSuccess={handleImportSuccess} />
        </div>
      )}

      {importResult && (
        <div class="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h4 class="font-medium text-blue-900 mb-2">批量导入结果</h4>
          <div class="grid grid-cols-4 gap-4 text-sm">
            <div>
              <span class="text-gray-600">总数：</span>
              <span class="font-medium">{importResult.batch.total_count}</span>
            </div>
            <div>
              <span class="text-gray-600">成功：</span>
              <span class="font-medium text-green-600">{importResult.batch.success_count}</span>
            </div>
            <div>
              <span class="text-gray-600">失败：</span>
              <span class="font-medium text-red-600">{importResult.batch.failed_count}</span>
            </div>
            <div>
              <span class="text-gray-600">重复：</span>
              <span class="font-medium text-yellow-600">{importResult.batch.duplicate_count}</span>
            </div>
          </div>
          <a
            href={`/batch-imports/${importResult.batch.id}`}
            class="text-sm text-blue-600 hover:underline mt-2 inline-block"
          >
            查看详情 →
          </a>
        </div>
      )}

      {error && (
        <div class="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      <div class="bg-white rounded-lg shadow-sm p-4 mb-4">
        <form onSubmit={handleSearch} class="flex flex-wrap gap-4">
          <div class="flex-1 min-w-[200px]">
            <label class="block text-sm font-medium text-gray-700 mb-1">补货计划单号</label>
            <input
              type="text"
              value={searchOrderNo}
              onInput={(e) => setSearchOrderNo((e.target as HTMLInputElement).value)}
              placeholder="输入单号搜索"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <div class="flex-1 min-w-[200px]">
            <label class="block text-sm font-medium text-gray-700 mb-1">批次号</label>
            <input
              type="text"
              value={searchBatchNo}
              onInput={(e) => setSearchBatchNo((e.target as HTMLInputElement).value)}
              placeholder="输入批次号搜索"
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
          <div class="w-40">
            <label class="block text-sm font-medium text-gray-700 mb-1">状态</label>
            <select
              value={status}
              onChange={(e) => {
                setStatus((e.target as HTMLSelectElement).value);
                setPage(1);
              }}
              class="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            >
              <option value="">全部状态</option>
              <option value="draft">待提交</option>
              <option value="submitted">待审核</option>
              <option value="returned">已退回</option>
              <option value="corrected">已补正</option>
              <option value="approved">审核通过</option>
              <option value="reviewed">已复核</option>
              <option value="archived">已归档</option>
            </select>
          </div>
          <div class="flex items-end">
            <button
              type="submit"
              class="px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              搜索
            </button>
          </div>
        </form>
      </div>

      {loading ? (
        <div class="bg-white rounded-lg shadow-sm p-12 text-center text-gray-500">
          加载中...
        </div>
      ) : orders.length === 0 ? (
        <div class="bg-white rounded-lg shadow-sm p-12 text-center text-gray-500">
          暂无数据
        </div>
      ) : (
        <>
          <div class="bg-white rounded-lg shadow-sm overflow-hidden">
            <table class="min-w-full divide-y divide-gray-200">
              <thead class="bg-gray-50">
                <tr>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    补货计划单号
                  </th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    批次号
                  </th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    海外仓
                  </th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    数量
                  </th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    金额
                  </th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    状态
                  </th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    创建时间
                  </th>
                  <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody class="bg-white divide-y divide-gray-200">
                {orders.map((order) => (
                  <tr key={order.id} class="hover:bg-gray-50">
                    <td class="px-6 py-4 whitespace-nowrap text-sm font-medium text-primary-600">
                      {order.order_no}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.batch_no || "-"}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {order.overseas_warehouse}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {order.total_quantity || 0}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {formatCurrency(order.total_amount || 0)}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap">
                      <span
                        class={`px-2 py-1 text-xs font-medium rounded-full ${
                          STATUS_COLORS[order.status as OrderStatus] || "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {STATUS_LABELS[order.status as OrderStatus] || order.status}
                      </span>
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDate(order.created_at)}
                    </td>
                    <td class="px-6 py-4 whitespace-nowrap text-sm">
                      <button
                        onClick={() => handleViewDetail(order)}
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

          {totalPages > 1 && (
            <div class="mt-4 flex items-center justify-between">
              <div class="text-sm text-gray-500">
                共 {total} 条，第 {page} / {totalPages} 页
              </div>
              <div class="flex gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  class="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                >
                  上一页
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  class="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                >
                  下一页
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </PageLayout>
  );
}
