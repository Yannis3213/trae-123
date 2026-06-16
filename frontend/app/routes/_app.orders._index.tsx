import { useLoaderData, useNavigate } from "@remix-run/react";
import { useEffect, useState } from "react";
import { json } from "@remix-run/node";
import type { LoaderFunction } from "@remix-run/node";
import { ORDER_STATUS, STATUS_COLORS } from "~/utils/constants";
import { formatDateTime } from "~/utils/api";

interface OrderItem {
  id: number;
  order_no: string;
  elder_name: string;
  elder_id_card: string;
  room_no: string;
  nursing_level: string;
  status: string;
  status_display: string;
  version: number;
  source: string;
  batch_no: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

interface Statistics {
  total: number;
  draft: number;
  pending_audit: number;
  pending_verify: number;
  returned: number;
  archived: number;
}

export default function OrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState("");
  const [keyword, setKeyword] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const token = localStorage.getItem("token");
    
    try {
      const statsRes = await fetch("http://localhost:8006/api/statistics", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (statsRes.ok) {
        setStatistics(await statsRes.json());
      }

      const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
        status: statusFilter,
        keyword: keyword,
      });

      const ordersRes = await fetch(`http://localhost:8006/api/orders?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (ordersRes.ok) {
        const data = await ordersRes.json();
        setOrders(data.items);
        setTotal(data.total);
      }
    } catch (error) {
      console.error("获取数据失败:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, statusFilter]);

  const handleSearch = () => {
    setPage(1);
    fetchData();
  };

  const handleViewDetail = (id: number) => {
    navigate(`/orders/${id}`);
  };

  const handleCreate = () => {
    navigate("/orders/new");
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(orders.map((o) => o.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    }
  };

  const handleBatch = async (operation: string, label: string) => {
    if (selectedIds.length === 0) {
      alert("请先选择要操作的服务单");
      return;
    }
    if (!confirm(`确定要${label}选中的 ${selectedIds.length} 条服务单吗？`)) {
      return;
    }

    const token = localStorage.getItem("token");
    const items = orders
      .filter((o) => selectedIds.includes(o.id))
      .map((o) => ({ order_id: o.id, version: o.version }));

    try {
      const res = await fetch("http://localhost:8006/api/orders/batch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ operation, items }),
      });
      const data = await res.json();
      const failedDetails = data.results
        .filter((r: any) => !r.success)
        .map(
          (r: any) =>
            `${r.elder_name || r.order_no}: [${r.error_type || "error"}] ${r.error}`
        )
        .join("\n");
      let msg = `批量${label}完成：成功 ${data.success_count} 条，失败 ${data.failed_count} 条`;
      if (failedDetails) msg += `\n\n失败详情：\n${failedDetails}`;
      alert(msg);
      fetchData();
      setSelectedIds([]);
    } catch (error) {
      alert("批量操作失败");
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  const statCards = statistics
    ? [
        { label: "全部", value: statistics.total, color: "#3b82f6" },
        { label: "草稿", value: statistics.draft, color: "#6b7280" },
        { label: "待审核", value: statistics.pending_audit, color: "#f59e0b" },
        { label: "待复核", value: statistics.pending_verify, color: "#3b82f6" },
        { label: "已退回", value: statistics.returned, color: "#ef4444" },
        { label: "已归档", value: statistics.archived, color: "#10b981" },
      ]
    : [];

  const canCreate = user?.role === "registrar";
  const canBatchSubmit = user?.role === "registrar";
  const canBatchAudit = user?.role === "auditor";
  const canBatchVerify = user?.role === "verifier";

  return (
    <div>
      <div className="statistics-grid">
        {statCards.map((stat, idx) => (
          <div key={idx} className="stat-card">
            <div className="stat-card-label">{stat.label}</div>
            <div className="stat-card-value" style={{ color: stat.color }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-title">餐食服务单列表</div>

        <div className="toolbar">
          <div className="toolbar-left">
            {canCreate && (
              <button className="btn btn-primary" onClick={handleCreate}>
                + 新建服务单
              </button>
            )}
            {canBatchSubmit && (
              <button
                className="btn btn-success"
                onClick={() => handleBatch("submit", "提交")}
                disabled={selectedIds.length === 0}
              >
                批量提交
              </button>
            )}
            {canBatchAudit && (
              <>
                <button
                  className="btn btn-success"
                  onClick={() => handleBatch("audit_pass", "审核通过")}
                  disabled={selectedIds.length === 0}
                >
                  批量审核通过
                </button>
                <button
                  className="btn btn-danger"
                  onClick={() => handleBatch("audit_reject", "审核退回")}
                  disabled={selectedIds.length === 0}
                >
                  批量审核退回
                </button>
              </>
            )}
            {canBatchVerify && (
              <>
                <button
                  className="btn btn-success"
                  onClick={() => handleBatch("verify_pass", "复核通过")}
                  disabled={selectedIds.length === 0}
                >
                  批量复核通过
                </button>
                <button
                  className="btn btn-danger"
                  onClick={() => handleBatch("verify_reject", "复核退回")}
                  disabled={selectedIds.length === 0}
                >
                  批量复核退回
                </button>
              </>
            )}
          </div>
          <div className="toolbar-right">
            <select
              className="form-input"
              style={{ width: "140px" }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部状态</option>
              {Object.entries(ORDER_STATUS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              className="search-input"
              placeholder="搜索单号/姓名/身份证"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
            <button className="btn btn-primary" onClick={handleSearch}>
              搜索
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: "center", padding: "40px" }}>加载中...</div>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th style={{ width: "40px" }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.length === orders.length && orders.length > 0}
                      onChange={handleSelectAll}
                    />
                  </th>
                  <th>服务单号</th>
                  <th>老人姓名</th>
                  <th>房间号</th>
                  <th>护理等级</th>
                  <th>状态</th>
                  <th>来源</th>
                  <th>创建人</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: "center", padding: "40px", color: "#9ca3af" }}>
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(order.id)}
                          onChange={(e) => handleSelect(order.id, e.target.checked)}
                        />
                      </td>
                      <td>{order.order_no}</td>
                      <td>{order.elder_name}</td>
                      <td>{order.room_no}</td>
                      <td>{order.nursing_level}</td>
                      <td>
                        <span
                          className="status-tag"
                          style={{ backgroundColor: STATUS_COLORS[order.status] || "#6b7280" }}
                        >
                          {order.status_display}
                        </span>
                      </td>
                      <td>{order.source}</td>
                      <td>{order.created_by}</td>
                      <td>{formatDateTime(order.created_at)}</td>
                      <td>
                        <button
                          className="btn btn-sm btn-default"
                          onClick={() => handleViewDetail(order.id)}
                        >
                          详情
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <div className="pagination">
              <span style={{ color: "#6b7280", marginRight: "12px" }}>
                共 {total} 条
              </span>
              <button
                className="pagination-btn"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                上一页
              </button>
              <span style={{ margin: "0 8px" }}>
                {page} / {totalPages || 1}
              </span>
              <button
                className="pagination-btn"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                下一页
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
