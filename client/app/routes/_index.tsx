import { useEffect, useState } from "react";
import { useNavigate, Link } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import { api } from "~/lib/api";

interface Stats {
  total: number;
  draft: number;
  pending_review: number;
  archived: number;
  ever_diff_count: number;
  difference_count: number;
  diff_pending_count: number;
  has_difference: number;
  total_amount: number;
  draft_amount: number;
  pending_review_amount: number;
  archived_amount: number;
}

export default function Index() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const userId = localStorage.getItem("userId");
    if (!userId) {
      navigate("/login");
      return;
    }
    loadStats();
  }, [navigate]);

  const loadStats = async () => {
    try {
      const data = await api.getRecordStats();
      setStats(data);
    } catch (err) {
      console.error("加载统计数据失败", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div>加载中...</div>
      </AppLayout>
    );
  }

  const statCards = [
    {
      label: "全部收汇",
      value: stats?.total || 0,
      amount: stats?.total_amount || 0,
      icon: "📋",
      color: "blue",
      link: "/records",
    },
    {
      label: "草稿（登记线）",
      value: stats?.draft || 0,
      amount: stats?.draft_amount || 0,
      icon: "📝",
      color: "yellow",
      link: "/records?status=draft",
    },
    {
      label: "待复核（核验线）",
      value: stats?.pending_review || 0,
      amount: stats?.pending_review_amount || 0,
      icon: "🔍",
      color: "blue",
      link: "/records?status=pending_review",
    },
    {
      label: "已归档（归档线）",
      value: stats?.archived || 0,
      amount: stats?.archived_amount || 0,
      icon: "✅",
      color: "green",
      link: "/records?status=archived",
    },
    {
      label: "历史曾有差异",
      value: stats?.ever_diff_count || 0,
      amount: 0,
      icon: "📜",
      color: "orange",
      link: "/records?ever_had_difference=1",
    },
    {
      label: "当前存在差异",
      value: stats?.difference_count || 0,
      amount: 0,
      icon: "⚠️",
      color: "red",
      link: "/records?has_difference=1",
    },
    {
      label: "待补正",
      value: stats?.diff_pending_count || 0,
      amount: 0,
      icon: "🛠️",
      color: "pink",
      link: "/records?diff_pending=1",
    },
  ];

  const lineCards = statCards.filter((c) =>
    ["全部收汇", "草稿（登记线）", "待复核（核验线）", "已归档（归档线）"].includes(c.label)
  );
  const diffCards = statCards.filter((c) =>
    ["历史曾有差异", "当前存在差异", "待补正"].includes(c.label)
  );

  return (
    <AppLayout>
      <div className="page-header">
        <h1 className="page-title">数据概览</h1>
        <p className="page-desc">收汇记录登记、过程核验、复核归档 - 三条业务线总览</p>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title">三业务线统计</div>
        </div>
        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
          {lineCards.map((card, index) => (
            <Link to={card.link} key={index}>
              <div className="stat-card">
                <div className={`stat-icon stat-icon-${card.color}`}>{card.icon}</div>
                <div className="stat-label">{card.label}</div>
                <div className="stat-value">{card.value}</div>
                {card.amount > 0 && (
                  <div className="stat-amount">金额: ${card.amount.toLocaleString()}</div>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginTop: "20px" }}>
        <div className="card-header">
          <div className="card-title">差异统计口径（与批次详情同一口径）</div>
        </div>
        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          {diffCards.map((card, index) => (
            <Link to={card.link} key={index}>
              <div className="stat-card">
                <div className={`stat-icon stat-icon-${card.color}`}>{card.icon}</div>
                <div className="stat-label">{card.label}</div>
                <div className="stat-value">{card.value}</div>
                {card.amount > 0 && (
                  <div className="stat-amount">金额: ${card.amount.toLocaleString()}</div>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
        <div className="card">
          <div className="card-header">
            <div className="card-title">三条业务线流转</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "20px 0" }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "32px", marginBottom: "8px" }}>📝</div>
              <div style={{ fontWeight: 600 }}>收汇记录登记</div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }}>
                外贸业务员维护入口数据
              </div>
            </div>
            <div style={{ fontSize: "24px", color: "#9ca3af" }}>→</div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "32px", marginBottom: "8px" }}>🔍</div>
              <div style={{ fontWeight: 600 }}>过程核验</div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }}>
                单证主管核对过程
              </div>
            </div>
            <div style={{ fontSize: "24px", color: "#9ca3af" }}>→</div>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: "32px", marginBottom: "8px" }}>✅</div>
              <div style={{ fontWeight: 600 }}>复核归档</div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }}>
                业务经理确认结果
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div className="card-title">快捷操作</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <Link to="/records" className="btn btn-primary" style={{ textAlign: "center", padding: "16px" }}>
              📋 查看收汇记录
            </Link>
            <Link to="/batches" className="btn btn-secondary" style={{ textAlign: "center", padding: "16px" }}>
              📥 批量导入管理
            </Link>
            <Link to="/audit-trails" className="btn btn-outline" style={{ textAlign: "center", padding: "16px" }}>
              📝 审计轨迹查询
            </Link>
            <Link to="/records?diff_pending=1" className="btn btn-danger" style={{ textAlign: "center", padding: "16px" }}>
              🛠️ 待补正处理
            </Link>
            <Link to="/records?has_difference=1" className="btn btn-outline" style={{ textAlign: "center", padding: "16px", borderColor: "#fca5a5", color: "#dc2626" }}>
              ⚠️ 当前存在差异
            </Link>
            <Link to="/records?ever_had_difference=1" className="btn btn-outline" style={{ textAlign: "center", padding: "16px", borderColor: "#fdba74", color: "#c2410c" }}>
              📜 历史曾有差异
            </Link>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
