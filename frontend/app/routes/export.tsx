import { useState } from "react";
import { Link } from "@remix-run/react";
import * as api from "~/utils/api";

const STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "pending_sign", label: "待签收" },
  { value: "inspecting", label: "巡检中" },
  { value: "anomaly_reported", label: "异常上报" },
  { value: "fault_confirmed", label: "故障确认" },
  { value: "repair_submitted", label: "修复提交" },
  { value: "repair_accepted", label: "修复验收" },
  { value: "normal_complete", label: "正常完成" },
  { value: "returned", label: "已退回" },
  { value: "correcting", label: "补正中" },
];

export default function ExportPage() {
  const [status, setStatus] = useState("");
  const [station, setStation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");

  const handleExport = async () => {
    setExporting(true);
    setMessage("");
    try {
      const params: Record<string, string> = {};
      if (status) params.status = status;
      if (station) params.stationName = station;
      if (dateFrom) params.dateFrom = dateFrom;
      if (dateTo) params.dateTo = dateTo;
      const blob = await api.exportCsv(params);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `inspection_export_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setMessage("导出成功");
    } catch {
      setMessage("导出失败，请检查筛选条件");
    }
    setExporting(false);
  };

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ background: "#1a237e", color: "#fff", padding: "0 24px", display: "flex", alignItems: "center", height: 56 }}>
        <Link to="/" style={{ color: "#bbdefb", textDecoration: "none", fontSize: 14, marginRight: 16 }}>← 返回</Link>
        <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>数据导出</h1>
      </header>

      <div style={{ maxWidth: 600, margin: "0 auto", padding: 24 }}>
        <div style={{ background: "#fff", borderRadius: 8, padding: 24, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          <h3 style={{ margin: "0 0 20px", fontSize: 16, color: "#1a237e" }}>筛选条件</h3>

          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", fontSize: 13, color: "#666", marginBottom: 4 }}>状态</label>
            <select value={status} onChange={e => setStatus(e.target.value)} style={inputStyle}>
              {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", fontSize: 13, color: "#666", marginBottom: 4 }}>充电站名称</label>
            <input value={station} onChange={e => setStation(e.target.value)} placeholder="输入充电站名称" style={inputStyle} />
          </div>

          <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, color: "#666", marginBottom: 4 }}>开始日期</label>
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={inputStyle} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: "block", fontSize: 13, color: "#666", marginBottom: 4 }}>结束日期</label>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={inputStyle} />
            </div>
          </div>

          {message && (
            <div style={{ marginBottom: 16, padding: "8px 12px", borderRadius: 4, background: message.includes("成功") ? "#e8f5e9" : "#ffebee", color: message.includes("成功") ? "#388e3c" : "#c62828", fontSize: 14 }}>
              {message}
            </div>
          )}

          <button onClick={handleExport} disabled={exporting} style={{ width: "100%", padding: "10px 0", background: "#1a237e", color: "#fff", border: "none", borderRadius: 6, fontSize: 16, cursor: exporting ? "not-allowed" : "pointer" }}>
            {exporting ? "导出中..." : "导出 CSV"}
          </button>
        </div>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 12px",
  border: "1px solid #ddd",
  borderRadius: 6,
  fontSize: 14,
  boxSizing: "border-box",
};
