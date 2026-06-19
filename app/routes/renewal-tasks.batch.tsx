import { useState, useEffect } from "react";
import { useAuth } from "../utils/auth";
import { batchImport, fetchBatches, fetchBatchDetail, fetchBatchResults, fetchOfflineLedger } from "../utils/api";
import { STATUS_CONFIG } from "../utils/constants";

const DEMO_CSV_SUCCESS = `member_name,member_phone,member_id,membership_type,expiry_date,renewal_type,priority,deadline
李梅,13900001007,M007,季卡,2026-06-25,优惠,高,2026-06-22
刘洋,13900001010,M010,季卡,2026-07-10,提醒,中,2026-07-05`;

const DEMO_CSV_DIFF = `member_name,member_phone,member_id,membership_type,expiry_date,renewal_type,priority,deadline
李梅,13999999999,M007,年卡,2026-07-25,优惠,高,2026-06-22
刘洋,13900001010,M010,月卡,2026-06-30,提醒,中,2026-07-05
赵刚,13911112222,M008,季卡,2026-07-15,支付回写,中,2026-07-05`;

const DEMO_CSV_DUP = `member_name,member_phone,member_id,membership_type,expiry_date,renewal_type,priority,deadline
钱芳,13800001002,M002,季卡,2026-06-23,优惠,高,2026-06-22
孙伟,13800001003,M003,月卡,2026-06-19,支付回写,中,2026-06-22
陈晨,13900001009,M009,年卡,2026-08-01,提醒,低,2026-07-25`;

function DiffBadge({ type }) {
  const map = {
    不一致: { color: "#dc2626", bg: "#fee2e2", text: "不一致" },
    缺失: { color: "#dc2626", bg: "#fee2e2", text: "缺失" },
    新增: { color: "#059669", bg: "#d1fae5", text: "新增" },
  };
  const style = map[type] || { color: "#6b7280", bg: "#f3f4f6", text: type };
  return (
    <span className="tag" style={{ color: style.color, background: style.bg, fontSize: 11 }}>
      {style.text}
    </span>
  );
}

function FieldDiffTable({ diffs }) {
  if (!diffs || diffs.length === 0) {
    return <span style={{ color: "#059669", fontSize: 12, fontWeight: 600 }}>✓ 无差异</span>;
  }
  return (
    <div style={{ marginTop: 4 }}>
      <table style={{ fontSize: 11, background: "#fafafa", border: "1px solid var(--border)", borderRadius: 6 }}>
        <thead>
          <tr>
            <th style={{ padding: "4px 8px", fontSize: 11 }}>字段</th>
            <th style={{ padding: "4px 8px", fontSize: 11 }}>系统档案</th>
            <th style={{ padding: "4px 8px", fontSize: 11 }}>导入值</th>
            <th style={{ padding: "4px 8px", fontSize: 11 }}>类型</th>
          </tr>
        </thead>
        <tbody>
          {diffs.map((d, i) => (
            <tr key={i}>
              <td style={{ padding: "4px 8px", fontWeight: 500 }}>{d.label}</td>
              <td style={{ padding: "4px 8px", color: d.type === "缺失" || d.type === "不一致" ? "#dc2626" : "inherit", fontFamily: "monospace" }}>
                {d.standard || <span style={{ color: "var(--text-secondary)" }}>—</span>}
              </td>
              <td style={{ padding: "4px 8px", color: d.type === "不一致" ? "#dc2626" : d.type === "新增" ? "#059669" : "inherit", fontFamily: "monospace" }}>
                {d.imported || <span style={{ color: "var(--text-secondary)" }}>—</span>}
              </td>
              <td style={{ padding: "4px 8px" }}><DiffBadge type={d.type} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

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
  const [demoType, setDemoType] = useState("success");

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
    if (demoType === "success") setImportText(DEMO_CSV_SUCCESS);
    else if (demoType === "diff") setImportText(DEMO_CSV_DIFF);
    else setImportText(DEMO_CSV_DUP);
  }

  return (
    <div>
      <div className="page-header">
        <h1>批量导入后校验续费任务</h1>
      </div>

      <div className="tabs">
        <button className={activeTab === "import" ? "active" : ""} onClick={() => setActiveTab("import")}>
          导入数据
        </button>
        <button className={activeTab === "batches" ? "active" : ""} onClick={() => setActiveTab("batches")}>
          批次列表
        </button>
        <button className={activeTab === "ledger" ? "active" : ""} onClick={() => setActiveTab("ledger")}>
          线下台账
        </button>
      </div>

      {activeTab === "import" && (
        <div>
          <div className="card">
            <div className="card-title">导入续费任务数据</div>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
              请粘贴 CSV 格式数据，首行为字段名，支持：member_name, member_phone, member_id, membership_type, expiry_date, renewal_type, priority, deadline。
              系统会按<b>会员编号、手机号、到期日、会籍类型</b>与标准档案逐字段对比，同时拦截重复回填。
            </p>
            {error && <div className="login-error">{error}</div>}

            <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
              <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
                <label>数据来源</label>
                <select value={importSource} onChange={(e) => setImportSource(e.target.value)}>
                  <option value="批量导入">批量导入</option>
                  <option value="线下台账">线下台账</option>
                </select>
              </div>
              <div className="form-group" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
                <label>演示数据</label>
                <div style={{ display: "flex", gap: 4 }}>
                  <select value={demoType} onChange={(e) => setDemoType(e.target.value)} style={{ flex: 1, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 6, fontSize: 13 }}>
                    <option value="success">全部成功（无差异）</option>
                    <option value="diff">差异场景</option>
                    <option value="dup">重复拦截场景</option>
                  </select>
                  <button type="button" className="btn btn-sm" onClick={loadDemoData}>加载</button>
                </div>
              </div>
            </div>

            <div className="form-group">
              <label>CSV 数据</label>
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
              <div className="card-title">
                批量导入结果 <span style={{ fontFamily: "monospace", fontSize: 12, color: "var(--text-secondary)" }}>批次号：{importResult.batchId}</span>
              </div>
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
                <div className="stat-card">
                  <div className="stat-value" style={{ color: "var(--warning)" }}>{importResult.duplicate}</div>
                  <div className="stat-label">重复拦截</div>
                </div>
              </div>

              {importResult.results && importResult.results.length > 0 && (
                <table>
                  <thead>
                    <tr>
                      <th>会员</th>
                      <th>会员编号</th>
                      <th>处理状态</th>
                      <th>逐字段差异</th>
                      <th>关联续费任务</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importResult.results.map((r, i) => (
                      <tr key={i} style={{
                        background: r.status === "重复" ? "#fef3c722" : r.status === "失败" ? "#fee2e222" : "inherit",
                      }}>
                        <td>
                          <strong>{r.record?.member_name || "-"}</strong>
                          <br />
                          <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{r.record?.member_phone}</span>
                        </td>
                        <td style={{ fontFamily: "monospace" }}>{r.record?.member_id || "-"}</td>
                        <td>
                          <span className="tag" style={{
                            color: r.status === "成功" ? "#059669" : r.status === "重复" ? "#d97706" : "#dc2626",
                            background: r.status === "成功" ? "#d1fae5" : r.status === "重复" ? "#fef3c7" : "#fee2e2",
                            fontWeight: 600,
                          }}>
                            {r.status === "重复" && "🔁 "}{r.status === "失败" && "✗ "}{r.status === "成功" && "✓ "}{r.status}
                          </span>
                        </td>
                        <td style={{ minWidth: 280 }}>
                          <FieldDiffTable diffs={r.diff_details} />
                        </td>
                        <td>
                          {r.taskId ? (
                            <a href={`/renewal-tasks/${r.taskId}`} style={{ fontWeight: 600 }}>
                              续费任务 #{r.taskId}
                            </a>
                          ) : r.existingTaskId ? (
                            <div>
                              <div style={{ fontSize: 12, color: "var(--warning)", fontWeight: 600, marginBottom: 2 }}>
                                ⚠️ 已拦截重复
                              </div>
                              <a href={`/renewal-tasks/${r.existingTaskId}`}>
                                关联续费任务 #{r.existingTaskId}
                              </a>
                            </div>
                          ) : (
                            <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>未创建</span>
                          )}
                        </td>
                        <td style={{ fontSize: 12, maxWidth: 240, color: "var(--text-secondary)" }}>
                          {r.reason || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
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
                <thead>
                  <tr>
                    <th>批次号</th>
                    <th>文件名</th>
                    <th>总数</th>
                    <th>成功</th>
                    <th>失败</th>
                    <th>重复拦截</th>
                    <th>状态</th>
                    <th>来源</th>
                    <th>创建时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((b) => (
                    <tr key={b.id} style={{
                      background: b.duplicate_count > 0 || b.fail_count > 0 ? "#fffbeb33" : "inherit",
                    }}>
                      <td style={{ fontFamily: "monospace", fontSize: 12, fontWeight: 600 }}>{b.batch_id}</td>
                      <td>{b.file_name || "-"}</td>
                      <td style={{ fontWeight: 600 }}>{b.total_count}</td>
                      <td style={{ color: "#059669" }}>{b.success_count}</td>
                      <td style={{ color: "#dc2626" }}>{b.fail_count}</td>
                      <td style={{ color: "#d97706", fontWeight: 600 }}>{b.duplicate_count}</td>
                      <td>
                        <span className="tag" style={{
                          color: b.status === "已完成" ? "#059669" : "#d97706",
                          background: b.status === "已完成" ? "#d1fae5" : "#fef3c7",
                          fontWeight: 600,
                        }}>{b.status}</span>
                      </td>
                      <td>{b.source || "-"}</td>
                      <td style={{ fontSize: 12 }}>{b.created_at}</td>
                      <td>
                        <button
                          className="btn btn-sm"
                          style={selectedBatch === b.batch_id ? { background: "var(--primary)", color: "white" } : {}}
                          onClick={() => loadBatchDetail(b.batch_id)}
                        >
                          {selectedBatch === b.batch_id ? "✓ 已选" : "查看"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {selectedBatch && batchDetail && (
            <div className="card" style={{ marginTop: 20 }}>
              <div className="card-title">
                批次详情：<span style={{ fontFamily: "monospace" }}>{selectedBatch}</span>
                <span style={{ marginLeft: 12, fontSize: 12, color: "var(--text-secondary)" }}>
                  {batchDetail.batch?.file_name} · {batchDetail.batch?.source}
                </span>
              </div>

              <h3 style={{ fontSize: 14, margin: "16px 0 8px" }}>续费任务列表（批量导入后创建）</h3>
              {batchDetail.tasks && batchDetail.tasks.length > 0 ? (
                <table>
                  <thead>
                    <tr>
                      <th>任务 ID</th>
                      <th>会员</th>
                      <th>编号</th>
                      <th>类型</th>
                      <th>状态</th>
                      <th>版本</th>
                      <th>异常标签</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchDetail.tasks.map((t) => {
                      let tags = [];
                      try { tags = JSON.parse(t.exception_tags || "[]"); } catch {}
                      return (
                        <tr key={t.id}>
                          <td style={{ fontWeight: 600 }}>#{t.id}</td>
                          <td>{t.member_name}</td>
                          <td style={{ fontFamily: "monospace" }}>{t.member_id}</td>
                          <td>{t.renewal_type}</td>
                          <td>
                            <span className="status-tag" style={{
                              color: STATUS_CONFIG[t.status]?.color,
                              background: STATUS_CONFIG[t.status]?.bgColor,
                              fontSize: 11,
                            }}>{t.status}</span>
                          </td>
                          <td>v{t.version || 1}</td>
                          <td>{tags.map((tag, i) => <span key={i} className="exception-tag">{tag}</span>)}</td>
                          <td>
                            <a className="btn btn-sm" href={`/renewal-tasks/${t.id}`}>查看续费任务</a>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : <p style={{ color: "var(--text-secondary)", fontSize: 13 }}>本批次未创建续费任务</p>}

              {batchDetail.ledger && batchDetail.ledger.length > 0 && (
                <>
                  <h3 style={{ fontSize: 14, margin: "20px 0 8px" }}>线下台账（逐字段差异 + 重复回填拦截）</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>原文</th>
                        <th>逐字段差异</th>
                        <th>重复</th>
                        <th>拦截</th>
                        <th>拦截原因 / 关联续费任务</th>
                      </tr>
                    </thead>
                    <tbody>
                      {batchDetail.ledger.map((l) => (
                        <tr key={l.id} style={{
                          background: l.is_intercepted ? "#fef3c722" : l.is_duplicate ? "#fffbeb44" : "inherit",
                        }}>
                          <td style={{ fontSize: 11, maxWidth: 200, fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {l.original_text}
                          </td>
                          <td style={{ minWidth: 280 }}>
                            <div style={{ marginBottom: 2 }}>
                              <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{l.diff_description || "-"}</span>
                            </div>
                            <FieldDiffTable diffs={l.diff_details} />
                          </td>
                          <td style={{ textAlign: "center" }}>
                            {l.is_duplicate
                              ? <span className="tag" style={{ color: "#d97706", background: "#fef3c7", fontWeight: 600 }}>是</span>
                              : <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>否</span>}
                          </td>
                          <td style={{ textAlign: "center" }}>
                            {l.is_intercepted
                              ? <span className="tag" style={{ color: "#dc2626", background: "#fee2e2", fontWeight: 600 }}>已拦截</span>
                              : <span style={{ fontSize: 12, color: "var(--success)", fontWeight: 600 }}>通过</span>}
                          </td>
                          <td style={{ fontSize: 12, maxWidth: 260 }}>
                            {l.interception_reason ? (
                              <div style={{ marginBottom: 4, color: "#dc2626" }}>⚠️ {l.interception_reason}</div>
                            ) : null}
                            {l.task_id ? (
                              <a href={`/renewal-tasks/${l.task_id}`} style={{ fontWeight: 600 }}>
                                {l.is_intercepted ? "关联" : "创建"}续费任务 #{l.task_id}
                              </a>
                            ) : (
                              !l.interception_reason && <span style={{ color: "var(--text-secondary)" }}>-</span>
                            )}
                          </td>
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
              线下台账记录包含：<b>批次号、原文、来源、差异描述、重复标记、重复回填拦截原因、关联续费任务</b>
            </p>
            {ledger.length === 0 && !selectedBatch ? (
              <div className="empty-state">
                <p>请先选择批次查看线下台账</p>
                <div style={{ marginTop: 8, display: "flex", gap: 8, justifyContent: "center" }}>
                  {batches.slice(0, 3).map((b) => (
                    <button key={b.batch_id} className="btn btn-sm" onClick={() => loadBatchDetail(b.batch_id)}>
                      {b.batch_id}
                    </button>
                  ))}
                  <button className="btn btn-sm btn-primary" onClick={async () => {
                    try {
                      const data = await fetchOfflineLedger();
                      const parsed = (data.ledger || []).map((l) => {
                        const p = { ...l };
                        try {
                          const j = JSON.parse(l.parsed_data || "{}");
                          p.diff_details = j.diff_details || [];
                        } catch { p.diff_details = []; }
                        return p;
                      });
                      setLedger(parsed);
                    } catch (err) { console.error(err); }
                  }}>查看全部台账</button>
                </div>
              </div>
            ) : ledger.length === 0 ? (
              <div className="empty-state"><p>暂无台账记录</p></div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>批次号</th>
                    <th>原文</th>
                    <th>来源</th>
                    <th>逐字段差异</th>
                    <th>重复</th>
                    <th>拦截</th>
                    <th>拦截原因</th>
                    <th>关联续费任务</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.map((l) => (
                    <tr key={l.id} style={{
                      background: l.is_intercepted ? "#fee2e233" : l.is_duplicate ? "#fef3c755" : "inherit",
                    }}>
                      <td style={{ fontSize: 11, fontFamily: "monospace", fontWeight: 600 }}>{l.batch_id}</td>
                      <td style={{ fontSize: 11, maxWidth: 180, fontFamily: "monospace", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {l.original_text}
                      </td>
                      <td>{l.source || "-"}</td>
                      <td style={{ minWidth: 260 }}>
                        <div style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 2 }}>
                          {l.diff_description || "-"}
                        </div>
                        <FieldDiffTable diffs={l.diff_details} />
                      </td>
                      <td style={{ textAlign: "center" }}>
                        {l.is_duplicate
                          ? <span className="tag" style={{ color: "#d97706", background: "#fef3c7", fontWeight: 600 }}>是</span>
                          : <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>否</span>}
                      </td>
                      <td style={{ textAlign: "center" }}>
                        {l.is_intercepted
                          ? <span className="tag" style={{ color: "#dc2626", background: "#fee2e2", fontWeight: 600 }}>已拦截</span>
                          : <span style={{ color: "#059669", fontSize: 12, fontWeight: 600 }}>通过</span>}
                      </td>
                      <td style={{ fontSize: 12, maxWidth: 200, color: l.interception_reason ? "#dc2626" : "inherit" }}>
                        {l.interception_reason || "-"}
                      </td>
                      <td>
                        {l.task_id ? (
                          <a href={`/renewal-tasks/${l.task_id}`} style={{ fontWeight: 600 }}>
                            {l.is_intercepted ? "关联" : "续费"}任务 #{l.task_id}
                          </a>
                        ) : (
                          <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>-</span>
                        )}
                      </td>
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
