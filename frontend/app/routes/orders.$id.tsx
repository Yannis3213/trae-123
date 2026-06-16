import { useState, useEffect } from "react";
import { useParams, useNavigate } from "@remix-run/react";
import { getOrder, changeOrderStatus, type Order, type AuditLog } from "~/utils/api";
import StatusBadge from "~/components/StatusBadge";
import AuditTimeline from "~/components/AuditTimeline";

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<Order | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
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

  useEffect(() => {
    if (!id) return;
    const fetchOrder = async () => {
      try {
        const res = await getOrder(Number(id));
        setOrder(res.order);
        setAuditLogs(res.audit_logs || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrder();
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
      const res = await getOrder(Number(id));
      setOrder(res.order);
      setAuditLogs(res.audit_logs || []);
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
        <h3 className="text-sm font-semibold text-gray-700 mb-4">审计记录</h3>
        <AuditTimeline logs={auditLogs} />
      </div>
    </div>
  );
}
