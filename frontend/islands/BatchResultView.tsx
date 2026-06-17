import { useState, useEffect } from "preact/hooks";
import { api, type BatchResultItem } from "../utils/api.ts";
import { formatDate } from "../utils/store.ts";

interface BatchResultViewProps {
  batchNo: string;
}

export default function BatchResultView({ batchNo }: BatchResultViewProps) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    batch_no: string;
    total: number;
    success_count: number;
    fail_count: number;
    success_items: BatchResultItem[];
    fail_items: BatchResultItem[];
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const loadData = async () => {
      try {
        const result = await api.getBatchResults(batchNo);
        setData(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "加载失败");
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [batchNo]);

  const getErrorTypeClass = (errorType: string) => {
    switch (errorType) {
      case "missing_evidence":
        return "bg-yellow-100 text-yellow-800 border-yellow-200";
      case "permission_denied":
        return "bg-red-100 text-red-800 border-red-200";
      case "version_conflict":
        return "bg-purple-100 text-purple-800 border-purple-200";
      case "status_conflict":
        return "bg-orange-100 text-orange-800 border-orange-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const getErrorIcon = (errorType: string) => {
    switch (errorType) {
      case "missing_evidence":
        return "📋";
      case "permission_denied":
        return "🔒";
      case "version_conflict":
        return "🔄";
      case "status_conflict":
        return "⚠️";
      default:
        return "❌";
    }
  };

  if (loading) {
    return (
      <div class="text-center py-12">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p class="text-gray-500">加载中...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div class="max-w-2xl mx-auto">
        <div class="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <div class="text-4xl mb-4">❌</div>
          <h2 class="text-lg font-semibold text-red-800 mb-2">加载失败</h2>
          <p class="text-red-600 mb-4">{error}</p>
          <a
            href="/confirmations"
            class="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition"
          >
            返回列表
          </a>
        </div>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  return (
    <div>
      <div class="mb-6">
        <div class="flex items-center gap-2 mb-2">
          <a
            href="/confirmations"
            class="text-blue-600 hover:text-blue-800 text-sm"
          >
            ← 返回列表
          </a>
        </div>
        <h1 class="text-2xl font-bold text-gray-800 mb-2">批量处理结果</h1>
        <p class="text-gray-500 text-sm">
          批次号：{data.batch_no} | 处理时间：{formatDate(new Date().toISOString())}
        </p>
      </div>

      <div class="grid grid-cols-3 gap-4 mb-6">
        <div class="bg-white rounded-lg border border-gray-200 p-4 text-center">
          <div class="text-3xl font-bold text-gray-800">{data.total}</div>
          <div class="text-sm text-gray-500">处理总数</div>
        </div>
        <div class="bg-white rounded-lg border border-green-200 p-4 text-center">
          <div class="text-3xl font-bold text-green-600">{data.success_count}</div>
          <div class="text-sm text-gray-500">成功</div>
        </div>
        <div class="bg-white rounded-lg border border-red-200 p-4 text-center">
          <div class="text-3xl font-bold text-red-600">{data.fail_count}</div>
          <div class="text-sm text-gray-500">失败</div>
        </div>
      </div>

      <div class="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
        <h3 class="font-medium text-blue-800 mb-2">💡 批量处理规则说明</h3>
        <p class="text-sm text-blue-700">
          批量处理不会「一错全吞」，成功项继续走流程，失败项按以下四类原因分别处理：
        </p>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
          <div class="bg-white rounded p-2 text-center">
            <div class="text-lg">📋</div>
            <div class="text-xs font-medium text-yellow-700">缺证据</div>
            <div class="text-xs text-gray-500">缺少必要材料</div>
          </div>
          <div class="bg-white rounded p-2 text-center">
            <div class="text-lg">🔒</div>
            <div class="text-xs font-medium text-red-700">越权</div>
            <div class="text-xs text-gray-500">无操作权限</div>
          </div>
          <div class="bg-white rounded p-2 text-center">
            <div class="text-lg">🔄</div>
            <div class="text-xs font-medium text-purple-700">旧版本</div>
            <div class="text-xs text-gray-500">版本冲突</div>
          </div>
          <div class="bg-white rounded p-2 text-center">
            <div class="text-lg">⚠️</div>
            <div class="text-xs font-medium text-orange-700">状态冲突</div>
            <div class="text-xs text-gray-500">状态不允许</div>
          </div>
        </div>
      </div>

      <div class="space-y-6">
        {data.success_items.length > 0 && (
          <div class="bg-white rounded-lg border border-gray-200">
            <div class="px-4 py-3 bg-green-50 border-b border-green-200 rounded-t-lg flex items-center gap-2">
              <span class="text-lg">✅</span>
              <span class="font-medium text-green-800">
                处理成功 ({data.success_items.length} 项)
              </span>
            </div>
            <div class="divide-y divide-gray-100">
              {data.success_items.map((item) => (
                <div
                  key={item.id}
                  class="px-4 py-3 flex items-center justify-between hover:bg-gray-50"
                >
                  <div class="flex items-center gap-3">
                    <span class="text-green-500">✓</span>
                    <div>
                      <div class="font-medium text-gray-800">
                        {item.confirmation_no}
                      </div>
                      <div class="text-xs text-gray-500">
                        确认单ID: {item.confirmation_id} | {item.queue_label ? `队列：${item.queue_label}` : ''} | {formatDate(item.created_at)}
                      </div>
                    </div>
                  </div>
                  <a
                    href={`/confirmations/${item.confirmation_id}`}
                    class="px-3 py-1 text-sm text-blue-600 hover:bg-blue-50 rounded transition"
                  >
                    查看详情
                  </a>
                </div>
              ))}
            </div>
          </div>
        )}

        {data.fail_items.length > 0 && (
          <div class="bg-white rounded-lg border border-gray-200">
            <div class="px-4 py-3 bg-red-50 border-b border-red-200 rounded-t-lg flex items-center gap-2">
              <span class="text-lg">❌</span>
              <span class="font-medium text-red-800">
                处理失败 ({data.fail_items.length} 项)
              </span>
            </div>
            <div class="divide-y divide-gray-100">
              {data.fail_items.map((item) => (
                <div
                  key={item.id}
                  class="px-4 py-3 hover:bg-gray--50"
                >
                  <div class="flex items-start justify-between">
                    <div class="flex items-start gap-3">
                      <span class="text-red-500 text-xl mt-0.5">✕</span>
                      <div>
                        <div class="font-medium text-gray-800">
                          {item.confirmation_no}
                        </div>
                        <div class="flex items-center gap-2 mt-1">
                          <span
                            class={`px-2 py-0.5 rounded-full text-xs font-medium border ${getErrorTypeClass(item.error_type)}`}
                          >
                            {getErrorIcon(item.error_type)} {item.error_type_name}
                          </span>
                        </div>
                        <div class="text-sm text-red-600 mt-1">
                          {item.error_message}
                        </div>
                        <div class="text-xs text-gray-500 mt-1">
                          确认单ID: {item.confirmation_id} | {item.queue_label ? `队列：${item.queue_label}` : ''} | {formatDate(item.created_at)}
                        </div>
                      </div>
                    </div>
                    <div class="flex items-center gap-2">
                      <a
                        href={`/confirmations/${item.confirmation_id}`}
                        class="px-3 py-1 text-sm text-blue-600 hover:bg-blue-50 rounded transition"
                      >
                        查看详情
                      </a>
                      {item.error_type === "missing_evidence" && (
                        <button
                          onClick={() => {
                            // Can trigger correction directly from here if needed
                            window.location.href = `/confirmations/${item.confirmation_id}`;
                          }}
                          class="px-3 py-1 text-sm bg-orange-600 hover:bg-orange-700 text-white rounded transition"
                        >
                          去补正
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div class="mt-6 flex justify-center gap-4">
        <a
          href="/confirmations"
          class="px-6 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition font-medium"
        >
          返回列表
        </a>
        <button
          onClick={() => window.location.reload()}
          class="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition font-medium"
        >
          刷新状态
        </button>
      </div>
    </div>
  );
}
