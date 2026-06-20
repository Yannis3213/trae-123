import { useEffect, useState } from "react";
import { useNavigate, Link } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import { api, roleMap } from "~/lib/api";

interface AuditTrailWithRecord {
  id: number;
  record_id: number;
  record_no: string;
  action: string;
  from_status: string | null;
  to_status: string | null;
  operator_id: number;
  operator_name: string;
  operator_role: string;
  remark: string | null;
  evidence: string | null;
  exception_reason: string | null;
  created_at: string;
}

export default function AuditTrails() {
  const navigate = useNavigate();
  const [trails, setTrails] = useState<AuditTrailWithRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) {
      navigate("/login");
      return;
    }
    loadTrails();
  }, [page, navigate]);

  const loadTrails = async () => {
    setLoading(true);
    try {
      const data = await api.getAllAuditTrails({ page, page_size: pageSize });
      setTrails(data.trails);
      setTotal(data.total);
    } catch (err: any) {
      console.error("加载审计轨迹失败", err);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <AppLayout>
      <div className="page-header">
        <h1 className="page-title">审计轨迹</h1>
        <p className="page-desc">所有收汇记录的操作日志和状态变更历史</p>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">审计轨迹列表</div>
          <div style={{ fontSize: "13px", color: "#6b7280" }}>
            共 {total} 条记录
          </div>
        </div>

        {loading ? (
          <div className="empty-state">加载中...</div>
        ) : trails.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📝</div>
            <div className="empty-text">暂无审计轨迹</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>收汇编号</th>
                <th>操作</th>
                <th>从状态</th>
                <th>到状态</th>
                <th>操作人</th>
                <th>角色</th>
                <th>备注</th>
                <th>异常原因</th>
                <th>操作时间</th>
              </tr>
            </thead>
            <tbody>
              {trails.map((trail) => (
                <tr key={trail.id}>
                  <td>
                    <Link to={`/records/${trail.record_id}`} className="record-link">
                      {trail.record_no}
                    </Link>
                  </td>
                  <td>
                    <span style={{ fontWeight: 500 }}>{trail.action}</span>
                  </td>
                  <td>
                    {trail.from_status ? (
                      <span className={`status-badge status-${trail.from_status}`}>
                        {trail.from_status === "draft"
                          ? "草稿"
                          : trail.from_status === "pending_review"
                          ? "待复核"
                          : "已归档"}
                      </span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td>
                    {trail.to_status ? (
                      <span className={`status-badge status-${trail.to_status}`}>
                        {trail.to_status === "draft"
                          ? "草稿"
                          : trail.to_status === "pending_review"
                          ? "待复核"
                          : "已归档"}
                      </span>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td>{trail.operator_name}</td>
                  <td>{roleMap[trail.operator_role] || trail.operator_role}</td>
                  <td style={{ maxWidth: "200px" }}>{trail.remark || "-"}</td>
                  <td style={{ maxWidth: "200px", color: "#dc2626" }}>
                    {trail.exception_reason || "-"}
                  </td>
                  <td>{trail.created_at}</td>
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
    </AppLayout>
  );
}
