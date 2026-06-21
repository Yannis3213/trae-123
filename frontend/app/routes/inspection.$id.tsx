import { useState, useEffect } from "react";
import { useParams, Link } from "@remix-run/react";
import type { InspectionDetail, FormStatus, InspectionItem, SupplementRecord } from "~/utils/types";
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
  const [reason, setReason] = useState("");
  const [supplementItems, setSupplementItems] = useState<Array<{ itemId: number; value: string }>>([]);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    api.fetchFormDetail(Number(id))
      .then(setDetail)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const doAction = async (action: string, extra?: Record<string, unknown>) => {
    if (!detail) return;
    setActionLoading(true);
    try {
      await api.updateFormStatus(detail.form.id, { action, ...extra });
      const updated = await api.fetchFormDetail(detail.form.id);
      setDetail(updated);
      setModal(null);
      setReason("");
      setSupplementItems([]);
    } catch (err) {
      alert((err as Error).message);
    }
    setActionLoading(false);
  };

  if (loading) return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;
  if (error || !detail) return <div style={{ padding: 40, textAlign: "center", color: "#c62828" }}>{error || "未找到"}</div>;

  const { form, items, supplements, statusHistory, anomalyRecords } = detail;

  const originals = items.filter(i => !i.isSupplement);
  const supplementMap = new Map<number, InspectionItem[]>();
  items.filter(i => i.isSupplement && i.originalItemId).forEach(i => {
    const arr = supplementMap.get(i.originalItemId!) || [];
    arr.push(i);
    supplementMap.set(i.originalItemId!, arr);
  });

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
            <InfoItem label="创建时间" value={new Date(form.createdAt).toLocaleString("zh-CN")} />
            <InfoItem label="更新时间" value={new Date(form.updatedAt).toLocaleString("zh-CN")} />
          </div>
          <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
            {form.status === "pending_sign" && <button onClick={() => doAction("sign")} style={actionBtn("#1976d2")}>签收</button>}
            {form.status === "inspecting" && (
              <>
                <button onClick={() => doAction("complete")} style={actionBtn("#388e3c")}>正常完成</button>
                <button onClick={() => setModal({ type: "report_anomaly" })} style={actionBtn("#f57c00")}>异常上报</button>
              </>
            )}
            {form.status === "anomaly_reported" && <button onClick={() => doAction("confirm_fault")} style={actionBtn("#d32f2f")}>确认故障</button>}
            {form.status === "fault_confirmed" && <button onClick={() => doAction("submit_repair")} style={actionBtn("#7b1fa2")}>提交修复</button>}
            {form.status === "repair_submitted" && (
              <>
                <button onClick={() => doAction("accept_repair")} style={actionBtn("#388e3c")}>验收通过</button>
                <button onClick={() => setModal({ type: "return" })} style={actionBtn("#e64a19")}>退回</button>
              </>
            )}
            {form.status === "returned" && <button onClick={() => setModal({ type: "correct" })} style={actionBtn("#fbc02d")}>补正</button>}
            {form.status === "correcting" && <button onClick={() => setModal({ type: "submit_correction" })} style={actionBtn("#1976d2")}>提交补正</button>}
          </div>
        </div>

        <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          <h3 style={{ margin: "0 0 12px", fontSize: 16, color: "#1a237e" }}>状态流转</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {statusHistory.map(log => (
              <div key={log.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <span style={{ background: statusColor[log.fromStatus] || "#999", color: "#fff", padding: "2px 8px", borderRadius: 3, fontSize: 11, whiteSpace: "nowrap" }}>
                  {STATUS_LABELS[log.fromStatus]}
                </span>
                <span style={{ color: "#999" }}>→</span>
                <span style={{ background: statusColor[log.toStatus] || "#999", color: "#fff", padding: "2px 8px", borderRadius: 3, fontSize: 11, whiteSpace: "nowrap" }}>
                  {STATUS_LABELS[log.toStatus]}
                </span>
                <span style={{ color: "#666" }}>{log.operatorName}</span>
                {log.actionRemark && <span style={{ color: "#999", fontStyle: "italic" }}>({log.actionRemark})</span>}
                <span style={{ color: "#bbb", marginLeft: "auto", fontSize: 12 }}>{new Date(log.createdAt).toLocaleString("zh-CN")}</span>
              </div>
            ))}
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
                  <th style={thStyle}>原始检查值</th>
                  <th style={thStyle}>补正值</th>
                  <th style={thStyle}>标准值</th>
                  <th style={thStyle}>是否异常</th>
                  <th style={thStyle}>备注</th>
                </tr>
              </thead>
              <tbody>
                {originals.map(item => {
                  const supItems = supplementMap.get(item.id) || [];
                  return (
                    <tr key={item.id} style={{ borderBottom: "1px solid #eee" }}>
                      <td style={tdStyle}>{item.itemName}</td>
                      <td style={tdStyle}>{item.itemCategory}</td>
                      <td style={tdStyle}>{item.checkValue ?? "-"}</td>
                      <td style={tdStyle}>
                        {supItems.length > 0 ? supItems.map(s => (
                          <div key={s.id} style={{ color: "#1a237e", fontWeight: 500 }}>
                            {s.checkValue ?? "-"}
                            <span style={{ fontSize: 10, color: "#999", marginLeft: 4 }}>(补正)</span>
                          </div>
                        )) : <span style={{ color: "#ccc" }}>-</span>}
                      </td>
                      <td style={tdStyle}>{item.standardValue ?? "-"}</td>
                      <td style={tdStyle}>{item.isAbnormal ? <span style={{ color: "#d32f2f", fontWeight: 600 }}>异常</span> : "正常"}</td>
                      <td style={tdStyle}>{item.remark ?? "-"}</td>
                    </tr>
                  );
                })}
                {originals.length === 0 && (
                  <tr><td colSpan={7} style={{ textAlign: "center", padding: 16, color: "#999" }}>暂无项目</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {supplements.length > 0 && (
          <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 16, color: "#1a237e" }}>补正记录</h3>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#e8eaf6" }}>
                  <th style={thStyle}>类型</th>
                  <th style={thStyle}>原始值</th>
                  <th style={thStyle}>补正值</th>
                  <th style={thStyle}>原因</th>
                  <th style={thStyle}>时间</th>
                </tr>
              </thead>
              <tbody>
                {supplements.map(s => (
                  <tr key={s.id} style={{ borderBottom: "1px solid #eee" }}>
                    <td style={tdStyle}>{s.supplementType === "correction" ? "更正" : s.supplementType === "supplement" ? "补充" : "复核"}</td>
                    <td style={tdStyle}>{s.originalValue ?? "-"}</td>
                    <td style={{ ...tdStyle, color: "#1a237e", fontWeight: 500 }}>{s.supplementValue ?? "-"}</td>
                    <td style={tdStyle}>{s.supplementReason}</td>
                    <td style={tdStyle}>{new Date(s.createdAt).toLocaleString("zh-CN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
                {anomalyRecords.map(a => (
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
          <div style={{ background: "#fff", borderRadius: 12, padding: 24, width: 440 }}>
            <h3 style={{ margin: "0 0 16px" }}>
              {modal.type === "report_anomaly" && "异常上报"}
              {modal.type === "return" && "退回表单"}
              {modal.type === "correct" && "补正"}
              {modal.type === "submit_correction" && "提交补正"}
            </h3>
            <div style={{ marginBottom: 12 }}>
              <label style={{ fontSize: 14, display: "block", marginBottom: 4 }}>原因</label>
              <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} style={{ width: "100%", padding: 8, borderRadius: 4, border: "1px solid #ccc", fontSize: 14, boxSizing: "border-box" }} />
            </div>
            {modal.type === "correct" && (
              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 14, display: "block", marginBottom: 4 }}>补正数据 (每行: 项目ID=补正值)</label>
                <textarea value={supplementItems.map(i => `${i.itemId}=${i.value}`).join("\n")} onChange={e => {
                  const lines = e.target.value.split("\n").filter(l => l.includes("="));
                  setSupplementItems(lines.map(l => { const [k, ...v] = l.split("="); return { itemId: Number(k), value: v.join("=") }; }));
                }} rows={4} placeholder="1=正常&#10;2=3.5V" style={{ width: "100%", padding: 8, borderRadius: 4, border: "1px solid #ccc", fontSize: 14, boxSizing: "border-box" }} />
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button onClick={() => { setModal(null); setReason(""); }} style={btnSecondary}>取消</button>
              <button onClick={() => {
                const extra: Record<string, unknown> = { reason };
                if (modal.type === "correct" && supplementItems.length > 0) extra.items = supplementItems;
                doAction(modal.type, extra);
              }} disabled={actionLoading || !reason} style={btnPrimary}>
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

const btnPrimary: React.CSSProperties = { background: "#1a237e", color: "#fff", border: "none", borderRadius: 6, padding: "8px 20px", cursor: "pointer", fontSize: 14 };
const btnSecondary: React.CSSProperties = { background: "#fff", color: "#333", border: "1px solid #ccc", borderRadius: 6, padding: "8px 20px", cursor: "pointer", fontSize: 14 };

function actionBtn(color: string): React.CSSProperties {
  return { background: color, color: "#fff", border: "none", borderRadius: 6, padding: "8px 16px", cursor: "pointer", fontSize: 13 };
}
