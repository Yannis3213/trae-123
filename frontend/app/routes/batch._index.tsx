import { useState, useEffect, Fragment } from "react";
import {
  getBatches,
  getBatch,
  retryDetail,
  getRetryRecordsByBatch,
  type Batch,
  type BatchDetail,
  type RetryResponse,
  type RetryRecord,
} from "~/utils/api";
import BatchResultTable from "~/components/BatchResultTable";

export default function BatchIndexPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedDetails, setExpandedDetails] = useState<BatchDetail[]>([]);
  const [expandedBatch, setExpandedBatch] = useState<Batch | null>(null);
  const [expandedRetries, setExpandedRetries] = useState<RetryRecord[]>([]);
  const [retryingId, setRetryingId] = useState<number | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);

  const userRole = (() => {
    if (typeof window === "undefined") return "";
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u.role || "";
    } catch {
      return "";
    }
  })();

  const canRetry = userRole === "履约专员" || userRole === "城市经理";

  const fetchBatches = async () => {
    setLoading(true);
    try {
      const res = await getBatches(page, pageSize);
      setBatches(res.list);
      setTotal(res.total);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, [page]);

  const handleExpand = async (batchId: number) => {
    if (expandedId === batchId) {
      setExpandedId(null);
      setExpandedDetails([]);
      setExpandedBatch(null);
      setExpandedRetries([]);
      return;
    }
    try {
      const [batchRes, retryRes] = await Promise.all([
        getBatch(batchId),
        getRetryRecordsByBatch(batchId).catch(() => ({ list: [] })),
      ]);
      setExpandedId(batchId);
      setExpandedDetails(batchRes.details || []);
      setExpandedBatch(batchRes.batch);
      setExpandedRetries(retryRes.list || []);
      setRetryError(null);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRetry = async (detailId: number) => {
    setRetryingId(detailId);
    setRetryError(null);

    try {
      const userStr = localStorage.getItem("user") || "{}";
      const user = JSON.parse(userStr);

      const res: RetryResponse = await retryDetail(detailId, {
        operator: user.display_name || user.username || "",
        operator_role: user.role || "",
      });

      const updatedDetails = expandedDetails.map((d) =>
        d.id === detailId ? res.detail : d
      );
      setExpandedDetails(updatedDetails);
      setExpandedBatch(res.batch);
      setExpandedRetries((prev) => [...prev, res.retry_record]);

      const updatedBatches = batches.map((b) =>
        b.id === res.batch.id ? res.batch : b
      );
      setBatches(updatedBatches);
    } catch (err: any) {
      setRetryError(err.message || "重试失败");
    } finally {
      setRetryingId(null);
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-800">导入记录</h2>
        {retryError && (
          <span className="text-sm text-red-600">{retryError}</span>
        )}
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">批次号</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">总数</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">成功</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">失败</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">新增</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">覆盖</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">冲突</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作人</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">时间</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-gray-400">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  batches.map((batch) => (
                    <Fragment key={batch.id}>
                      <tr className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-700">{batch.batch_no}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{batch.total_count}</td>
                        <td className="px-4 py-3 text-sm text-green-600">{batch.success_count}</td>
                        <td className="px-4 py-3 text-sm text-red-600">{batch.fail_count}</td>
                        <td className="px-4 py-3 text-sm text-blue-600">{batch.new_count}</td>
                        <td className="px-4 py-3 text-sm text-yellow-600">{batch.override_count}</td>
                        <td className="px-4 py-3 text-sm text-red-600">{batch.conflict_count}</td>
                        <td className="px-4 py-3 text-sm">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            batch.status === "已完成"
                              ? "bg-green-100 text-green-700"
                              : "bg-yellow-100 text-yellow-700"
                          }`}>
                            {batch.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{batch.operator}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{batch.created_at}</td>
                        <td className="px-4 py-3 text-sm">
                          <button
                            onClick={() => handleExpand(batch.id)}
                            className="text-blue-600 hover:text-blue-800 text-sm"
                          >
                            {expandedId === batch.id ? "收起" : "展开"}
                          </button>
                        </td>
                      </tr>
                      {expandedId === batch.id && expandedDetails.length > 0 && (
                        <tr>
                          <td colSpan={11} className="px-6 py-4 bg-gray-50">
                            <BatchResultTable
                              details={expandedDetails}
                              retries={expandedRetries}
                              onRetry={canRetry ? handleRetry : undefined}
                              retryingId={canRetry ? retryingId : undefined}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
            <span className="text-sm text-gray-500">
              共 {total} 条记录，第 {page}/{totalPages} 页
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(page - 1)}
                disabled={page <= 1}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
              >
                上一页
              </button>
              <button
                onClick={() => setPage(page + 1)}
                disabled={page >= totalPages}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
