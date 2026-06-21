import { useState, useEffect, useCallback } from "react";
import { Link } from "@remix-run/react";
import type { InspectionForm, User, FormStatus, BatchResult, BatchErrorType, InspectionItem } from "~/utils/types";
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

const PRIORITY_LABELS: Record<string, string> = { normal: "普通", urgent: "紧急" };

const ERROR_LABELS: Record<BatchErrorType, string> = {
  missing_evidence: "缺证据",
  unauthorized: "越权",
  old_version: "旧版本",
  status_conflict: "状态冲突",
};

type ColumnDef = { key: string; title: string; statuses: FormStatus[] };

const COLUMNS: ColumnDef[] = [
  { key: "pending", title: "待签收", statuses: ["pending_sign"] },
  { key: "inspecting", title: "巡检中", statuses: ["inspecting"] },
  { key: "anomaly", title: "异常上报", statuses: ["anomaly_reported", "fault_confirmed"] },
  { key: "repair", title: "修复验收", statuses: ["repair_submitted", "repair_accepted"] },
  { key: "done", title: "已完成", statuses: ["normal_complete", "returned"] },
];

export default function Index() {
  const [user, setUser] = useState<User | null>(null);
  const [forms, setForms] = useState<InspectionForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [loginError, setLoginError] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [modal, setModal] = useState<{ type: string; formId: number } | null>(null);
  const [anomalyType, setAnomalyType] = useState("");
  const [anomalyReason, setAnomalyReason] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionItems, setCorrectionItems] = useState<InspectionItem[]>([]);
  const [correctionEdits, setCorrectionEdits] = useState<Record<number, { checkResult: string; checkValue: string; isAbnormal: boolean }>>({});
  const [batchResults, setBatchResults] = useState<BatchResult[] | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem("user");
    if (stored) {
      try { setUser(JSON.parse(stored)); } catch {}
    }
  }, []);

  const loadForms = useCallback(async () => {
    try {
      const data = await api.fetchForms({ page_size: "100" });
      setForms(data.list);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (user) loadForms();
    else setLoading(false);
  }, [user, loadForms]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError("");
    const fd = new FormData(e.currentTarget);
    try {
      const res = await api.login(fd.get("username") as string, fd.get("password") as string);
      localStorage.setItem("token", res.token);
      localStorage.setItem("user", JSON.stringify(res.user));
      setUser(res.user);
    } catch {
      setLoginError("登录失败，请检查用户名和密码");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setForms([]);
    setSelected(new Set());
  };

  const doAction = async (formId: number, action: string, data?: Record<string, unknown>, version?: number) => {
    setActionLoading(true);
    try {
      await api.submitAction(formId, action, data, version);
      await loadForms();
      setModal(null);
      setAnomalyType("");
      setAnomalyReason("");
      setReturnReason("");
      setCorrectionReason("");
      setCorrectionItems([]);
      setCorrectionEdits({});
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.includes("old_version")) {
        alert("操作失败：单据已被其他人修改，请刷新后重试");
        await loadForms();
      } else {
        alert(msg);
      }
    }
    setActionLoading(false);
  };

  const toggleSelect = (id: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const doBatch = async (action: string, data?: Record<string, unknown>) => {
    if (selected.size === 0) return;
    setActionLoading(true);
    try {
      const versions: Record<number, number> = {};
      for (const f of selectedForms) {
        versions[f.id] = f.version;
      }
      const res = await api.batchAction(Array.from(selected), action, data, versions);
      setBatchResults(res.results);
      setSelected(new Set());
      await loadForms();
    } catch (err) {
      alert((err as Error).message);
    }
    setActionLoading(false);
  };

  if (!user) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh", background: "linear-gradient(135deg, #1a237e 0%, #0d47a1 100%)" }}>
        <form onSubmit={handleLogin} style={{ background: "#fff", padding: 40, borderRadius: 12, width: 360, boxShadow: "0 8px 32px rgba(0,0,0,0.2)" }}>
          <h2 style={{ textAlign: "center", marginBottom: 8, color: "#1a237e" }}>充电站巡检系统</h2>
          <p style={{ textAlign: "center", color: "#666", marginBottom: 24, fontSize: 14 }}>新能源汽车充电站-历史记录追溯设备巡检单系统</p>
          {loginError && <div style={{ background: "#ffebee", color: "#c62828", padding: 8, borderRadius: 4, marginBottom: 12, fontSize: 14 }}>{loginError}</div>}
          <input name="username" placeholder="用户名" required style={loginInputStyle} />
          <input name="password" type="password" placeholder="密码" required style={loginInputStyle} />
          <button type="submit" style={{ width: "100%", padding: "10px 0", background: "#1a237e", color: "#fff", border: "none", borderRadius: 6, fontSize: 16, cursor: "pointer", marginTop: 8 }}>登 录</button>
          <div style={{ marginTop: 16, fontSize: 12, color: "#999", textAlign: "center" }}>
            演示账号: admin/admin123, inspector1/insp123, reviewer1/rev123
          </div>
        </form>
      </div>
    );
  }

  const columnForms = (col: ColumnDef) => forms.filter(f => col.statuses.includes(f.status));

  const selectedForms = forms.filter(f => selected.has(f.id));
  const getBatchAction = () => {
    if (selectedForms.length === 0) return { label: "", key: "" };
    const firstStatus = selectedForms[0].status;
    if (firstStatus === "pending_sign") return { label: "批量签收", key: "sign" };
    if (firstStatus === "repair_submitted") return { label: "批量验收", key: "accept_repair" };
    return { label: "", key: "" };
  };
  const batchAction = getBatchAction();

  const openModal = async (type: string, formId: number) => {
    setModal({ type, formId });
    setAnomalyType("");
    setAnomalyReason("");
    setReturnReason("");
    setCorrectionReason("");
    setCorrectionItems([]);
    setCorrectionEdits({});

    if (type === "correct") {
      try {
        const detail = await api.fetchFormDetail(formId);
        const originals = detail.items.map(g => g.original);
        setCorrectionItems(originals);
        const edits: Record<number, { checkResult: string; checkValue: string; isAbnormal: boolean }> = {};
        for (const item of originals) {
          edits[item.id] = {
            checkResult: item.checkResult ?? "",
            checkValue: item.checkValue ?? "",
            isAbnormal: item.isAbnormal,
          };
        }
        setCorrectionEdits(edits);
      } catch {
        setCorrectionItems([]);
      }
    }
  };

  const handleModalSubmit = () => {
    if (!modal) return;
    const { type, formId } = modal;
    const formVersion = forms.find(f => f.id === formId)?.version;
    if (type === "report_anomaly") {
      if (!anomalyType || !anomalyReason) {
        alert("请填写异常类型和原因");
        return;
      }
      doAction(formId, "report_anomaly", { anomaly_type: anomalyType, anomaly_reason: anomalyReason }, formVersion);
    } else if (type === "return") {
      if (!returnReason) {
        alert("请填写退回原因");
        return;
      }
      doAction(formId, "return", { return_reason: returnReason }, formVersion);
    } else if (type === "correct") {
      if (!correctionReason) {
        alert("请填写补正原因");
        return;
      }
      const items = correctionItems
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
      doAction(formId, "correct", { correction_reason: correctionReason, items }, formVersion);
    }
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ background: "#1a237e", color: "#fff", padding: "0 24px", display: "flex", alignItems: "center", height: 56, position: "sticky", top: 0, zIndex: 100 }}>
        <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0, whiteSpace: "nowrap" }}>新能源汽车充电站-历史记录追溯设备巡检单系统</h1>
        <nav style={{ marginLeft: 32, display: "flex", gap: 16 }}>
          <Link to="/notifications" style={{ color: "#bbdefb", textDecoration: "none", fontSize: 14 }}>通知</Link>
          <Link to="/statistics" style={{ color: "#bbdefb", textDecoration: "none", fontSize: 14 }}>统计</Link>
          <Link to="/export" style={{ color: "#bbdefb", textDecoration: "none", fontSize: 14 }}>导出</Link>
        </nav>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 13 }}>{user.displayName} ({user.role})</span>
          <button onClick={handleLogout} style={{ background: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 4, padding: "4px 12px", cursor: "pointer", fontSize: 13 }}>退出</button>
        </div>
      </header>

      {selected.size > 0 && (
        <div style={{ background: "#e3f2fd", padding: "8px 24px", display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid #90caf9" }}>
          <span style={{ fontSize: 14 }}>已选择 {selected.size} 项</span>
          {batchAction.label && (
            <button onClick={() => doBatch(batchAction.key)} disabled={actionLoading} style={{ background: "#1a237e", color: "#fff", border: "none", borderRadius: 4, padding: "6px 16px", cursor: "pointer", fontSize: 13 }}>
              {batchAction.label}
            </button>
          )}
          <button onClick={() => setSelected(new Set())} style={{ background: "#fff", border: "1px solid #ccc", borderRadius: 4, padding: "6px 12px", cursor: "pointer", fontSize: 13 }}>取消选择</button>
        </div>
      )}

      <div style={{ display: "flex", gap: 12, padding: 16, overflowX: "auto", minHeight: "calc(100vh - 56px)" }}>
        {COLUMNS.map(col => {
          const items = columnForms(col);
          return (
            <div key={col.key} style={{ minWidth: 260, flex: 1, background: "#e8eaf6", borderRadius: 8, padding: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 12, color: "#1a237e", display: "flex", justifyContent: "space-between" }}>
                <span>{col.title}</span>
                <span style={{ background: "#1a237e", color: "#fff", borderRadius: 10, padding: "1px 8px", fontSize: 12 }}>{items.length}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {items.map(form => (
                  <FormCard
                    key={form.id}
                    form={form}
                    isSelected={selected.has(form.id)}
                    onToggle={() => toggleSelect(form.id)}
                    onAction={(action, version) => {
                      if (action === "report_anomaly" || action === "return" || action === "correct") {
                        openModal(action, form.id);
                      } else {
                        doAction(form.id, action, undefined, version);
                      }
                    }}
                  />
                ))}
                {items.length === 0 && <div style={{ textAlign: "center", color: "#999", fontSize: 13, padding: 24 }}>暂无</div>}
              </div>
            </div>
          );
        })}
      </div>

      {modal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 200 }}>
          <div style={{ background: "#fff", borderRadius: 12, padding: 24, width: 520, maxHeight: "80vh", overflow: "auto" }}>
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
                  placeholder="请填写退回原因"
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
                  {correctionItems.length > 0 ? (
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
                        {correctionItems.map(item => (
                          <tr key={item.id} style={{ borderBottom: "1px solid #eee" }}>
                            <td style={modalTd}>{item.itemName}</td>
                            <td style={modalTd}>{item.checkResult ?? "-"}</td>
                            <td style={modalTd}>{item.checkValue ?? "-"}</td>
                            <td style={modalTd}>
                              <input
                                value={correctionEdits[item.id]?.checkResult ?? ""}
                                onChange={e => setCorrectionEdits(prev => ({ ...prev, [item.id]: { ...prev[item.id], checkResult: e.target.value } }))}
                                style={{ width: "100%", padding: "4px 6px", border: "1px solid #ddd", borderRadius: 3, fontSize: 13, boxSizing: "border-box" }}
                              />
                            </td>
                            <td style={modalTd}>
                              <input
                                value={correctionEdits[item.id]?.checkValue ?? ""}
                                onChange={e => setCorrectionEdits(prev => ({ ...prev, [item.id]: { ...prev[item.id], checkValue: e.target.value } }))}
                                style={{ width: "100%", padding: "4px 6px", border: "1px solid #ddd", borderRadius: 3, fontSize: 13, boxSizing: "border-box" }}
                              />
                            </td>
                            <td style={modalTd}>
                              <input
                                type="checkbox"
                                checked={correctionEdits[item.id]?.isAbnormal ?? false}
                                onChange={e => setCorrectionEdits(prev => ({ ...prev, [item.id]: { ...prev[item.id], isAbnormal: e.target.checked } }))}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div style={{ color: "#999", fontSize: 13, padding: 12 }}>加载项目中...</div>
                  )}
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

      {batchResults && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", justifyContent: "center", alignItems: "center", zIndex: 200 }}>
          <div style={{ background: "#fff", borderRadius: 12, padding: 24, width: 400, maxHeight: "80vh", overflow: "auto" }}>
            <h3 style={{ margin: "0 0 16px" }}>批量处理结果</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {batchResults.map(r => (
                <div key={r.id} style={{ padding: "8px 12px", borderRadius: 4, background: r.success ? "#e8f5e9" : "#ffebee", fontSize: 14 }}>
                  表单 #{r.id}: {r.success ? "成功" : `失败 - ${r.error ? ERROR_LABELS[r.error] || r.error : "未知错误"}`}
                </div>
              ))}
            </div>
            <div style={{ textAlign: "right", marginTop: 16 }}>
              <button onClick={() => setBatchResults(null)} style={btnPrimary}>关闭</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FormCard({ form, isSelected, onToggle, onAction }: { form: InspectionForm; isSelected: boolean; onToggle: () => void; onAction: (action: string, version: number) => void }) {
  const statusColor: Record<string, string> = {
    pending_sign: "#9e9e9e",
    inspecting: "#1976d2",
    anomaly_reported: "#f57c00",
    fault_confirmed: "#d32f2f",
    repair_submitted: "#7b1fa2",
    repair_accepted: "#7b1fa2",
    normal_complete: "#388e3c",
    returned: "#e64a19",
    correcting: "#fbc02d",
  };

  return (
    <div style={{ background: "#fff", borderRadius: 8, padding: 12, boxShadow: "0 1px 4px rgba(0,0,0,0.08)", borderLeft: `3px solid ${statusColor[form.status] || '#999'}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, cursor: "pointer" }}>
          <input type="checkbox" checked={isSelected} onChange={onToggle} />
        </label>
        <Link to={`/inspection/${form.id}`} style={{ fontSize: 13, color: "#1a237e", textDecoration: "none", fontWeight: 600 }}>{form.formNo}</Link>
      </div>
      <div style={{ fontSize: 13, marginBottom: 2 }}>{form.stationName}</div>
      <div style={{ fontSize: 12, color: "#666", marginBottom: 6 }}>{form.pileId}</div>
      <div style={{ display: "flex", gap: 4, marginBottom: 8, flexWrap: "wrap" }}>
        <span style={{ background: form.priority === "urgent" ? "#ffebee" : "#f5f5f5", color: form.priority === "urgent" ? "#c62828" : "#666", padding: "1px 6px", borderRadius: 3, fontSize: 11 }}>
          {PRIORITY_LABELS[form.priority] || form.priority}
        </span>
        <span style={{ background: `${statusColor[form.status]}18`, color: statusColor[form.status], padding: "1px 6px", borderRadius: 3, fontSize: 11 }}>
          {STATUS_LABELS[form.status]}
        </span>
      </div>
      <div style={{ fontSize: 11, color: "#999", marginBottom: 8 }}>{new Date(form.createdAt).toLocaleString("zh-CN")}</div>
      {form.previousHandlerResult && (
        <div style={{ fontSize: 11, color: "#7b1fa2", marginBottom: 4, fontStyle: "italic" }}>上一处理: {form.previousHandlerResult}</div>
      )}
      {form.anomalyStopReason && (
        <div style={{ fontSize: 11, color: "#d32f2f", marginBottom: 4 }}>异常停队: {form.anomalyStopReason}</div>
      )}
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        {form.status === "pending_sign" && (
          <button onClick={() => onAction("sign", form.version)} style={cardBtn("#1976d2")}>签收</button>
        )}
        {form.status === "inspecting" && (
          <>
            <button onClick={() => onAction("complete_normal", form.version)} style={cardBtn("#388e3c")}>正常完成</button>
            <button onClick={() => onAction("report_anomaly", form.version)} style={cardBtn("#f57c00")}>异常上报</button>
          </>
        )}
        {form.status === "anomaly_reported" && (
          <button onClick={() => onAction("confirm_fault", form.version)} style={cardBtn("#d32f2f")}>确认故障</button>
        )}
        {form.status === "fault_confirmed" && (
          <button onClick={() => onAction("submit_repair", form.version)} style={cardBtn("#7b1fa2")}>提交修复</button>
        )}
        {form.status === "repair_submitted" && (
          <>
            <button onClick={() => onAction("accept_repair", form.version)} style={cardBtn("#388e3c")}>验收通过</button>
            <button onClick={() => onAction("return", form.version)} style={cardBtn("#e64a19")}>退回</button>
          </>
        )}
        {form.status === "repair_accepted" && (
          <button onClick={() => onAction("complete_normal", form.version)} style={cardBtn("#388e3c")}>完成</button>
        )}
        {form.status === "returned" && (
          <button onClick={() => onAction("correct", form.version)} style={cardBtn("#fbc02d")}>补正</button>
        )}
      </div>
    </div>
  );
}

const loginInputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #ddd",
  borderRadius: 6,
  fontSize: 14,
  marginBottom: 12,
  boxSizing: "border-box",
};

const modalTh: React.CSSProperties = { padding: "6px 8px", textAlign: "left", fontWeight: 600, fontSize: 11, color: "#1a237e" };
const modalTd: React.CSSProperties = { padding: "6px 8px", verticalAlign: "top" };

const btnPrimary: React.CSSProperties = {
  background: "#1a237e",
  color: "#fff",
  border: "none",
  borderRadius: 6,
  padding: "8px 20px",
  cursor: "pointer",
  fontSize: 14,
};

const btnSecondary: React.CSSProperties = {
  background: "#fff",
  color: "#333",
  border: "1px solid #ccc",
  borderRadius: 6,
  padding: "8px 20px",
  cursor: "pointer",
  fontSize: 14,
};

function cardBtn(color: string): React.CSSProperties {
  return {
    background: color,
    color: "#fff",
    border: "none",
    borderRadius: 4,
    padding: "4px 10px",
    cursor: "pointer",
    fontSize: 12,
  };
}
