import { useState, useEffect } from "preact/hooks";
import type { BatchResultItem } from "../lib/types.ts";
import { STATUS_COLORS, STATUS_BG_COLORS } from "../lib/types.ts";

interface BatchResultData {
  timestamp: string;
  action: string;
  results: BatchResultItem[];
}

const ACTION_MAP: Record<string, string> = {
  "submit": "批量提交",
  "audit_pass": "批量核验通过",
  "audit_return": "批量核验退回",
  "review_pass": "批量复核通过",
  "review_return": "批量复核退回",
  "push_overdue": "推进至复核归档",
};

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const h = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    const s = String(d.getSeconds()).padStart(2, "0");
    return `${y}-${m}-${day} ${h}:${mi}:${s}`;
  } catch {
    return iso;
  }
}

export default function BatchResult() {
  const [data, setData] = useState<BatchResultData | null>(null);

  useEffect(() => {
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem("lastBatchResult");
      if (stored) {
        try {
          setData(JSON.parse(stored));
        } catch {
          setData(null);
        }
      }
    }
  }, []);

  if (!data) {
    return (
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "24px",
          }}
        >
          <div>
            <h2 style={{ fontSize: "20px", fontWeight: 600, color: "#1f2937" }}>
              批量处理结果
            </h2>
          </div>
          <a
            href="/warning"
            style={{
              padding: "8px 16px",
              borderRadius: "6px",
              border: "1px solid #e5e7eb",
              backgroundColor: "#ffffff",
              color: "#374151",
              textDecoration: "none",
              fontSize: "14px",
            }}
          >
            返回预警队列
          </a>
        </div>
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            padding: "80px 24px",
            textAlign: "center",
            border: "1px solid #e5e7eb",
          }}
        >
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>📋</div>
          <div style={{ fontSize: "16px", color: "#6b7280", marginBottom: "8px" }}>
            暂无批量处理结果
          </div>
          <div style={{ fontSize: "13px", color: "#9ca3af" }}>
            请先在预警队列页面执行批量推进操作
          </div>
        </div>
      </div>
    );
  }

  const actionName = ACTION_MAP[data.action] || data.action;
  const successCount = data.results.filter((r) => r.success).length;
  const failCount = data.results.length - successCount;

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "24px",
        }}
      >
        <div>
          <h2 style={{ fontSize: "20px", fontWeight: 600, color: "#1f2937" }}>
            批量处理结果
          </h2>
          <p style={{ fontSize: "13px", color: "#6b7280", marginTop: "4px" }}>
            处理时间：{formatTime(data.timestamp)}
          </p>
        </div>
        <a
          href="/warning"
          style={{
            padding: "8px 16px",
            borderRadius: "6px",
            border: "1px solid #e5e7eb",
            backgroundColor: "#ffffff",
            color: "#374151",
            textDecoration: "none",
            fontSize: "14px",
          }}
        >
          返回预警队列
        </a>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: "16px",
          marginBottom: "24px",
        }}
      >
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            padding: "20px",
            border: "1px solid #e5e7eb",
          }}
        >
          <div style={{ fontSize: "13px", color: "#6b7280", marginBottom: "8px" }}>
            处理总数
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "#1f2937" }}>
            {data.results.length}
          </div>
        </div>
        <div
          style={{
            backgroundColor: "#f0fdf4",
            borderRadius: "12px",
            padding: "20px",
            border: "1px solid #bbf7d0",
          }}
        >
          <div style={{ fontSize: "13px", color: "#16a34a", marginBottom: "8px" }}>
            成功数量
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "#16a34a" }}>
            {successCount}
          </div>
        </div>
        <div
          style={{
            backgroundColor: "#fef2f2",
            borderRadius: "12px",
            padding: "20px",
            border: "1px solid #fecaca",
          }}
        >
          <div style={{ fontSize: "13px", color: "#dc2626", marginBottom: "8px" }}>
            失败数量
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "#dc2626" }}>
            {failCount}
          </div>
        </div>
      </div>

      <div
        style={{
          backgroundColor: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #e5e7eb",
          overflow: "hidden",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ backgroundColor: "#f9fafb" }}>
              <th
                style={{
                  padding: "14px 16px",
                  textAlign: "left",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#6b7280",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                单号
              </th>
              <th
                style={{
                  padding: "14px 16px",
                  textAlign: "left",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#6b7280",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                执行动作
              </th>
              <th
                style={{
                  padding: "14px 16px",
                  textAlign: "left",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#6b7280",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                状态变化
              </th>
              <th
                style={{
                  padding: "14px 16px",
                  textAlign: "left",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#6b7280",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                证据
              </th>
              <th
                style={{
                  padding: "14px 16px",
                  textAlign: "left",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#6b7280",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                结果
              </th>
              <th
                style={{
                  padding: "14px 16px",
                  textAlign: "left",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#6b7280",
                  borderBottom: "1px solid #e5e7eb",
                }}
              >
                拦截/说明
              </th>
            </tr>
          </thead>
          <tbody>
            {data.results.map((item, index) => (
              <tr
                key={index}
                style={{
                  borderBottom: "1px solid #f3f4f6",
                  backgroundColor: item.success ? "#ffffff" : "#fff5f5",
                }}
              >
                <td
                  style={{
                    padding: "14px 16px",
                    fontSize: "13px",
                    color: "#1f2937",
                    fontWeight: 500,
                    fontFamily: "monospace",
                  }}
                >
                  <a
                    href={`/orders/${item.orderID}`}
                    style={{ color: "#1e40af", textDecoration: "none" }}
                  >
                    {item.orderNo}
                  </a>
                </td>
                <td
                  style={{
                    padding: "14px 16px",
                    fontSize: "13px",
                    color: "#374151",
                  }}
                >
                  {item.actionName || actionName}
                </td>
                <td style={{ padding: "14px 16px", fontSize: "12px", color: "#6b7280" }}>
                  {item.previousStatus && (
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "10px",
                        backgroundColor: STATUS_BG_COLORS[item.previousStatus] || "#f3f4f6",
                        color: STATUS_COLORS[item.previousStatus] || "#374151",
                        marginRight: "6px",
                      }}
                    >
                      {item.previousStatus}
                    </span>
                  )}
                  {item.previousStatus && item.currentStatus && (
                    <span style={{ color: "#9ca3af", marginRight: "6px" }}>→</span>
                  )}
                  {item.currentStatus && (
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "10px",
                        backgroundColor: STATUS_BG_COLORS[item.currentStatus] || "#f3f4f6",
                        color: STATUS_COLORS[item.currentStatus] || "#374151",
                      }}
                    >
                      {item.currentStatus}
                    </span>
                  )}
                  {!item.previousStatus && !item.currentStatus && "-"}
                </td>
                <td style={{ padding: "14px 16px", fontSize: "12px", color: "#6b7280", maxWidth: "200px" }}>
                  {item.evidenceURL ? (
                    <span style={{ wordBreak: "break-all" }}>{item.evidenceURL}</span>
                  ) : (
                    <span style={{ color: "#9ca3af" }}>-</span>
                  )}
                </td>
                <td style={{ padding: "14px 16px" }}>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      fontSize: "12px",
                      fontWeight: 600,
                      padding: "3px 10px",
                      borderRadius: "4px",
                      backgroundColor: item.success ? "#f0fdf4" : "#fef2f2",
                      color: item.success ? "#16a34a" : "#dc2626",
                    }}
                  >
                    {item.success ? "成功" : "失败"}
                  </span>
                </td>
                <td
                  style={{
                    padding: "14px 16px",
                    fontSize: "13px",
                    color: item.success ? "#16a34a" : "#dc2626",
                    maxWidth: "240px",
                  }}
                >
                  {item.reason || "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
