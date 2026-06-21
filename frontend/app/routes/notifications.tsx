import { useState, useEffect } from "react";
import { Link } from "@remix-run/react";
import type { Notification } from "~/utils/types";
import * as api from "~/utils/api";

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.fetchNotifications()
      .then(res => setNotifications(res.list))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const markRead = async (id: number) => {
    try {
      await api.markNotificationRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
    } catch {}
  };

  const markAllRead = async () => {
    const unread = notifications.filter(n => !n.isRead);
    for (const n of unread) {
      await markRead(n.id);
    }
  };

  if (loading) return <div style={{ padding: 40, textAlign: "center" }}>加载中...</div>;

  return (
    <div style={{ minHeight: "100vh" }}>
      <header style={{ background: "#1a237e", color: "#fff", padding: "0 24px", display: "flex", alignItems: "center", height: 56 }}>
        <Link to="/" style={{ color: "#bbdefb", textDecoration: "none", fontSize: 14, marginRight: 16 }}>← 返回</Link>
        <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>通知中心</h1>
        <div style={{ marginLeft: "auto" }}>
          <button onClick={markAllRead} disabled={notifications.every(n => n.isRead)} style={{ background: "rgba(255,255,255,0.15)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)", borderRadius: 4, padding: "4px 12px", cursor: "pointer", fontSize: 13 }}>
            全部已读
          </button>
        </div>
      </header>

      <div style={{ maxWidth: 700, margin: "0 auto", padding: 24 }}>
        {notifications.length === 0 ? (
          <div style={{ textAlign: "center", color: "#999", padding: 40 }}>暂无通知</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {notifications.map(n => (
              <div key={n.id} style={{ background: n.isRead ? "#fff" : "#e3f2fd", borderRadius: 8, padding: 16, boxShadow: "0 1px 4px rgba(0,0,0,0.06)", display: "flex", alignItems: "flex-start", gap: 12 }}>
                <div style={{ width: 8, height: 8, borderRadius: 4, background: n.isRead ? "#ccc" : "#1a237e", marginTop: 6, flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, marginBottom: 4 }}>{n.message}</div>
                  <div style={{ fontSize: 12, color: "#999" }}>{new Date(n.createdAt).toLocaleString("zh-CN")}</div>
                </div>
                <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                  <Link to={`/inspection/${n.formId}`} style={{ fontSize: 12, color: "#1a237e", textDecoration: "none" }}>查看</Link>
                  {!n.isRead && (
                    <button onClick={() => markRead(n.id)} style={{ fontSize: 12, color: "#666", background: "none", border: "1px solid #ddd", borderRadius: 3, padding: "2px 8px", cursor: "pointer" }}>
                      标记已读
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
