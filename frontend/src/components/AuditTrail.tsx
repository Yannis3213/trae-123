import React, { useEffect, useState } from "react";
import { api, AuditRecord, BatchResult } from "../lib/api";
import { STATUS_MAP } from "../lib/constants";

export default function AuditTrail() {
  const [trails, setTrails] = useState<AuditRecord[]>([]);
  const [batchResults, setBatchResults] = useState<BatchResult[]>([]);
  const [batchIdFilter, setBatchIdFilter] = useState("");
  const [formNumberFilter, setFormNumberFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"trails" | "batch">("trails");

  const fetchTrails = async () => {
    setLoading(true);
    try {
      const data = await api.getAuditTrail({
        batch_id: batchIdFilter || undefined,
        form_number: formNumberFilter || undefined,
      });
      setTrails(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchBatchResults = async () => {
    try {
      const data = await api.getBatchResults(batchIdFilter || undefined);
      setBatchResults(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchTrails();
  }, []);

  useEffect(() => {
    fetchBatchResults();
  }, []);

  const handleSearch = () => {
    fetchTrails();
    fetchBatchResults();
  };

  return (
    <div>
      <h2 style={{ fontSize: 18, marginBottom: 16 }}>审计轨迹 & 批量结果查询</h2>

      <div
        style={{
          display: "flex",
          gap: 8,
          marginBottom: 16,
          flexWrap: "wrap",
        }}
      >
        <input
          type="text"
          placeholder="批次号"
          value={batchIdFilter}
          onChange={(e) => setBatchIdFilter(e.target.value)}
          style={{
            padding: "8px 12px",
            border: "1px solid #d9d9d9",
            borderRadius: 4,
            fontSize: 13,
            width: 200,
          }}
        />
        <input
          type="text"
          placeholder="核查单编号"
          value={formNumberFilter}
          onChange={(e) => setFormNumberFilter(e.target.value)}
          style={{
            padding: "8px 12px",
            border: "1px solid #d9d9d9",
            borderRadius: 4,
            fontSize: 13,
            width: 200,
          }}
        />
        <button
          onClick={handleSearch}
          style={{
            padding: "8px 20px",
            border: "none",
            borderRadius: 4,
            background: "#1a1a2e",
            color: "#fff",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          查询
        </button>
      </div>

      <div style={{ display: "flex", gap: 4, marginBottom: 12 }}>
        {[
          { key: "trails" as const, label: "审计轨迹" },
          { key: "batch" as const, label: "批量结果" },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            style={{
              padding: "8px 16px",
              border: "1px solid #d9d9d9",
              borderRadius: 4,
              background: tab === item.key ? "#1a1a2e" : "#fff",
              color: tab === item.key ? "#fff" : "#333",
              cursor: "pointer",
              fontSize: 13,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "trails" && (
        <div style={{ background: "#fff", borderRadius: 8, border: "1px solid #eee" }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>
          ) : trails.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "#999" }}>暂无记录</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#fafafa", borderBottom: "2px solid #eee" }}>
                  <th style={{ padding: 10, textAlign: "left" }}>时间</th>
                  <th style={{ padding: 10, textAlign: "left" }}>核查单</th>
                  <th style={{ padding: 10, textAlign: "left" }}>操作人</th>
                  <th style={{ padding: 10, textAlign: "left" }}>动作</th>
                  <th style={{ padding: 10, textAlign: "left" }}>状态变更</th>
                  <th style={{ padding: 10, textAlign: "left" }}>批次</th>
                  <th style={{ padding: 10, textAlign: "left" }}>备注</th>
                </tr>
              </thead>
              <tbody>
                {trails.map((t) => (
                  <tr key={t.id} style={{ borderBottom: "1px solid #f0f0f0" }}>
                    <td style={{ padding: 10, fontSize: 11, color: "#888" }}>
                      {new Date(t.created_at).toLocaleString("zh-CN")}
                    </td>
                    <td style={{ padding: 10, fontWeight: 500 }}>{t.form_number}</td>
                    <td style={{ padding: 10 }}>{t.operator_name || "-"}</td>
                    <td style={{ padding: 10 }}>{t.action}</td>
                    <td style={{ padding: 10 }}>
                      {STATUS_MAP[t.from_status] || t.from_status || "-"} →{" "}
                      {STATUS_MAP[t.to_status] || t.to_status}
                    </td>
                    <td style={{ padding: 10, fontSize: 11, color: "#888" }}>
                      {t.batch_id || "-"}
                    </td>
                    <td style={{ padding: 10 }}>{t.remark}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === "batch" && (
        <div style={{ background: "#fff", borderRadius: 8, border: "1px solid #eee" }}>
          {batchResults.length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "#999" }}>暂无批量记录</div>
          ) : (
            batchResults.map((br) => (
              <div
                key={br.batch_id}
                style={{
                  padding: 16,
                  borderBottom: "1px solid #f0f0f0",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <span style={{ fontWeight: 600 }}>批次 {br.batch_id}</span>
                    <span style={{ marginLeft: 12, fontSize: 13, color: "#666" }}>
                      总计 {br.total} 条
                    </span>
                    <span style={{ marginLeft: 8, fontSize: 13, color: "#2e7d32" }}>
                      成功 {br.success_count}
                    </span>
                    {br.fail_count > 0 && (
                      <span style={{ marginLeft: 8, fontSize: 13, color: "#c62828" }}>
                        失败 {br.fail_count}
                      </span>
                    )}
                  </div>
                </div>
                {br.failures?.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    {br.failures.map((f, i) => (
                      <div key={i} style={{ fontSize: 12, color: "#c62828" }}>
                        {f.form_number}: {f.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
