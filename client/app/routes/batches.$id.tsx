import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import {
  api,
  BatchImport,
  SettlementRecord,
  statusMap,
} from "~/lib/api";

export default function BatchDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [batch, setBatch] = useState<BatchImport | null>(null);
  const [records, setRecords] = useState<SettlementRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) {
      navigate("/login");
      return;
    }
    if (id) {
      loadBatchDetail();
    }
  }, [id, navigate]);

  const loadBatchDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await api.getBatchDetail(parseInt(id));
      setBatch(data.batch);
      setRecords(data.records);
    } catch (err: any) {
      console.error("加载批次详情失败", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div>加载中...</div>
      </AppLayout>
    );
  }

  if (!batch) {
    return (
      <AppLayout>
        <div className="empty-state">
          <div className="empty-icon">❓</div>
          <div className="empty-text">批次不存在</div>
          <Link to="/batches" className="btn btn-primary" style={{ marginTop: "16px" }}>
            返回列表
          </Link>
        </div>
      </AppLayout>
    );
  }

  const successRate = batch.total_count > 0 
    ? ((batch.success_count / batch.total_count) * 100).toFixed(1) 
    : "0";
  const b: any = batch;
  const actual = b.actual_record_count ?? batch.success_count;
  const draftCount = b.draft_count ?? 0;
  const pendingCount = b.pending_count ?? 0;
  const archivedCount = b.archived_count ?? 0;
  const differenceCount = b.difference_count ?? 0;
  const diffPendingCount = b.diff_pending_count ?? 0;
  const verifiedCount = b.verified_count ?? 0;

  return (
    <AppLayout>
      <div className="page-header">
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <Link to="/batches" className="btn btn-sm btn-outline">
            ← 返回列表
          </Link>
          <h1 className="page-title" style={{ margin: 0 }}>
            批量导入结果
          </h1>
        </div>
        <p className="page-desc" style={{ marginTop: "8px" }}>
          批次编号：{batch.batch_no}
        </p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon stat-icon-blue">📄</div>
          <div className="stat-label">文件名称</div>
          <div className="stat-value" style={{ fontSize: "14px" }}>{batch.file_name}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon stat-icon-blue">📊</div>
          <div className="stat-label">导入总数</div>
          <div className="stat-value">{batch.total_count}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon stat-icon-green">✅</div>
          <div className="stat-label">导入成功</div>
          <div className="stat-value" style={{ color: "#059669" }}>{batch.success_count}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon stat-icon-red">❌</div>
          <div className="stat-label">导入失败</div>
          <div className="stat-value" style={{ color: "#dc2626" }}>{batch.fail_count}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon stat-icon-blue">📋</div>
          <div className="stat-label">实际登记记录</div>
          <div className="stat-value">{actual}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon stat-icon-yellow">📈</div>
          <div className="stat-label">导入成功率</div>
          <div className="stat-value">{successRate}%</div>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fef3c7" }}>📝</div>
          <div className="stat-label">草稿（登记线）</div>
          <div className="stat-value" style={{ color: "#d97706" }}>{draftCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#dbeafe" }}>🔍</div>
          <div className="stat-label">待复核（核验线）</div>
          <div className="stat-value" style={{ color: "#2563eb" }}>{pendingCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#d1fae5" }}>📁</div>
          <div className="stat-label">已归档（归档线）</div>
          <div className="stat-value" style={{ color: "#059669" }}>{archivedCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fee2e2" }}>⚠️</div>
          <div className="stat-label">存在数据差异</div>
          <div className="stat-value" style={{ color: "#dc2626" }}>{differenceCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#fce7f3" }}>🛠️</div>
          <div className="stat-label">待补正</div>
          <div className="stat-value" style={{ color: "#be185d" }}>{diffPendingCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: "#e0e7ff" }}>👤</div>
          <div className="stat-label">导入人</div>
          <div className="stat-value" style={{ fontSize: "16px" }}>{batch.imported_by_name}</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">批次记录列表</div>
        </div>

        {records.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📋</div>
            <div className="empty-text">暂无记录</div>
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
                  <td>{record.payer}</td>
                  <td>{record.bank}</td>
                  <td>
                    <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                      <span className={`status-badge status-${record.status}`}>
                        {statusMap[record.status] || record.status}
                      </span>
                      {record.has_difference === 1 && (
                        <span className="status-badge difference-badge">存在差异</span>
                      )}
                    </div>
                  </td>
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
      </div>
    </AppLayout>
  );
}
