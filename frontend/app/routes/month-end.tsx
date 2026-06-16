import { useEffect, useState } from "react";
import { useOutletContext, useNavigate } from "@remix-run/react";
import {
  getOrders,
  monthEndBatch,
  statusLabels,
  categoryLabels,
  exceptionLabels,
  roleLabels,
} from "~/api";
import type { Order, UserInfo } from "~/api";
import type { OrderStatus, OrderCategory, ExceptionType } from "~/types";

export default function MonthEnd() {
  const navigate = useNavigate();
  const { user } = useOutletContext<{ user: UserInfo; setUser: (u: UserInfo) => void }>();
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [message, setMessage] = useState<{ type: "success" | "error" | "warning"; text: string } | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("processing");
  const [isOverdueFilter, setIsOverdueFilter] = useState<string>("");
  const [exceptionFilter, setExceptionFilter] = useState<string>("");
  const [batchReason, setBatchReason] = useState("月底集中清理");
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState<string>("batch_close");
  const [batchLoading, setBatchLoading] = useState(false);

  const canBatch = user.role === "review_leader" || user.role === "city_manager";

  const fetchData = async () => {
    setLoading(true);
    try {
      const params: any = {
        page,
        pageSize,
        status: statusFilter,
      };
      if (isOverdueFilter) params.isOverdue = isOverdueFilter === "true";
      if (exceptionFilter) params.exceptionType = exceptionFilter;

      const res = await getOrders(params);
      if (res.success) {
        setOrders(res.data || []);
        setTotal(res.total || 0);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, statusFilter, isOverdueFilter, exceptionFilter]);

  useEffect(() => {
    setSelectedIds([]);
  }, [statusFilter, isOverdueFilter, exceptionFilter]);

  const showMsg = (type: "success" | "error" | "warning", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 4000);
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(orders.map((o) => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    }
  };

  const selectedOrders = orders.filter((o) => selectedIds.includes(o.id));
  const overdueCount = selectedOrders.filter((o) => o.is_overdue === 1).length;

  const openBatchModal = (action: string) => {
    if (selectedIds.length === 0) {
      showMsg("warning", "请先选择要处理的订单");
      return;
    }
    setBatchAction(action);
    setShowBatchModal(true);
  };

  const handleBatchSubmit = async () => {
    if (selectedIds.length === 0) return;

    if (batchAction === "batch_close" && overdueCount > 0) {
      showMsg(
        "error",
        `选中的订单中有 ${overdueCount} 个逾期订单，逾期单据不能整批放行，请逐个处理`
      );
      return;
    }

    setBatchLoading(true);
    try {
      const res = await monthEndBatch(selectedIds, batchAction, batchReason);
      if (res.success) {
        showMsg("success", res.message || "批量处理成功");
        setShowBatchModal(false);
        setSelectedIds([]);
        fetchData();
      } else {
        showMsg("error", res.message || "批量处理失败");
        if (res.data && (res.data as any).overdueCount) {
          showMsg(
            "error",
            `存在 ${(res.data as any).overdueCount} 个逾期订单，不能整批放行`
          );
        }
      }
    } catch (e) {
      showMsg("error", "网络错误");
    } finally {
      setBatchLoading(false);
    }
  };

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
  const allSelected = orders.length > 0 && selectedIds.length === orders.length;
  const someSelected = selectedIds.length > 0 && selectedIds.length < orders.length;

  return (
    <div>
      <h1 className="page-title">月底集中处理</h1>

      {message && (
        <div className={`alert alert-${message.type}`} style={{ marginBottom: 16 }}>
          {message.text}
        </div>
      )}

      {!canBatch && (
        <div className="alert alert-warning" style={{ marginBottom: 16 }}>
          ⚠️ 当前角色（{roleLabels[user.role]}）无月底批量处理权限，仅可查看
        </div>
      )}

      <div className="card" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <div className="filter-group">
              <span className="filter-label">状态</span>
              <select
                className="filter-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">全部状态</option>
                <option value="pending_dispatch">待派发</option>
                <option value="processing">处理中</option>
                <option value="returned_for_correction">退回补正</option>
                <option value="closed">已关闭</option>
              </select>
            </div>
            <div className="filter-group">
              <span className="filter-label">逾期</span>
              <select
                className="filter-select"
                value={isOverdueFilter}
                onChange={(e) => {
                  setIsOverdueFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">全部</option>
                <option value="true">仅逾期</option>
                <option value="false">非逾期</option>
              </select>
            </div>
            <div className="filter-group">
              <span className="filter-label">异常</span>
              <select
                className="filter-select"
                value={exceptionFilter}
                onChange={(e) => {
                  setExceptionFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">全部异常</option>
                <option value="none">正常</option>
                <option value="material_shortage">缺料</option>
                <option value="timeout">超时</option>
                <option value="returned_correction">退回补正</option>
                <option value="status_conflict">状态冲突</option>
              </select>
            </div>
          </div>

          {canBatch && (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="btn btn-danger"
                onClick={() => openBatchModal("batch_mark_overdue")}
                disabled={selectedIds.length === 0}
              >
                批量标记逾期
              </button>
              <button
                className="btn btn-success"
                onClick={() => openBatchModal("batch_close")}
                disabled={selectedIds.length === 0}
                style={{
                  opacity: selectedIds.length === 0 ? 0.5 : 1,
                }}
              >
                批量关闭归档
              </button>
            </div>
          )}
        </div>

        {selectedIds.length > 0 && (
          <div
            style={{
              marginTop: 12,
              padding: "10px 12px",
              background: "#e6f7ff",
              borderRadius: 4,
              fontSize: 13,
              color: "#1890ff",
            }}
          >
            已选择 <strong>{selectedIds.length}</strong> 个订单
            {overdueCount > 0 && (
              <span style={{ marginLeft: 16, color: "#ff4d4f" }}>
                （其中含 {overdueCount} 个逾期订单，不可整批放行）
              </span>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ overflow: "hidden" }}>
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                {canBatch && (
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someSelected;
                    }}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                  />
                )}
              </th>
              <th>订单号</th>
              <th>标题</th>
              <th>分类</th>
              <th>客户</th>
              <th>状态</th>
              <th>异常</th>
              <th>逾期</th>
              <th>预约时间</th>
              <th>金额</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={11} style={{ textAlign: "center", padding: 40, color: "#999" }}>
                  加载中...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: "center", padding: 40, color: "#999" }}>
                  暂无数据
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id}>
                  <td>
                    {canBatch && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(order.id)}
                        onChange={(e) => handleSelectOne(order.id, e.target.checked)}
                      />
                    )}
                  </td>
                  <td style={{ color: "#1890ff", cursor: "pointer" }} onClick={() => navigate(`/orders/${order.id}`)}>
                    {order.order_no}
                  </td>
                  <td>{order.title}</td>
                  <td>{categoryLabels[order.category]}</td>
                  <td>{order.customer_name}</td>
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
                  <td>¥{order.amount.toFixed(2)}</td>
                  <td>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => navigate(`/orders/${order.id}`)}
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

      {showBatchModal && (
        <div className="modal-overlay" onClick={() => !batchLoading && setShowBatchModal(false)}>
          <div
            className="modal"
            style={{ width: 480 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <span>
                {batchAction === "batch_close" ? "批量关闭归档" : "批量标记逾期"}
              </span>
              <button
                className="modal-close"
                onClick={() => setShowBatchModal(false)}
                disabled={batchLoading}
              >
                ×
              </button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 16 }}>
                确定要对选中的 <strong>{selectedIds.length}</strong> 个订单执行
                {batchAction === "batch_close" ? "批量关闭归档" : "批量标记逾期"}操作吗？
              </div>

              {batchAction === "batch_close" && overdueCount > 0 && (
                <div className="alert alert-error" style={{ marginBottom: 16 }}>
                  ❌ 选中订单中包含 <strong>{overdueCount}</strong> 个逾期订单
                  <br />
                  根据规则，<strong>逾期单据不能整批放行</strong>，请先逐个处理逾期订单后再批量操作。
                </div>
              )}

              {batchAction === "batch_close" && overdueCount === 0 && (
                <div className="alert alert-success" style={{ marginBottom: 16 }}>
                  ✅ 所选订单均无逾期，可正常批量关闭归档
                </div>
              )}

              <div className="form-item">
                <label className="form-label">处理原因/备注</label>
                <textarea
                  className="form-textarea"
                  value={batchReason}
                  onChange={(e) => setBatchReason(e.target.value)}
                  placeholder="请输入处理原因，操作将留痕记录"
                />
              </div>

              <div style={{ fontSize: 12, color: "#999" }}>
                提示：所有批量操作均会记录操作人、操作时间和处理原因，操作记录可反推责任。
              </div>
            </div>
            <div className="modal-footer">
              <button
                className="btn btn-default"
                onClick={() => setShowBatchModal(false)}
                disabled={batchLoading}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleBatchSubmit}
                disabled={batchLoading || (batchAction === "batch_close" && overdueCount > 0)}
              >
                {batchLoading ? "处理中..." : "确认提交"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
