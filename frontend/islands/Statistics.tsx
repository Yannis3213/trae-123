import { useState, useEffect } from "preact/hooks";
import { getStatistics } from "../lib/api.ts";
import type { StatisticsResponse } from "../lib/types.ts";
import { STATUS_LIST, STATUS_COLORS, STATUS_BG_COLORS, ROLE_REGISTRANT, ROLE_AUDITOR, ROLE_REVIEWER } from "../lib/types.ts";

export default function Statistics() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<StatisticsResponse | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const resp = await getStatistics();
        setData(resp.data);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "80px", color: "#6b7280" }}>
        加载中...
      </div>
    );
  }

  const statusCounts = data?.statusCounts || {};
  const todayCount = data?.todayCount || 0;
  const weekCount = data?.weekCount || 0;
  const todoCounts = data?.todoCounts || { registrant: 0, auditor: 0, reviewer: 0 };

  const statusStats = STATUS_LIST
    .filter((s) => s !== "全部")
    .map((status) => ({
      status,
      label: status,
      count: statusCounts[status] || 0,
      color: STATUS_COLORS[status] || "#6b7280",
      bgColor: STATUS_BG_COLORS[status] || "#f3f4f6",
    }))
    .filter((s) => s.count > 0);

  const roleTodos = [
    { role: "registrant", roleName: ROLE_REGISTRANT, count: todoCounts.registrant, color: "#3b82f6" },
    { role: "auditor", roleName: ROLE_AUDITOR, count: todoCounts.auditor, color: "#8b5cf6" },
    { role: "reviewer", roleName: ROLE_REVIEWER, count: todoCounts.reviewer, color: "#f59e0b" },
  ];

  const totalCount = Object.values(statusCounts).reduce((sum, c) => sum + (c || 0), 0);
  const maxStatusCount = Math.max(...statusStats.map((s) => s.count), 1);
  const maxRoleCount = Math.max(...roleTodos.map((r) => r.count), 1);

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
            数据统计
          </h2>
          <p style={{ fontSize: "13px", color: "#6b7280", marginTop: "4px" }}>
            实时展示器械追溯单各维度统计数据
          </p>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr 1fr",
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
            单据总数
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "#1f2937" }}>
            {totalCount}
          </div>
        </div>
        <div
          style={{
            backgroundColor: "#eff6ff",
            borderRadius: "12px",
            padding: "20px",
            border: "1px solid #bfdbfe",
          }}
        >
          <div style={{ fontSize: "13px", color: "#2563eb", marginBottom: "8px" }}>
            今日处理量
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "#2563eb" }}>
            {todayCount}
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
            本周处理量
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "#16a34a" }}>
            {weekCount}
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
            各角色待办总数
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "#dc2626" }}>
            {todoCounts.registrant + todoCounts.auditor + todoCounts.reviewer}
          </div>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: "16px",
        }}
      >
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            padding: "24px",
            border: "1px solid #e5e7eb",
          }}
        >
          <div
            style={{
              fontSize: "15px",
              fontWeight: 600,
              color: "#1f2937",
              marginBottom: "20px",
            }}
          >
            各状态数量统计
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {statusStats.map((stat) => (
              <div key={stat.status}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "6px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: 500,
                    }}
                  >
                    {stat.label}
                  </span>
                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: 600,
                      color: stat.color,
                    }}
                  >
                    {stat.count}
                  </span>
                </div>
                <div
                  style={{
                    height: "10px",
                    backgroundColor: "#f3f4f6",
                    borderRadius: "5px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${maxStatusCount > 0 ? (stat.count / maxStatusCount) * 100 : 0}%`,
                      backgroundColor: stat.color,
                      borderRadius: "5px",
                      transition: "width 0.5s ease",
                    }}
                  />
                </div>
              </div>
            ))}
            {statusStats.length === 0 && (
              <div style={{ textAlign: "center", padding: "40px 0", color: "#9ca3af", fontSize: "13px" }}>
                暂无数据
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            padding: "24px",
            border: "1px solid #e5e7eb",
          }}
        >
          <div
            style={{
              fontSize: "15px",
              fontWeight: 600,
              color: "#1f2937",
              marginBottom: "20px",
            }}
          >
            各角色待办数
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {roleTodos.map((role) => (
              <div key={role.role}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "6px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: 500,
                    }}
                  >
                    {role.roleName}
                  </span>
                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: 600,
                      color: role.color,
                    }}
                  >
                    {role.count} 项
                  </span>
                </div>
                <div
                  style={{
                    height: "10px",
                    backgroundColor: "#f3f4f6",
                    borderRadius: "5px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${maxRoleCount > 0 ? (role.count / maxRoleCount) * 100 : 0}%`,
                      backgroundColor: role.color,
                      borderRadius: "5px",
                      transition: "width 0.5s ease",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div
        style={{
          backgroundColor: "#ffffff",
          borderRadius: "12px",
          padding: "24px",
          border: "1px solid #e5e7eb",
          marginTop: "16px",
        }}
      >
        <div
          style={{
            fontSize: "15px",
            fontWeight: 600,
            color: "#1f2937",
            marginBottom: "20px",
          }}
        >
          状态数量卡片概览
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${Math.min(statusStats.length, 5)}, 1fr)`,
            gap: "12px",
          }}
        >
          {statusStats.map((stat) => (
            <div
              key={stat.status}
              style={{
                backgroundColor: stat.bgColor,
                borderRadius: "10px",
                padding: "16px",
                textAlign: "center",
                border: `1px solid ${stat.color}30`,
              }}
            >
              <div
                style={{
                  fontSize: "28px",
                  fontWeight: 700,
                  color: stat.color,
                  marginBottom: "4px",
                }}
              >
                {stat.count}
              </div>
              <div
                style={{
                  fontSize: "12px",
                  color: stat.color,
                  fontWeight: 500,
                }}
              >
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
