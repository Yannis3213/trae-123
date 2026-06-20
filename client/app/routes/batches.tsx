import { useEffect, useState, useRef } from "react";
import { useNavigate, Link } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import { api, BatchImport } from "~/lib/api";

export default function Batches() {
  const navigate = useNavigate();
  const [batches, setBatches] = useState<BatchImport[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [importResult, setImportResult] = useState<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const userRole = typeof window !== "undefined" ? localStorage.getItem("userRole") : "";

  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) {
      navigate("/login");
      return;
    }
    loadBatches();
  }, [navigate]);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const data = await api.getBatches();
      setBatches(data);
    } catch (err: any) {
      console.error("加载批次失败", err);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setError("");
    setImportResult(null);

    try {
      const result = await api.batchImport(file);
      setImportResult(result);
      loadBatches();
    } catch (err: any) {
        setError(err.message || "导入失败");
      } finally {
      setImporting(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <AppLayout>
      <div className="page-header">
        <h1 className="page-title">批量导入</h1>
        <p className="page-desc">批量导入收汇记录，查看导入结果和批次详情</p>
      </div>

      {userRole === "salesman" && (
        <div className="card">
          <div className="card-header">
            <div className="card-title">批量导入收汇记录</div>
          </div>
          {error && <div className="alert alert-error">{error}</div>}
          {importResult && (
            <div className="alert alert-success">
              导入完成：成功 {importResult.success} 条，失败 {importResult.fail} 条，
              <Link to={`/batches/${importResult.batch_id}`} className="record-link" style={{ marginLeft: "8px" }}>
                查看批次详情
              </Link>
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              disabled={importing}
              style={{ display: "none" }}
              id="file-upload"
            />
            <label htmlFor="file-upload" className="btn btn-primary" style={{ cursor: importing ? "not-allowed" : "pointer", opacity: importing ? 0.5 : 1 }}>
              {importing ? "导入中..." : "选择文件导入"}
            </label>
            <span style={{ fontSize: "13px", color: "#6b7280" }}>
              支持 Excel 文件，需包含：收汇编号、收汇日期、金额、币种、付款人、银行 等字段
            </span>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div className="card-title">导入批次列表</div>
        </div>

        {loading ? (
          <div className="empty-state">加载中...</div>
        ) : batches.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📥</div>
            <div className="empty-text">暂无导入批次</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>批次编号</th>
                <th>文件名</th>
                <th>导入总数</th>
                <th>导入成功</th>
                <th>导入失败</th>
                <th>实际登记</th>
                <th>草稿</th>
                <th>待复核</th>
                <th>已归档</th>
                <th>历史曾有差异</th>
                <th>当前存在差异</th>
                <th>待补正</th>
                <th>导入人</th>
                <th>导入时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((batch) => {
                const b: any = batch;
                return (
                <tr key={batch.id}>
                  <td>
                    <Link to={`/batches/${batch.id}`} className="record-link">
                      {batch.batch_no}
                    </Link>
                  </td>
                  <td>{batch.file_name}</td>
                  <td>{batch.total_count}</td>
                  <td style={{ color: "#059669" }}>{batch.success_count}</td>
                  <td style={{ color: "#dc2626" }}>{batch.fail_count}</td>
                  <td>{b.actual_record_count || batch.success_count}</td>
                  <td style={{ color: "#d97706" }}>
                    {b.draft_count || 0}
                  </td>
                  <td style={{ color: "#2563eb" }}>
                    {b.pending_count || 0}
                  </td>
                  <td style={{ color: "#059669" }}>
                    {b.archived_count || 0}
                  </td>
                  <td>
                    {(b.ever_diff_count || 0) > 0 ? (
                      <span
                        className="status-badge"
                        style={{
                          background: "#fff7ed",
                          color: "#c2410c",
                          border: "1px solid #fed7aa",
                        }}
                      >
                        {b.ever_diff_count} 条
                      </span>
                    ) : (
                      <span style={{ color: "#6b7280" }}>0</span>
                    )}
                  </td>
                  <td>
                    {(b.difference_count || 0) > 0 ? (
                      <span
                        className="status-badge"
                        style={{
                          background: "#fef2f2",
                          color: "#b91c1c",
                          border: "1px solid #fecaca",
                        }}
                      >
                        {b.difference_count} 条
                      </span>
                    ) : (
                      <span style={{ color: "#059669" }}>0</span>
                    )}
                  </td>
                  <td>
                    {(b.diff_pending_count || 0) > 0 ? (
                      <span className="status-badge difference-badge">
                        {b.diff_pending_count} 条
                      </span>
                    ) : (
                      <span style={{ color: "#059669" }}>0</span>
                    )}
                  </td>
                  <td>{batch.imported_by_name}</td>
                  <td>{batch.imported_at}</td>
                  <td>
                    <Link to={`/batches/${batch.id}`} className="btn btn-sm btn-outline">
                      查看详情
                    </Link>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </AppLayout>
  );
}
