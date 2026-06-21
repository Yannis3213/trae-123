import { useState, useEffect } from "react";
import { useParams, Link } from "@remix-run/react";
import type { InspectionDetail, FormStatus, ItemGroup, SupplementRecord, AnomalyRecord, InspectionItem } from "~/utils/types";
import * as api from "~/utils/api";

const STATUS_LABELS: Record<FormStatus, string> = {
  pending_sign: "待签收",
  inspecting: "巡检中",
  anomaly_reported: "异常上报",
  fault_confirmed: "故障确认",
  repair_submitted: "修复提交",
  repair_accepted: "修复验收",
  normal_complete: "正常完成",
  returned: "已退回",
  correcting: "补正中",
};

export default function InspectionDetailPage() {
  const { id } = useParams();
  const [detail, setDetail] = useState<InspectionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<{ type: string } | null>(null);
  const [anomalyType, setAnomalyType] = useState("");
  const [anomalyReason, setAnomalyReason] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionEdits, setCorrectionEdits] = useState<Record<number, { checkResult: string; checkValue: string; isAbnormal: boolean }>>({});
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    loadDetail(Number(id));
  }, [id]);

  const loadDetail = async (formId: number) => {
    setLoading(true);
    setError("");
    try {
      const d = await api.fetchFormDetail(formId);
      setDetail(d);
    } catch (err) {
      setError((err as Error).message);
    }
    setLoading(false);
  };

  const doAction = async (action: string, data?: Record<string, unknown>) => {
    if (!detail) return;
    setActionLoading(true);
    try {
      await api.submitAction(detail.form.id, action, data, detail.form.version);
      await loadDetail(detail.form.id);
      setModal(null);
      setAnomalyType("");
      setAnomalyReason("");
      setReturnReason("");
      setCorrectionReason("");
      setCorrectionEdits({});
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.includes("old_version")) {
        alert("操作失败：单据已被其他人修改，正在刷新");
        await loadDetail(detail.form.id);
      } else {
        alert(msg);
      }
    }
    setActionLoading(false);
  };

  const openModal = (type: string) => {
    setModal({ type });
    setAnomalyType("");
    setAnomalyReason("");
    setReturnReason("");
    setCorrectionReason("");
    setCorrectionEdits({});

    if (type === "correct" && detail) {
      const originals = detail.items.map(g => g.original);
      const edits: Record<number, { checkResult: string; checkValue: string; isAbnormal: boolean }> = {};
      for (const item of originals) {
        edits[item.id] = {
          checkResult: item.checkResult ?? "",
          checkValue: item.checkValue ?? "",
          isAbnormal: item.isAbnormal,
        };
      }
      setCorrectionEdits(edits);
    }
  };

  const handleModalSubmit = () => {
    if (!modal || !detail) return;
    if (modal.type === "report_anomaly") {
      if (!anomalyType || !anomalyReason) {
        alert("请填写异常类型和原因");
        return;
      }
      doAction("report_anomaly", { anomaly_type: anomalyType, anomaly_reason: anomalyReason });
    } else if (modal.type === "return") {
      if (!returnReason) {
        alert("请填写退回意见");
        return;
      }
      doAction("return", { return_reason: returnReason });
    } else if (modal.type === "correct") {
      if (!correctionReason) {
        alert("请填写补正原因");
        return;
      }
      const originals = detail.items.map(g => g.original);
      const items = originals
        .filter(item => correctionEdits[item.id])
        .map(item => ({
          item_id: item.id,
          check_result: correctionEdits[item.id].checkResult,
          check_value: correctionEdits[item.id].checkValue,
          is_abnormal: correctionEdits[item.id].isAbnormal ? 1 : 0,
        }));
      if (items.length === 0) {
        alert("请至少补正一个项目");
        return;
      }
      doAction("correct", { correction_reason: correctionReason, items });
    }
  };

  if (loading) return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  if (error || !detail) return <div style={{ padding: 40, textAlign: "center", color: "#c62828" }}>{error || "未找到"}</div>;

  const { form, items, supplements, statusHistory, anomalyRecords } = detail;

  const statusColor: Record<string, string> = {
    pending_sign: "#9e9e9e", inspecting: "#1976d2", anomaly_reported: "#f57c00",
    fault_confirmed: "#d32f2f", repair_submitted: "#7b1fa2", repair_accepted: "#7b1fa2",
    normal_complete: "#388e3c", returned: "#e64a19", correcting: "#fbc02d",
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ background: "#1a237e", color: "#fff", padding: "0 24px", display: "flex", alignItems: "center", height: 56 }}>
        <Link to="/" style={{ color: "#bbdefb", textDecoration: "none", fontSize: 14, marginRight: 16 }}>← 返回列表</Link>
        <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>巡检单详情</h1>
      </header>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: 24 }}>
        <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          <h2 style={{ margin: "0 0 12px", fontSize: 18, color: "#1a237e" }}>{form.formNo}</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8 }}>
            <InfoItem label="充电站" value={form.stationName} />
            <InfoItem label="充电桩" value={form.pileId} />
            <InfoItem label="桩类型" value={form.pileType} />
            <InfoItem label="优先级" value={form.priority === "urgent" ? "紧急" : "普通"} />
            <InfoItem label="状态" value={STATUS_LABELS[form.status]} />
            <InfoItem label="版本" value={`v${form.version}`} />
            <InfoItem label="创建时间" value={new Date(form.createdAt).toLocaleString("zh-CN")} />
            <InfoItem label="更新时间" value={new Date(form.updatedAt).toLocaleString("zh-CN")} />
            {form.previousHandlerResult && <InfoItem label="上一处理" value={form.previousHandlerResult} />}
            {form.reviewConclusion && <InfoItem label="复核结论" value={form.reviewConclusion} />}
            {form.anomalyStopReason && <InfoItem label="异常停队原因" value={form.anomalyStopReason} />}
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
            {form.status === "pending_sign" && <button onClick={() => doAction("sign")} style={actionBtn("#1976d2")}>签收</button>}
            {form.status === "inspecting" && (
              <>
                <button onClick={() => doAction("complete_normal")} style={actionBtn("#388e3c")}>正常完成</button>
                <button onClick={() => openModal("report_anomaly")} style={actionBtn("#f57c00")}>异常上报</button>
              </>
            )}
            {form.status === "anomaly_reported" && <button onClick={() => doAction("confirm_fault")} style={actionBtn("#d32f2f")}>确认故障</button>}
            {form.status === "fault_confirmed" && <button onClick={() => doAction("submit_repair")} style={actionBtn("#7b1fa2")}>提交修复</button>}
            {form.status === "repair_submitted" && (
              <>
                <button onClick={() => doAction("accept_repair")} style={actionBtn("#388e3c")}>验收通过</button>
                <button onClick={() => openModal("return")} style={actionBtn("#e64a19")}>退回</button>
              </>
            )}
            {form.status === "repair_accepted" && (
              <button onClick={() => doAction("complete_normal")} style={actionBtn("#388e3c")}>完成</button>
            )}
            {form.status === "returned" && <button onClick={() => openModal("correct")} style={actionBtn("#fbc02d")}>补正</button>}
          </div>
        </div>

        <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 16, color: "#1a237e" }}>状态流转</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {statusHistory.map(log => {
              const isIntercept = ["return", "report_anomaly", "reject_repair"].includes(log.actionType);
              return (
                <div key={log.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: isIntercept ? "4px 8px" : 0, background: isIntercept ? "#fff3e0" : "transparent", borderRadius: 4 }}>
                  <span style={{ background: statusColor[log.fromStatus] || "#999", color: "#fff", padding: "2px 8px", borderRadius: 3, fontSize: 11, whiteSpace: "nowrap" }}>
                    {STATUS_LABELS[log.fromStatus]}
                  </span>
                  <span style={{ color: "#999" }}>→</span>
                  <span style={{ background: statusColor[log.toStatus] || "#999", color: "#fff", padding: "2px 8px", borderRadius: 3, fontSize: 11, whiteSpace: "nowrap" }}>
                    {STATUS_LABELS[log.toStatus]}
                  </span>
                  <span style={{ color: "#666" }}>{log.operatorName}</span>
                  <span style={{ color: isIntercept ? "#e64a19" : "#999", fontSize: 11, fontWeight: isIntercept ? 600 : 400 }}>{log.actionType}</span>
                  {log.actionRemark && <span style={{ color: isIntercept ? "#d32f2f" : "#999", fontStyle: "italic", fontWeight: isIntercept ? 500 : 400 }}>({log.actionRemark})</span>}
                  <span style={{ color: "#bbb", marginLeft: "auto", fontSize: 12 }}>{new Date(log.createdAt).toLocaleString("zh-CN")}</span>
                </div>
              );
            })}
            {statusHistory.length === 0 && <div style={{ color: "#999", fontSize: 13 }}>暂无记录</div>}
          </div>
        </div>

        <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 16, color: "#1a237e" }}>检查项目（原始 + 补正对照）</h3>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#e8eaf6" }}>
                  <th style={thStyle}>项目名称</th>
                  <th style={thStyle}>分类</th>
                  <th style={thStyle}>原始结果</th>
                  <th style={thStyle}>原始值</th>
                  <th style={thStyle}>补正结果</th>
                  <th style={thStyle}>补正值</th>
                  <th style={thStyle}>标准值</th>
                  <th style={thStyle}>异常</th>
                </tr>
              </thead>
              <tbody>
                {items.map((group: ItemGroup) => {
                  const latestSupp = group.supplements.length > 0 ? group.supplements[group.supplements.length - 1] : null;
                  return (
                    <tr key={group.original.id} style={{ borderBottom: "1px solid #eee" }}>
                      <td style={tdStyle}>{group.original.itemName}</td>
                      <td style={tdStyle}>{group.original.itemCategory}</td>
                      <td style={tdStyle}>{group.original.checkResult ?? "-"}</td>
                      <td style={tdStyle}>{group.original.checkValue ?? "-"}</td>
                      <td style={latestSupp ? { ...tdStyle, color: "#1a237e", fontWeight: 500 } : tdStyle}>
                        {latestSupp ? latestSupp.checkResult ?? "-" : <span style={{ color: "#ccc" }}>-</span>}
                      </td>
                      <td style={latestSupp ? { ...tdStyle, color: "#1a237e", fontWeight: 500 } : tdStyle}>
                        {latestSupp ? latestSupp.checkValue ?? "-" : <span style={{ color: "#ccc" }}>-</span>}
                      </td>
                      <td style={tdStyle}>{group.original.standardValue ?? "-"}</td>
                      <td style={tdStyle}>{(latestSupp ?? group.original).isAbnormal ? <span style={{ color: "#d32f2f", fontWeight: 600 }}>异常</span> : "正常"}</td>
                    </tr>
                  );
                })}
                {items.length === 0 && (
                  <tr><td colSpan={8} style={{ textAlign: "center", padding: 16, color: "#999" }}>暂无项目</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {supplements.length > 0 && (
          <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 16, color: "#1a237e" }}>补录记录</h3>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#e8eaf6" }}>
                    <th style={thStyle}>项目ID</th>
                    <th style={thStyle}>类型</th>
                    <th style={thStyle}>原始结果</th>
                    <th style={thStyle}>原始值</th>
                    <th style={thStyle}>补录结果</th>
                    <th style={thStyle}>补录值</th>
                    <th style={thStyle}>原因</th>
                    <th style={thStyle}>操作者ID</th>
                    <th style={thStyle}>时间</th>
                  </tr>
                </thead>
                <tbody>
                  {supplements.map((s: SupplementRecord) => {
                    let origResult = "-";
                    let origValue = "-";
                    let suppResult = "-";
                    let suppValue = "-";
                    try {
                      const orig = JSON.parse(s.originalValue ?? "");
                      if (typeof orig === "object" && orig !== null) {
                        origResult = orig.check_result ?? "-";
                        origValue = orig.check_value ?? "-";
                      } else {
                        origResult = String(orig);
                      }
                    } catch {
                      origResult = s.originalValue ?? "-";
                    }
                    try {
                      const supp = JSON.parse(s.supplementValue ?? "");
                      if (typeof supp === "object" && supp !== null) {
                        suppResult = supp.check_result ?? "-";
                        suppValue = supp.check_value ?? "-";
                      } else {
                        suppResult = String(supp);
                      }
                    } catch {
                      suppResult = s.supplementValue ?? "-";
                    }
                    const isCorrection = s.supplementType === "correction";
                    return (
                      <tr key={s.id} style={{ borderBottom: "1px solid #eee" }}>
                        <td style={tdStyle}>{s.itemId ?? "-"}</td>
                        <td style={tdStyle}>{s.supplementType === "correction" ? "更正" : s.supplementType === "supplement" ? "补充" : "复核"}</td>
                        <td style={tdStyle}>{origResult}</td>
                        <td style={tdStyle}>{origValue}</td>
                        <td style={isCorrection ? { ...tdStyle, color: "#1a237e", fontWeight: 500 } : tdStyle}>{suppResult}</td>
                        <td style={isCorrection ? { ...tdStyle, color: "#1a237e", fontWeight: 500 } : tdStyle}>{suppValue}</td>
                        <td style={tdStyle}>{s.supplementReason}</td>
                        <td style={tdStyle}>{s.operatorId}</td>
                        <td style={tdStyle}>{new Date(s.createdAt).toLocaleString("zh-CN")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {anomalyRecords.length > 0 && (
          <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 16, color: "#1a237e" }}>异常记录</h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#ffebee" }}>
                  <th style={thStyle}>异常类型</th>
                  <th style={thStyle}>原因</th>
                  <th style={thStyle}>处理结果</th>
                  <th style={thStyle}>时间</th>
                </tr>
              </thead>
              <tbody>
                {anomalyRecords.map((a: AnomalyRecord) => (
                  <tr key={a.id} style={{ borderBottom: "1px solid #eee" }}>
                    <td style={tdStyle}>{a.anomalyType}</td>
                    <td style={tdStyle}>{a.anomalyReason}</td>
                    <td style={tdStyle}>{a.handlerResult ?? "待处理"}</td>
                    <td style={tdStyle}>{new Date(a.createdAt).toLocaleString("zh-CN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 200 }}>
          <div style={{ background: "#fff", borderRadius: 12, padding: 24, width: 560, maxHeight: "80vh", overflow: "auto" }}>
            <h3 style={{ margin: "0 0 16px" }}>
              {modal.type === "report_anomaly" && "异常上报"}
              {modal.type === "return" && "退回表单"}
              {modal.type === "correct" && "补正"}
            </h3>
            {modal.type === "report_anomaly" && (
              <>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 14, display: "block", marginBottom: 4 }}>异常类型</label>
                  <input
                    value={anomalyType}
                    onChange={e => setAnomalyType(e.target.value)}
                    placeholder="如：设备损坏、充电故障"
                    style={{ width: "100%", padding: "8px 10px", borderRadius: 4, border: "1px solid #ccc", fontSize: 14, boxSizing: "border-box" }}
                  />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 14, display: "block", marginBottom: 4 }}>异常原因</label>
                  <textarea
                    value={anomalyReason}
                    onChange={e => setAnomalyReason(e.target.value)}
                    rows={3}
                    placeholder="请详细描述异常情况"
                    style={{ width: "100%", padding: 8, borderRadius: 4, border: "1px solid #ccc", fontSize: 14, boxSizing: "border-box" }}
                  />
                </div>
              </>
            )}
            {modal.type === "return" && (
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 14, display: "block", marginBottom: 4 }}>退回意见</label>
                <textarea
                  value={returnReason}
                  onChange={e => setReturnReason(e.target.value)}
                  rows={3}
                  placeholder="请填写退回意见"
                  style={{ width: "100%", padding: 8, borderRadius: 4, border: "1px solid #ccc", fontSize: 14, boxSizing: "border-box" }}
                />
              </div>
            )}
            {modal.type === "correct" && (
              <>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 14, display: "block", marginBottom: 4 }}>补正原因（统一）</label>
                  <textarea
                    value={correctionReason}
                    onChange={e => setCorrectionReason(e.target.value)}
                    rows={2}
                    placeholder="请填写补正原因"
                    style={{ width: "100%", padding: 8, borderRadius: 4, border: "1px solid #ccc", fontSize: 14, boxSizing: "border-box" }}
                  />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 14, display: "block", marginBottom: 8 }}>补正项目</label>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ background: "#e8eaf6" }}>
                        <th style={modalTh}>项目名称</th>
                        <th style={modalTh}>原始结果</th>
                        <th style={modalTh}>原始值</th>
                        <th style={modalTh}>补正结果</th>
                        <th style={modalTh}>补正值</th>
                        <th style={modalTh}>异常</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map(group => (
                        <tr key={group.original.id} style={{ borderBottom: "1px solid #eee" }}>
                          <td style={modalTd}>{group.original.itemName}</td>
                          <td style={modalTd}>{group.original.checkResult ?? "-"}</td>
                          <td style={modalTd}>{group.original.checkValue ?? "-"}</td>
                          <td style={modalTd}>
                            <input
                              value={correctionEdits[group.original.id]?.checkResult ?? ""}
                              onChange={e => setCorrectionEdits(prev => ({ ...prev, [group.original.id]: { ...prev[group.original.id], checkResult: e.target.value } }))}
                              style={{ width: "100%", padding: "4px 6px", border: "1px solid #ddd", borderRadius: 3, fontSize: 13, boxSizing: "border-box" }}
                            />
                          </td>
                          <td style={modalTd}>
                            <input
                              value={correctionEdits[group.original.id]?.checkValue ?? ""}
                              onChange={e => setCorrectionEdits(prev => ({ ...prev, [group.original.id]: { ...prev[group.original.id], checkValue: e.target.value } }))}
                              style={{ width: "100%", padding: "4px 6px", border: "1px solid #ddd", borderRadius: 3, fontSize: 13, boxSizing: "border-box" }}
                            />
                          </td>
                          <td style={modalTd}>
                            <input
                              type="checkbox"
                              checked={correctionEdits[group.original.id]?.isAbnormal ?? false}
                              onChange={e => setCorrectionEdits(prev => ({ ...prev, [group.original.id]: { ...prev[group.original.id], isAbnormal: e.target.checked } }))}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button onClick={() => { setModal(null); }} style={btnSecondary}>取消</button>
              <button
                onClick={handleModalSubmit}
                disabled={actionLoading}
                style={btnPrimary}
              >
                {actionLoading ? "处理中..." : "确认"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span style={{ color: "#999", fontSize: 12 }}>{label}: </span>
      <span style={{ fontSize: 14 }}>{value}</span>
    </div>
  );
}

const thStyle: React.CSSProperties = { padding: "8px 10px", textAlign: "left", fontWeight: 600, fontSize: 12, color: "#1a237e" };
const tdStyle: React.CSSProperties = { padding: "8px 10px", verticalAlign: "top" };
const modalTh: React.CSSProperties = { padding: "6px 8px", textAlign: "left", fontWeight: 600, fontSize: 11, color: "#1a237e" };
const modalTd: React.CSSProperties = { padding: "6px 8px", verticalAlign: "top" };

const btnPrimary: React.CSSProperties = { background: "#1a237e", color: "#fff", border: "none", borderRadius: 6, padding: "8px 20px", cursor: "pointer", fontSize: 14 };
const btnSecondary: React.CSSProperties = { background: "#fff", color: "#333", border: "1px solid #ccc", borderRadius: 6, padding: "8px 20px", cursor: "pointer", fontSize: 14 };

function actionBtn(color: string): React.CSSProperties {
  return { background: color, color: "#fff", border: "none", borderRadius: 6, padding: "8px 16px", cursor: "pointer", fontSize: 13 };
}
