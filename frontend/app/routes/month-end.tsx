import { useEffect, useState } from "react";
import { useNavigate, useOutletContext } from "@remix-run/react";
import {
  getOrders,
  getOrderSummary,
  monthEndBatchClose,
  markOverdue,
  statusLabels,
  categoryLabels,
  exceptionLabels,
  roleLabels,
  getQueueName,
} from "~/api";
import type { Order, OrderSummary, UserInfo } from "~/api";

export default function MonthEnd() {
  const navigate = useNavigate();
  const { user } = useOutletContext<{ user: UserInfo; setUser: (u: UserInfo) => void }>();
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [message, setMessage] = useState<{ type: "success" | "error" | "warning"; text: string } | null>(null);
  const [batchResult, setBatchResult] = useState<{
    show: boolean;
    successCount: number;
    failCount: number;
    failedOrders: { id: number; order_no: string; reason: string }[];
  } | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [refreshKey, setRefreshKey] = useState(0);

  const queueName = getQueueName(user.role);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [ordersRes, summaryRes] = await Promise.all([
        getOrders({ status: statusFilter === "all" ? undefined : statusFilter, month_end: 1 }),
        getOrderSummary(),
      ]);
      if (ordersRes.success) setOrders((ordersRes.data as Order[]) || []);
      if (summaryRes.success && summaryRes.data) setSummary(summaryRes.data);
    } catch (e) {
      setMessage({ type: "error", text: "加载失败" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [statusFilter, refreshKey]);

  const showMsg = (type: "success" | "error" | "warning", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 5000);
  };

  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.length === filterSelected.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filterSelected.map((o) => o.id));
    }
  };

  const filterSelected = orders.filter((o) => o.status === "processing" || o.status === "reviewing");
  const selectedHasOverdue = selectedIds.some((id) => orders.find((o) => o.id === id)?.is_overdue === 1);
  const selectedOverdueOrders = orders.filter((o) => selectedIds.includes(o.id) && o.is_overdue === 1);

  const canBatchClose =
    (user.role === "review_leader" || user.role === "city_manager") &&
    selectedIds.length > 0 &&
    !selectedHasOverdue;

  const handleBatchClose = async () => {
    if (!canBatchClose) return;
    try {
      const res = await monthEndBatchClose(selectedIds);
      if (res.success && res.data) {
        const { successCount, failCount, failedOrders } = res.data as any;
        if (failCount > 0) {
          setBatchResult({ show: true, successCount, failCount, failedOrders });
          showMsg(
            "warning",
            `批量处理完成：成功 ${successCount} 条，失败 ${failCount} 条，点击查看详情`,
          );
        } else {
          showMsg("success", `批量关闭成功：${successCount} 条订单已归档`);
        }
        setSelectedIds([]);
        setRefreshKey((k) => k + 1);
      } else {
        showMsg("error", res.message || "批量操作失败");
      }
    } catch (e) {
      showMsg("error", "网络错误");
    }
  };

  const handleMarkOverdue = async (id: number) => {
    try {
      const res = await markOverdue(id);
      if (res.success) {
        showMsg("success", res.message || "已标记逾期");
        setRefreshKey((k) => k + 1);
      } else {
        showMsg("error", res.message || "操作失败");
      }
    } catch (e) {
      showMsg("error", "网络错误");
    }
  };

  const getStatusTagClass = (status: string) => {
    switch (status) {
      case "pending_dispatch":
        return "tag tag-yellow";
      case "processing":
        return "tag tag-blue";
      case "closed":
        return "tag tag-green";
      case "returned_for_correction":
        return "tag tag-red";
      case "reviewing":
        return "tag tag-purple";
      default:
        return "tag tag-blue";
    }
  };

  const getResponsiblePerson = (order: Order) => {
    switch (user.role) {
      case "registrar":
        return order.registrar_name || "我";
      case "audit_supervisor":
        return order.audit_supervisor_name || order.dispatch_customer_service_name || "待分配";
      case "review_leader":
        return order.review_leader_name || order.service_supervisor_name || "待分配";
      case "dispatch_customer_service":
        return order.dispatch_customer_service_name || order.service_supervisor_name || "待处理";
      case "service_supervisor":
        return order.service_supervisor_name || order.dispatch_customer_service_name || "待处理";
      case "city_manager":
        return order.city_manager_name || (order.city + " 团队");
      default:
        return order.registrar_name || "-";
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 className="page-title" style={{ marginBottom: 4 }}>
            📅 月底集中处理 - {queueName}
          </h1>
          <div style={{ color: "#999", fontSize: 12 }}>
            当前角色：<strong style={{ color: "#1890ff" }}>{roleLabels[user.role]}</strong>
            ，仅可查看和处理 {queueName} 内订单。逾期订单不能整批放行，需单独处理。
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-default btn-sm" onClick={() => setRefreshKey((k) => k + 1)}>
            🔄 刷新
          </button>
          <button className="btn btn-default btn-sm" onClick={() => navigate("/")}>
            📋 返回首页
          </button>
        </div>
      </div>

      {message && (
        <div className={`alert alert-${message.type}`} style={{ marginBottom: 16 }}>
          {message.text}
        </div>
      )}

      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 20 }}>
          <div className="summary-card">
            <div className="summary-title">📊 队列订单总数</div>
            <div className="summary-value">{summary.total}</div>
            <div className="summary-sub">本角色可见全部订单</div>
          </div>
          <div className="summary-card" onClick={() => setStatusFilter("processing")} style={{ cursor: "pointer" }}>
            <div className="summary-title">⏳ 处理中</div>
            <div className="summary-value" style={{ color: "#1890ff" }}>
              {summary.processing}
            </div>
            <div className="summary-sub">点击筛选查看</div>
          </div>
          <div className="summary-card" onClick={() => setStatusFilter("reviewing")} style={{ cursor: "pointer" }}>
            <div className="summary-title">📝 复核中</div>
            <div className="summary-value" style={{ color: "#722ed1" }}>
              {summary.reviewing}
            </div>
            <div className="summary-sub">点击筛选查看</div>
          </div>
          <div className="summary-card">
            <div className="summary-title">⚠️ 已逾期</div>
            <div className="summary-value" style={{ color: "#ff4d4f" }}>
              {summary.overdue}
            </div>
            <div className="summary-sub">不能整批放行</div>
          </div>
        </div>
      )}

      {summary && summary.myPendingCount > 0 && (
        <div className="alert alert-info" style={{ marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            🎯 <strong>待我处理：{summary.myPendingCount} 单</strong>，请优先处理以确保月底关账顺利完成。
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              if (user.role === "registrar") setStatusFilter("returned_for_correction");
              else if (user.role === "audit_supervisor") setStatusFilter("pending_dispatch");
              else if (user.role === "review_leader") setStatusFilter("reviewing");
              else if (user.role === "dispatch_customer_service") setStatusFilter("pending_dispatch");
              else setStatusFilter("processing");
            }}
          >
            快速筛选
          </button>
        </div>
      )}

      {selectedHasOverdue && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          ⚠️ 已选择包含逾期订单 <strong>{selectedOverdueOrders.map((o) => o.order_no).join("、")}</strong>
          ，月底批量关闭不允许放行逾期订单，请先单独处理。
        </div>
      )}

      <div className="card" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ color: "#666", marginRight: 4 }}>状态筛选：</span>
            {[
              { value: "all", label: "全部" },
              { value: "pending_dispatch", label: "待派发" },
              { value: "processing", label: "处理中" },
              { value: "returned_for_correction", label: "退回补正" },
              { value: "reviewing", label: "复核中" },
              { value: "closed", label: "已关闭" },
            ].map((f) => (
              <button
                key={f.value}
                className={statusFilter === f.value ? "btn btn-primary btn-sm" : "btn btn-default btn-sm"}
                onClick={() => {
                  setStatusFilter(f.value);
                  setSelectedIds([]);
                  setBatchResult(null);
                }}
              >
                {f.label}
              </button>
            ))}
            {(user.role === "registrar") && (
              <button
                className={statusFilter === "returned_for_correction" ? "btn btn-danger btn-sm" : "btn btn-default btn-sm"}
                onClick={() => {
                  setStatusFilter("returned_for_correction");
                  setSelectedIds([]);
                  setBatchResult(null);
                }}
                style={{ marginLeft: 8 }}
              >
                🔴 我的待补正
              </button>
            )}
            {user.role === "audit_supervisor" && (
              <button
                className={statusFilter === "pending_dispatch" ? "btn btn-warning btn-sm" : "btn btn-default btn-sm"}
                onClick={() => {
                  setStatusFilter("pending_dispatch");
                  setSelectedIds([]);
                  setBatchResult(null);
                }}
                style={{ marginLeft: 8 }}
              >
                🟡 我的待审核
              </button>
            )}
            {user.role === "review_leader" && (
              <button
                className={statusFilter === "reviewing" ? "btn btn-purple btn-sm" : "btn btn-default btn-sm"}
                onClick={() => {
                  setStatusFilter("reviewing");
                  setSelectedIds([]);
                  setBatchResult(null);
                }}
                style={{ marginLeft: 8 }}
              >
                🟣 我的待复核
              </button>
            )}
            {user.role === "dispatch_customer_service" && (
              <button
                className={statusFilter === "pending_dispatch" ? "btn btn-warning btn-sm" : "btn btn-default btn-sm"}
                onClick={() => {
                  setStatusFilter("pending_dispatch");
                  setSelectedIds([]);
                  setBatchResult(null);
                }}
                style={{ marginLeft: 8 }}
              >
                🚚 待派单
              </button>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {selectedIds.length > 0 && (
              <span style={{ color: "#666", fontSize: 13 }}>
                已选 <strong style={{ color: "#1890ff" }}>{selectedIds.length}</strong> 条
                {selectedHasOverdue && (
                  <span style={{ color: "#ff4d4f", marginLeft: 8 }}>
                    （含逾期 {selectedOverdueOrders.length} 条，不能批量关闭）
                  </span>
                )}
              </span>
            )}
            {(user.role === "review_leader" || user.role === "city_manager") && (
              <>
                <button className="btn btn-default btn-sm" onClick={() => setSelectedIds([])}>
                  清空选择
                </button>
                <button
                  className={canBatchClose ? "btn btn-success btn-sm" : "btn btn-disabled btn-sm"}
                  onClick={handleBatchClose}
                  disabled={!canBatchClose}
                >
                  📦 批量关闭归档
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>
        ) : orders.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: "#999" }}>
            暂无数据（当前角色：{roleLabels[user.role]} - {queueName}）
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                {(user.role === "review_leader" || user.role === "city_manager") && (
                  <th style={{ width: 40 }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.length === filterSelected.length && filterSelected.length > 0}
                      onChange={handleToggleSelectAll}
                    />
                  </th>
                )}
                <th>订单编号</th>
                <th>标题</th>
                <th>分类</th>
                <th>客户</th>
                <th>城市</th>
                <th>状态</th>
                <th>异常</th>
                <th>责任人</th>
                <th>预约时间</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const isOverdue = order.is_overdue === 1;
                const canSelect = order.status === "processing" || order.status === "reviewing";
                return (
                  <tr key={order.id} style={isOverdue ? { background: "#fff2f0" } : undefined}>
                    {(user.role === "review_leader" || user.role === "city_manager") && (
                      <td>
                        {canSelect ? (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(order.id)}
                            onChange={() => handleToggleSelect(order.id)}
                          />
                        ) : (
                          <span style={{ color: "#ccc", fontSize: 11 }}>-</span>
                        )}
                      </td>
                    )}
                    <td>
                      <a
                        href="#"
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`/orders/${order.id}`);
                        }}
                        style={{ color: "#1890ff" }}
                      >
                        {order.order_no}
                      </a>
                      {isOverdue && (
                        <span
                          style={{
                            display: "block",
                            fontSize: 10,
                            color: "#ff4d4f",
                            marginTop: 2,
                          }}
                        >
                          ⚠️ 已逾期
                        </span>
                      )}
                    </td>
                    <td>{order.title}</td>
                    <td>{categoryLabels[order.category]}</td>
                    <td>
                      {order.customer_name}
                      <div style={{ fontSize: 11, color: "#999" }}>{order.customer_phone}</div>
                    </td>
                    <td>{order.city}</td>
                    <td>
                      <span className={getStatusTagClass(order.status)}>
                        {statusLabels[order.status]}
                      </span>
                    </td>
                    <td>
                      {order.exception_type !== "none" ? (
                        <span className="tag tag-red">{exceptionLabels[order.exception_type]}</span>
                      ) : (
                        <span className="tag tag-green">正常</span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: 12 }}>{getResponsiblePerson(order)}</div>
                      {order.queueName && (
                        <div style={{ fontSize: 10, color: "#999", marginTop: 2 }}>{order.queueName}</div>
                      )}
                    </td>
                    <td>{order.appointment_time}</td>
                    <td>{order.created_at}</td>
                    <td>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button
                          className="btn btn-link btn-sm"
                          onClick={() => navigate(`/orders/${order.id}`)}
                        >
                          查看
                        </button>
                        {isOverdue && user.role === "service_supervisor" && (
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => handleMarkOverdue(order.id)}
                          >
                            标记逾期
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {batchResult?.show && (
        <div className="modal-overlay" onClick={() => setBatchResult(null)}>
          <div
            className="modal"
            style={{ width: 600 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <span>📊 批量处理结果</span>
              <button className="modal-close" onClick={() => setBatchResult(null)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 16,
                  marginBottom: 20,
                }}
              >
                <div
                  style={{
                    padding: 16,
                    textAlign: "center",
                    background: "#f6ffed",
                    borderRadius: 8,
                    border: "1px solid #b7eb8f",
                  }}
                >
                  <div style={{ fontSize: 32, color: "#52c41a", fontWeight: "bold" }}>
                    {batchResult.successCount}
                  </div>
                  <div style={{ color: "#389e0d", fontSize: 13 }}>成功关闭</div>
                </div>
                <div
                  style={{
                    padding: 16,
                    textAlign: "center",
                    background: "#fff2f0",
                    borderRadius: 8,
                    border: "1px solid #ffccc7",
                  }}
                >
                  <div style={{ fontSize: 32, color: "#ff4d4f", fontWeight: "bold" }}>
                    {batchResult.failCount}
                  </div>
                  <div style={{ color: "#cf1322", fontSize: 13 }}>处理失败</div>
                </div>
              </div>

              {batchResult.failedOrders.length > 0 && (
                <div>
                  <div style={{ marginBottom: 8, fontWeight: 500, color: "#cf1322" }}>
                    失败订单列表：
                  </div>
                  <div
                    style={{
                      maxHeight: 250,
                      overflowY: "auto",
                      border: "1px solid #f0f0f0",
                      borderRadius: 6,
                    }}
                  >
                    <table className="table" style={{ margin: 0 }}>
                      <thead>
                        <tr>
                          <th style={{ padding: "8px 12px" }}>订单编号</th>
                          <th style={{ padding: "8px 12px" }}>失败原因</th>
                        </tr>
                      </thead>
                      <tbody>
                        {batchResult.failedOrders.map((o) => (
                          <tr key={o.id}>
                            <td style={{ padding: "8px 12px" }}>
                              <a
                                href="#"
                                onClick={(e) => {
                                  e.preventDefault();
                                  navigate(`/orders/${o.id}`);
                                  setBatchResult(null);
                                }}
                                style={{ color: "#1890ff" }}
                              >
                                {o.order_no}
                              </a>
                            </td>
                            <td style={{ padding: "8px 12px", color: "#ff4d4f" }}>
                              {o.reason}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ marginTop: 8, fontSize: 12, color: "#999" }}>
                    请点击订单号进入详情页单独处理这些订单。
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-primary"
                onClick={() => setBatchResult(null)}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
