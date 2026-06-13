import { useState, useEffect } from "preact/hooks";
import { getStatistics } from "../lib/api.ts";

interface StatusStat {
  status: string;
  label: string;
  count: number;
  color: string;
  bgColor: string;
}

interface RoleTodo {
  role: string;
  roleName: string;
  count: number;
  color: string;
}

const mockStatusStats: StatusStat[] = [
  { status: "pending", label: "待处理", count: 18, color: "#f59e0b", bgColor: "#fffbeb" },
  { status: "processing", label: "处理中", count: 12, color: "#3b82f6", bgColor: "#eff6ff" },
  { status: "approved", label: "已通过", count: 25, color: "#22c55e", bgColor: "#f0fdf4" },
  { status: "rejected", label: "已驳回", count: 4, color: "#ef4444", bgColor: "#fef2f2" },
  { status: "completed", label: "已完成", count: 36, color: "#10b981", bgColor: "#ecfdf5" },
];

const mockRoleTodos: RoleTodo[] = [
  { role: "staff", roleName: "登记员待办", count: 15, color: "#3b82f6" },
  { role: "manager", roleName: "审核主管待办", count: 8, color: "#8b5cf6" },
  { role: "admin", roleName: "复核负责人待办", count: 5, color: "#f59e0b" },
];

const mockTodayProcessed = 7;
const mockWeekProcessed = 42;

export default function Statistics() {
  const [loading, setLoading] = useState(true);
  const [statusStats, setStatusStats] = useState<StatusStat[]>(mockStatusStats);
  const [roleTodos, setRoleTodos] = useState<RoleTodo[]>(mockRoleTodos);
  const [todayProcessed, setTodayProcessed] = useState<number>(mockTodayProcessed);
  const [weekProcessed, setWeekProcessed] = useState<number>(mockWeekProcessed);
  const [overdueCount, setOverdueCount] = useState<number>(3);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const resp = await getStatistics();
        const data = resp.data || {};
        if (data.statusStats) setStatusStats(data.statusStats);
        if (data.roleTodos) setRoleTodos(data.roleTodos);
        if (data.todayProcessed !== undefined) setTodayProcessed(data.todayProcessed);
        if (data.weekProcessed !== undefined) setWeekProcessed(data.weekProcessed);
        if (data.overdueCount !== undefined) setOverdueCount(data.overdueCount);
      } catch {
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

  const maxStatusCount = Math.max(...statusStats.map((s) => s.count));
  const totalCount = statusStats.reduce((sum, s) => sum + s.count, 0);
  const maxRoleCount = Math.max(...roleTodos.map((r) => r.count));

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
            {todayProcessed}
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
            {weekProcessed}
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
            逾期未处理
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "#dc2626" }}>
            {overdueCount}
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
            gridTemplateColumns: "repeat(5, 1fr)",
            gap: "12px",
          }}
        >
          {mockStatusStats.map((stat) => (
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
