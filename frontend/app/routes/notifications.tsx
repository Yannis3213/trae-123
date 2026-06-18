import { useState, useEffect } from "react";
import { useNavigate } from "@remix-run/react";
import Layout from "~/components/Layout";
import { getNotifications } from "~/utils/api";
import type { Notification } from "~/types";

export default function Notifications() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [currentRole, setCurrentRole] = useState("");
  const [notifications, setNotifications] = useState<Notification[]>([]);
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

    loadNotifications();
  }, [navigate]);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const result = await getNotifications();
      if (result.success) {
        setNotifications(result.data);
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
        <div className="page-title">通知中心</div>
      </div>

      <div style={{ background: "#fff", borderRadius: "0 0 8px 8px" }}>
        {loading ? (
          <div className="empty-state">加载中...</div>
        ) : notifications.length > 0 ? (
          <div className="notification-list">
            {notifications.map((n) => (
              <div key={n.id} className={`notification-item ${n.is_read === 0 ? "unread" : ""}`}>
                <div className="notification-title">{n.title}</div>
                <div className="notification-content">{n.content}</div>
                <div className="notification-time">{n.created_at}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon">🔔</div>
            暂无通知
          </div>
        )}
      </div>
    </Layout>
  );
}
