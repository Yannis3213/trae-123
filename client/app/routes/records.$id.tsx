import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import {
  api,
  SettlementRecord,
  AuditTrail,
  Correction,
  BatchImport,
  statusMap,
  roleMap,
} from "~/lib/api";

const fieldLabelMap: Record<string, string> = {
  record_no: "收汇编号",
  settlement_date: "收汇日期",
  amount: "金额",
  currency: "币种",
  payer: "付款人",
  bank: "银行",
  bank_reference_no: "银行参考号",
};

export default function RecordDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [record, setRecord] = useState<SettlementRecord | null>(null);
  const [auditTrails, setAuditTrails] = useState<AuditTrail[]>([]);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [batchInfo, setBatchInfo] = useState<BatchImport | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("info");
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [showCorrectModal, setShowCorrectModal] = useState(false);
  const VERIFY_FIELDS = [
    { key: "settlement_date", label: "收汇日期", type: "date" },
    { key: "amount", label: "金额", type: "number" },
    { key: "currency", label: "币种", type: "text" },
    { key: "payer", label: "付款人", type: "text" },
    { key: "bank", label: "银行", type: "text" },
    { key: "bank_reference_no", label: "银行参考号", type: "text" },
  ];
  const [verifyData, setVerifyData] = useState({
    passed: true,
    remark: "",
    evidence: "",
    exception_reason: "",
    online_verified_data: {} as Record<string, any>,
    difference_fields: [] as string[],
  });
  const [correctData, setCorrectData] = useState<{
    corrections: Array<{ field: string; old_value: string; new_value: string }>;
    reason: string;
  }>({
    corrections: [],
    reason: "",
  });
  const [error, setError] = useState("");

  const userRole = typeof window !== "undefined" ? localStorage.getItem("userRole") : "";
  const userName = typeof window !== "undefined" ? localStorage.getItem("userName") : "";

  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) {
      navigate("/login");
      return;
    }
    if (id) {
      loadRecordDetail();
    }
  }, [id, navigate]);

  const loadRecordDetail = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await api.getRecordDetail(parseInt(id));
      setRecord(data.record);
      setAuditTrails(data.audit_trails);
      setCorrections(data.corrections);

      if (data.record.batch_id) {
        try {
          const batchData = await api.getBatchDetail(data.record.batch_id);
          setBatchInfo(batchData.batch);
        } catch (e) {
          console.error("加载批次信息失败", e);
        }
      }

      if (data.record.has_difference === 1 && data.record.difference_fields) {
        const sourceData = data.record.import_source_data || {};
        const onlineData = data.record.online_verified_data || {};
        const initialCorrections = data.record.difference_fields.map((field) => ({
          field,
          old_value: String(sourceData[field] || ""),
          new_value: String(onlineData[field] || sourceData[field] || ""),
        }));
        setCorrectData({
          corrections: initialCorrections,
          reason: "",
        });
      }
    } catch (err: any) {
      console.error("加载详情失败", err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!record) return;
    try {
      await api.submitRecord(record.id);
      loadRecordDetail();
    } catch (err: any) {
      setError(err.message || "提交失败");
    }
  };

  const openVerifyModal = () => {
    if (!record) return;
    const sourceData = record.import_source_data || {};
    const onlineData = record.online_verified_data || {};
    const existingDiffs = record.difference_fields || [];

    const initialOnlineData: Record<string, any> = {};
    VERIFY_FIELDS.forEach((f) => {
      initialOnlineData[f.key] = onlineData[f.key] !== undefined ? onlineData[f.key] : sourceData[f.key] !== undefined ? sourceData[f.key] : record[f.key as keyof SettlementRecord];
    });

    setVerifyData({
      passed: existingDiffs.length === 0,
      remark: record.evidence_description || "",
      evidence: record.evidence_description || "",
      exception_reason: record.exception_reason || "",
      online_verified_data: initialOnlineData,
      difference_fields: [...existingDiffs],
    });
    setShowVerifyModal(true);
  };

  const toggleDiffField = (field: string) => {
    setVerifyData((prev) => {
      const has = prev.difference_fields.includes(field);
      const newDiffFields = has
        ? prev.difference_fields.filter((f) => f !== field)
        : [...prev.difference_fields, field];
      return {
        ...prev,
        difference_fields: newDiffFields,
        passed: newDiffFields.length === 0 ? true : prev.passed,
      };
    });
  };

  const updateOnlineField = (field: string, value: any) => {
    setVerifyData((prev) => ({
      ...prev,
      online_verified_data: {
        ...prev.online_verified_data,
        [field]: value,
      },
    }));
  };

  const handleVerify = async () => {
    if (!record) return;
    setError("");
    try {
      await api.verifyRecord(record.id, {
        passed: verifyData.passed,
        remark: verifyData.remark,
        evidence: verifyData.evidence,
        exception_reason: verifyData.exception_reason || undefined,
        online_verified_data: verifyData.online_verified_data,
        difference_fields: verifyData.difference_fields,
      });
      setShowVerifyModal(false);
      loadRecordDetail();
    } catch (err: any) {
      setError(err.message || "核验失败");
    }
  };

  const handleArchive = async () => {
    if (!record) return;
    if (!confirm("确认归档此收汇记录？归档后不可修改。")) return;

    try {
      await api.archiveRecord(record.id);
      loadRecordDetail();
    } catch (err: any) {
      setError(err.message || "归档失败");
    }
  };

  const handleCorrect = async () => {
    if (!record) return;
    setError("");
    try {
      await api.correctRecord(record.id, correctData);
      setShowCorrectModal(false);
      loadRecordDetail();
    } catch (err: any) {
      setError(err.message || "补正失败");
    }
  };

  const updateCorrectionField = (index: number, field: string, value: string) => {
    const newCorrections = [...correctData.corrections];
    newCorrections[index] = { ...newCorrections[index], [field]: value };
    setCorrectData({ ...correctData, corrections: newCorrections });
  };

  if (loading) {
    return (
      <AppLayout>
        <div>加载中...</div>
      </AppLayout>
    );
  }

  if (!record) {
    return (
      <AppLayout>
        <div className="empty-state">
          <div className="empty-icon">❓</div>
          <div className="empty-text">收汇记录不存在</div>
          <Link to="/records" className="btn btn-primary" style={{ marginTop: "16px" }}>
            返回列表
          </Link>
        </div>
      </AppLayout>
    );
  }

  const renderActionButtons = () => {
    const buttons: React.ReactNode[] = [];

    if (userRole === "salesman" && record.status === "draft") {
      buttons.push(
        <button key="submit" className="btn btn-primary" onClick={handleSubmit}>
          提交复核
        </button>
      );
    }

    if (userRole === "docs_supervisor" && record.status === "pending_review") {
      buttons.push(
        <button key="verify" className="btn btn-primary" onClick={openVerifyModal}>
          核验处理
        </button>
      );
    }

    if (userRole === "salesman" && record.has_difference === 1 && record.status === "pending_review") {
      buttons.push(
        <button key="correct" className="btn btn-warning" onClick={() => setShowCorrectModal(true)}>
          补正数据
        </button>
      );
    }

    if (userRole === "business_manager" && record.status === "pending_review" && record.has_difference === 0) {
      buttons.push(
        <button key="archive" className="btn btn-success" onClick={handleArchive}>
          确认归档
        </button>
      );
    }

    return buttons;
  };

  return (
    <AppLayout>
      <div className="page-header">
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <Link to="/records" className="btn btn-sm btn-outline">
            ← 返回列表
          </Link>
          <h1 className="page-title" style={{ margin: 0 }}>
            收汇记录详情
          </h1>
        </div>
        <p className="page-desc" style={{ marginTop: "8px" }}>
          收汇编号：{record.record_no}
        </p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="card-header">
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span className="card-title">{record.record_no}</span>
            <span className={`status-badge status-${record.status}`}>
              {statusMap[record.status]}
            </span>
            {record.has_difference === 1 && (
              <span className="status-badge difference-badge">存在数据差异</span>
            )}
          </div>
          <div style={{ display: "flex", gap: "8px" }}>{renderActionButtons()}</div>
        </div>

        <div className="tabs">
          <button
            className={`tab ${activeTab === "info" ? "active" : ""}`}
            onClick={() => setActiveTab("info")}
          >
            基本信息
          </button>
          {record.has_difference === 1 && (
            <button
              className={`tab ${activeTab === "difference" ? "active" : ""}`}
              onClick={() => setActiveTab("difference")}
            >
              差异字段
            </button>
          )}
          <button
            className={`tab ${activeTab === "audit" ? "active" : ""}`}
            onClick={() => setActiveTab("audit")}
          >
            审计轨迹
          </button>
          <button
            className={`tab ${activeTab === "corrections" ? "active" : ""}`}
            onClick={() => setActiveTab("corrections")}
          >
            补正记录
          </button>
        </div>

        {activeTab === "info" && (
          <div>
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">收汇编号</span>
                <span className="detail-value">{record.record_no}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">收汇日期</span>
                <span className="detail-value">{record.settlement_date}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">金额</span>
                <span className="detail-value">
                  {record.currency} {record.amount.toLocaleString()}
                </span>
              </div>
              <div className="detail-item">
                <span className="detail-label">币种</span>
                <span className="detail-value">{record.currency}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">付款人</span>
                <span className="detail-value">{record.payer}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">银行</span>
                <span className="detail-value">{record.bank}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">银行参考号</span>
                <span className="detail-value">{record.bank_reference_no || "-"}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">创建人</span>
                <span className="detail-value">{record.created_by_name}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">创建时间</span>
                <span className="detail-value">{record.created_at}</span>
              </div>
            </div>

            {batchInfo && (
              <div style={{ marginTop: "20px" }}>
                <div className="section-title">
                  所属批量导入结果
                  <span style={{ fontSize: "12px", fontWeight: "normal", color: "#6b7280", marginLeft: "8px" }}>
                    与批次列表/详情页同一统计口径
                  </span>
                </div>
                <div className="section-subtitle" style={{ fontSize: "12px", color: "#6b7280", marginTop: "-10px", marginBottom: "8px" }}>
                  导入文件：{batchInfo.file_name}
                </div>
                <div className="stats-grid" style={{ gridTemplateColumns: "repeat(6, 1fr)", gap: "10px" }}>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>批次编号</div>
                    <div className="stat-value" style={{ fontSize: "14px" }}>
                      <Link to={`/batches/${batchInfo.id}`} className="record-link">
                        {batchInfo.batch_no}
                      </Link>
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>导入总数</div>
                    <div className="stat-value" style={{ fontSize: "18px" }}>{batchInfo.total_count}</div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>导入成功</div>
                    <div className="stat-value" style={{ fontSize: "18px", color: "#059669" }}>{batchInfo.success_count}</div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>导入失败</div>
                    <div className="stat-value" style={{ fontSize: "18px", color: "#dc2626" }}>{batchInfo.fail_count}</div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>实际登记</div>
                    <div className="stat-value" style={{ fontSize: "18px" }}>
                      {(batchInfo as any).actual_record_count ?? batchInfo.success_count}
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>导入人</div>
                    <div className="stat-value" style={{ fontSize: "14px" }}>
                      {(batchInfo as any).imported_by_name ?? "-"}
                    </div>
                  </div>
                </div>
                <div className="stats-grid" style={{ gridTemplateColumns: "repeat(6, 1fr)", gap: "10px", marginTop: "10px" }}>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>草稿（登记）</div>
                    <div className="stat-value" style={{ fontSize: "18px", color: "#d97706" }}>
                      {(batchInfo as any).draft_count ?? 0}
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>待复核（核验）</div>
                    <div className="stat-value" style={{ fontSize: "18px", color: "#2563eb" }}>
                      {(batchInfo as any).pending_count ?? 0}
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>已归档（归档）</div>
                    <div className="stat-value" style={{ fontSize: "18px", color: "#059669" }}>
                      {(batchInfo as any).archived_count ?? 0}
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>历史曾有差异</div>
                    <div className="stat-value" style={{ fontSize: "18px", color: ((batchInfo as any).ever_diff_count ?? 0) > 0 ? "#c2410c" : "#6b7280" }}>
                      {(batchInfo as any).ever_diff_count ?? 0}
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>当前存在差异</div>
                    <div className="stat-value" style={{ fontSize: "18px", color: ((batchInfo as any).difference_count ?? 0) > 0 ? "#dc2626" : "#059669" }}>
                      {(batchInfo as any).difference_count ?? 0}
                    </div>
                  </div>
                  <div className="stat-card" style={{ padding: "12px" }}>
                    <div className="stat-label" style={{ fontSize: "11px" }}>待补正</div>
                    <div className="stat-value" style={{ fontSize: "18px", color: ((batchInfo as any).diff_pending_count ?? 0) > 0 ? "#be185d" : "#059669" }}>
                      {(batchInfo as any).diff_pending_count ?? 0}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {record.evidence_description && (
              <div style={{ marginTop: "20px" }}>
                <div className="section-title">证据说明</div>
                <p style={{ color: "#4b5563", lineHeight: "1.8" }}>
                  {record.evidence_description}
                </p>
              </div>
            )}

            {record.exception_reason && (
              <div style={{ marginTop: "20px" }}>
                <div className="section-title" style={{ color: "#991b1b" }}>
                  异常原因
                </div>
                <div className="alert alert-warning" style={{ margin: 0 }}>
                  {record.exception_reason}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "difference" && record.has_difference === 1 && (
          <div>
            <div className="difference-section">
              <div className="difference-title">
                ⚠️ 数据差异对比
                <span style={{ fontSize: "13px", fontWeight: "normal", color: "#b91c1c" }}>
                  线上记录与导入来源不一致
                </span>
              </div>
              <div className="difference-list">
                <div className="difference-item" style={{ fontWeight: 600, color: "#7f1d1d" }}>
                  <span>字段</span>
                  <span>导入来源数据</span>
                  <span>线上核验数据</span>
                </div>
                {record.difference_fields?.map((field) => (
                  <div key={field} className="difference-item">
                    <span className="difference-field">
                      {fieldLabelMap[field] || field}
                    </span>
                    <span className="difference-old">
                      {record.import_source_data?.[field] || "-"}
                    </span>
                    <span className="difference-new">
                      {record.online_verified_data?.[field] || "-"}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {userRole === "salesman" && record.status === "pending_review" && (
              <div style={{ marginTop: "16px", textAlign: "right" }}>
                <button className="btn btn-primary" onClick={() => setShowCorrectModal(true)}>
                  补正数据
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === "audit" && (
          <div>
            <div className="timeline">
              {auditTrails.map((trail) => (
                <div key={trail.id} className="timeline-item">
                  <div className="timeline-action">{trail.action}</div>
                  <div className="timeline-meta">
                    {trail.operator_name} ({roleMap[trail.operator_role] || trail.operator_role})
                    {" · "}
                    {trail.created_at}
                  </div>
                  {trail.remark && <div className="timeline-remark">{trail.remark}</div>}
                  {trail.exception_reason && (
                    <div className="timeline-exception">异常: {trail.exception_reason}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "corrections" && (
          <div>
            {corrections.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📝</div>
                <div className="empty-text">暂无补正记录</div>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>补正类型</th>
                    <th>字段</th>
                    <th>原值</th>
                    <th>新值</th>
                    <th>原因</th>
                    <th>操作人</th>
                    <th>时间</th>
                  </tr>
                </thead>
                <tbody>
                  {corrections.map((corr) => (
                    <tr key={corr.id}>
                      <td>{corr.correction_type}</td>
                      <td>{fieldLabelMap[corr.field_name || ""] || corr.field_name}</td>
                      <td style={{ color: "#991b1b", textDecoration: "line-through" }}>
                        {corr.old_value}
                      </td>
                      <td style={{ color: "#065f46" }}>{corr.new_value}</td>
                      <td>{corr.reason}</td>
                      <td>{corr.operator_name}</td>
                      <td>{corr.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {showVerifyModal && (
        <div className="modal-overlay" onClick={() => setShowVerifyModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: "640px" }}>
            <div className="modal-header">核验处理 - 线上数据录入与差异比对</div>
            {error && <div className="alert alert-error">{error}</div>}

            <div className="form-group">
              <label className="form-label">核验结论</label>
              <div style={{ display: "flex", gap: "16px" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <input
                    type="radio"
                    name="verifyResult"
                    checked={verifyData.passed}
                    onChange={() =>
                      setVerifyData({ ...verifyData, passed: true, exception_reason: "" })
                    }
                  />
                  核验通过（无差异或差异可接受）
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <input
                    type="radio"
                    name="verifyResult"
                    checked={!verifyData.passed}
                    onChange={() => setVerifyData({ ...verifyData, passed: false })}
                  />
                  退回业务员补正
                </label>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">
                差异字段勾选（与导入来源不一致的字段）
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 16px" }}>
                {VERIFY_FIELDS.map((f) => {
                  const importVal = record
                    ? (record.import_source_data?.[f.key] ??
                      (record as any)[f.key] ??
                      "")
                    : "";
                  const onlineVal = verifyData.online_verified_data[f.key] ?? "";
                  const hasDiff =
                    verifyData.difference_fields.includes(f.key) ||
                    String(importVal) !== String(onlineVal);
                  return (
                    <label
                      key={f.key}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "8px",
                        borderRadius: "4px",
                        background: hasDiff ? "#fef2f2" : "#f9fafb",
                        border: hasDiff ? "1px solid #fecaca" : "1px solid #e5e7eb",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={verifyData.difference_fields.includes(f.key)}
                        onChange={() => toggleDiffField(f.key)}
                      />
                      <span style={{ fontWeight: 500, fontSize: "13px" }}>{f.label}</span>
                      {hasDiff && (
                        <span
                          style={{
                            fontSize: "11px",
                            color: "#b91c1c",
                            marginLeft: "auto",
                          }}
                        >
                          不一致
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">线上核验数据录入</label>
              <div className="form-row">
                {VERIFY_FIELDS.map((f) => (
                  <div className="form-group" key={f.key} style={{ marginBottom: "8px" }}>
                    <div className="field-label" style={{ marginBottom: "4px" }}>
                      {f.label}
                      <span style={{ color: "#9ca3af", marginLeft: "8px" }}>
                        导入: {String(
                          record
                            ? (record.import_source_data?.[f.key] ??
                              (record as any)[f.key] ??
                              "")
                            : ""
                        )}
                      </span>
                    </div>
                    <input
                      type={f.type}
                      className="form-input"
                      value={verifyData.online_verified_data[f.key] ?? ""}
                      onChange={(e) =>
                        updateOnlineField(
                          f.key,
                          f.type === "number"
                            ? e.target.value === ""
                              ? ""
                              : parseFloat(e.target.value)
                            : e.target.value
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">核验备注/证据说明</label>
              <textarea
                className="form-textarea"
                value={verifyData.remark}
                onChange={(e) => setVerifyData({ ...verifyData, remark: e.target.value })}
                placeholder="请输入核验备注、证据说明等"
              />
            </div>

            <div className="form-group">
              <label className="form-label">异常原因（如有差异或退回时必填）</label>
              <textarea
                className="form-textarea"
                value={verifyData.exception_reason}
                onChange={(e) =>
                  setVerifyData({ ...verifyData, exception_reason: e.target.value })
                }
                placeholder="请描述异常原因，例如：银行水单金额不符、付款人名称拼写错误等"
              />
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowVerifyModal(false)}
              >
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={handleVerify}>
                确认核验并写入审计轨迹
              </button>
            </div>
          </div>
        </div>
      )}

      {showCorrectModal && (
        <div className="modal-overlay" onClick={() => setShowCorrectModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">数据补正</div>
            {error && <div className="alert alert-error">{error}</div>}

            <p style={{ fontSize: "13px", color: "#6b7280", marginBottom: "16px" }}>
              根据线上核验数据补正导入数据，补正后状态保持待复核。
            </p>

            <div style={{ marginBottom: "16px" }}>
              <div className="section-title">补正字段</div>
              {correctData.corrections.map((corr, index) => (
                <div key={corr.field} className="correction-item">
                  <span className="correction-field">
                    {fieldLabelMap[corr.field] || corr.field}
                  </span>
                  <div>
                    <div className="field-label">原值</div>
                    <input
                      type="text"
                      className="form-input"
                      value={corr.old_value}
                      onChange={(e) =>
                        updateCorrectionField(index, "old_value", e.target.value)
                      }
                    />
                  </div>
                  <div>
                    <div className="field-label">补正值</div>
                    <input
                      type="text"
                      className="form-input"
                      value={corr.new_value}
                      onChange={(e) =>
                        updateCorrectionField(index, "new_value", e.target.value)
                      }
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="form-group">
              <label className="form-label">补正原因</label>
              <textarea
                className="form-textarea"
                value={correctData.reason}
                onChange={(e) =>
                  setCorrectData({ ...correctData, reason: e.target.value })
                }
                placeholder="请说明补正原因"
              />
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowCorrectModal(false)}
              >
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={handleCorrect}>
                提交补正
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
