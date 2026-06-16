import { useState, useEffect } from "preact/hooks";
import { apiRequest } from "../utils/api.ts";
import { ReplenishmentOrder, PaginatedResponse, OrderQueryParams, BatchImportResult } from "../utils/types.ts";
import OrderList from "../components/OrderList.tsx";
import BatchImportForm from "./BatchImportForm.tsx";

interface OrderListPageProps {
  userRole: string;
  showImport?: boolean;
  statusFilter?: string[];
}

export default function OrderListPage({ userRole, showImport = false, statusFilter }: OrderListPageProps) {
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

  useEffect(() => {
    loadOrders();
  }, [page, status]);

  const loadOrders = async () => {
    setLoading(true);
    setError("");
    try {
      const params: OrderQueryParams = {
        page,
        page_size: pageSize,
        order_no: searchOrderNo || undefined,
        batch_no: searchBatchNo || undefined,
        status: status || undefined,
      };

      const queryString = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
          queryString.append(key, String(value));
        }
      });

      const response = await apiRequest<PaginatedResponse<ReplenishmentOrder>>(
        `/replenishment-orders?${queryString.toString()}`
      );

      if (response.code === 0 && response.data) {
        let filteredOrders = response.data.data;
        if (statusFilter && statusFilter.length > 0) {
          filteredOrders = filteredOrders.filter((o) => statusFilter.includes(o.status));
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

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      {showImport && userRole === "clerk" && (
        <BatchImportForm onSuccess={handleImportSuccess} />
      )}

      {importResult && (
        <div class={`mb-6 rounded-lg p-6 ${
          importResult.batch.failed_count > 0 
            ? "bg-yellow-50 border border-yellow-200" 
            : "bg-green-50 border border-green-200"
        }`}>
          <div class="flex justify-between items-start">
            <div>
              <h4 class="font-semibold text-lg">
                {importResult.batch.failed_count > 0 ? "⚠️ 部分导入成功" : "✅ 批量导入成功"}
              </h4>
              <p class="text-sm mt-1">
                批次号: <span class="font-mono">{importResult.batch.batch_no}</span>
                <span class="mx-2">|</span>
                总计: {importResult.batch.total_count} 条
                <span class="mx-2">|</span>
                <span class="text-green-600">成功: {importResult.batch.success_count} 条</span>
                <span class="mx-2">|</span>
                <span class="text-red-600">失败: {importResult.batch.failed_count} 条</span>
                <span class="mx-2">|</span>
                <span class="text-orange-600">重复: {importResult.batch.duplicate_count} 条</span>
              </p>
            </div>
            <div class="flex gap-2">
              <a
                href={`/batch-imports/${importResult.batch.id}`}
                class="text-sm text-primary-600 hover:text-primary-800"
              >
                查看详情
              </a>
              <button
                onClick={() => setImportResult(null)}
                class="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
          </div>
          {importResult.errors.length > 0 && (
            <div class="mt-3 max-h-40 overflow-y-auto">
              {importResult.errors.slice(0, 5).map((err) => (
                <div key={err.id} class="text-sm text-red-600 py-1 border-b border-red-100">
                  第 {err.row_number} 行: {err.error_message}
                  {err.field_name && ` (字段: ${err.field_name})`}
                </div>
              ))}
              {importResult.errors.length > 5 && (
                <p class="text-sm text-red-500 mt-2">
                  ...还有 {importResult.errors.length - 5} 条错误，请查看详情
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div class="bg-white rounded-lg shadow-sm p-6 mb-6">
        <form onSubmit={handleSearch} class="flex flex-wrap gap-4 items-end">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">
              补货计划单号
            </label>
            <input
              type="text"
              value={searchOrderNo}
              onInput={(e) => setSearchOrderNo((e.target as HTMLInputElement).value)}
              class="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="请输入单号"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">
              批次号
            </label>
            <input
              type="text"
              value={searchBatchNo}
              onInput={(e) => setSearchBatchNo((e.target as HTMLInputElement).value)}
              class="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="请输入批次号"
            />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">
              状态
            </label>
            <select
              value={status}
              onChange={(e) => {
                setStatus((e.target as HTMLSelectElement).value);
                setPage(1);
              }}
              class="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent min-w-[150px]"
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
          <div class="flex gap-2">
            <button
              type="submit"
              class="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-medium rounded-lg transition"
            >
              查询
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOrderNo("");
                setSearchBatchNo("");
                setStatus("");
                setPage(1);
                loadOrders();
              }}
              class="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
            >
              重置
            </button>
          </div>
        </form>
      </div>

      <div class="flex justify-between items-center mb-4">
        <div class="text-sm text-gray-500">
          共 {total} 条记录，当前第 {page} / {totalPages || 1} 页
        </div>
        <div class="flex gap-2">
          <button
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page <= 1}
            class="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            上一页
          </button>
          <button
            onClick={() => setPage(Math.min(totalPages, page + 1))}
            disabled={page >= totalPages}
            class="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            下一页
          </button>
        </div>
      </div>

      {loading ? (
        <div class="flex items-center justify-center py-12">
          <div class="text-gray-500">加载中...</div>
        </div>
      ) : error ? (
        <div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
          <button
            onClick={loadOrders}
            class="ml-4 text-sm underline hover:no-underline"
          >
            重试
          </button>
        </div>
      ) : (
        <OrderList orders={orders} onViewDetail={handleViewDetail} />
      )}
    </div>
  );
}
