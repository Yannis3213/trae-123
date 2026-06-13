import type { ProcessRecord } from "../lib/types.ts";

interface TimelineProps {
  records: ProcessRecord[];
}

export default function Timeline({ records }: TimelineProps) {
  if (!records || records.length === 0) {
    return (
      <div style={{ padding: "24px", textAlign: "center", color: "#6b7280" }}>
        暂无处理记录
      </div>
    );
  }

  const sortedRecords = [...records].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  return (
    <div style={{ position: "relative", paddingLeft: "32px" }}>
      <div
        style={{
          position: "absolute",
          left: "11px",
          top: "8px",
          bottom: "8px",
          width: "2px",
          backgroundColor: "#e5e7eb",
        }}
      />
      {sortedRecords.map((record, index) => (
        <div key={record.id} style={{ position: "relative", marginBottom: index === sortedRecords.length - 1 ? 0 : "24px" }}>
          <div
            style={{
              position: "absolute",
              left: "-32px",
              top: "4px",
              width: "24px",
              height: "24px",
              borderRadius: "50%",
              backgroundColor: "#ffffff",
              border: "3px solid #3b82f6",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "12px",
              fontWeight: 600,
              color: "#3b82f6",
            }}
          >
            {index + 1}
          </div>
          <div
            style={{
              backgroundColor: "#ffffff",
              border: "1px solid #e5e7eb",
              borderRadius: "8px",
              padding: "16px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px", flexWrap: "wrap" }}>
              <span style={{ fontWeight: 600, fontSize: "14px", color: "#1f2937" }}>
                {record.operator?.realName || record.operator?.username || "未知操作人"}
              </span>
              {record.operator?.roleName && (
                <span style={{ fontSize: "12px", color: "#6b7280", backgroundColor: "#f3f4f6", padding: "2px 8px", borderRadius: "4px" }}>
                  {record.operator.roleName}
                </span>
              )}
              <span style={{ fontSize: "13px", color: "#3b82f6", fontWeight: 500 }}>
                {record.action}
              </span>
              <span style={{ fontSize: "12px", color: "#9ca3af", marginLeft: "auto" }}>
                {record.createdAt}
              </span>
            </div>
            {(record.comment || (record as unknown as Record<string, unknown>).note) && (
              <div style={{ fontSize: "13px", color: "#4b5563", marginBottom: "8px" }}>
                <span style={{ color: "#6b7280" }}>备注：</span>
                {record.comment || (record as unknown as { note: string }).note}
              </div>
            )}
            {(record as unknown as { prevStatus?: string; nextStatus?: string }).prevStatus && (
              <div style={{ fontSize: "12px", color: "#6b7280", marginBottom: "8px" }}>
                状态变更：
                <span style={{ color: "#ef4444" }}>
                  {(record as unknown as { prevStatus?: string }).prevStatus}
                </span>
                {" → "}
                <span style={{ color: "#22c55e" }}>
                  {(record as unknown as { nextStatus?: string }).nextStatus}
                </span>
              </div>
            )}
            {(record as unknown as { evidence?: string[] }).evidence &&
              (record as unknown as { evidence: string[] }).evidence.length > 0 && (
                <div>
                  <span style={{ fontSize: "12px", color: "#6b7280" }}>证据：</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "4px" }}>
                    {(record as unknown as { evidence: string[] }).evidence.map((url, i) => (
                      <a
                        key={i}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          fontSize: "12px",
                          color: "#3b82f6",
                          textDecoration: "none",
                          backgroundColor: "#eff6ff",
                          padding: "4px 8px",
                          borderRadius: "4px",
                        }}
                      >
                        证据 {i + 1}
                      </a>
                    ))}
                  </div>
                </div>
              )}
          </div>
        </div>
      ))}
    </div>
  );
}
