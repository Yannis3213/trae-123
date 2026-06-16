import type { BatchDetail } from "~/utils/api";
import StatusBadge from "./StatusBadge";

interface BatchResultTableProps {
  details: BatchDetail[];
  onRetry?: (detailId: number) => void;
  retryingId?: number | null;
  retrying?: boolean;
}

export default function BatchResultTable({ details, onRetry, retryingId, retrying }: BatchResultTableProps) {
  if (details.length === 0) {
    return <div className="text-center text-gray-400 py-8">暂无导入明细</div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">单号</th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">导入类型</th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">失败原因</th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">重试次数</th>
            {onRetry && (
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
            )}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {details.map((detail) => {
            const isRetrying = retryingId === detail.id;
            return (
              <tr key={detail.id} className={`hover:bg-gray-50 ${detail.status === "失败" ? "bg-red-50/30" : ""}`}>
                <td className="px-4 py-3 text-sm font-medium text-gray-700">{detail.order_no}</td>
                <td className="px-4 py-3 text-sm">
                  <StatusBadge status={detail.import_type} type="importType" />
                </td>
                <td className="px-4 py-3 text-sm">
                  <StatusBadge status={detail.status} type="importStatus" />
                </td>
                <td className="px-4 py-3 text-sm text-red-600 max-w-xs truncate" title={detail.error_message || ""}>
                  {detail.error_message || "-"}
                </td>
                <td className="px-4 py-3 text-sm text-gray-500">
                  {detail.retry_count}
                </td>
                {onRetry && (
                  <td className="px-4 py-3 text-sm">
                    {detail.status === "失败" && (
                      <button
                        onClick={() => onRetry(detail.id)}
                        disabled={isRetrying || retrying}
                        className="text-blue-600 hover:text-blue-800 disabled:opacity-50 text-sm inline-flex items-center gap-1"
                      >
                        {isRetrying && (
                          <span className="inline-block animate-spin rounded-full h-3 w-3 border-b-2 border-blue-600" />
                        )}
                        {isRetrying ? "重试中" : "重试"}
                      </button>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
