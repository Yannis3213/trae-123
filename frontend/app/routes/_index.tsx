import { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "@remix-run/react";
import {
  getOrders,
  getOrderSummary,
  statusLabels,
  categoryLabels,
  exceptionLabels,
  roleLabels,
  roleQueueNames,
  roleDescriptions,
} from "~/api";
import type { Order, OrderSummary, UserInfo } from "~/api";
import type { OrderStatus, OrderCategory, ExceptionType } from "~/types";

export default function Index() {
  const navigate = useNavigate();
  const { user } = useOutletContext<{ user: UserInfo; setUser: (u: UserInfo) => void }>();
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [statusFilter, setStatusFilter] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [exceptionFilter, setExceptionFilter] = useState<string>("");
  const [isOverdueFilter, setIsOverdueFilter] = useState<string>("");
  const [keyword, setKeyword] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params: any = { page, pageSize };
      if (statusFilter) params.status = statusFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (exceptionFilter) params.exceptionType = exceptionFilter;
      if (isOverdueFilter) params.isOverdue = isOverdueFilter === "true";
      if (keyword) params.keyword = keyword;

      const [ordersRes, summaryRes] = await Promise.all([
        getOrders(params),
        getOrderSummary(),
      ]);

      if (ordersRes.success) {
        setOrders(ordersRes.data || []);
        setTotal(ordersRes.total || 0);
      }
      if (summaryRes.success && summaryRes.data) {
        setSummary(summaryRes.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, statusFilter, categoryFilter, exceptionFilter, isOverdueFilter, keyword, refreshKey]);

  const handleSearch = () => {
    setPage(1);
    fetchData();
  };

  const handleReset = () => {
    setStatusFilter("");
    setCategoryFilter("");
    setExceptionFilter("");
    setIsOverdueFilter("");
    setKeyword("");
    setPage(1);
  };

  const goToDetail = (id: number) => {
    navigate(`/orders/${id}`);
  };

  const statusOptions: { value: OrderStatus | ""; label: string }[] = [
    { value: "", label: "全部状态" },
    { value: "pending_dispatch", label: "待派发" },
    { value: "processing", label: "处理中" },
    { value: "returned_for_correction", label: "退回补正" },
    { value: "closed", label: "已关闭" },
  ];

  const categoryOptions: { value: OrderCategory | ""; label: string }[] = [
    { value: "", label: "全部分类" },
    { value: "customer_appointment", label: "客户预约" },
    { value: "service_dispatch", label: "服务派单" },
    { value: "completion_followup", label: "完工回访" },
  ];

  const exceptionOptions: { value: ExceptionType | ""; label: string }[] = [
    { value: "", label: "全部异常" },
    { value: "none", label: "正常" },
    { value: "material_shortage", label: "缺料" },
    { value: "timeout", label: "超时" },
    { value: "returned_correction", label: "退回补正" },
    { value: "status_conflict", label: "状态冲突" },
  ];

  const getStatusTagClass = (status: OrderStatus) => {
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

  const getExceptionTagClass = (type: ExceptionType) => {
    switch (type) {
      case "none":
        return "tag tag-green";
      case "material_shortage":
        return "tag tag-yellow";
      case "timeout":
        return "tag tag-red";
      case "returned_correction":
        return "tag tag-magenta";
      case "status_conflict":
        return "tag tag-purple";
      default:
        return "tag tag-blue";
    }
  };

  const totalPages = Math.ceil(total / pageSize);
  const queueName = roleQueueNames[user.role];

  const getRoleSpecificFilters = () => {
    switch (user.role) {
      case "registrar":
        return (
          <div className="filter-group">
            <button
              className={`btn btn-sm ${statusFilter === "returned_for_correction" ? "btn-primary" : "btn-default"}`}
              onClick={() => {
                setStatusFilter(statusFilter === "returned_for_correction" ? "" : "returned_for_correction");
                setPage(1);
              }}
            >
              ⚠️ 待补正 {summary?.myPendingCount ? `(${summary.myPendingCount})` : ""}
            </button>
          </div>
        );
      case "audit_supervisor":
        return (
          <div className="filter-group">
            <button
              className={`btn btn-sm ${statusFilter === "pending_dispatch" ? "btn-primary" : "btn-default"}`}
              onClick={() => {
                setStatusFilter(statusFilter === "pending_dispatch" ? "" : "pending_dispatch");
                setPage(1);
              }}
            >
              📋 待审核 {summary?.myPendingCount ? `(${summary.myPendingCount})` : ""}
            </button>
          </div>
        );
      case "review_leader":
        return (
          <div className="filter-group">
            <button
              className={`btn btn-sm ${statusFilter === "processing" ? "btn-primary" : "btn-default"}`}
              onClick={() => {
                setStatusFilter(statusFilter === "processing" ? "" : "processing");
                setPage(1);
              }}
            >
              ✅ 待复核 {summary?.myPendingCount ? `(${summary.myPendingCount})` : ""}
            </button>
          </div>
        );
      case "dispatch_customer_service":
        return (
          <div className="filter-group">
            <button
              className={`btn btn-sm ${statusFilter === "pending_dispatch" ? "btn-primary" : "btn-default"}`}
              onClick={() => {
                setStatusFilter(statusFilter === "pending_dispatch" ? "" : "pending_dispatch");
                setPage(1);
              }}
            >
              🚚 待派单
            </button>
          </div>
        );
      case "service_supervisor":
        return (
          <div className="filter-group">
            <button
              className={`btn btn-sm ${exceptionFilter !== "" ? "btn-primary" : "btn-default"}`}
              onClick={() => {
                setExceptionFilter(exceptionFilter === "" ? "material_shortage" : "");
                setPage(1);
              }}
            >
              ⚠️ 异常订单
            </button>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
        <div>
          <h1 className="page-title" style={{ marginBottom: 4 }}>
            📋 {queueName}
          </h1>
          <div style={{ color: "#666", fontSize: 13 }}>{roleDescriptions[user.role]}</div>
        </div>
        <div style={{ color: "#999", fontSize: 13 }}>
          当前角色：<span style={{ color: "#1890ff", fontWeight: 500 }}>{roleLabels[user.role]}</span>
          {" · "}共 <strong style={{ color: "#333" }}>{total}</strong> 条
        </div>
      </div>

      <div style={{ display: "flex", gap: 20 }}>
        <div style={{ flex: 1 }}>
          <div className="filter-bar card">
            {getRoleSpecificFilters()}

            <div className="filter-group">
              <span className="filter-label">状态</span>
              <select
                className="filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="filter-group">
              <span className="filter-label">分类</span>
              <select
                className="filter-select"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                {categoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="filter-group">
              <span className="filter-label">异常</span>
              <select
                className="filter-select"
                value={exceptionFilter}
                onChange={(e) => setExceptionFilter(e.target.value)}
              >
                {exceptionOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="filter-group">
              <span className="filter-label">逾期</span>
              <select
                className="filter-select"
                value={isOverdueFilter}
                onChange={(e) => setIsOverdueFilter(e.target.value)}
              >
                <option value="">全部</option>
                <option value="true">是</option>
                <option value="false">否</option>
              </select>
            </div>
            <div className="filter-group">
              <input
                type="text"
                className="filter-input"
                placeholder="搜索订单号/标题/客户名"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
            </div>
            <button className="btn btn-primary btn-sm" onClick={handleSearch}>
              搜索
            </button>
            <button className="btn btn-default btn-sm" onClick={handleReset}>
              重置
            </button>
          </div>

          <div className="card" style={{ overflow: "hidden" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>订单号</th>
                  <th>标题</th>
                  <th>分类</th>
                  <th>客户</th>
                  <th>责任人</th>
                  <th>状态</th>
                  <th>异常</th>
                  <th>逾期</th>
                  <th>预约时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: "center", padding: 40, color: "#999" }}>
                      加载中...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: "center", padding: 40, color: "#999" }}>
                      {queueName}暂无数据
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id} style={{ cursor: "pointer" }} onClick={() => goToDetail(order.id)}>
                      <td style={{ color: "#1890ff" }}>{order.order_no}</td>
                      <td>
                        {order.title}
                        {order.is_overdue === 1 && (
                          <span className="tag tag-red" style={{ marginLeft: 6 }}>
                            逾期
                          </span>
                        )}
                      </td>
                      <td>{categoryLabels[order.category]}</td>
                      <td>{order.customer_name}</td>
                      <td style={{ fontSize: 12, color: "#666" }}>
                        {getResponsiblePerson(order, user.role)}
                      </td>
                      <td>
                        <span className={getStatusTagClass(order.status)}>
                          {statusLabels[order.status]}
                        </span>
                      </td>
                      <td>
                        <span className={getExceptionTagClass(order.exception_type)}>
                          {exceptionLabels[order.exception_type]}
                        </span>
                      </td>
                      <td>
                        {order.is_overdue ? (
                          <span className="tag tag-red">是</span>
                        ) : (
                          <span className="tag tag-green">否</span>
                        )}
                      </td>
                      <td style={{ fontSize: 12, color: "#666" }}>{order.appointment_time}</td>
                      <td>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            goToDetail(order.id);
                          }}
                        >
                          详情
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <div className="pagination" style={{ padding: "12px 16px" }}>
              <span className="page-info">共 {total} 条（{queueName}）</span>
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                上一页
              </button>
              <span className="page-info">
                {page} / {totalPages || 1}
              </span>
              <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                下一页
              </button>
              <button className="btn btn-default btn-sm" onClick={() => setRefreshKey((k) => k + 1)} style={{ marginLeft: 12 }}>
                🔄 刷新
              </button>
            </div>
          </div>
        </div>

        <div style={{ width: 280, flexShrink: 0 }}>
          <div className="card" style={{ padding: 16, marginBottom: 16 }}>
            <h3 style={{ fontSize: 15, marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid #f0f0f0" }}>
              📊 订单摘要（{queueName}）
            </h3>
            {summary && (
              <div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div
                    style={{
                      padding: 12,
                      background: "#fffbe6",
                      borderRadius: 6,
                      textAlign: "center",
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                    onClick={() => {
                      setCategoryFilter("customer_appointment");
                      setStatusFilter("");
                      setPage(1);
                    }}
                  >
                    <div style={{ fontSize: 24, fontWeight: 600, color: "#faad14" }}>
                      {summary.categories["customer_appointment"]?.total || 0}
                    </div>
                    <div style={{ fontSize: 12, color: "#666", marginTop: 4 }}>客户预约</div>
                    <div style={{ fontSize: 11, color: "#999", marginTop: 2 }}>
                      待派发 {summary.categories["customer_appointment"]?.pending || 0}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: 12,
                      background: "#e6f7ff",
                      borderRadius: 6,
                      textAlign: "center",
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                    onClick={() => {
                      setCategoryFilter("service_dispatch");
                      setStatusFilter("");
                      setPage(1);
                    }}
                  >
                    <div style={{ fontSize: 24, fontWeight: 600, color: "#1890ff" }}>
                      {summary.categories["service_dispatch"]?.total || 0}
                    </div>
                    <div style={{ fontSize: 12, color: "#666", marginTop: 4 }}>服务派单</div>
                    <div style={{ fontSize: 11, color: "#999", marginTop: 2 }}>
                      处理中 {summary.categories["service_dispatch"]?.processing || 0}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: 12,
                      background: "#f6ffed",
                      borderRadius: 6,
                      textAlign: "center",
                      cursor: "pointer",
                      gridColumn: "span 2",
                      transition: "all 0.2s",
                    }}
                    onClick={() => {
                      setCategoryFilter("completion_followup");
                      setStatusFilter("");
                      setPage(1);
                    }}
                  >
                    <div style={{ fontSize: 24, fontWeight: 600, color: "#52c41a" }}>
                      {summary.categories["completion_followup"]?.total || 0}
                    </div>
                    <div style={{ fontSize: 12, color: "#666", marginTop: 4 }}>完工回访</div>
                    <div style={{ fontSize: 11, color: "#999", marginTop: 2 }}>
                      已关闭 {summary.categories["completion_followup"]?.closed || 0}
                    </div>
                  </div>
                </div>

                {(summary.overdue > 0 || summary.exceptions > 0 || summary.myPendingCount > 0) && (
                  <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid #f0f0f0" }}>
                    {summary.myPendingCount > 0 && (
                      <div
                        className="alert alert-info"
                        style={{ marginBottom: 10, cursor: "pointer", padding: "10px 12px" }}
                        onClick={() => {
                          if (user.role === "registrar") setStatusFilter("returned_for_correction");
                          else if (user.role === "audit_supervisor") setStatusFilter("pending_dispatch");
                          else if (user.role === "review_leader") setStatusFilter("processing");
                          setPage(1);
                        }}
                      >
                        📝 有 <strong>{summary.myPendingCount}</strong> 个待我处理
                      </div>
                    )}
                    {summary.overdue > 0 && (
                      <div
                        className="alert alert-warning"
                        style={{ marginBottom: 10, cursor: "pointer", padding: "10px 12px" }}
                        onClick={() => {
                          setIsOverdueFilter("true");
                          setStatusFilter("");
                          setPage(1);
                        }}
                      >
                        ⏰ 有 <strong>{summary.overdue}</strong> 个逾期订单
                      </div>
                    )}
                    {summary.exceptions > 0 && (
                      <div
                        className="alert alert-error"
                        style={{ cursor: "pointer", padding: "10px 12px" }}
                        onClick={() => {
                          setExceptionFilter("material_shortage");
                          setIsOverdueFilter("");
                          setStatusFilter("");
                          setPage(1);
                        }}
                      >
                        ⚠️ 有 <strong>{summary.exceptions}</strong> 个异常订单
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="card" style={{ padding: 16 }}>
            <h3 style={{ fontSize: 15, marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid #f0f0f0" }}>
              👤 当前角色信息
            </h3>
            <div style={{ fontSize: 16, fontWeight: 600, color: "#1890ff" }}>
              {roleLabels[user.role]}
            </div>
            <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>{user.name}</div>
            {user.city && <div style={{ fontSize: 12, color: "#999", marginTop: 2 }}>{user.city}</div>}
            <div style={{ fontSize: 12, color: "#888", marginTop: 10, lineHeight: 1.6, padding: "8px 10px", background: "#fafafa", borderRadius: 4 }}>
              {roleDescriptions[user.role]}
            </div>
            <button
              className="btn btn-default btn-sm"
              style={{ width: "100%", marginTop: 12 }}
              onClick={() => navigate("/month-end")}
            >
              📅 进入月底集中处理
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function getResponsiblePerson(order: Order, currentRole: string): string {
  switch (currentRole) {
    case "registrar":
      return order.audit_supervisor_name
        ? `审核: ${order.audit_supervisor_name}`
        : "待审核";
    case "audit_supervisor":
      return `登记: ${order.registrar_name || "未知"}`;
    case "review_leader":
      return order.audit_supervisor_name
        ? `审核: ${order.audit_supervisor_name}`
        : "待审核";
    case "dispatch_customer_service":
      return order.dispatch_customer_service_name
        ? `派单: ${order.dispatch_customer_service_name}`
        : "待派单";
    case "service_supervisor":
      return order.service_supervisor_name
        ? `督导: ${order.service_supervisor_name}`
        : "未指派";
    case "city_manager":
      if (order.closed_at) {
        return order.city_manager_name ? `经理: ${order.city_manager_name}` : "已结案";
      }
      return order.review_leader_name
        ? `复核: ${order.review_leader_name}`
        : order.audit_supervisor_name
        ? `审核: ${order.audit_supervisor_name}`
        : "处理中";
    default:
      return order.registrar_name || "未知";
  }
}
