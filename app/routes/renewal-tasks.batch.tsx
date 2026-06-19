import { useState, useEffect } from "react";
import { useAuth } from "../utils/auth";
import { batchImport, fetchBatches, fetchBatchDetail, fetchBatchResults, fetchOfflineLedger } from "../utils/api";

const DEMO_CSV = `member_name,member_phone,member_id,membership_type,expiry_date,renewal_type,priority,deadline
王磊,13900001006,M006,年卡,2026-07-15,提醒,中,2026-07-10
李梅,13900001007,M007,季卡,2026-06-25,优惠,高,2026-06-22
赵刚,13900001008,M008,月卡,2026-06-28,支付回写,中,2026-06-26`;

export default function BatchImportPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("import");
  const [batches, setBatches] = useState([]);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [batchDetail, setBatchDetail] = useState(null);
  const [batchResults, setBatchResults] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [importText, setImportText] = useState("");
  const [importSource, setImportSource] = useState("批量导入");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    loadBatches();
  }, []);

  async function loadBatches() {
    try {
      const data = await fetchBatches();
      setBatches(data.batches || []);
    } catch (err) {
      console.error(err);
    }
  }

  async function loadBatchDetail(batchId) {
    try {
      const [detail, results, ledgerData] = await Promise.all([
        fetchBatchDetail(batchId),
        fetchBatchResults(batchId),
        fetchOfflineLedger(batchId),
      ]);
      setBatchDetail(detail);
      setBatchResults(results);
      setLedger(ledgerData.ledger || []);
      setSelectedBatch(batchId);
    } catch (err) {
      console.error(err);
    }
  }

  function parseCsvToRecords(text) {
    const lines = text.trim().split("\n");
    if (lines.length < 2) return [];
    const headers = lines[0].split(",").map((h) => h.trim());
    const records = [];
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(",").map((v) => v.trim());
      const record = {};
      headers.forEach((h, idx) => {
        record[h] = values[idx] || "";
      });
      record.original_text = lines[i];
      records.push(record);
    }
    return records;
  }

  async function handleImport() {
    if (!importText.trim()) {
      setError("请输入导入数据");
      return;
    }
    setImporting(true);
    setError("");
    setImportResult(null);
    try {
      const records = parseCsvToRecords(importText);
      if (records.length === 0) {
        setError("未能解析出有效记录，请检查格式");
        setImporting(false);
        return;
      }
      const result = await batchImport(records, importSource, "import.csv");
      setImportResult(result);
      loadBatches();
    } catch (err) {
      setError(err.message || "导入失败");
    } finally {
      setImporting(false);
    }
  }

  function loadDemoData() {
    setImportText(DEMO_CSV);
  }

  return (
    <div>
      <div className="page-header">
        <h1>批量导入后校验续费任务</h1>
      </div>

      <div className="tabs">
        <button className={activeTab === "import" ? "active" : ""} onClick={() => setActiveTab("import")}>导入数据</button>
        <button className={activeTab === "batches" ? "active" : ""} onClick={() => setActiveTab("batches")}>批次列表</button>
        <button className={activeTab === "ledger" ? "active" : ""} onClick={() => setActiveTab("ledger")}>线下台账</button>
      </div>

      {activeTab === "import" && (
        <div>
          <div className="card">
            <div className="card-title">导入续费任务数据</div>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
              请粘贴 CSV 格式数据，首行为字段名，支持：member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, priority, deadline
            </p>
            {error && <div className="login-error">{error}</div>}
            <div className="form-group">
              <label>数据来源</label>
              <select value={importSource} onChange={(e) => setImportSource(e.target.value)}>
                <option value="批量导入">批量导入</option>
                <option value="线下台账">线下台账</option>
              </select>
            </div>
            <div className="form-group">
              <label>CSV 数据 <button type="button" className="btn btn-sm" onClick={loadDemoData} style={{ marginLeft: 8 }}>加载示例</button></label>
              <textarea
                rows={8}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="member_name,member_phone,member_id,membership_type,expiry_date,renewal_type,priority,deadline&#10;张三,13800001111,M100,年卡,2026-07-01,提醒,中,2026-06-28"
                style={{ fontFamily: "monospace", fontSize: 12 }}
              />
            </div>
            <div className="actions-bar">
              <button className="btn btn-primary" onClick={handleImport} disabled={importing}>
                {importing ? "导入中..." : "导入并校验"}
              </button>
            </div>
          </div>

          {importResult && (
            <div className="card">
              <div className="card-title">批量导入结果</div>
              <div className="batch-result-grid">
                <div className="stat-card">
                  <div className="stat-value">{importResult.total}</div>
                  <div className="stat-label">总计</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value" style={{ color: "var(--success)" }}>{importResult.success}</div>
                  <div className="stat-label">成功</div>
                </div>
                <div className="stat-card">
                  <div className="stat-value" style={{ color: "var(--danger)" }}>{importResult.fail}</div>
                  <div className="stat-label">失败</div>
                </div>
              </div>

              {importResult.duplicate > 0 && (
                <div style={{ marginBottom: 16, padding: "8px 12px", background: "#fef3c7", borderRadius: 6, fontSize: 13 }}>
                  ⚠️ 检测到 {importResult.duplicate} 条重复记录，已自动拦截回填
                </div>
              )}

              {importResult.results && importResult.results.length > 0 && (
                <table>
                  <thead><tr><th>会员</th><th>会员编号</th><th>状态</th><th>原因</th></tr></thead>
                  <tbody>
                    {importResult.results.map((r, i) => (
                      <tr key={i}>
                        <td>{r.record?.member_name || "-"}</td>
                        <td>{r.record?.member_id || "-"}</td>
                        <td>
                          <span className="tag" style={{
                            color: r.status === "成功" ? "var(--success)" : r.status === "重复" ? "var(--warning)" : "var(--danger)",
                            background: r.status === "成功" ? "#d1fae5" : r.status === "重复" ? "#fef3c7" : "#fee2e2",
                          }}>{r.status}</span>
                        </td>
                        <td style={{ fontSize: 12 }}>{r.reason || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <div style={{ marginTop: 12, fontSize: 13, color: "var(--text-secondary)" }}>
                批次号：{importResult.batchId}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "batches" && (
        <div>
          {batches.length === 0 ? (
            <div className="empty-state"><p>暂无批次记录</p></div>
          ) : (
            <div className="card" style={{ padding: 0 }}>
              <table>
                <thead><tr><th>批次号</th><th>文件名</th><th>总数</th><th>成功</th><th>失败</th><th>重复拦截</th><th>状态</th><th>来源</th><th>创建时间</th><th>操作</th></tr></thead>
                <tbody>
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{b.batch_id}</td>
                      <td>{b.file_name || "-"}</td>
                      <td>{b.total_count}</td>
                      <td style={{ color: "var(--success)" }}>{b.success_count}</td>
                      <td style={{ color: "var(--danger)" }}>{b.fail_count}</td>
                      <td style={{ color: "var(--warning)" }}>{b.duplicate_count}</td>
                      <td><span className="tag" style={{ color: b.status === "已完成" ? "var(--success)" : "var(--warning)", background: b.status === "已完成" ? "#d1fae5" : "#fef3c7" }}>{b.status}</span></td>
                      <td>{b.source || "-"}</td>
                      <td style={{ fontSize: 12 }}>{b.created_at}</td>
                      <td><button className="btn btn-sm" onClick={() => loadBatchDetail(b.batch_id)}>查看</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {selectedBatch && batchDetail && (
            <div className="card" style={{ marginTop: 20 }}>
              <div className="card-title">批次详情：{selectedBatch}</div>

              <h3 style={{ fontSize: 14, margin: "16px 0 8px" }}>续费任务列表</h3>
              {batchDetail.tasks && batchDetail.tasks.length > 0 ? (
                <table>
                  <thead><tr><th>ID</th><th>会员</th><th>编号</th><th>类型</th><th>状态</th><th>异常标签</th></tr></thead>
                  <tbody>
                    {batchDetail.tasks.map((t) => (
                      <tr key={t.id}>
                        <td>{t.id}</td>
                        <td>{t.member_name}</td>
                        <td>{t.member_id}</td>
                        <td>{t.renewal_type}</td>
                        <td><span className="status-tag" style={{ color: "#3b82f6", background: "#dbeafe", fontSize: 11 }}>{t.status}</span></td>
                        <td>{(t.exception_tags || []).map((tag, i) => <span key={i} className="exception-tag">{tag}</span>)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>无续费任务</p>}

              {batchResults && batchResults.ledger && batchResults.ledger.length > 0 && (
                <>
                  <h3 style={{ fontSize: 14, margin: "16px 0 8px" }}>校验结果</h3>
                  <table>
                    <thead><tr><th>原文</th><th>差异</th><th>重复</th><th>拦截</th><th>拦截原因</th></tr></thead>
                    <tbody>
                      {batchResults.ledger.map((l) => (
                        <tr key={l.id}>
                          <td style={{ fontSize: 11, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.original_text}</td>
                          <td style={{ fontSize: 12 }}>{l.diff_description || "-"}</td>
                          <td>{l.is_duplicate ? <span style={{ color: "var(--warning)" }}>是</span> : "否"}</td>
                          <td>{l.is_intercepted ? <span style={{ color: "var(--danger)" }}>是</span> : "否"}</td>
                          <td style={{ fontSize: 12 }}>{l.interception_reason || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === "ledger" && (
        <div>
          <div className="card">
            <div className="card-title">线下台账</div>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
              线下台账记录包含批次、来源、差异和重复回填拦截信息
            </p>
            {ledger.length === 0 && !selectedBatch ? (
              <div className="empty-state">
                <p>请先选择批次查看线下台账</p>
                <button className="btn btn-sm" onClick={async () => {
                  try {
                    const data = await fetchOfflineLedger();
                    setLedger(data.ledger || []);
                  } catch (err) { console.error(err); }
                }}>查看所有台账记录</button>
              </div>
            ) : ledger.length === 0 ? (
              <div className="empty-state"><p>暂无台账记录</p></div>
            ) : (
              <table>
                <thead><tr><th>批次号</th><th>原文</th><th>来源</th><th>差异</th><th>重复</th><th>拦截</th><th>拦截原因</th><th>关联续费任务</th></tr></thead>
                <tbody>
                  {ledger.map((l) => (
                    <tr key={l.id}>
                      <td style={{ fontSize: 11 }}>{l.batch_id}</td>
                      <td style={{ fontSize: 11, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.original_text}</td>
                      <td>{l.source || "-"}</td>
                      <td style={{ fontSize: 12 }}>{l.diff_description || "-"}</td>
                      <td>{l.is_duplicate ? <span style={{ color: "var(--warning)", fontWeight: 600 }}>是</span> : "否"}</td>
                      <td>{l.is_intercepted ? <span style={{ color: "var(--danger)", fontWeight: 600 }}>是</span> : "否"}</td>
                      <td style={{ fontSize: 12 }}>{l.interception_reason || "-"}</td>
                      <td>{l.task_id ? <a href={`/renewal-tasks/${l.task_id}`}>#{l.task_id}</a> : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
