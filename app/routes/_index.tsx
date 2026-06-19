import { useState, useEffect } from "react";
import { useNavigate } from "@remix-run/react";
import { useAuth } from "../utils/auth";
import { fetchStatistics, fetchRenewalTasks } from "../utils/api";
import { STATUS_CONFIG, PRIORITY_CONFIG, RENEWAL_TYPE_CONFIG, ROLE_CONFIG } from "../utils/constants";

export default function DashboardPage() {
  const { user, roleLabel } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [reminders, setReminders] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      const statData = await fetchStatistics();
      setStats(statData);
      const [rem, dis, pay] = await Promise.all([
        fetchRenewalTasks({ renewal_type: "提醒", pageSize: "5" }),
        fetchRenewalTasks({ renewal_type: "优惠", pageSize: "5" }),
        fetchRenewalTasks({ renewal_type: "支付回写", pageSize: "5" }),
      ]);
      setReminders(rem.tasks || []);
      setDiscounts(dis.tasks || []);
      setPayments(pay.tasks || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div>加载中...</div>;

  const canCreate = ROLE_CONFIG[user?.role]?.canCreate;

  return (
    <div>
      <div className="page-header">
        <h1>工作台</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 14, color: "var(--text-secondary)" }}>
            当前身份：{roleLabel(user?.role)} · {user?.name}
          </span>
          {canCreate && (
            <button className="btn btn-primary" onClick={() => navigate("/renewal-tasks?create=1")}>
              + 创建续费任务
            </button>
          )}
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value" style={{ color: STATUS_CONFIG["待派发"].color }}>
            {stats?.statusCounts?.find((s) => s.status === "待派发")?.count || 0}
          </div>
          <div className="stat-label">待派发</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: STATUS_CONFIG["处理中"].color }}>
            {stats?.statusCounts?.find((s) => s.status === "处理中")?.count || 0}
          </div>
          <div className="stat-label">处理中</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: STATUS_CONFIG["已关闭"].color }}>
            {stats?.statusCounts?.find((s) => s.status === "已关闭")?.count || 0}
          </div>
          <div className="stat-label">已关闭</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: "#ef4444" }}>{stats?.overdue || 0}</div>
          <div className="stat-label">已逾期</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{ color: "#f59e0b" }}>{stats?.expiringSoon || 0}</div>
          <div className="stat-label">7天内到期</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 20 }}>
        <div className="card">
          <div className="card-title" style={{ color: RENEWAL_TYPE_CONFIG["提醒"].color }}>
            📢 续费提醒
          </div>
          {reminders.length === 0 ? (
            <div className="empty-state"><p>暂无续费提醒</p></div>
          ) : (
            <table>
              <thead><tr><th>会员</th><th>状态</th><th>截止</th></tr></thead>
              <tbody>
                {reminders.map((t) => (
                  <tr key={t.id} style={{ cursor: "pointer" }} onClick={() => navigate(`/renewal-tasks/${t.id}`)}>
                    <td><strong>{t.member_name}</strong><br /><span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{t.member_id}</span></td>
                    <td><span className="status-tag" style={{ color: STATUS_CONFIG[t.status]?.color, background: STATUS_CONFIG[t.status]?.bgColor }}>{t.status}</span></td>
                    <td style={{ fontSize: 12 }}>{t.deadline || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <div className="card-title" style={{ color: RENEWAL_TYPE_CONFIG["优惠"].color }}>
            💰 优惠审批
          </div>
          {discounts.length === 0 ? (
            <div className="empty-state"><p>暂无优惠审批</p></div>
          ) : (
            <table>
              <thead><tr><th>会员</th><th>状态</th><th>审批</th></tr></thead>
              <tbody>
                {discounts.map((t) => (
                  <tr key={t.id} style={{ cursor: "pointer" }} onClick={() => navigate(`/renewal-tasks/${t.id}`)}>
                    <td><strong>{t.member_name}</strong><br /><span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{t.member_id}</span></td>
                    <td><span className="status-tag" style={{ color: STATUS_CONFIG[t.status]?.color, background: STATUS_CONFIG[t.status]?.bgColor }}>{t.status}</span></td>
                    <td style={{ fontSize: 12 }}>{t.discount_approved ? "✓ 已批" : "待批"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <div className="card-title" style={{ color: RENEWAL_TYPE_CONFIG["支付回写"].color }}>
            💳 支付回写
          </div>
          {payments.length === 0 ? (
            <div className="empty-state"><p>暂无支付回写</p></div>
          ) : (
            <table>
              <thead><tr><th>会员</th><th>状态</th><th>支付</th></tr></thead>
              <tbody>
                {payments.map((t) => (
                  <tr key={t.id} style={{ cursor: "pointer" }} onClick={() => navigate(`/renewal-tasks/${t.id}`)}>
                    <td><strong>{t.member_name}</strong><br /><span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{t.member_id}</span></td>
                    <td><span className="status-tag" style={{ color: STATUS_CONFIG[t.status]?.color, background: STATUS_CONFIG[t.status]?.bgColor }}>{t.status}</span></td>
                    <td style={{ fontSize: 12 }}>{t.payment_confirmed ? `✓ ¥${t.payment_amount}` : "待确认"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {stats?.batchStats && (
        <div className="card" style={{ marginTop: 8 }}>
          <div className="card-title">📤 批量导入统计</div>
          <div style={{ display: "flex", gap: 32 }}>
            <div><span style={{ fontWeight: 600 }}>{stats.batchStats.total_batches || 0}</span> <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>批次</span></div>
            <div><span style={{ fontWeight: 600, color: "var(--success)" }}>{stats.batchStats.total_success || 0}</span> <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>成功</span></div>
            <div><span style={{ fontWeight: 600, color: "var(--danger)" }}>{stats.batchStats.total_fail || 0}</span> <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>失败</span></div>
            <div><span style={{ fontWeight: 600, color: "var(--warning)" }}>{stats.batchStats.total_duplicate || 0}</span> <span style={{ color: "var(--text-secondary)", fontSize: 13 }}>重复拦截</span></div>
          </div>
        </div>
      )}
    </div>
  );
}
