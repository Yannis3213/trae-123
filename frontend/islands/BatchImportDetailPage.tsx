import { useState, useEffect } from "preact/hooks";
import {
  BatchImportResult,
  STATUS_LABELS,
  STATUS_COLORS,
  OrderStatus,
  UserInfo,
} from "../utils/types.ts";
import { apiRequest, formatDate, formatCurrency } from "../utils/api.ts";
import PageLayout from "../components/PageLayout.tsx";

interface BatchImportDetailPageProps {
  batchId: number;
}

export default function BatchImportDetailPage({ batchId }: BatchImportDetailPageProps) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [result, setResult] = useState<BatchImportResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
      loadDetail();
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
      return;
    }
  }, [batchId]);

  const loadDetail = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<BatchImportResult>(
        `/replenishment-orders/batch-imports/${batchId}`
      );
      if (response.code === 0 && response.data) {
        setResult(response.data);
      } else {
        setError(response.message || "加载失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = (e: Event) => {
    e.preventDefault();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  const handleViewOrder = (orderId: number) => {
    window.location.href = `/orders/${orderId}`;
  };

  if (!user) {
    return (
      <div class="min-h-screen bg-gray-50 flex items-center justify-center">
        <div class="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <PageLayout user={user} currentPage="batch-imports" onLogout={handleLogout}>
      {loading ? (
        <div class="bg-white rounded-lg shadow-sm p-12 text-center text-gray-500">
          加载中...
        </div>
      ) : error ? (
        <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
          <button onClick={loadDetail} class="ml-4 text-sm underline hover:no-underline">
            重试
          </button>
        </div>
      ) : result ? (
        <div>
          <div class="mb-6">
            <a
              href="/batch-imports"
              class="text-sm text-primary-600 hover:text-primary-800"
            >
              ← 返回列表
            </a>
            <h2 class="text-2xl font-bold text-gray-900 mt-2">批量导入详情</h2>
            <p class="text-gray-500 mt-1">批次号: {result.batch.batch_no}</p>
          </div>

          <div
            class={`rounded-lg shadow-sm p-6 mb-6 ${
              result.batch.failed_count > 0
                ? "bg-yellow-50 border border-yellow-200"
                : "bg-green-50 border border-green-200"
            }`}
          >
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label class="block text-sm font-medium opacity-80">总计</label>
                <p class="text-2xl font-bold mt-1">{result.batch.total_count}</p>
              </div>
              <div>
                <label class="block text-sm font-medium text-green-700">成功</label>
                <p class="text-2xl font-bold mt-1 text-green-600">
                  {result.batch.success_count}
                </p>
              </div>
              <div>
                <label class="block text-sm font-medium text-red-700">失败</label>
                <p class="text-2xl font-bold mt-1 text-red-600">
                  {result.batch.failed_count}
                </p>
              </div>
              <div>
                <label class="block text-sm font-medium text-orange-700">重复拦截</label>
                <p class="text-2xl font-bold mt-1 text-orange-600">
                  {result.batch.duplicate_count}
                </p>
              </div>
            </div>
            <div class="mt-4 pt-4 border-t border-yellow-200 text-sm">
              <p>
                <span class="text-gray-600">来源:</span> {result.batch.source} |{" "}
                <span class="text-gray-600">文件名:</span> {result.batch.file_name} |{" "}
                <span class="text-gray-600">导入时间:</span>{" "}
                {formatDate(result.batch.imported_at)}
              </p>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div class="bg-white rounded-lg shadow-sm p-6 mb-6">
              <h3 class="text-lg font-semibold text-gray-900 mb-4">❌ 错误详情</h3>
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-gray-200">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        行号
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        补货计划单号
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        错误码
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        错误信息
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        字段
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        值
                      </th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-200">
                    {result.errors.map((err) => (
                      <tr key={err.id}>
                        <td class="px-4 py-3 text-sm text-gray-900">{err.row_number}</td>
                        <td class="px-4 py-3 text-sm font-mono text-gray-500">
                          {err.order_no || "-"}
                        </td>
                        <td class="px-4 py-3 text-sm font-mono text-red-600">
                          {err.error_code}
                        </td>
                        <td class="px-4 py-3 text-sm text-red-600">
                          {err.error_message}
                          {err.error_code === "4003" && err.field_value && (
                            <span class="ml-1 text-orange-600">
                              （重复单号: {err.field_value}）
                            </span>
                          )}
                        </td>
                        <td class="px-4 py-3 text-sm text-gray-500">
                          {err.field_name || "-"}
                        </td>
                        <td class="px-4 py-3 text-sm font-mono text-gray-500">
                          {err.error_code !== "4003" ? (err.field_value || "-") : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result.success_orders.length > 0 && (
            <div class="bg-white rounded-lg shadow-sm p-6">
              <h3 class="text-lg font-semibold text-gray-900 mb-4">
                ✅ 成功导入的补货计划单
              </h3>
              <div class="overflow-x-auto">
                <table class="min-w-full divide-y divide-gray-200">
                  <thead class="bg-gray-50">
                    <tr>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        补货计划单号
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        来源
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        海外仓
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        数量
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        金额
                      </th>
                      <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                        状态
                      </th>
                      <th class="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-gray-200">
                    {result.success_orders.map((order) => (
                      <tr key={order.id} class="hover:bg-gray-50">
                        <td class="px-4 py-3">
                          <span class="font-medium text-primary-600">{order.order_no}</span>
                        </td>
                        <td class="px-4 py-3 text-sm text-gray-500">{order.source}</td>
                        <td class="px-4 py-3 text-sm text-gray-500">
                          {order.overseas_warehouse}
                        </td>
                        <td class="px-4 py-3 text-sm text-gray-900">
                          {order.total_quantity || 0}
                        </td>
                        <td class="px-4 py-3 text-sm font-medium text-gray-900">
                          {formatCurrency(order.total_amount)}
                        </td>
                        <td class="px-4 py-3">
                          <span
                            class={`px-2 py-1 text-xs font-medium rounded-full ${
                              STATUS_COLORS[order.status as OrderStatus] ||
                              "bg-gray-100 text-gray-800"
                            }`}
                          >
                            {STATUS_LABELS[order.status as OrderStatus] || order.status}
                          </span>
                        </td>
                        <td class="px-4 py-3 text-right text-sm font-medium">
                          <button
                            onClick={() => handleViewOrder(order.id)}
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
            </div>
          )}
        </div>
      ) : null}
    </PageLayout>
  );
}
