import { useEffect, useState } from "react";
import { useNavigate, Link, useSearchParams } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import { api, SettlementRecord, statusMap } from "~/lib/api";

export default function Records() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [records, setRecords] = useState<SettlementRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const getInitialDiffFilter = () => {
    if (searchParams.get("diff_pending") === "1") return "diff_pending";
    if (searchParams.get("ever_had_difference") === "1") return "ever_diff";
    if (searchParams.get("has_difference") === "1") return "has_diff";
    if (searchParams.get("has_difference") === "0") return "no_diff";
    return "";
  };

  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [diffFilter, setDiffFilter] = useState(getInitialDiffFilter());
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [formData, setFormData] = useState({
    record_no: "",
    settlement_date: "",
    amount: "",
    currency: "USD",
    payer: "",
    bank: "",
    bank_reference_no: "",
    evidence_description: "",
  });
  const [error, setError] = useState("");

  const userRole = typeof window !== "undefined" ? localStorage.getItem("userRole") : "";

  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) {
      navigate("/login");
      return;
    }
    loadRecords();
  }, [page, statusFilter, diffFilter, navigate]);

  const loadRecords = async () => {
    setLoading(true);
    try {
      const params: any = { page, page_size: pageSize };
      if (statusFilter) params.status = statusFilter;
      if (diffFilter === "has_diff") params.has_difference = 1;
      if (diffFilter === "no_diff") params.has_difference = 0;
      if (diffFilter === "ever_diff") params.ever_had_difference = 1;
      if (diffFilter === "diff_pending") params.diff_pending = 1;

      const data = await api.getRecords(params);
      setRecords(data.records);
      setTotal(data.total);
    } catch (err: any) {
      console.error("加载收汇记录失败", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    try {
      await api.createRecord({
        ...formData,
        amount: parseFloat(formData.amount),
      });
      setShowCreateModal(false);
      setFormData({
        record_no: "",
        settlement_date: "",
        amount: "",
        currency: "USD",
        payer: "",
        bank: "",
        bank_reference_no: "",
        evidence_description: "",
      });
      loadRecords();
    } catch (err: any) {
      setError(err.message || "创建失败");
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  const renderStatusBadge = (status: string, hasDifference: number) => (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
      <span className={`status-badge status-${status}`}>
        {statusMap[status] || status}
      </span>
      {hasDifference === 1 && (
        <span className="status-badge difference-badge">存在差异</span>
      )}
    </div>
  );

  return (
    <AppLayout>
      <div className="page-header">
        <h1 className="page-title">收汇记录</h1>
        <p className="page-desc">收汇记录登记、过程核验、复核归档全流程管理</p>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">收汇记录列表</div>
          {userRole === "salesman" && (
            <button
              className="btn btn-primary"
              onClick={() => setShowCreateModal(true)}
            >
              + 新增收汇记录
            </button>
          )}
        </div>

        <div className="filter-bar">
          <div className="filter-item">
            <span className="filter-label">状态：</span>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部状态</option>
              <option value="draft">草稿</option>
              <option value="pending_review">待复核</option>
              <option value="archived">已归档</option>
            </select>
          </div>
          <div className="filter-item">
            <span className="filter-label">差异口径：</span>
            <select
              value={diffFilter}
              onChange={(e) => {
                setDiffFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">全部</option>
              <option value="ever_diff">历史曾有差异</option>
              <option value="has_diff">当前存在差异</option>
              <option value="diff_pending">待补正</option>
              <option value="no_diff">无差异</option>
            </select>
          </div>
          <div style={{ marginLeft: "auto", fontSize: "13px", color: "#6b7280" }}>
            共 {total} 条记录
          </div>
        </div>

        {loading ? (
          <div className="empty-state">加载中...</div>
        ) : records.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <div className="empty-text">暂无收汇记录</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>收汇编号</th>
                <th>收汇日期</th>
                <th>金额</th>
                <th>付款人</th>
                <th>银行</th>
                <th>状态</th>
                <th>创建人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  <td>
                    <Link to={`/records/${record.id}`} className="record-link">
                      {record.record_no}
                    </Link>
                  </td>
                  <td>{record.settlement_date}</td>
                  <td>
                    {record.currency} {record.amount.toLocaleString()}
                  </td>
                  <td style={{ maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {record.payer}
                  </td>
                  <td>{record.bank}</td>
                  <td>{renderStatusBadge(record.status, record.has_difference)}</td>
                  <td>{record.created_by_name}</td>
                  <td>
                    <Link to={`/records/${record.id}`} className="btn btn-sm btn-outline">
                      查看详情
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {totalPages > 1 && (
          <div className="pagination">
            <button
              className="pagination-btn"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                className={`pagination-btn ${p === page ? "active" : ""}`}
                onClick={() => setPage(p)}
              >
                {p}
              </button>
            ))}
            <button
              className="pagination-btn"
              disabled={page === totalPages}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </button>
          </div>
        )}
      </div>

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">新增收汇记录</div>
            {error && <div className="alert alert-error">{error}</div>}
            <form onSubmit={handleCreate}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">收汇编号 *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.record_no}
                    onChange={(e) =>
                      setFormData({ ...formData, record_no: e.target.value })
                    }
                    required
                    placeholder="如：SH20250601001"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">收汇日期 *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={formData.settlement_date}
                    onChange={(e) =>
                      setFormData({ ...formData, settlement_date: e.target.value })
                    }
                    required
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">金额 *</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-input"
                    value={formData.amount}
                    onChange={(e) =>
                      setFormData({ ...formData, amount: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">币种</label>
                  <select
                    className="form-input"
                    value={formData.currency}
                    onChange={(e) =>
                      setFormData({ ...formData, currency: e.target.value })
                    }
                  >
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                    <option value="JPY">JPY</option>
                    <option value="CNY">CNY</option>
                  </select>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">付款人 *</label>
                <input
                  type="text"
                  className="form-input"
                  value={formData.payer}
                  onChange={(e) =>
                    setFormData({ ...formData, payer: e.target.value })
                  }
                  required
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">银行 *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.bank}
                    onChange={(e) =>
                      setFormData({ ...formData, bank: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">银行参考号</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.bank_reference_no}
                    onChange={(e) =>
                      setFormData({ ...formData, bank_reference_no: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">证据说明</label>
                <textarea
                  className="form-textarea"
                  value={formData.evidence_description}
                  onChange={(e) =>
                    setFormData({ ...formData, evidence_description: e.target.value })
                  }
                  placeholder="相关证据或备注说明"
                />
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  创建草稿
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
