import { useState, useEffect, Fragment } from "react";
import {
  getBatches,
  getBatch,
  retryDetail,
  getBatchTraceTimeline,
  type Batch,
  type BatchDetail,
  type RetryResponse,
  type BatchTraceTimeline,
} from "~/utils/api";
import BatchResultTable from "~/components/BatchResultTable";
import StatusBadge from "~/components/StatusBadge";

export default function BatchIndexPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [expandedDetails, setExpandedDetails] = useState<BatchDetail[]>([]);
  const [expandedBatch, setExpandedBatch] = useState<Batch | null>(null);
  const [expandedTrace, setExpandedTrace] = useState<BatchTraceTimeline | null>(null);
  const [expandedTab, setExpandedTab] = useState<"details" | "trace">("details");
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

  const canRetry = userRole === "履约专员";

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
      setExpandedTrace(null);
      setExpandedTab("details");
      return;
    }
    try {
      const [batchRes, traceRes] = await Promise.all([
        getBatch(batchId),
        getBatchTraceTimeline(batchId).catch(() => null),
      ]);
      setExpandedId(batchId);
      setExpandedDetails(batchRes.details || []);
      setExpandedBatch(batchRes.batch);
      setExpandedTrace(traceRes);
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
      if (expandedId) {
        try {
          const t = await getBatchTraceTimeline(expandedId);
          setExpandedTrace(t);
        } catch (e) {
          console.error(e);
        }
      }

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
                            <div className="mb-4 flex items-center gap-1 border-b border-gray-200">
                              <button
                                onClick={() => setExpandedTab("details")}
                                className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                                  expandedTab === "details"
                                    ? "border-blue-600 text-blue-600"
                                    : "border-transparent text-gray-500 hover:text-gray-700"
                                }`}
                              >
                                导入明细
                              </button>
                              <button
                                onClick={() => setExpandedTab("trace")}
                                className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                                  expandedTab === "trace"
                                    ? "border-blue-600 text-blue-600"
                                    : "border-transparent text-gray-500 hover:text-gray-700"
                                }`}
                              >
                                办理链路追溯
                                {expandedTrace && (
                                  <span className="ml-2 text-xs text-gray-400">
                                    {expandedTrace.total_events} 条
                                  </span>
                                )}
                              </button>
                            </div>

                            {expandedTab === "details" ? (
                              <BatchResultTable
                                details={expandedDetails}
                                onRetry={canRetry ? handleRetry : undefined}
                                retryingId={canRetry ? retryingId : undefined}
                              />
                            ) : (
                              <BatchTraceView trace={expandedTrace} />
                            )}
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

function BatchTraceView({ trace }: { trace: BatchTraceTimeline | null }) {
  if (!trace || !trace.timeline || trace.timeline.length === 0) {
    return (
      <div className="text-center text-gray-400 py-12 bg-white rounded-md border border-gray-100">
        暂无办理链路数据
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {trace.timeline.map((orderTimeline) => (
        <div
          key={orderTimeline.order_no}
          className="border border-gray-200 rounded-lg bg-white overflow-hidden"
        >
          <div className="flex items-center justify-between px-5 py-3 bg-gray-50 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-500">配送单号</span>
              <span className="text-sm font-semibold text-gray-800">
                {orderTimeline.order_no}
              </span>
            </div>
            <span className="text-xs text-gray-400">
              共 {orderTimeline.total} 条联动记录
            </span>
          </div>
          <div className="p-5 pl-7 relative">
            <div className="space-y-4">
              {orderTimeline.events.map((ev) => {
                const isRetry = ev.event_source === "import_retry";
                const evColor = isRetry ? "blue" : "gray";
                return (
                  <div
                    key={`${ev.event_source}-${ev.id}`}
                    className="relative pl-8 border-l-2 border-gray-200"
                    style={{ minHeight: 60 }}
                  >
                    <div
                      className={`absolute -left-[9px] top-0.5 w-4 h-4 rounded-full border-2 border-white shadow ${
                        isRetry
                          ? "bg-blue-500"
                          : ev.result === "失败" || ev.action?.includes("退回")
                          ? "bg-red-500"
                          : ev.action?.includes("归档")
                          ? "bg-green-500"
                          : ev.action?.includes("提交")
                          ? "bg-yellow-500"
                          : "bg-gray-400"
                      }`}
                    />
                    <div className="mb-1 flex items-center flex-wrap gap-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium ${
                          isRetry
                            ? "bg-blue-50 text-blue-700 border border-blue-100"
                            : "bg-gray-50 text-gray-700 border border-gray-200"
                        }`}
                      >
                        {isRetry ? "导入/重试" : "办理"}
                      </span>
                      <span className="text-sm font-medium text-gray-800">
                        {ev.action || ev.import_type || "-"}
                      </span>
                      <span className="text-xs text-gray-400">
                        {new Date(ev.created_at).toLocaleString("zh-CN")}
                      </span>
                      {ev.result && (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            ev.result === "成功"
                              ? "bg-green-100 text-green-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {ev.result}
                        </span>
                      )}
                    </div>
                    {(ev.from_status || ev.to_status) && (
                      <div className="text-xs text-gray-600 mb-2 flex items-center gap-2">
                        状态流转：
                        <StatusBadge status={ev.from_status || "-"} />
                        <span className="text-gray-300">→</span>
                        <StatusBadge status={ev.to_status || "-"} />
                      </div>
                    )}
                    {(ev.error_message || ev.fail_reason || ev.reason) && (
                      <div className="text-xs text-red-600 mb-2 space-y-0.5">
                        {ev.error_message && (
                          <div>失败原因：{ev.error_message}</div>
                        )}
                        {ev.fail_reason && (
                          <div>失败原因：{ev.fail_reason}</div>
                        )}
                        {ev.reason && !ev.error_message && (
                          <div>备注：{ev.reason}</div>
                        )}
                      </div>
                    )}
                    {ev.detail && (
                      <div className="text-xs text-gray-600 mb-2">
                        办理说明：{ev.detail}
                      </div>
                    )}
                    {(ev.original_data || ev.batch_id || ev.audit_log_id || ev.retry_record_id) && (
                      <details className="text-xs">
                        <summary className="cursor-pointer text-gray-500 hover:text-gray-700 select-none">
                          查看关联信息
                        </summary>
                        <div className="mt-2 space-y-1 bg-gray-50 rounded-md p-3 border border-gray-100">
                          {ev.batch_id && (
                            <div>
                              <span className="text-gray-500">批次ID：</span>
                              <span className="text-gray-700">{ev.batch_id}</span>
                            </div>
                          )}
                          {ev.import_detail_id && (
                            <div>
                              <span className="text-gray-500">导入明细ID：</span>
                              <span className="text-gray-700">
                                {ev.import_detail_id}
                              </span>
                            </div>
                          )}
                          {ev.audit_log_id && (
                            <div>
                              <span className="text-gray-500">关联审计ID：</span>
                              <span className="text-blue-600">#{ev.audit_log_id}</span>
                            </div>
                          )}
                          {ev.retry_record_id && (
                            <div>
                              <span className="text-gray-500">关联重试ID：</span>
                              <span className="text-blue-600">
                                #{ev.retry_record_id}
                              </span>
                            </div>
                          )}
                          {ev.original_data && (
                            <div>
                              <div className="text-gray-500 mb-1">原始数据：</div>
                              <pre className="bg-white border border-gray-100 rounded p-2 text-gray-700 overflow-x-auto whitespace-pre-wrap">
                                {ev.original_data}
                              </pre>
                            </div>
                          )}
                        </div>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
