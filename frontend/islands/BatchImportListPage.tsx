import { useState, useEffect } from "preact/hooks";
import {
  BatchImport,
  UserInfo,
} from "../utils/types.ts";
import { apiRequest, formatDate } from "../utils/api.ts";
import PageLayout from "../components/PageLayout.tsx";

export default function BatchImportListPage() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [batches, setBatches] = useState<BatchImport[]>([]);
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
      loadBatches();
    } catch {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
      return;
    }
  }, []);

  const loadBatches = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<BatchImport[]>("/replenishment-orders/batch-imports");
      if (response.code === 0 && response.data) {
        setBatches(response.data);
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

  const handleViewDetail = (batchId: number) => {
    window.location.href = `/batch-imports/${batchId}`;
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
      <div class="mb-6">
        <h2 class="text-2xl font-bold text-gray-900">批量导入结果</h2>
        <p class="text-gray-500 mt-1">查看所有批量导入的历史记录和详细结果</p>
      </div>

      {error && (
        <div class="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
          {error}
          <button onClick={loadBatches} class="ml-4 text-sm underline hover:no-underline">
            重试
          </button>
        </div>
      )}

      {loading ? (
        <div class="bg-white rounded-lg shadow-sm p-12 text-center text-gray-500">
          加载中...
        </div>
      ) : batches.length === 0 ? (
        <div class="bg-white rounded-lg shadow-sm p-12 text-center">
          <div class="text-gray-400 text-6xl mb-4">📊</div>
          <p class="text-gray-500">暂无批量导入记录</p>
        </div>
      ) : (
        <div class="bg-white rounded-lg shadow-sm overflow-hidden">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  批次号
                </th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  来源
                </th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  文件名
                </th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  总计
                </th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  成功
                </th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  失败
                </th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  重复
                </th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  导入时间
                </th>
                <th class="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                  操作
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              {batches.map((batch) => (
                <tr key={batch.id} class="hover:bg-gray-50">
                  <td class="px-6 py-4">
                    <span class="font-mono text-sm font-medium text-primary-600">
                      {batch.batch_no}
                    </span>
                  </td>
                  <td class="px-6 py-4 text-sm text-gray-900">{batch.source}</td>
                  <td class="px-6 py-4 text-sm text-gray-500">{batch.file_name}</td>
                  <td class="px-6 py-4 text-sm text-gray-900 font-medium">
                    {batch.total_count}
                  </td>
                  <td class="px-6 py-4">
                    <span class="text-sm font-medium text-green-600">
                      {batch.success_count}
                    </span>
                  </td>
                  <td class="px-6 py-4">
                    <span
                      class={`text-sm font-medium ${
                        batch.failed_count > 0 ? "text-red-600" : "text-gray-500"
                      }`}
                    >
                      {batch.failed_count}
                    </span>
                  </td>
                  <td class="px-6 py-4">
                    <span
                      class={`text-sm font-medium ${
                        batch.duplicate_count > 0 ? "text-orange-600" : "text-gray-500"
                      }`}
                    >
                      {batch.duplicate_count}
                    </span>
                  </td>
                  <td class="px-6 py-4 text-sm text-gray-500">
                    {formatDate(batch.imported_at)}
                  </td>
                  <td class="px-6 py-4 text-right text-sm font-medium">
                    <button
                      onClick={() => handleViewDetail(batch.id)}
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
      )}
    </PageLayout>
  );
}
