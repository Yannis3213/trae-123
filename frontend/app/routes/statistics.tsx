import { useState, useEffect } from "react";
import { Link } from "@remix-run/react";
import type { StatisticsResponse } from "~/utils/types";
import * as api from "~/utils/api";

const STATUS_LABELS: Record<string, string> = {
  pending_sign: "待签收", inspecting: "巡检中", anomaly_reported: "异常上报",
  fault_confirmed: "故障确认", repair_submitted: "修复提交", repair_accepted: "修复验收",
  normal_complete: "正常完成", returned: "已退回", correcting: "补正中",
};

const STATUS_COLORS: Record<string, string> = {
  pending_sign: "#9e9e9e", inspecting: "#1976d2", anomaly_reported: "#f57c00",
  fault_confirmed: "#d32f2f", repair_submitted: "#7b1fa2", repair_accepted: "#9c27b0",
  normal_complete: "#388e3c", returned: "#e64a19", correcting: "#fbc02d",
};

export default function StatisticsPage() {
  const [stats, setStats] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.fetchStatistics()
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;

  const byStatus = stats?.byStatus || {};
  const byStation = stats?.byStation || {};
  const recentAnomalies = stats?.recentAnomalies || [];
  const maxStatusVal = Math.max(...Object.values(byStatus), 1);
  const maxStationVal = Math.max(...Object.values(byStation), 1);

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ background: "#1a237e", color: "#fff", padding: "0 24px", display: "flex", alignItems: "center", height: 56 }}>
        <Link to="/" style={{ color: "#bbdefb", textDecoration: "none", fontSize: 14, marginRight: 16 }}>← 返回</Link>
        <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>统计概览</h1>
      </header>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: 24 }}>
        <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          <h3 style={{ margin: "0 0 16px", fontSize: 16, color: "#1a237e" }}>按状态分布</h3>
          {Object.keys(byStatus).length === 0 ? (
            <div style={{ color: "#999", fontSize: 13 }}>暂无数据</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {Object.entries(byStatus).map(([status, count]) => (
                <div key={status} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 80, fontSize: 12, textAlign: "right", color: "#666" }}>{STATUS_LABELS[status] || status}</span>
                  <div style={{ flex: 1, background: "#f5f5f5", borderRadius: 4, height: 24, position: "relative", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${(count / maxStatusVal) * 100}%`, background: STATUS_COLORS[status] || "#999", borderRadius: 4, transition: "width 0.3s" }} />
                  </div>
                  <span style={{ width: 40, fontSize: 13, fontWeight: 600, textAlign: "right" }}>{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ background: "#fff", borderRadius: 8, padding: 20, marginBottom: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          <h3 style={{ margin: "0 0 16px", fontSize: 16, color: "#1a237e" }}>按充电站分布</h3>
          {Object.keys(byStation).length === 0 ? (
            <div style={{ color: "#999", fontSize: 13 }}>暂无数据</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {Object.entries(byStation).map(([station, count]) => (
                <div key={station} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 120, fontSize: 12, textAlign: "right", color: "#666", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{station}</span>
                  <div style={{ flex: 1, background: "#f5f5f5", borderRadius: 4, height: 24, position: "relative", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${(count / maxStationVal) * 100}%`, background: "#1976d2", borderRadius: 4, transition: "width 0.3s" }} />
                  </div>
                  <span style={{ width: 40, fontSize: 13, fontWeight: 600, textAlign: "right" }}>{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ background: "#fff", borderRadius: 8, padding: 20, boxShadow: "0 1px 4px rgba(0,0,0,0.08)" }}>
          <h3 style={{ margin: "0 0 16px", fontSize: 16, color: "#1a237e" }}>近期异常</h3>
          {recentAnomalies.length === 0 ? (
            <div style={{ color: "#999", fontSize: 13 }}>暂无数据</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {recentAnomalies.map((a) => (
                <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 0", borderBottom: "1px solid #eee" }}>
                  <span style={{ fontSize: 13, fontWeight: 500, color: "#d32f2f" }}>{a.anomalyType}</span>
                  <span style={{ fontSize: 12, color: "#666", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.anomalyReason}</span>
                  <span style={{ fontSize: 11, color: "#999" }}>{new Date(a.createdAt).toLocaleDateString("zh-CN")}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
