import { useState, useEffect } from "react";
import { useNavigate } from "@remix-run/react";
import Layout from "~/components/Layout";
import { getStatistics } from "~/utils/api";
import type { StatisticsData } from "~/types";

export default function Statistics() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [currentRole, setCurrentRole] = useState("");
  const [statistics, setStatistics] = useState<StatisticsData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    const roleStr = localStorage.getItem("currentRole");
    if (!userStr) {
      navigate("/login");
      return;
    }
    const u = JSON.parse(userStr);
    setUser(u);
    setCurrentRole(roleStr || u.role);

    loadStatistics();
  }, [navigate]);

  const loadStatistics = async () => {
    setLoading(true);
    try {
      const result = await getStatistics();
      if (result.success) {
        setStatistics(result.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = (role: string) => {
    setCurrentRole(role);
    localStorage.setItem("currentRole", role);
  };

  if (!user) {
    return <div>加载中...</div>;
  }

  return (
    <Layout user={user} currentRole={currentRole} onRoleChange={handleRoleChange}>
      <div className="page-header">
        <div className="page-title">统计概览</div>
      </div>

      <div style={{ background: "#fff", padding: "24px", borderRadius: "0 0 8px 8px" }}>
        <div className="stat-cards" style={{ marginBottom: "24px" }}>
          <div className="stat-card">
            <div className="stat-card-title">申请总数</div>
            <div className="stat-card-value">{statistics?.total || 0}</div>
          </div>
          <div className="stat-card completed">
            <div className="stat-card-title">已完成</div>
            <div className="stat-card-value">{statistics?.completed || 0}</div>
          </div>
          <div className="stat-card overdue">
            <div className="stat-card-title">逾期单据</div>
            <div className="stat-card-value">{statistics?.overdue || 0}</div>
          </div>
          <div className="stat-card urgent">
            <div className="stat-card-title">紧急单据</div>
            <div className="stat-card-value">{statistics?.urgent || 0}</div>
          </div>
        </div>

        <div className="section-title">各状态数量</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "16px", marginBottom: "24px" }}>
          <div style={{ padding: "16px", background: "#fff7e6", borderRadius: "8px" }}>
            <div style={{ fontSize: "14px", color: "#fa8c16", marginBottom: "8px" }}>待受理</div>
            <div style={{ fontSize: "24px", fontWeight: 600, color: "#d46b08" }}>{statistics?.pending_accept || 0}</div>
          </div>
          <div style={{ padding: "16px", background: "#e6f7ff", borderRadius: "8px" }}>
            <div style={{ fontSize: "14px", color: "#1890ff", marginBottom: "8px" }}>已受理</div>
            <div style={{ fontSize: "24px", fontWeight: 600, color: "#096dd9" }}>{statistics?.accepted || 0}</div>
          </div>
          <div style={{ padding: "16px", background: "#f9f0ff", borderRadius: "8px" }}>
            <div style={{ fontSize: "14px", color: "#722ed1", marginBottom: "8px" }}>施工中</div>
            <div style={{ fontSize: "24px", fontWeight: 600, color: "#531dab" }}>{statistics?.under_construction || 0}</div>
          </div>
          <div style={{ padding: "16px", background: "#fffbe6", borderRadius: "8px" }}>
            <div style={{ fontSize: "14px", color: "#faad14", marginBottom: "8px" }}>待验收</div>
            <div style={{ fontSize: "24px", fontWeight: 600, color: "#d48806" }}>{statistics?.pending_inspection || 0}</div>
          </div>
        </div>

        <div className="section-title">月底处理建议</div>
        <div style={{ background: "#f6ffed", border: "1px solid #b7eb8f", borderRadius: "8px", padding: "16px" }}>
          <ul style={{ margin: 0, paddingLeft: "20px", color: "#389e0d", fontSize: "14px", lineHeight: 2 }}>
            <li>逾期单据不能整批放行，需逐条核查并记录异常原因</li>
            <li>补正动作必须留痕，注明材料、权限、时限或状态问题</li>
            <li>月底集中处理期间，每笔申请的办理、复核、异常说明均可在 SQLite 中追溯</li>
            <li>建议优先处理高优先级和即将逾期的单据</li>
          </ul>
        </div>
      </div>
    </Layout>
  );
}
