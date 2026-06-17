import { useState, useEffect } from "react";
import { useParams, useNavigate } from "@remix-run/react";
import { getOrder, changeOrderStatus, getOrderTraceTimeline, type Order, type TraceEvent } from "~/utils/api";
import StatusBadge from "~/components/StatusBadge";

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<Order | null>(null);
  const [timeline, setTimeline] = useState<TraceEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const userRole = (() => {
    if (typeof window === "undefined") return "";
    try {
      const u = JSON.parse(localStorage.getItem("user") || "{}");
      return u.role || "";
    } catch {
      return "";
    }
  })();

  const fetchAll = async () => {
    if (!id) return;
    try {
      const res = await getOrder(Number(id));
      setOrder(res.order);
      if (res.order) {
        try {
          const t = await getOrderTraceTimeline(res.order.order_no);
          setTimeline(t.events || []);
        } catch (e) {
          console.error(e);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [id]);

  const handleStatusChange = async (toStatus: string) => {
    if (!order) return;
    setSubmitting(true);
    setError("");
    try {
      await changeOrderStatus(order.id, {
        to_status: toStatus,
        reason: reason || undefined,
      });
      await fetchAll();
      setReason("");
    } catch (err: any) {
      setError(err.message || "操作失败");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-12 text-gray-400">未找到该配送单</div>
    );
  }

  const canSubmitReview = order.status === "草稿" && userRole === "履约专员";
  const canArchive = order.status === "待复核" && userRole === "城市经理";
  const canReturn = order.status === "待复核" && userRole === "城市经理";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate("/orders")}
          className="text-gray-500 hover:text-gray-700 text-sm"
        >
          ← 返回列表
        </button>
        <h2 className="text-lg font-semibold text-gray-800">
          配送单详情 - {order.order_no}
        </h2>
        <StatusBadge status={order.status} />
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="grid grid-cols-3 gap-8">
          <div>
            <h3 className="text-sm font-semibold text-gray-500 mb-3 pb-2 border-b border-gray-100">冷链配送信息</h3>
            <dl className="space-y-2">
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">单号</dt>
                <dd className="text-sm font-medium text-gray-900">{order.order_no}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">配送日期</dt>
                <dd className="text-sm text-gray-900">{order.delivery_date}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">路线</dt>
                <dd className="text-sm text-gray-900">{order.route_name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">司机</dt>
                <dd className="text-sm text-gray-900">{order.driver_name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">车牌号</dt>
                <dd className="text-sm text-gray-900">{order.vehicle_no}</dd>
              </div>
            </dl>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-500 mb-3 pb-2 border-b border-gray-100">温度记录</h3>
            <dl className="space-y-2">
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">出发温度</dt>
                <dd className="text-sm text-gray-900">{order.departure_temp}°C</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">到达温度</dt>
                <dd className="text-sm text-gray-900">{order.arrival_temp}°C</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">温度达标</dt>
                <dd className="text-sm">
                  {order.temperature_ok ? (
                    <span className="text-green-600">✓ 达标</span>
                  ) : (
                    <span className="text-red-600">✗ 不达标</span>
                  )}
                </dd>
              </div>
            </dl>

            <h3 className="text-sm font-semibold text-gray-500 mb-3 mt-6 pb-2 border-b border-gray-100">异常签收</h3>
            <dl className="space-y-2">
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">签收状态</dt>
                <dd className="text-sm">
                  <StatusBadge status={order.sign_status} type="sign" />
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">异常类型</dt>
                <dd className="text-sm">
                  {order.exception_type && order.exception_type !== "无" ? (
                    <StatusBadge status={order.exception_type} type="exception" />
                  ) : (
                    <span className="text-sm text-gray-400">-</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">异常备注</dt>
                <dd className="text-sm text-gray-900">{order.exception_remark || "-"}</dd>
              </div>
            </dl>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-500 mb-3 pb-2 border-b border-gray-100">状态信息</h3>
            <dl className="space-y-2">
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">当前状态</dt>
                <dd className="text-sm"><StatusBadge status={order.status} /></dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">当前处理人</dt>
                <dd className="text-sm text-gray-900">{order.current_handler}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">处理人角色</dt>
                <dd className="text-sm text-gray-900">{order.current_role}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">版本号</dt>
                <dd className="text-sm text-gray-900">v{order.version}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">审核备注</dt>
                <dd className="text-sm text-gray-900">{order.audit_remark || "-"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">团长站点</dt>
                <dd className="text-sm text-gray-900">{order.station_name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-sm text-gray-500">团长</dt>
                <dd className="text-sm text-gray-900">{order.station_leader}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {(canSubmitReview || canArchive || canReturn) && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-700 mb-4">状态操作</h3>
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-sm mb-4">
              {error}
            </div>
          )}
          <div className="flex items-end gap-4">
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500 mb-1">原因/备注</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="请输入原因（可选）"
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex gap-2">
              {canSubmitReview && (
                <button
                  onClick={() => handleStatusChange("待复核")}
                  disabled={submitting}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  提交复核
                </button>
              )}
              {canArchive && (
                <button
                  onClick={() => handleStatusChange("已归档")}
                  disabled={submitting}
                  className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 disabled:opacity-50 transition-colors"
                >
                  归档
                </button>
              )}
              {canReturn && (
                <button
                  onClick={() => handleStatusChange("草稿")}
                  disabled={submitting}
                  className="px-4 py-2 bg-amber-500 text-white rounded-md text-sm hover:bg-amber-600 disabled:opacity-50 transition-colors"
                >
                  退回补正
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-sm font-semibold text-gray-700">
            办理链路 · 全量追溯
            <span className="ml-2 text-xs font-normal text-gray-400">
              共 {timeline.length} 条
            </span>
          </h3>
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              导入/重试
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-gray-400" />
              审计/状态
            </span>
          </div>
        </div>

        {timeline.length === 0 ? (
          <div className="text-center py-8 text-sm text-gray-400">暂无追溯记录</div>
        ) : (
          <div className="space-y-4">
            {timeline.map((ev) => (
              <TraceEventItem key={`${ev.event_source}-${ev.id}`} event={ev} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TraceEventItem({ event }: { event: TraceEvent }) {
  const [expanded, setExpanded] = useState(false);
  const isImport = event.event_source === "import_retry";
  const isSuccess = event.result === "成功" || (isImport && event.result !== "失败") || (!isImport);
  const hasDetail =
    event.error_message ||
    event.fail_reason ||
    event.reason ||
    event.original_data ||
    event.detail;

  return (
    <div className="relative pl-8 pb-1 last:pb-0">
      <div
        className={`absolute left-0 top-1.5 w-4 h-4 rounded-full border-2 ${
          isImport
            ? "bg-blue-50 border-blue-500"
            : "bg-gray-50 border-gray-400"
        }`}
      />
      <div
        className={`absolute left-[7px] top-5 bottom-[-16px] w-px ${
          isImport ? "bg-blue-200" : "bg-gray-200"
        }`}
      />

      <div className={`border rounded-lg overflow-hidden ${isImport ? "border-blue-200 bg-blue-50/30" : "border-gray-200 bg-gray-50/30"} ${hasDetail ? "cursor-pointer hover:shadow-sm" : ""}`} onClick={hasDetail ? () => setExpanded(!expanded) : undefined}>
        <div className="flex items-start justify-between p-3 gap-4">
          <div className="flex-1 flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400 whitespace-nowrap">
              {new Date(event.created_at).toLocaleString("zh-CN")}
            </span>
            <span
              className={`px-2 py-0.5 text-xs rounded-full font-medium ${
                isImport
                  ? "bg-blue-100 text-blue-700"
                  : "bg-gray-200 text-gray-700"
              }`}
            >
              {event.action || event.import_type || event.event_source}
            </span>
            {event.import_type && (
              <span className="px-2 py-0.5 bg-purple-100 text-purple-700 text-xs rounded-full">
                {event.import_type}
              </span>
            )}
            {event.result && (
              <span className={`px-2 py-0.5 text-xs rounded-full ${event.result === "成功" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                {event.result}
              </span>
            )}
            {(event.from_status || event.to_status) && (
              <span className="text-xs text-gray-600 flex items-center gap-1">
                <StatusBadge status={event.from_status || "-"} />
                <span className="text-gray-400">→</span>
                <StatusBadge status={event.to_status || "-"} />
              </span>
            )}
            {!isSuccess && (event.error_message || event.fail_reason) && (
              <span className="text-xs text-red-600 truncate max-w-xs">
                {event.error_message || event.fail_reason}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-500 whitespace-nowrap">
              {event.operator}（{event.operator_role}）
            </span>
            {hasDetail && (
              <span className="text-gray-400 text-xs">
                {expanded ? "收起" : "展开"}
              </span>
            )}
          </div>
        </div>

        {expanded && hasDetail && (
          <div className="p-4 border-t border-gray-200 bg-white space-y-3">
            {event.batch_id && (
              <div className="text-xs text-gray-600">
                批次ID：<span className="text-gray-800">#{event.batch_id}</span>
              </div>
            )}
            {event.reason && (
              <div>
                <div className="text-xs font-medium text-gray-600 mb-1">原因</div>
                <div className="text-sm text-gray-800">{event.reason}</div>
              </div>
            )}
            {(event.error_message || event.fail_reason) && (
              <div className="bg-red-50 border border-red-200 rounded-md p-3">
                <div className="text-xs font-medium text-red-600 mb-1">失败原因</div>
                <div className="text-sm text-red-700">
                  {event.error_message || event.fail_reason}
                </div>
              </div>
            )}
            {event.detail && event.detail !== event.original_data && (
              <div>
                <div className="text-xs font-medium text-gray-600 mb-1">审计详情</div>
                <pre className="text-xs bg-gray-50 border border-gray-100 rounded-md p-2 text-gray-700 overflow-x-auto whitespace-pre-wrap">
                  {event.detail}
                </pre>
              </div>
            )}
            {event.original_data && (
              <div>
                <div className="text-xs font-medium text-gray-600 mb-1">原始数据</div>
                <pre className="text-xs bg-gray-50 border border-gray-100 rounded-md p-2 text-gray-700 overflow-x-auto whitespace-pre-wrap">
                  {event.original_data}
                </pre>
              </div>
            )}
            {(event.audit_log_id || event.retry_record_id) && (
              <div className="flex items-center gap-4 text-xs text-gray-500 pt-2 border-t border-gray-100">
                {event.audit_log_id && (
                  <span>关联审计ID：<span className="text-gray-700">{event.audit_log_id}</span></span>
                )}
                {event.retry_record_id && (
                  <span>关联重试ID：<span className="text-gray-700">{event.retry_record_id}</span></span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
