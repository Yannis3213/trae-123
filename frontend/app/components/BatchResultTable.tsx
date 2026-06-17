import { useState, Fragment } from "react";
import type { BatchDetail, RetryRecord } from "~/utils/api";
import StatusBadge from "./StatusBadge";

interface BatchResultTableProps {
  details: BatchDetail[];
  retries?: RetryRecord[];
  onRetry?: (detailId: number) => void;
  retryingId?: number | null;
  retrying?: boolean;
}

export default function BatchResultTable({ details, retries = [], onRetry, retryingId, retrying }: BatchResultTableProps) {
  const [expandedDetailId, setExpandedDetailId] = useState<number | null>(null);

  if (details.length === 0) {
    return <div className="text-center text-gray-400 py-8">暂无导入明细</div>;
  }

  const getRetriesByDetail = (detail: BatchDetail): RetryRecord[] => {
    if (!retries || retries.length === 0) return [];
    return retries.filter(
      (r) =>
        r.import_detail_id === detail.id ||
        (r.order_no && r.order_no === detail.order_no)
    );
  };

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
            const detailRetries = getRetriesByDetail(detail);
            const isExpanded = expandedDetailId === detail.id;
            return (
              <Fragment key={detail.id}>
                <tr className={`hover:bg-gray-50 ${detail.status === "失败" ? "bg-red-50/30" : ""}`}>
                  <td className="px-4 py-3 text-sm font-medium text-gray-700">
                    <button
                      onClick={() =>
                        detailRetries.length > 0 &&
                        setExpandedDetailId(isExpanded ? null : detail.id)
                      }
                      className={`inline-flex items-center gap-1 ${
                        detailRetries.length > 0
                          ? "text-blue-600 hover:text-blue-800"
                          : "text-gray-700 cursor-default"
                      }`}
                      disabled={detailRetries.length === 0}
                    >
                      {detailRetries.length > 0 && (
                        <span className="text-xs">{isExpanded ? "▼" : "▶"}</span>
                      )}
                      {detail.order_no}
                    </button>
                  </td>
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
                    {detail.retry_count || 0}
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
                {isExpanded && detailRetries.length > 0 && (
                  <tr>
                    <td colSpan={onRetry ? 6 : 5} className="px-6 py-4 bg-gray-50">
                      <div className="text-xs font-medium text-gray-600 mb-3">
                        重试历史（共 {detailRetries.length} 条）
                      </div>
                      <div className="space-y-2">
                        {detailRetries.map((r) => (
                          <div
                            key={r.id}
                            className="border border-gray-200 rounded-md p-3 bg-white"
                          >
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-gray-400">
                                  {new Date(r.created_at).toLocaleString("zh-CN")}
                                </span>
                                {r.result === "成功" ? (
                                  <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full">
                                    成功
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs rounded-full">
                                    失败
                                  </span>
                                )}
                                {r.import_type && (
                                  <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full">
                                    {r.import_type}
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-gray-500">
                                {r.operator}（{r.operator_role}）
                              </span>
                            </div>
                            {r.error_message && (
                              <div className="text-xs text-red-600 mb-2">
                                失败原因：{r.error_message}
                              </div>
                            )}
                            {(r.from_status || r.to_status) && (
                              <div className="text-xs text-gray-600 mb-2">
                                状态变更：
                                <span className="mx-1">
                                  <StatusBadge status={r.from_status || "-"} />
                                </span>
                                →
                                <span className="mx-1">
                                  <StatusBadge status={r.to_status || "-"} />
                                </span>
                              </div>
                            )}
                            {r.original_data && (
                              <div>
                                <div className="text-xs font-medium text-gray-500 mb-1">原始数据</div>
                                <pre className="text-xs bg-gray-50 border border-gray-100 rounded p-2 text-gray-700 overflow-x-auto whitespace-pre-wrap">
                                  {r.original_data}
                                </pre>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
