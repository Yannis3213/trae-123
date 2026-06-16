import { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "@remix-run/react";
import {
  getOrders,
  getOrderSummary,
  statusLabels,
  statusColors,
  categoryLabels,
  exceptionLabels,
  exceptionColors,
  roleLabels,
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
  }, [page, statusFilter, categoryFilter, exceptionFilter, isOverdueFilter, keyword]);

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

  return (
    <div>
      <h1 className="page-title">订单队列</h1>

      <div style={{ display: "flex", gap: 20 }}>
        <div style={{ flex: 1 }}>
          <div className="filter-bar card">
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
                  <th>服务类型</th>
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
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id} style={{ cursor: "pointer" }} onClick={() => goToDetail(order.id)}>
                      <td style={{ color: "#1890ff" }}>{order.order_no}</td>
                      <td>{order.title}</td>
                      <td>{categoryLabels[order.category]}</td>
                      <td>{order.customer_name}</td>
                      <td>{order.service_type}</td>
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
              <span className="page-info">共 {total} 条</span>
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                上一页
              </button>
              <span className="page-info">
                {page} / {totalPages || 1}
              </span>
              <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                下一页
              </button>
            </div>
          </div>
        </div>

        <div style={{ width: 280, flexShrink: 0 }}>
          <div className="card" style={{ padding: 16, marginBottom: 16 }}>
            <h3 style={{ fontSize: 15, marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid #f0f0f0" }}>
              📊 订单概览
            </h3>
            {summary && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div
                  style={{
                    padding: 12,
                    background: "#fffbe6",
                    borderRadius: 6,
                    textAlign: "center",
                    cursor: "pointer",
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
                </div>
                <div
                  style={{
                    padding: 12,
                    background: "#e6f7ff",
                    borderRadius: 6,
                    textAlign: "center",
                    cursor: "pointer",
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
                </div>
                <div
                  style={{
                    padding: 12,
                    background: "#f6ffed",
                    borderRadius: 6,
                    textAlign: "center",
                    cursor: "pointer",
                    gridColumn: "span 2",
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
                </div>
              </div>
            )}
          </div>

          {summary && summary.overdue > 0 && (
            <div
              className="alert alert-warning"
              style={{ marginBottom: 16, cursor: "pointer" }}
              onClick={() => {
                setIsOverdueFilter("true");
                setStatusFilter("");
                setPage(1);
              }}
            >
              ⚠️ 有 <strong>{summary.overdue}</strong> 个逾期订单需处理
            </div>
          )}

          {summary && summary.exceptions > 0 && (
            <div
              className="alert alert-error"
              style={{ marginBottom: 16, cursor: "pointer" }}
              onClick={() => {
                setExceptionFilter("material_shortage");
                setIsOverdueFilter("");
                setStatusFilter("");
                setPage(1);
              }}
            >
              ❗ 有 <strong>{summary.exceptions}</strong> 个异常订单需关注
            </div>
          )}

          <div className="card" style={{ padding: 16 }}>
            <h3 style={{ fontSize: 15, marginBottom: 12, paddingBottom: 10, borderBottom: "1px solid #f0f0f0" }}>
              👤 当前角色
            </h3>
            <div style={{ fontSize: 16, fontWeight: 600, color: "#1890ff" }}>
              {roleLabels[user.role]}
            </div>
            <div style={{ fontSize: 13, color: "#666", marginTop: 4 }}>{user.name}</div>
            <div style={{ fontSize: 12, color: "#999", marginTop: 8, lineHeight: 1.6 }}>
              {user.role === "registrar" && "负责订单登记、发起和补正资料"}
              {user.role === "audit_supervisor" && "负责订单审核办理"}
              {user.role === "review_leader" && "负责订单复核和归档"}
              {user.role === "dispatch_customer_service" && "负责派单客服队列处理"}
              {user.role === "service_supervisor" && "负责服务督导队列管理"}
              {user.role === "city_manager" && "负责城市经理队列统筹"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
